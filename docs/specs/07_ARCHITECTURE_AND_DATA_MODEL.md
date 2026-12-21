# Architecture and data model

Version 1.0. This is the target implementation contract. It describes required behavior, not a deployed system. The decision baseline and module catalogue define the canonical vocabulary.

## Architecture boundaries

ARCH-001. The product MUST contain an authenticated management application, a publication service, a public delivery service, and durable media storage. The management application owns drafts and permissions. The publication service validates and freezes content. Public delivery serves published revisions and MUST NOT query mutable draft documents while rendering a visitor page.

The recommended implementation uses Laravel for management/API services, React and TypeScript for the editor, PostgreSQL for relational state, S3-compatible object storage for media and publication artifacts, and Redis/Valkey for jobs and cache. The public renderer should share validated module definitions and design tokens with the editor while remaining independently deployable. Supported dependency versions, browser targets and hosting capabilities MUST be recorded during preflight and committed in lockfiles. This document does not claim a framework version is already installed.

ARCH-002. One workspace contains several brands. A brand contains pages, destinations, themes, footers, media, reusable modules and permitted embed placements. Every database lookup and background job MUST preserve workspace and brand scope. A public identifier is a locator, never proof of administrative permission. Brand selection in the UI MUST NOT be trusted as authorization.

ARCH-003. The CMS owns presentation and editorial data. It does not implement a sportsbook, game session, wallet, payment settlement, player account or jackpot engine. A module may display an approved link or consume a separately documented connector. A missing connector is an explicit configuration state; it cannot be replaced with fabricated live data.

ARCH-004. User-generated content MUST be structured data interpreted by registered renderers. The normal editor MUST NOT accept arbitrary JavaScript, executable SVG or unrestricted HTML. Renderer code changes pass the software release process. Editorial changes pass the content publication process. These are separate histories and rollback operations.

## Main services

| Service | Responsibility | Durable state |
|---|---|---|
| Management API | Sessions, permission checks, draft edits, uploads, publication requests | PostgreSQL |
| Editor | Visual selection, reorder, responsive preview, field validation and conflict display | Server drafts; local recovery is supplemental |
| Publication workers | Resolve dependencies, validate, build artifacts, activate releases | Jobs, immutable revisions, outbox |
| Public delivery | Resolve live manifest, serve immutable HTML/config, emit safe cache headers | Object storage and cache |
| Media workers | Inspect uploads, sanitize supported inputs, create approved variants | Media metadata and object variants |
| Integration workers | Read approved external sources and store normalized snapshots | Connector configuration and snapshots |
| Scheduler | Claim due publication jobs and expiration actions exactly once logically | Schedule rows and idempotency records |
| Observability | Audit actions, measure failures and detect stale operations | Scoped logs and metrics |

ARCH-005. Public page availability MUST NOT depend on an editor session, queue responsiveness or a live request to an external data supplier. Previously published artifacts remain available while draft editing, image processing or a new release build fails.

## Entity model

All administrative entities use stable opaque IDs, created_at and updated_at timestamps. Scoped entities carry workspace_id and brand_id directly or through an enforced scoped foreign-key relationship. Dates are UTC instants; editable local schedules also retain their IANA timezone and submitted local representation.

| Entity | Essential fields | Relationships and constraints |
|---|---|---|
| Workspace | id, name, status | Root administrative boundary |
| User | id, display_name, login identity, status | Membership is separate from identity |
| Membership | workspace_id, user_id, role, status | Unique workspace/user pair; active role required |
| BrandAccess | brand_id, user_id, permission set | Scoped overrides; no implicit access by URL |
| Brand | id, public_id, name, slug, default_locale, locale list, live_release_id | Unique public_id; unique slug within workspace |
| BrandDraftSettings | brand_id, version, theme, destination draft, default_footer_id | Optimistic version; draft does not modify live release |
| DomainPlacement | id, brand_id, placement_key, exact_origin, target, status, adapter_key, options | Unique brand/placement_key; many placements may share one origin |
| OriginVerification | brand_id, normalized exact_origin, verification status/evidence | Unique brand/origin pair; reused by placements without merging their targets |
| Page | id, public_id, brand_id, title, slug, state, current_draft_id | Stable public_id; slug unique among active brand pages |
| PageDraft | id, page_id, version, document, schema_version, saved_by | One current draft pointer; previous draft recovery history retained |
| PageRevision | id, page_id, source_draft_version, resolved_document, dependency_digest, renderer_version | Immutable after creation; refers to exact resolved dependencies |
| ReusableModule | id, public_id, brand_id, name, state, current_draft_id | May be embedded directly or referenced by a page |
| ModuleDraft/Revision | owner_id, version, document, schema_version, dependency references | Revision immutable; type and renderer versions explicit |
| Footer | id, brand_id, name, state, current_draft_id | Chosen by brand default or explicit page setting |
| FooterDraft/Revision | footer_id, version, document, schema_version | Same validation/publication principles as other shared content |
| ThemeRevision | id, brand_id, tokens, typography, schema_version | Immutable token set selected by a release |
| DestinationRevision | id, brand_id, action registry and allowed routes | Exact destinations frozen at publication |
| MediaAsset | id, brand_id, original_key, usage, detected_type, optional dimensions, status, archived_at, owner | Quarantine storage before ready; retirement is separate from processing status |
| MediaVariant | id, asset_id, kind, immutable_object_key, optional dimensions/crop, byte_size | Unique variant recipe/version; caption variants have no image dimensions; never overwrite published bytes |
| DependencyReference | consumer_revision_id, dependency_kind, dependency_revision_id | Supports impact analysis and prevents premature deletion |
| Release | id, brand_id, base_release_id, manifest_key, status, actor, activated_at | Immutable manifest; only ready releases may become live |
| PublicationJob | id, brand_id, requested snapshots, base_release_id, state, attempts, errors | Job idempotency and captured dependency plan |
| Schedule | id, brand_id, target, target_version, run_at, timezone, state, idempotency_key | A schedule targets a captured revision/draft version explicitly |
| PreviewGrant | id, brand_id, snapshot_id, expiry, revoked_at, permissions | Read-only, bounded scope, no-store response |
| Connector | id, brand_id, adapter, endpoint policy, secret reference, freshness policy | Secrets kept separately; no credentials in public payload |
| Dataset/DatasetDraft | id, brand_id, kind, name, version, records, approved_snapshot_id | Leaderboard, results or agent records; scoped typed drafts and stable record IDs |
| DataSnapshot | id, source_kind, source_id, normalized data, observed_at, expires_at, approval state | Source is a manual dataset or connector; published module pins an approved snapshot or defined live-data route |
| FormDefinition/Draft/Revision | id, public_id, brand_id, version, fields, privacy action, retention policy | Immutable approved revisions; submission validates the exact permitted revision |
| Template/Draft/Version | id, brand_id, kind, name, version, document, archived_at | Immutable template versions copy into new drafts; no public release pointer |
| FormSubmission | id, brand_id, form_revision_id, allowed fields, received_at, retention_until | No passwords/payment secrets; access logged |
| AuditEvent | id, actor, scope, action, object, before/after references, result | Append-only logical history with sensitive values redacted |
| OutboxEvent | id, transaction_id, event_type, payload, claimed_at, completed_at | Written with authoritative transaction; retried idempotently |

ARCH-006. Database constraints MUST defend the same invariants as application validation. Examples include a footer selected from the same brand, a live release belonging to the referenced brand, a media variant belonging to an allowed asset, and a publication job referencing an existing immutable snapshot. Application-only checks are insufficient for concurrent writes.

IDs and soft-archive timestamps are not enough to enforce active-name uniqueness. Implement explicit partial unique constraints or an equivalent transactional rule for slugs and destination keys. Do not cascade-delete assets, revisions or audit history when a page is archived. Personal-data deletion is a distinct retention workflow.

## Structured page document

ARCH-007. A page draft uses a versioned envelope: schema_version, default_locale, locales, settings, footer and nodes. Settings contain page title/metadata, theme overrides, background, width and permitted delivery options. Unknown fields are rejected unless an explicitly versioned extension schema permits them.

A module node has id, kind=module, type_key, schema_version, renderer_version, variant, content, style, responsive, visibility, actions, and optional accessibility and data_source objects. The catalogue defines content fields and valid variants for each M01-M28 type. Field-level validation MUST run on the server even when the editor already validated the same field.

Only M17 tabs may additionally own a children array. Its content.tabs[].child_ids refers to immediate owned children; every child belongs to exactly one tab. Those nodes must not also appear as page roots or under another parent. Structural containers own their children normally. The document's nodes array contains only ordered root nodes, preventing a tab's content from rendering twice.

A structural node has id, kind equal to section, row, columns, group, spacer or divider, its permitted layout properties, and children where relevant. A shared-module node has id, kind=shared_module, shared_module_id and mode equal to follow or pinned. Pinned mode requires revision_id. Follow mode resolves to the applicable shared published revision during release preparation; it never means reading a mutable draft at visitor request time.

ARCH-008. Enforce at most 100 expanded content modules per page and a maximum nesting depth of three. Count linked shared modules after expansion, detect reference cycles and reject duplicate node IDs. M17 tabs MUST NOT contain nested M17, M27 or M28 modules. Structural limits must be checked before expensive rendering or asset processing. Importing a document does not bypass these rules.

Footer settings are exactly brand_default, selected or none. Selected requires footer_id in the same brand. None forbids an implicit footer. A directly embedded module has no automatic page footer. Publication resolves brand_default to a concrete footer revision and records it in the dependency list.

## Draft editing and concurrency

ARCH-009. Draft reads return an ETag based on the resource's monotonically increasing version. Every draft mutation requires If-Match. Missing preconditions return 428; a changed version returns 412 with the current version and a safe conflict summary. The server MUST NOT silently apply an older whole-document write over a newer edit.

The editor defaults to autosave after two seconds of idle editing and may keep a local recovery copy, but a successful server acknowledgement is the only saved-state authority. On conflict, offer reload, review differences or save a copy. Automatic merging is allowed only for independently identifiable fields and must preserve a reviewable audit trail. Reordering modules uses stable node IDs; it must not infer identity from array positions.

ARCH-010. Validation failure leaves the previous valid server draft intact. The response includes a stable error code, JSON pointer or field path, readable message and correlation ID. Drafts may contain incomplete optional work, but structurally unsafe or invalid content is rejected. Publish validation is stricter: all required translated content, actions, media and connector configuration must be ready.

## Publication algorithm

ARCH-011. Publication is an asynchronous, idempotent workflow. The publisher submits the target, expected draft version, base live release and an idempotency key. The service authorizes the action, creates immutable input snapshots, records the requested dependency scope and returns a job ID. Later edits create a newer draft and cannot mutate the captured publication input.

The workflow MUST perform these steps:

1. Validate the requested snapshots and compute the dependency graph, including shared modules, default/selected footer, theme, destinations, media variants, locale fallbacks and renderer versions.
2. For a shared change, identify every live consumer that follows the changed shared dependency. Exclude consumers explicitly pinned to historical dependencies, and display those exclusions in the impact report.
3. Freeze the chosen inputs. Build every affected page and directly embeddable module into new immutable artifacts. Any required asset or build failure prevents activation of the entire requested release.
4. Verify that generated artifacts reference ready media and compatible renderers, and write a candidate immutable release manifest.
5. Acquire the brand publication lock and read the latest live-release pointer. Recheck permission, job cancellation, expected input versions and the dependency graph.
6. If the live pointer changed, compare the candidate's touched objects and resolved dependencies with intervening releases. Merge only disjoint changes into a new manifest based on the latest release. If relevant dependencies changed, mark conflict or rebuild against the newer base through a bounded retry. Never overwrite a concurrent publication silently.
7. In one database transaction, mark the prepared release ready, switch brand.live_release_id, record activation/audit data and insert an outbox notification.
8. After commit, invalidate the short-lived live-pointer cache, notify dependent delivery services, and mark the job successful. Retry notification failures without repeating the pointer switch.

ARCH-012. A footer publication that began before a new page was attached to that footer MUST recompute impact before activation. It may not quietly exclude the new live consumer. A bounded replan/rebuild is acceptable; a conflict requiring a fresh impact review is acceptable. Partial activation of an incomplete candidate is not.

ARCH-013. Distinguish captured draft edits from changing live dependencies. A later draft edit does not mutate the already requested publication snapshot. The UI must say which saved version is being published. A change to a dependency that the candidate intended to follow, or a concurrent live edit to an affected consumer, requires the conflict/rebase rules above.

Theme, locale defaults, brand default footer and named destinations also have a shared publication boundary. Editing their drafts does not change visitor pages. Brand-settings publication captures both the settings draft version and destination-registry version, reviews affected following consumers, and uses the same atomic release algorithm. Ordinary page publication resolves the currently published brand settings unless an explicit combined publication plan includes their new snapshots.

## Release manifests and delivery

ARCH-014. A release manifest maps stable public page/module IDs to immutable revision and artifact locations, and includes dependency and renderer version references. The live pointer is the only mutable public selection mechanism. Old releases remain addressable internally for audit and rollback; access to administrative metadata stays private.

The proposed initial caching policy is a maximum 60-second public cache for the current-release lookup and long-lived immutable caching for versioned artifacts. This is a configured target to verify, not a measured update guarantee. Publication may therefore propagate gradually between caches; every individual manifest remains internally consistent. Already open pages need an explicit refresh policy and must not lose an open guide, entered form data or scroll position through a surprise full replacement.

Published artifacts MUST contain no management-session data, connector secrets, private preview grants, draft-only fields or administrative permissions. Public media URLs refer to immutable published variants. Keep public delivery and admin authentication on separated paths/origins with appropriate headers.

## Rollback and archive semantics

ARCH-015. Rollback creates a new release referencing prior immutable snapshots. Brand-wide rollback chooses a previous complete release. Single-page rollback restores that page's historical theme/footer/module/media combination and marks its shared dependencies pinned. The editor must display those pins and provide an explicit rejoin-current-defaults action that creates a new draft/publication.

A content rollback does not automatically roll back application code or database migrations. A renderer must remain capable of reading supported published schema versions, or the deployment must retain the compatible renderer artifact. Old artifacts cannot depend on code that disappears immediately after a deployment.

ARCH-016. Archive removes a page/module from the current release according to its configured fallback: a branded unavailable view or an approved replacement. It must not cascade-delete shared content. Previously public copies and caches cannot be assumed erased by archive; incident removal requires a separate invalidation/takedown operation. Retention guards preserve assets used by live and retained historical revisions.

## Asynchronous state and failure recovery

Publication states are queued, validating, building, ready, activating, succeeded, failed, conflict and cancelled. Terminal jobs cannot be resumed by mutating their prior input; retry creates a linked attempt with the same captured intent and a new execution record where necessary. Cancellation before activation prevents pointer switching. A request racing with completed activation returns the observed completed state.

ARCH-017. Jobs and scheduled operations MUST be safe to retry. The database/outbox transaction is authoritative; a successful queue send is not. Use deterministic job keys, uniqueness constraints, short leases, bounded backoff and a dead-letter/review path. Workers recovering after failure must inspect durable job state before processing.

A schedule pins the exact target snapshot and expected live target version. If a newer target has become live, mark the schedule conflicted rather than overwriting it. The proposed late-execution grace is 15 minutes: a due job within that window may execute after revalidation; a later job is marked missed and requires a new explicit publication decision. Preserve the user's timezone and show both intended and actual execution time. Timezone conversion and daylight-saving ambiguity must be resolved before saving a schedule, even though the default Addis Ababa timezone has no such seasonal change.

A scheduled page campaign whose page-level visibility end has already passed MUST NOT activate, even inside the lateness grace. An evergreen page or shared-footer republication may legitimately contain expired modules or individual slides/items; their frozen visibility rules render them hidden or ended. Such items alone do not invalidate the entire publication. Validation distinguishes a fully expired campaign target from locally expired content and reports the intended effect.

For media processing, use uploading, validating, processing, ready, rejected and failed states. Uploaded is an event; quarantine is a storage zone. Retirement is recorded separately through archived_at and does not rewrite processing history or delete referenced bytes. Only ready variants may enter a public release. Caption assets use the dedicated checked text/vtt workflow and have no image width/height requirement. For connectors, distinguish healthy, stale, failing and disabled. Data-dependent modules have explicit stale/error behavior and an observed-at timestamp when relevant.

## Architecture acceptance examples

ARCH-018. Required tests include cross-brand object access rejection; two editors saving the same ETag; a footer build failing after three of eight dependent pages; two disjoint publications merging; a concurrent changed footer input causing conflict; an outbox retry after successful pointer activation; a scheduler retry; and a page rollback retaining its historical image and footer despite later defaults.

All implementation and integration tests begin NOT RUN. Acceptance evidence must identify the commit, environment, fixture, command and observed result. Passing schema validation alone does not prove the concurrency or delivery behavior described here.

## Technical references

Laravel file storage documentation: https://laravel.com/php/docs/filesystem . PostgreSQL constraints: https://www.postgresql.org/docs/current/ddl-constraints.html . HTTP conditional requests and status semantics: https://www.rfc-editor.org/rfc/rfc9110.html . These references support platform mechanisms; the release algorithm and acceptance requirements above are product design decisions.
