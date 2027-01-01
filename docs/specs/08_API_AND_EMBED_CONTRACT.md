# API and embed contract

Version 1.0. The accompanying OpenAPI 3.1 file is an implementation contract, not evidence that a server is running. Administrative routes use /api/v1 and are scoped to a brand. Stable public delivery routes use public identifiers rather than editable slugs.

## Transport, authentication and errors

API-001. Production traffic MUST use HTTPS. The back office uses a server-managed authenticated session with secure cookie settings and CSRF protection on state-changing requests. Session creation, MFA and account recovery should use established framework facilities. Machine access is not required for the first release; if later added, it needs separately scoped credentials, expiration and revocation. Browser embed loaders never receive administrative credentials.

API-002. Administrative responses use JSON, a request/correlation ID and explicit cache controls. Lists use cursor pagination, stable ordering and a maximum limit of 100. Default limit is 25. Filter parameters are allowlisted; arbitrary database expressions or unbounded export queries are rejected.

API-003. Every modification to an existing versioned draft or setting requires If-Match. Create, publication, upload-finalization and other operation requests marked in OpenAPI require an Idempotency-Key. Repeating a successful key with identical scope and body returns the same logical result. Reusing it with different input returns 409. Keys are scoped to actor, brand and operation and retained at least 24 hours as an initial default.

| Status | Meaning | Client action |
|---|---|---|
| 200/201 | Read or mutation completed | Use returned version and ETag |
| 202 | Durable asynchronous job accepted | Poll the returned status route |
| 204 | Reversible action completed with no body | Refresh applicable list state |
| 400 | Malformed JSON or unsupported request shape | Correct request |
| 401 | Session absent or expired | Reauthenticate; retain unsaved local work |
| 403/404 | Forbidden or out-of-scope object | Do not reveal private object details |
| 409 | State/dependency/idempotency conflict | Show specific resolution |
| 412/428 | Changed or missing edit precondition | Fetch current version; review conflict |
| 413/415/422 | Oversized, unsupported or invalid content | Show field-level errors |
| 429 | Rate limit exceeded | Respect Retry-After |
| 503 | Required service temporarily unavailable | Retain draft; retry only safe operations |

Errors follow a common envelope: code, message, request_id, errors array and optional current_version/current_etag. Each errors entry has path, code and message. Do not return stack traces, storage credentials, raw connector responses or cross-brand names.

## Administrative resource routes

The route table and OpenAPI define the core surface. IDs below are scoped identifiers. A list or detail endpoint must never return an object merely because its ID exists globally.

| Area | Route and methods | Contract |
|---|---|---|
| Brands | GET/POST /brands; GET/PATCH /brands/{brandId} | List accessible brands; create/edit drafts/settings |
| Brand settings | GET/PUT /brands/{brandId}/settings/draft | Versioned theme, locale and default-footer draft |
| Brand settings publication | GET /brands/{brandId}/settings/impact; POST /settings/publications under brand | Review and publish settings plus selected destination-registry version |
| Destinations | GET/PUT /brands/{brandId}/destinations | Versioned registry of named brand actions |
| Pages | GET/POST /brands/{brandId}/pages | Search/create page metadata and initial draft |
| Page | GET/PATCH /brands/{brandId}/pages/{pageId} | Details, title/slug/state edits with precondition |
| Page draft | GET/PUT /brands/{brandId}/pages/{pageId}/draft | Full structured document, ETag, validation |
| Preview | POST /brands/{brandId}/pages/{pageId}/previews | Create bounded read-only preview grant |
| Publish | POST /brands/{brandId}/pages/{pageId}/publications | Capture exact draft version and return job |
| History | GET /brands/{brandId}/pages/{pageId}/revisions | Published history and dependency versions |
| Rollback | POST /brands/{brandId}/pages/{pageId}/rollbacks | Create a new release restoring selected revision |
| Archive | POST /brands/{brandId}/pages/{pageId}/archive | Publish configured unavailable/replacement behavior |
| Modules | GET/POST /brands/{brandId}/modules | Reusable module catalogue for this brand |
| Module draft | GET/PUT /brands/{brandId}/modules/{moduleId}/draft | Edit structured reusable content |
| Module publish | POST /brands/{brandId}/modules/{moduleId}/publications | Publish direct embed and following consumers |
| Footers | GET/POST /brands/{brandId}/footers | Manage separate standard-footer definitions |
| Footer draft | GET/PUT /brands/{brandId}/footers/{footerId}/draft | Edit without changing live pages |
| Footer impact | GET /brands/{brandId}/footers/{footerId}/impact | Show follow/pinned consumers and version token |
| Footer publish | POST /brands/{brandId}/footers/{footerId}/publications | Revalidate impact and publish all affected artifacts |
| Media upload | POST /brands/{brandId}/media/uploads | Create constrained upload session |
| Media finalize | POST /brands/{brandId}/media/uploads/{uploadId}/complete | Verify stored bytes and enqueue inspection |
| Media | GET /brands/{brandId}/media; GET/PATCH /media/{mediaId} under brand | Status, metadata and approved crop requests |
| Media usage | GET /brands/{brandId}/media/{mediaId}/usage | Live, draft and retained-revision references |
| Media archive | POST /brands/{brandId}/media/{mediaId}/archive | Refuse destructive removal while referenced |
| Schedules | GET/POST /brands/{brandId}/schedules; POST /schedules/{scheduleId}/cancel | Captured target/version, UTC instant and timezone |
| Jobs | GET /brands/{brandId}/jobs/{jobId} | State, progress, actionable errors, release result |
| Releases | GET /brands/{brandId}/releases; POST /releases/rollbacks | Brand history and full-release rollback |
| Placements | GET/POST /brands/{brandId}/placements | Exact allowed host origin, page/module and adapter |
| Placement detail | GET/PATCH /brands/{brandId}/placements/{placementId} | Read/edit one placement with ETag |
| Emergency disable | POST /brands/{brandId}/placements/{placementId}/disable; POST /pages/{pageId}/disable under brand | Immediate tombstone with bounded delivery propagation |
| Shared history/impact | GET /brands/{brandId}/modules/{moduleId}/impact and /revisions; GET /footers/{footerId}/revisions under brand | Dependency review and retained shared snapshots |
| Job cancellation | POST /brands/{brandId}/jobs/{jobId}/cancel | Cancel before activation; return completed state if already active |
| Preview revocation | DELETE /brands/{brandId}/previews/{grantId} | Invalidate private grant |
| Session | GET/DELETE /session | Current permissions or logout; identity flow uses established framework |
| Staff | GET /brands/{brandId}/members; GET/PATCH /members/{userId}; POST /invitations under brand | Scoped assignments and invitations; last-owner safeguards |
| Connectors | GET/POST /brands/{brandId}/connectors; GET/PATCH /connectors/{connectorId}; POST /refresh under connector | Approved adapter configuration and queued refresh |
| Forms | GET /brands/{brandId}/submissions; GET /submissions/{submissionId} under brand | Restricted submission review |
| Audit | GET /brands/{brandId}/audit-events | Authorized cursor-paginated audit history |

API-004. Publication responses identify requested_version, base_release_id, job_id and status_url. Footer/module requests also include an impact token identifying the reviewed dependency set. An impact token is a concurrency aid, not authorization. The server rechecks current dependencies and permissions before activation.

API-005. Upload creation returns a narrowly scoped temporary upload destination with size/type expectations. Finalization verifies actual object size and detected format; it does not trust browser metadata. Media details remain processing until workers produce ready variants. Unsanitized original bytes are not served as executable public content.

## Dataset, form and template authoring

API-008. Manual datasets for M21, M22 and M24 MUST have a scoped creation and editing workflow. A dataset has a stable ID, immutable kind (leaderboard, results or agents), draft version/ETag and approved snapshot history. Records have stable IDs and the registered typed fields. Proposed initial maximum is 1,000 draft records, subject to measured scaling review. Saving does not approve public display. A publisher reviews the safe public projection and affected modules, then dataset publication freezes the selected draft into a snapshot and rebuilds following consumers through the atomic brand-release algorithm. Published module dependencies pin that snapshot. Historical rollback preserves it. Connector snapshots use separately approved source adapters and cannot be replaced with unreviewed manual rows or fictional live values.

Leaderboard records contain approved public aliases and scores; result records contain approved aliases/masked identifiers, event labels and optional reviewed amounts; agent records contain approved display/contact references and availability observations. Raw account credentials, account balances, identity documents and undisclosed personal identifiers are outside these record contracts. The server enforces field projection, scope, freshness, record-ID uniqueness and publication permission.

API-009. M26 refers to a separately managed form definition. Definitions have draft ETags, stable field keys and approved immutable revisions. Text, email, textarea, select and checkbox fields are the allowed baseline. Select options have stable keys plus localized labels; submission values use keys. A module's fields are presentation overrides bound to the approved definition: keys, types, requiredness and option cardinality/order must match. Its localized options array overrides labels in canonical order and cannot independently reorder option identities. Structural changes belong to form-definition editing and reviewed publication.

Form-definition publication validates following modules and atomically freezes the definition revision with their release. The renderer submits the public form ID and exact permitted revision; the server validates that revision, current acceptance policy, field allowlist, limits and consent requirements. A retired/disabled form cannot accept submissions merely because an old page still exists. Submission access remains a separate operational permission. Definitions specify reviewed privacy action and retention days; neither the module nor a submission can choose an arbitrary delivery webhook or recipient.

API-010. Templates are reusable authoring starting points. They have scoped drafts and immutable selectable versions, with page/module kind and a safe structured document. Creating a template version is an administrative snapshot operation, not a public content publication. Page creation with template_id and optional template_version_id copies the selected version into a new draft with fresh instance IDs, records source provenance and preserves no continuing link. Omitted version selects the currently selectable version at request acceptance. Later template edits do not mutate existing pages. Archived templates disappear from new selection while copied pages remain intact. Cross-brand copies require the documented destination/media remapping workflow.

| Resource | Scoped routes under /api/v1/brands/{brandId} | Version/activation contract |
|---|---|---|
| Datasets | GET/POST /datasets; GET/PATCH /datasets/{datasetId}; GET/PUT /datasets/{datasetId}/draft | Kind-specific typed records; If-Match edits |
| Dataset approval | GET /datasets/{datasetId}/impact; POST /datasets/{datasetId}/publications; GET /datasets/{datasetId}/snapshots | Reviewed snapshot plus atomic consumer release; returns a job |
| Form definitions | GET/POST /form-definitions; GET/PATCH /form-definitions/{formDefinitionId}; GET/PUT /form-definitions/{formDefinitionId}/draft | Stable field and option keys; independently versioned draft |
| Form approval | GET /form-definitions/{formDefinitionId}/impact; POST /form-definitions/{formDefinitionId}/publications; GET /form-definitions/{formDefinitionId}/revisions | Approved definition pinned by the consumer release |
| Templates | GET/POST /templates; GET/PATCH /templates/{templateId}; GET/PUT /templates/{templateId}/draft | Safe incomplete authoring document; no visitor endpoint |
| Template versions | GET/POST /templates/{templateId}/versions | Immutable selectable copy source; no brand live-pointer change |

## Public routes

| Route | Purpose | Visibility |
|---|---|---|
| GET /public/v1/brands/{brandPublicId}/manifest | Current release ID and public page/module mappings | Published material only; short cache |
| GET /public/v1/status/{publicId} | Page/module plus optional placement tombstone state | Published ID only; maximum 60-second refresh |
| GET /public/v1/placements/{placementId}/actions | Action registry for specified active release | Published actions limited to placement target/capabilities |
| GET /p/{pagePublicId} | Standalone published page | Public if published |
| GET /embed/pages/{pagePublicId} | Frame document for a whole page | Published and placement policy checked |
| GET /embed/modules/{modulePublicId} | Frame document for one shared module | No automatic standard footer |
| GET /embed/v1/loader.js | Versioned loader API | Public immutable software artifact |
| GET /embed/v1/refresh | Has a browser drop its kept copies of our files | Used by the frame when a website runs a loader from before version 3 |
| GET /preview/{grant} | Frozen unpublished preview | Expiring/revocable grant; no-store |
| POST /public/v1/forms/{formPublicId}/submissions | Submit allowed M26 fields | Only after form module's release gate |
| POST /public/v1/events | Optional consent-aware interaction event | Minimal allowlisted envelope |

API-006. Public delivery resolves the release manifest first and then the exact content revision. A missing/unpublished/archived public ID returns a defined unavailable response, not a draft fallback. Public endpoints MUST NOT expose the full workspace inventory, editor metadata, original upload credentials or another brand's hidden content.

Emergency disablement uses a placement/page tombstone checked before resolving a live artifact. The proposed tombstone freshness bound is 60 seconds for newly loading embeds and a 60-second check interval for already open loader-managed placements. Disabled placements show the configured fallback and refuse new host actions. Cache purge/edge enforcement must be tested; an already downloaded standalone file or third-party cached copy cannot be claimed revoked. The editor must distinguish normal archive from this emergency operation and disclose the measured propagation window.

## Loader placement contract

EMBED-001. The recommended installation is one explicit mount element per placement and one versioned loader per host document. Each element carries page or module public ID, placement ID, optional locale and a stable instance ID. Generated installation code must be copyable from the page's Embed screen. The loader never replaces an arbitrary host root, header or footer.

The loader maintains a registry keyed by instance ID. It creates one frame per live mount, handles duplicate loader execution without duplicate frames, and watches explicit mount appearance/removal during supported SPA navigation. Removing a mount destroys its frame, observers, listeners, queued actions and timers. Recreating the mount must remount content without requiring a full browser reload. A public destroy API stops that placement; remount behavior is explicit and testable.

EMBED-002. Frame width follows the mount's actual available width. Inside the frame the content fills that width on a transparent background, unless the page or single section sets `brand_frame`, which applies the brand's widest size and background. The frame reports content height after ready, image decoding, locale changes, accordions/tabs and other layout changes. Height messages are throttled and rounded, validated as finite numbers, and clamped to an agreed range. Proposed initial range is 32-20,000 CSS pixels; a valid larger page needs a documented override, not an infinite resize loop.

The parent MUST reserve a configurable initial height to reduce layout shifts. The resize algorithm must avoid cyclic parent/frame resizing, nested scrollbars and continuous growth. The renderer uses container width, natural text height and tested image ratios. Plain iframe mode may require a fixed/minimum height or scroll region; the editor must describe this limitation rather than promise automatic sizing without the loader.

EMBED-003. The loader MUST remain lightweight and independent of admin code. It must not access the betting site's cookies, local storage, authentication headers or player account data. Its own content failures must not prevent the surrounding website from loading. After a bounded load timeout, display an accessible branded fallback or approved alternative link; keep diagnostic detail in logs.

## Frame message protocol

EMBED-004. Use a versioned message envelope with protocol=modular-cms, version=1, instance_id, channel_id, type, sequence and payload. The loader passes instance_id in the frame URL. The initial frame.ready message has channel_id=null and sequence=0; the parent verifies its origin, source and instance before establishing a nonempty channel through host.init. Every subsequent message uses that channel and an increasing sequence maintained independently in each direction. It is correlation data, not a substitute for origin/source validation or user authorization.

Both sides MUST validate the exact expected origin, event.source, instance, channel, message shape and permitted type. Use an explicit target origin rather than a wildcard. Reject unknown versions, stale sequences where applicable, invalid height values and unsupported actions. The channel must be reset when the frame is replaced. MDN documents the need to validate origins and message data when using postMessage: https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage .

| Message | Direction | Payload and behavior |
|---|---|---|
| frame.ready | Frame to parent | Renderer/protocol version and supported capabilities |
| host.init | Parent to frame | Channel, verified locale, capability allowlist and embed-instance settings |
| frame.resize | Frame to parent | Finite content height; parent validates and schedules update |
| action.request | Frame to parent | request_id and published action_id, never arbitrary script |
| action.result | Parent to frame | request_id, accepted/rejected/unavailable and safe message |
| frame.status | Frame to parent | ready/degraded/error with non-sensitive code |
| host.visibility | Parent to frame | Visible/hidden state for pausing optional activity |
| host.tone | Parent to frame | Dark or light, sent only to a frame that reports the host-tone capability, so text on a transparent page stays readable |
| host.destroy | Parent to frame | Cleanup request before placement teardown |

A message cannot create permission that the approved placement lacks. A compromised or malformed frame must not be able to supply a new host destination or JavaScript expression. The parent resolves action_id through the published action registry and the adapter's own supported-action map.

The registry endpoint binds placement_id to the release_id reported by the frame and returns only that placement's published actions and permitted capabilities. Browser reads allow the exact configured host origin. A disabled placement returns 410; an active-release mismatch returns 409. The loader must offer a safe refresh or unavailable action instead of silently executing a newly changed destination against content from an older release. CORS does not make public content private and is never a substitute for authorization.

## Actions, navigation and host adapters

EMBED-005. Supported action types are open_url, open_page, brand_destination, telegram, scroll_to, open_dialog, download and host_action. Every action has an ID, type, label and structured payload. Destination protocols are restricted to documented choices; javascript/data executable navigation is rejected. A download points to an approved asset or configured destination. Internal page actions resolve stable IDs; brand destinations resolve published named settings.

For open_url, an explicit target controls whether it opens inside the embed, in a new tab, or through an approved top-level host navigation request. The default for external destinations should be a user-initiated new tab with appropriate opener isolation. Top-level changes require host support and browser permission; failed actions must show a useful link rather than silently do nothing.

EMBED-006. A host adapter exposes a small declared capability set, such as navigate_to_route or open_supported_login_dialog. It maps known action IDs to vendor-approved mechanisms. It MUST NOT evaluate arbitrary code, scrape credentials or impersonate account API calls. Native login/payment/game behavior is accepted only with vendor support and a test on the actual configured host.

Iframe dialogs and sticky elements are confined to their frame. A whole-host popup or viewport-fixed mobile bar requires an approved host adapter or a separately tested direct-render mode. The editor must disable unsupported delivery choices for that placement and explain the available fallback.

EMBED-007. Approved hosts are normalized exact HTTPS origins: scheme, hostname and explicit non-default port when present. A domain suffix match is not an origin match. Internationalized names need one consistent canonical representation. Local development origins are separate environment settings and must not leak into production allowlists. Configure both the host's frame/script policy and the embedded document's frame-ancestors policy. References: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors and https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-src .

## Preview and compatibility gates

API-007. Preview grants bind to a frozen snapshot, brand, allowed review mode and expiry. The proposed default expiry is 30 minutes, configurable by authorized staff. Grants can be revoked. Responses use no-store and no-referrer; logs redact the grant. Preview never becomes available through the public page ID, and a publication does not automatically extend an old preview grant.

EMBED-008. Before general release, record the exact DG Builder field, allowed script/frame/media origins, route behavior, native-action capabilities and mobile browser results. Required scenarios include first load, repeated loader execution, slow/broken media, frame load failure, multiple placements, host SPA departure/return, locale change, expanded FAQ, footer change, and rejected foreign-origin messages.

Every adapter/version has a compatibility record and a defined fallback. A successful local standalone preview does not prove embedded compatibility. A previously extracted source file is reference evidence, not a tested production integration.
