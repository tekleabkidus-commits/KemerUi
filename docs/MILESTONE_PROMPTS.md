# Codex milestone prompts: B00-B11

Use these prompts with CODEX_START_HERE.md and the implementation plan. They are focused task boundaries within one product specification. A prompt does not override current user instructions, applicable repository instructions, the decision baseline, or shared contracts. Check the actual repository before assuming any prior milestone is complete.

## Common instruction for every milestone

~~~text
Read the current implementation status, relevant package specifications and contracts, applicable AGENTS.md instructions, and the requirement/test register before editing. Preserve unrelated work and previously authorized actions. Implement persistent, reviewable behavior; verify meaningful success and failure paths for the change. Reuse the shared schema, media, destination, authorization, localization and publication systems. Update IMPLEMENTATION_STATUS.md and the requirement/test evidence with exact commands, results and implementation version. Keep unrun tests NOT RUN and external blockers explicit. Continue independent authorized work instead of stopping for a routine reversible decision. Do not deploy or perform consequential external changes without existing authorization. Retain all M01-M28 in the full-scope tracker.
~~~

Each prompt includes its main dependencies and expected evidence. Test identifiers come from validation/ACCEPTANCE_TESTS.csv; requirement identifiers come from validation/Modular_CMS_Requirements.csv. Add new meaningful cases when required while preserving existing IDs and scope. Exit evidence must refer to actual runs rather than a prose claim that testing should occur.

## B00 — Foundation

~~~text
Execute B00 Foundation. Inspect the authorized repository, branch, user changes, applicable instructions, and existing application. Establish or preserve the compatible Laravel/React-TypeScript/PostgreSQL/object-storage/queue architecture. Verify supported versions using official documentation and lock dependencies; record compatibility decisions. Set up a reproducible local environment, environment-variable examples without values, service connections, meaningful CI gates, a controlled owner bootstrap path, and the requirement/test/status registers.

Document how to run and stop the local API, editor, renderer, worker and scheduler components that exist at this stage. Use a real PostgreSQL connection for integration evidence. Keep demo data synthetic and isolate environment state. Do not bootstrap a shared production password or assume hosting has been provisioned. Plan the schema, public renderer and publication ownership boundaries before parallel module work.

Exit with evidence that the application boots, locked dependencies install, the database connection/migrations work, the owner bootstrap is controlled, and CI runs the actual selected checks. Record services or hosting unavailable in the environment as blockers. Do not label a scaffold as the completed CMS. Update B00 and the earliest next step.
~~~

Primary reading: baseline; architecture/data model; security/operations; implementation plan. Foundation does not require a live external provider account.

## B01 — Access and brands

~~~text
Execute B01 after the foundation is usable. Implement authenticated staff access, invitation/recovery/session states according to the security specification, workspace and brand scoping, the five default roles, brand settings, destination records and audit events. The roles are Owner, Brand administrator, Editor, Publisher and Viewer. Publishing is a separate capability from editing; do not add an undocumented default Media manager role.

Enforce object authorization in server reads, mutations, exports and previews. An ID never confers permission. Prevent last-owner removal and self-escalation. Brand administrators remain inside their delegated scope. Implement new-brand setup and authorized cloning as independent drafts, excluding credentials, staff assignments, live publications, schedules, domains and form submissions. Require review of source-specific URLs; distinguish deposit, withdrawal, login, support and legal destinations.

Verify UI and direct-API permission behavior with all five roles and a denied/nonmember fixture across two workspaces and at least two brands. Test membership revocation, invalid access and destination validation. Audit records must show useful actor/scope/result information without secrets. Link evidence to ROLE and relevant PROD/UX requirements plus T-AUTH cases. Update the status and continue the next unblocked dependency.
~~~

Primary reading: product; back office; security/operations; API. Keep account authentication for CMS staff distinct from betting-customer authentication.

## B02 — Media and themes

~~~text
Execute B02 using the scoped brand and persistence foundation. Implement upload validation, processing jobs, versioned media variants, searchable library, usage information, crop/focal point, responsive alternatives, and archive/deletion reference checks. Apply the documented raster/SVG/video limits and MIME/decode validation. Sanitize or rasterize supported SVGs; never expose unvalidated originals as public variants. Track upload, processing, ready and failed states with safe retry.

Implement brand/page/module token inheritance, explicit overrides and reset-to-inherited behavior, theme preview, fonts that support English and Amharic, and schema-valid style controls. A local image replacement changes the selected draft use; a linked replacement has an explicit impact scope. Existing published URLs and variant bytes remain immutable. Theme changes must not silently invalidate retained publication rendering.

Verify accepted and rejected uploads, processing failure, cross-brand access, variants, crop changes, deletion of referenced media, and visual text expansion in both languages. Record T-MEDIA and relevant T-LOC evidence. Show persisted theme/media edits after reload. Keep publication-side propagation dependent on B07 rather than claiming draft editing alone releases content.
~~~

Primary reading: design system; media/localization; architecture; security. Initial limits are 10 MiB/40 MP raster, 256 KiB sanitized SVG, and 100 MiB/300 seconds video unless an explicitly recorded decision changes them.

## B03 — Editor foundation

~~~text
Execute B03 on the shared contracts. Implement persistent page management and a registry-driven visual editor with outline, canvas and contextual inspector. Add structural rows/columns/groups/spacers/dividers without counting them as functional module families. Enforce stable instance IDs, a maximum of 100 content modules after expansion, nesting depth three, acyclic references and schema validation.

Provide two-second idle autosave with pending/saving/saved/failed states, optimistic-concurrency conflict recovery, undo/redo for local edits, keyboard and button reordering, drag reordering, accessible focus/status behavior, draft recovery according to policy, and protected preview. Support all required container widths, English/Amharic content and explicit fallback. Show inherited styles and reset controls. An editor overlay must use the actual public renderer contract, not a divergent mockup.

Prove the save/reload round trip against persistent storage; two concurrent editors must not overwrite one another. Verify reorder by keyboard, stale saves, interrupted autosave, invalid module data, unsupported nesting and private preview. Link T-DRAFT, T-A11Y, T-LOC and relevant UX requirements. A working editor shell is incomplete until real registry types and publication are connected in their milestones.
~~~

Primary reading: back-office workflows; design; module envelope/contracts; architecture; API.

## B04 — Core modules A: M01-M10

~~~text
Execute B04 using the established registry, editor, media library, destinations, themes and locale contract. Implement M01 hero, M02 banner_slider, M03 icon_navigation, M04 promotion_collection, M05 tournament_showcase, M06 game_showcase, M07 payment_actions, M08 step_guide, M09 faq, and M10 rich_text with the variants and controls specified in the catalogue.

Each type needs content, appearance, responsive, media, actions, validation and accessibility controls only where relevant. Persist real edited values; do not create inert inspector fields. Carousels need keyboard/touch controls and reduced-motion behavior; guides/FAQ need correct expandable semantics; rich text needs the approved structured document schema. Destination actions must be distinct and validated. Provider or financial behavior remains outside the module unless a supported adapter actually exists.

Create valid minimum, representative full and invalid fixtures for every type. Verify editor/render round trips, responsive container behavior, localized text, supported media, empty/error presentation and action behavior. Complete T-M01 through T-M10 evidence and relevant common tests. Keep all other module rows visible as pending; adding variants or colors does not increase the module-family count.
~~~

Primary reading: module catalogue; design system; media; reference analysis. Use the saved homepage as a migration reference and review all old destinations.

## B05 — Core modules B: M11-M20

~~~text
Execute B05. Implement M11 image_gallery, M12 video, M13 announcement, M14 countdown, M15 support_panel, M16 social_strip, M17 tabs, M18 comparison_table, M19 app_download, and M20 legal through the same shared registry and editor controls. Preserve exact type IDs and keys.

Implement caption and media alternatives, motion controls, factual campaign timing, accessible tabs/collections/tables, touch and keyboard behavior, translations, validated links, and readable long text according to each module contract. A countdown presents time; it cannot determine backend promotion eligibility. Legal labels need real managed or verified external destinations. Nested tab content must participate in shared cycle, depth and module-count validation.

Verify T-M11 through T-M20 with minimum/full/invalid fixtures and the common responsive/accessibility cases. Measure natural text height and the selected media crop at the required container widths. Record whether each control affects persisted and published rendering. Core module availability is a named milestone only; M21-M28 remain required and pending until their own evidence exists.
~~~

Primary reading: catalogue; design; media/localization; publishing contract for countdown and visibility interactions.

## B06 — Shared content and footers

~~~text
Execute B06. Implement the dedicated standard-footer editor and history, reusable modules, template creation/application, consumer usage lists, deliberate independent copy versus linked reference, and visible follow/pinned state. Footer fields follow PageDocument.footer {mode: brand_default|selected|none, footer_id?}; selected requires a same-brand usable footer ID. A missing usable brand default blocks publication until configured or another mode is selected.

A full page gets exactly one CMS footer when enabled and zero for none. Module-only embeds get no automatic footer. Do not hide a native host footer or allow duplicate standard-footer insertion. Changing the default footer binding must have a different impact calculation from publishing the selected footer's content. Independent template copies must not become silent subscriptions.

Implement dependency expansion, exact consumer membership, cycle checks, depth/module limits, locale-aware dependencies and the publication impact model B07 will commit. Preserve related drafts without publishing them accidentally. Verify all footer modes, explicit selection of the old default, followed versus pinned consumers, copies, used-on lists and reference deletion rules. Link FOOT, T-FOOT and T-SHARE evidence. Do not mark atomic public propagation complete until B07's failure/concurrency tests pass.
~~~

Primary reading: shared content/publishing; back-office workflows; architecture/data model; contracts.

## B07 — Immutable publication and recovery

~~~text
Execute B07 with persisted content and dependency resolution. Implement immutable publication snapshots and artifacts, immutable brand manifests, and the transactional live-release pointer. Freeze content, schema/renderer, theme, destinations, footer, module, media and locale dependencies. Build all affected consumers before commitment; use their published content rather than unrelated unpublished page drafts.

Authorize and validate every operation, enforce idempotency and exact input preconditions, lock the commit boundary, preserve unrelated eligible changes through a proven safe merge, and conflict if affected inputs or consumer membership changed. Audit, pointer and outbox writes share the transaction. Distinguish failure before commitment from retryable cache delivery after commitment. Recover operation status after timeout or worker restart.

Add private expiring/revocable previews, scheduled immutable candidates, UTC/IANA handling, the 15-minute lateness grace, explicit expiry, withdrawal and rollback. Never publish an already expired campaign. A single-page rollback creates a new release with historical dependencies pinned; explicit previewed rejoining restores following. A brand rollback creates a new release from the complete prior manifest.

Run T-PUB, T-PRV, T-FOOT and worker-failure cases, including shared-build failure, concurrent unrelated and affected changes, duplicate requests, stale schedules, rollback and post-commit disconnect. Show the old live release survives failed builds. These tests are central acceptance gates, not optional polish.
~~~

Primary reading: specs/03; architecture; API; security; QA. Do not substitute independently updated page pointers for the specified atomic brand release boundary.

## B08 — Public delivery and embedding

~~~text
Execute B08 against real published artifacts. Implement stable page/module public IDs, standalone and embed URLs, generated script-loader and plain-iframe snippets, allowed host settings and diagnostics. The loader creates an isolated automatically sized iframe and supports multiple instances, delayed mounts, removal, cleanup and automatic SPA remounting when a placement returns.

Follow the exact embed message contract. Validate origin, source window, instance and protocol; bound size updates and clean listeners/timers. Preserve focus and instance-specific IDs. Respect CSP and frame policy. Implement supported host navigation/action adapters only when the external contract is available; otherwise use the documented allowed fallback and state the integration blocker. Do not scrape host tokens or replace the provider application root.

Run T-EMB cases on a controlled fixture host, then the actual intended host where access is authorized. Test narrow containers in wide windows, height changes from fonts/media/tabs, two placements, SPA navigation, disallowed messages/origins, restrictive host policy and loader failure. Record actual host/device/version evidence. Fixture-host success does not prove DG Builder compatibility; keep that external gate open until tested.
~~~

Primary reading: API/embed contract; design; security; QA; reference limitations. The existing extracted reference runtime is not accepted as the production loader.

## B09 — Advanced data: M21-M26

~~~text
Execute B09 and retain each advanced family as an individual tracked deliverable: M21 leaderboard, M22 results_feed, M23 statistics, M24 agent_directory, M25 location_directory, and M26 form. Use their catalogue contracts, permitted manual-data modes, approved connectors, scoped record administration and meaningful public loading/empty/stale/error states.

Implement connector validation, safe server-side endpoint policy, freshness, bounded payload handling and source attribution where specified. Do not invent provider results or present demo values as live data. Implement the form's server validation, rate limits, duplicate handling, delivery status, accessible errors and privacy/retention controls. Form inbox access requires forms.read_submissions separately from ordinary page editing; exports and deletion need their own authorized actions.

Complete T-M21 through T-M26, T-DATA and T-FORM evidence. Verify malformed/oversized payloads, provider downtime, stale data, cross-brand records, missing permissions and retention behavior. If an external API contract is missing, finish independent module/manual-mode work and mark that connector BLOCKED with its owner and required input. A blocked connector or demo fixture is not a working live integration and must remain visible in completion reporting.
~~~

Primary reading: advanced catalogue entries; API; media/localization; security/privacy; QA; external confirmation register.

## B10 — Advanced presentation: M27-M28

~~~text
Execute B10 for M27 popup and M28 sticky_actions. Implement the specified variants, targeting/visibility settings, frequency behavior, responsive controls and accessibility within the iframe boundary. Popup/drawer behavior needs clear trigger and dismissal semantics, focus management, Escape handling and focus restoration. Sticky actions must not cover essential content or create inaccessible controls on small screens.

Separate iframe-local behavior from host-wide overlays and viewport-fixed actions. A host-wide feature requires a supported verified adapter, explicit message contract and host acceptance. Where no adapter exists, implement the documented local or normal-link fallback and show the limitation in the editor. Do not describe local iframe behavior as a whole-host overlay.

Complete T-M27 and T-M28 with keyboard, screen-reader, focus/scroll, reduced-motion, narrow-container, multiple-instance and host-boundary evidence. Check timing/visibility against the shared publication rules. Keep the two advanced rows distinct from core banners and action buttons; their different behavior is the reason they are separate functional families.
~~~

Primary reading: M27/M28 catalogue entries; design; API/embed; accessibility and privacy requirements.

## B11 — Operations, acceptance and handoff

~~~text
Execute B11 only against the exact release candidate and honest status registers. Complete the deployment package, isolated environment inventory, monitoring, queue/scheduler checks, backup and restore procedures, incident runbooks, migration compatibility, and maintenance ownership. Record secret names and owners, never values. RPO 15 minutes and RTO 4 hours remain proposed targets until a measured isolated restore demonstrates them.

Run the complete applicable acceptance suite, accessibility review, responsive/host/device checks, publication concurrency/failure cases, and a restore exercise. Record commit, lockfiles, migration/configuration version, renderer version, environment, commands and artifacts. Keep failed, skipped, blocked and not-run cases separate. Review all 28 module rows, every requirement, actual integrations and external gates before calling the full product complete.

Prepare a concrete production change set, resource inventory and rollback plan. If production deployment has already been authorized, carry out the authorized sequence; otherwise request only the missing final authorization after the deployable result is reviewable. Do not treat permission to develop as permission to create paid resources or change production.

Deliver the actual access/setup instructions, how to create/publish/embed a page, how to edit and attach the footer, how to update media, how to recover a bad release, operating ownership, measured evidence, known issues and remaining blockers. If only a core release is accepted, name it as a core release and retain the advanced scope. Update IMPLEMENTATION_STATUS.md with the precise state reached.
~~~

Primary reading: QA; security/operations; deployment/runbooks; implementation plan; decision register. Documentation checks and old source-extraction checks are not application acceptance.

## When a milestone is blocked

Record the blocked requirement, exact missing fact or capability, responsible owner, attempted verification, and the work that can continue independently. Do not replace a required live capability with invented data, a disabled button labeled complete, or a different module family. A deliberate scope change requires the user's direction or an authorized recorded product decision, followed by synchronized contracts, documentation and acceptance registers.

## Resume a particular milestone

~~~text
Continue B[NN] from the current repository state. Read IMPLEMENTATION_STATUS.md and verify its evidence, then use the corresponding prompt in codex/MILESTONE_PROMPTS.md. Complete its earliest remaining dependency and continue authorized independent work. Preserve all existing requirement IDs and the full 28-module scope. Do not restart completed foundations or repeat requests for authorization already present.
~~~
