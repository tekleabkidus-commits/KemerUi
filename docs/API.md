# Management API compatibility

Use /api/v1 for integrations. Routes, JSON input schemas, success statuses and mandatory headers come from contracts/openapi.yaml. Management sessions use Laravel cookies and CSRF. Start from /admin for the token. Signing in or verifying a second factor rotates it. Fetch a new token before the next unsafe request. The private React client uses /api/v1/studio for its editor-specific expanded representations, history and convenience actions. Legacy API clients expecting these arrays must migrate to the standard envelopes or the internal client path. Both surfaces require the same role, brand and MFA checks.

* POST session accepts email and password. GET mfa reports required, enrolled and verified flags. POST mfa/enroll starts TOTP setup. POST mfa/verify accepts a code and returns verified and recovery_codes, populated only on enrollment. GET and PATCH profile cover preferences and session details. DELETE sessions/{digest} ends another session. POST recovery requests or completes password recovery.
* POST brands/{brandId}/invitations requires brand_ids containing that one brand. Workspace owners control administrator and inbox permissions. POST invitations/accept takes token, email, and password with password_confirmation for new accounts. Invitations expire after 48 hours. Studio exposes invitation history and revocation. PATCH members/{userId} changes one assignment with If-Match. Ownership remains on the workspace and cannot be granted by editing membership.
* The single-role Session view reports the first visible brand by ID and other IDs with the same role and workspace. GET brands enumerates all assignments. Brand creation uses the first owned workspace in ID order. The internal client offers explicit workspace selection. Permissions are rechecked per brand independently.
* Module ContentInput and ContentDraft use a PageDocument envelope containing a single module and no footer. Only that node is stored. The server derives envelope locales from brand settings. Page and metadata edits share a version. Public identifiers are opaque UUIDs. Page titles and slugs can change independently.
* Shared publications require the reviewed impact token, including dataset and form changes. Standard settings publication includes the reviewed destination version. The internal client retains separate settings and destination releases. Page rollback acknowledges pinned dependencies. Rejoin uses the explicit studio control. Withdrawal currently supports the unavailable fallback only. Additional redirects require approved destinations.
* Cursor tokens are scoped to list and actor. Lists order by stable IDs. Use the same Idempotency-Key for a retry, and a new key after changing input. The application retains operation receipts beyond the 24-hour minimum. Production should cache configuration after installing the contract and clear it before changing contract versions.

See IMPLEMENTATION_STATUS.md for incomplete operations and test coverage. A declared route is not a guarantee of acceptance.

### Delivery and external boundaries

For media, POST media/uploads to obtain a 15 minute, session and brand scoped grant. PUT raw bytes to upload_url with the CSRF header, then POST media/uploads/{upload_id}/complete and poll the job. The upload ID is also the media ID. The private store receives only size and MIME checked bytes. The queue worker decodes the source and writes delivery variants. WebM is rejected with 415 until a compatible transcoding pipeline is qualified. MP4 requires H.264. Metadata edits supply defaults to newly selected media. Existing published uses remain pinned.

GET public/v1/brands/{id}/manifest provides live route URLs and revision metadata. The URLs follow the release pointer. Internal object store paths are private. GET public/v1/status/{id} is polled every 30 seconds. Approved HTTPS frame origins are managed in Staff & domains. A placement specifies one origin, capability list and target. Set data-placement-id on the mount to restrict frame ancestors to the approved placement. Native adapter capabilities remain unverified. The active loader negotiates resizing only. Host action dispatch and native login, deposit and withdrawal remain disabled. The event endpoint defaults off and requires CMS_EVENTS_ENABLED and granted consent. No analytics vendor is installed.

CMS_PROVIDER_ENDPOINTS is a comma-separated operations allowlist of exact HTTPS URLs. Connector configuration stores reference names only. It cannot perform network calls. Refresh returns 409 while disabled and 503 without an approved adapter. Provider::projection rejects malformed, oversized, unknown, duplicate or private fields from a normalized dataset before use. This does not verify vendor-specific parsing or freshness. No external adapter is registered.

### Staff and pagination extensions

Studio GET /brands/{brand}/ownership shows an unexpired workspace transfer offer only to its participants. PUT accepts recipient and password. DELETE cancels the offer. POST accepts with the recipient's password. Staff editing supports also_editor for Publishers and integration_access for Administrators. These internal extensions leave the single-role OpenAPI membership representation intact.

Pagination keys follow each operation's response schema. Template, dataset and form-definition lists and their histories use page_info. Other lists use page. Both expose next_cursor and has_more.

### Copying and pinned references

Studio POST brands/{target}/pages/copy-review accepts source_brand, source_id and detach. Both scopes require edit rights. It returns the current etag, review_token, explicit links keyed by digest and replacement choices. POST pages/copies to the same target with If-Match, a stable Idempotency-Key, the review input, review_token, name, retain (link digests) and resources (source to destination IDs). Changed references require a fresh review. Cross-brand copies detach modules, clear theme overrides and use the target default footer. A link left unchecked loses its source action. A mandatory action without a target prevents publication. Files and form or dataset records require explicit target replacements.

New pinned occurrences reference module revision IDs. The resolver still accepts a historical containing release ID from older drafts if the release belongs to the same brand and contains the selected module.

### Images and linked changes

Media PATCH with replacement_scope set to linked_uses propagates supplied alt translations and focal points to matching draft references within one transaction. Decorative usages keep their alternative-text policy. Metadata edits alone are the default. ETag conflicts return 412. Review affected drafts before publishing. Studio PATCH media/{id} adds rights and folder fields. Replacing the underlying file is a separate usage-review operation with a new asset ID. Crop ratios and focal coordinates are presentation settings stored in immutable publication snapshots. The renderer applies them to private-store derivatives at the selected responsive width.

### Projection and permission behavior

The studio refreshes role information every ten seconds while visible and on refocus. Service checks apply immediately. A Publisher demoted to Editor can keep the editor open. A revoked brand or invalidated session interrupts the screen. Confirm sign-in again if a role change introduces a new MFA requirement.

Result publication omits the unselected identity field. An alias display excludes masked_identifier. A masked display excludes public_alias and requires a nonempty approved value containing an asterisk or bullet. This local validation convention needs confirmation from the data owner. It cannot certify anonymization. Amounts are removed with their currency when hidden. Both fields are required for display. Preserve original observation and event instants on refetch. Manual fixture tests demonstrate these properties for local snapshots only. Existing retained releases are immutable. Review and republish any older results content before real use. Do not restore releases with unreviewed legacy data projections.

Leaderboard order is ascending published rank with ascending stable record ID as the tie breaker. The same ordering applies in either language. Row order follows the rendered list.

### Creating a brand from reviewed source drafts

POST `/api/v1/studio/brands/clone-review` with `workspace` and `clone` (source brand UUID). The workspace owner can inspect current theme tokens, locales, default footer, item versions, explicit links, required IDs and exclusions. POST `/api/v1/studio/brands` with the same two IDs plus `name`, `review_token` from the returned token, `include` as a list of selected resource UUIDs and optional `retain_links` (false by default). Send one stable Idempotency-Key per attempt. An unchanged replay returns the original ID. A stale inventory or changed replay returns 409. An incomplete selection or excluded resource returns 422. The previous theme-only input remains compatible. Both endpoints are studio extensions. The canonical createBrand operation is unchanged.

Copies receive independent identities. Only selected ready media, templates, pages, modules and footers are copied. The default footer must be included to keep its mapping. Pins become followers of the copied drafts. The new destination registry starts empty. Host actions are dropped, while explicit URL and Telegram actions require review. Form, dataset and provider references and their dependants are unavailable in this wizard. Schedules, live state, staff, domains, submissions and credentials stay with the source. Storage copies run synchronously under the workspace lock. A failed copy rolls back new rows and attempts to remove only newly written files. Check for orphaned files after a worker interruption. Large library copies and S3 need staging qualification.

### Replacing an existing authenticator

An enrolled, verified staff session can POST `/api/v1/mfa/replacement` with the current password and a fresh authenticator or recovery code. A recovery code used in this step is spent immediately. The provisioning URI and key returned for local QR display are sensitive. Never log them. PUT the same route with the new six-digit code within ten minutes, in the same session. A changed password or factor invalidates the pending replacement. Completion rotates the session, revokes other database sessions and replaces the recovery set. Store the eight new codes offline at issuance. Invalid inputs return 422, failed password or initial session verification returns 403 and repeated attempts are rate limited. Abandoning the page leaves the original secret active. These session endpoints extend the studio API.

### Invitation renewal

Studio POST `brands/{brand}/invitations/{id}/renew` with a fresh Idempotency-Key and no body replaces one pending or expired invitation for another 48 hours. The server takes the recipient, role and inbox access from the original record. The same authority checks as creation apply. A replay with an unchanged key and request returns the issued ID without sending again. Accepted, revoked and replaced links cannot be renewed. A conflicting request returns 409. The previous pending link is revoked in the same database transaction. The mail transport is external to that transaction. Check delivery and invitation history before retrying after an outage.

### Page rollback review

Studio GET `brands/{brand}/pages/{id}/revisions` returns one retained release per distinct page revision. New page manifest entries contain private `bindings` listing the names, resource IDs, versions and revision IDs captured from the build, including selected, following and explicitly pinned dependencies and the brand settings and destination context where present. Media IDs are separate. A page using built-in theme defaults has no settings revision. Historical entries without the new metadata display a warning and the dependency IDs that were recorded. Rolling back reuses the exact stored page artifact. The rollback worker checks that a retained page file exists before switching. Brand rollback checks all retained entries. Restore missing files from backup before retrying. Object existence does not verify media integrity.

Restart queue workers during the upgrade. Readers accept releases written before bindings were added. The private manifest is not a public embed response. The selected release still travels as release_id on the existing rollback route.

### Brand setup overview

Authenticated studio GET `brands/{brand}/overview` requires brand read access. The response includes the current release, draft theme languages, allowed embed hosts, default footer, destination counts, active page count and resource checks. Request 1 to 30 resources with limit and pass the returned next UUID as after to continue. Checks run against the available published dependencies and current drafts. No release or storage writes occur. Changed sources require another check. Provider or domain configuration must still be verified with the responsible service owners. This diagnostic does not grant publication permissions.

### Locale checks

For bilingual pages the editor reports missing language paths and paths using the default locale. Brand setup lists draft issues separately from fallback warnings. Live pages and private previews now resolve fallback values in their own snapshot and retain a list of fallback paths. The authored draft and source manifest stay unchanged. A page without fallback cannot publish with incomplete translated content. A supported request locale takes precedence, while unsupported locales use the enabled default. Explicitly empty optional translations remain constrained by the supplied per-field schema and editor. The release reviewer should still inspect shared dependencies and any deliberately blank content.

### Retained form revisions and receipts

A submission must use the stable form ID, a matching Idempotency-Key and submission_id, and an approved revision. The active definition and acceptance switch are authoritative. An older binding is recognized only while an eligible page or module in the active release references that exact form revision and its retained snapshot agrees. Forms archived, withdrawn or disabled must be rejected. A change to the current privacy action or consent policy invalidates older bindings. The shorter retention period applies. Older manifests created without a form revision inventory cannot authorize historical submissions. Rebuild and verify affected pages before enabling forms.

The browser requires an accepted status, receipt ID and receipt time before it displays success. An interrupted request can be retried unchanged with the same key. Editing answers starts a new submission. Acknowledgement records acceptance into the private inbox. No external dispatch is implied. The test server in tests/forms.mjs enables submissions on a temporary loopback port with disposable local fixtures and a process-local cache. FormLifecycleTest verifies the configured throttle within one test process. Check the deployed shared rate limiter separately.

### Brand withdrawal and draft recovery

The supplied workflows require a reviewed brand archive but the supplied management paths only cover individual content archives. These additive studio routes use the existing cookie session, MFA, CSRF and structured errors. The 96 management operations keep their original paths. The owner must explicitly confirm the password for both mutations. Repeating a request against an archived or already restored brand fails closed. If a response is lost, refresh the studio session to inspect the current state before retrying.

- GET `/api/v1/studio/brands/{brand}/archive-review` returns the current brand ID, name, version, live release, resources with their revisions, pending jobs with due times, placements and a review_token. Access requires the workspace owner.
- POST `/api/v1/studio/brands/{brand}/archive` accepts review_token, withdrawal set to unavailable, cancel_pending set to true and password. It returns 204 after commit. Changes to the reviewed inventory cause 409. Invalid plans return 422. Refresh the review before attempting withdrawal again.
- GET `/api/v1/studio/session` adds an archived array limited to workspaces owned by the caller. Entries contain the brand ID, name, workspace name, version and archived_at. Archived brands are excluded from normal brand lists and authorization.
- POST `/api/v1/studio/brands/{brand}/restore` accepts the archived version and password. It returns 204 on restoration as private drafts, 409 on a stale version and 404 for an unavailable brand. Restoration does not republish content.

The archive transaction removes the live pointer, marks historical public media grants withdrawn, cancels queued and scheduled jobs, removes preview grants, expires unfinished uploads, disables integrations, clears allowed origins, suspends members and revokes pending invitations and ownership offers for that brand. The original manifests, documents, assets, submission retention periods and audit history are retained. Old published media URLs stop serving public bytes at the CMS origin. Previously downloaded or cached copies cannot be recalled by that transaction.

### Destination review and access logging

The authenticated studio exposes GET `brands/{brand}/destinations/consumers` to brand readers. The result lists references from non-archived drafts and registry actions captured in current publication artifacts, keyed by destination ID. The indirect flag marks additional draft consumers reached through followed modules, datasets, selected or brand-default footers and registry aliases. Local actions take precedence. Pinned pages are labeled. Frozen module revisions do not follow the current draft registry. The separate `retained` map lists their captured destination IDs, consumer, module and revision. It includes pins still referenced by current drafts or live documents and retained page bindings, including legacy release ID references. It excludes unreferenced historical releases and does not return saved URLs. Pinned page targets are excluded from checks on a proposed action. Reopen the editor after changes. An unavailable artifact fails the live inventory.

POST `brands/{brand}/destinations/check` accepts one Action from an owner or scoped administrator. It validates shape, brand and ready media, checks published internal delivery and reports external addresses as format only. It never follows a URL, messages a host, submits a form or creates a release. A frame origin approval grants no native capabilities. For section and dialog actions the check expands draft followers and footers and inspects live snapshots. It reports currently hidden targets by language and breakpoint, including ancestor rules, start and end dates. The public renderer also disables controls whose target is absent or hidden in its own mounted view. Verify dynamic tabs and future schedules in preview. Publication requires a unique enabled node in the expanded page or standalone module, including a popup for a dialog action. Explicit page locales and delivery modes must exist. A registry alias may point directly at a concrete action. Chained aliases are unsupported. Use the destination release review in Studio or the atomic settings publication on the management surface.

Authenticated scope denials record actor, method, route template or operation and outcome. Out-of-scope 404 events have no brand association. No submitted parameters, secrets or URLs are recorded. These records are separate from service availability diagnostics.

On media completion a missing or incomplete stored original after receipt returns 503. Restore the verified original and retry with the same body and key before the grant expires. After expiry obtain a fresh grant. A completed request replays the receipt. A failed conversion uses the existing studio retry after correcting the processor or storage fault.

### Concurrent requests and redelivery

Document slug collisions return 409 even when two actors pass the initial availability check together. Choose a different slug for a new request. On 412 reload the current draft and ETag and reconcile the losing edit. Retry an interrupted create, completion or publication with its original key and body. Poll the returned status URL before changing input.

Run `KEMER_TEST_LOCAL=yes bash tests/queue-drill.sh` with the local runtime and Docker. It uses two disposable containers with random loopback ports and a separate private directory in .runtime. It leaves existing service containers and application keys in place. Two PHP processes send management requests through the HTTP kernel with synthetic verified sessions. PostgreSQL confirms both sessions are waiting for locks. Worker exits test actual Redis reservation expiry and recovery after a new worker starts. The six-second retry interval is for this drill only. Production requires a retry interval longer than the worker timeout. The drill also terminates a request between a committed lease and a Redis push. It verifies an empty queue before expiring the two test leases, reconciliation with the original IDs, private bytes, idempotent redelivery and a cache acknowledgement interruption. Prolonged broker outages, remote storage and CDN failures remain open.


### Dispatch, replay and publication review

A receipt confirms acceptance of the request. Follow its job until publication, failure or conflict. Retry a lost HTTP response with the original idempotency key and body. A replay rechecks current access. It cannot bypass a demotion or turn a failed job into a new build. Review a changed draft against its current release and submit a fresh request with a new key. Do not upload original bytes again when a processing media row already exists.

The scheduler now retries due queued or scheduled jobs and processing media rows that have no current dispatch lease. Queue delivery may repeat. Publication locks the operation row. Conversion uses a transaction-scoped per-asset advisory lock and a terminal row update. The [operator procedure](OPERATIONS.md#dispatch-and-artifact-reconciliation) covers delays, storage failures and cache markers.

For a publication containing an urgent notice or restricting legal copy by device, include the existing `reason` field with 1–500 characters of editorial justification. Studio impact review reports `requires_reason`. Omission or blank input returns 422. The justification remains in the private operation candidate. Never include personal data or secrets. Neither this field nor the review flags are injected into public content.

The destination inventory traces both direct pins and inherited pins. It resolves older module references stored as containing release IDs, including two different modules from one historical release. A failed digest or release binding check stops the inventory with 503. A missing inventory must not be read as zero consumers.

For form rejection, use `errors[].path` values of the form `fields.<key>` to identify invalid answers. The player focuses the first affected control and offers localized guidance. The server returns no answer values. Retry an unchanged submission with the same key after transport failure. A changed answer starts a new logical submission.

Private page preview grants resolve manual datasets from the published dependency manifest and apply the same selected identity and amount projection as delivery. Editing the dataset draft leaves the current preview unchanged. After publishing a new source, create a new preview grant to inspect it. The Studio canvas may show work in progress. A missing dependency in preview does not establish that a draft can publish.


### Studio review, media and delivery

For a rolled-back page, use `POST /api/v1/studio/brands/{brand}/pages/{id}/previews` with `rejoin` true. Check the returned proposed revisions and open the private URL as the reviewing publisher. A normal preview cannot authorize rejoining. Submit the current impact review to the page publications endpoint with `rejoin` true, the grant UUID in `preview_grant` and a fresh idempotency key. Unopened, revoked, expired, superseded and other actors' reviews are ineligible at submission. The worker checks the submitted base and rebuilt dependencies. On conflict re-open the latest page, review and submit again. Never log a private URL or grant.

A disabled page requires a separate `restore_delivery` confirmation. Activation rechecks the disabled state, page version and base and audits the restoration. This leaves disabled placements disabled. The original management operations remain unchanged. Use Studio for explicit rejoin and restoration. Studio media usage separates directly editable drafts from indirect draft consumers through shared nodes, frozen revisions and footers. Replacing media requires a current usage token. Review linked consumers again before publishing.

### Placement lifecycle

Use distinct approved placements and instance IDs for simultaneous mounts of the same public module. Await a validated source and exact origin for each frame. With the loader already running, retrieve `window[Symbol.for("modular-cms:" + cmsOrigin)]` using the CMS origin without trailing slash. Call `destroy(instanceId)` to stop one mount and `remount(element)` to restore it. A parameterless destroy stops the entire loader. Analytics default off. Only pass `data-consent-state="granted"` after affirmative host consent with approved event collection. A client flag is no proof of consent for a production audit. A new placement must point at a document of the same brand and kind. Public event releases must belong to that brand. Leaderboard updates use new published snapshots. No live provider is polled.

### Studio list readback and language controls

For Studio pages and templates, add `?page=1&sort=recent` for 25 results per window and the fields items, page, pages and total. Optional sort=name uses case-insensitive ordering with ID as the tie breaker. The language filter accepts en or am for enabled locales. Search treats percent and underscore literally across name, slug and ID. The unpaged array remains available for existing pickers. The separate management API retains its cursor contract.

Select at least one enabled language on each page. Removing the default moves both default and fallback to the remaining locale without deleting saved translations. When a page still selects a language that was removed from the brand, enable a supported one and remove the obsolete selection before publication. Public API errors return a no-store JSON response with matching request ID even for clients sending an HTML Accept header.
