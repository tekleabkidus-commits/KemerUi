# Management API compatibility

## Persistent staff sessions and account contexts

The current owner-requested policy pauses MFA (`CMS_MFA_ENABLED=false`) and enables revocable persistent database sessions. All role/brand checks and CSRF validation continue to apply. A password-only Session keeps `mfa_verified=false`; the private Studio session also identifies its account context. Additional browser accounts use `_account=<UUID>` and/or `X-Studio-Account` to select their own cookie namespace. Both selectors must match. Load the selected admin document for its CSRF token and carry the context to private images, previews, exports and raw upload URLs. The selector alone never authenticates a user. See [the full sign-in contract](SIGN_IN.md).

The factor-specific flows below apply when MFA is enabled again.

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

GET public/v1/brands/{id}/manifest provides live route URLs and revision metadata. The URLs follow the release pointer. Internal object store paths are private. GET public/v1/status/{id} is polled every 30 seconds. Approved HTTPS frame origins are managed in Settings → Embeds & domains. A placement specifies one origin, capability list and target. Set data-placement-id on the mount to restrict frame ancestors to the approved placement. Native adapter capabilities remain unverified. The active loader negotiates resizing only. Host action dispatch and native login, deposit and withdrawal remain disabled. The event endpoint defaults off and requires CMS_EVENTS_ENABLED and granted consent. No analytics vendor is installed.

CMS_PROVIDER_ENDPOINTS is a comma-separated operations allowlist of exact HTTPS URLs. Connector configuration stores reference names only. It cannot perform network calls. Refresh returns 409 while disabled and 503 without an approved adapter. Provider::projection rejects malformed, oversized, unknown, duplicate or private fields from a normalized dataset before use. This does not verify vendor-specific parsing or freshness. No external adapter is registered.

### Staff and pagination extensions

Studio GET /brands/{brand}/ownership shows an unexpired workspace transfer offer only to its participants. PUT accepts recipient and password. DELETE cancels the offer. POST accepts with the recipient's password. Staff editing supports also_editor for Publishers and integration_access for Administrators. These internal extensions leave the single-role OpenAPI membership representation intact.

Pagination keys follow each operation's response schema. Template, dataset and form-definition lists and their histories use page_info. Other lists use page. Both expose next_cursor and has_more.

### Copying and pinned references

Studio POST brands/{target}/pages/copy-review accepts source_brand, source_id and detach. Both scopes require edit rights. It returns the current etag, review_token, explicit links keyed by digest and replacement choices. POST pages/copies to the same target with If-Match, a stable Idempotency-Key, the review input, review_token, name, retain (link digests) and resources (source to destination IDs). Changed references require a fresh review. Cross-brand copies detach modules, clear theme overrides and use the target default footer. A link left unchecked loses its source action. A mandatory action without a target prevents publication. A file without a replacement is copied to the target brand. Linked pages, forms and tables need a replacement that exists there.

New pinned occurrences reference module revision IDs. The resolver still accepts a historical containing release ID from older drafts if the release belongs to the same brand and contains the selected module.

### Images and linked changes

Media PATCH with replacement_scope set to linked_uses propagates supplied alt translations and focal points to matching draft references within one transaction. Decorative usages keep their alternative-text policy. Metadata edits alone are the default. ETag conflicts return 412. Review affected drafts before publishing. Studio PATCH media/{id} adds rights and folder fields. Replacing the underlying file is a separate usage-review operation with a new asset ID. Crop ratios and focal coordinates are presentation settings stored in immutable publication snapshots. The renderer applies them to private-store derivatives at the selected responsive width.

### Projection and permission behavior

The studio refreshes role information every ten seconds while visible and on refocus. Service checks apply immediately. A Publisher demoted to Editor can keep the editor open. A revoked brand or invalidated session interrupts the screen. Confirm sign-in again if a role change introduces a new MFA requirement.

Result publication omits the unselected identity field. An alias display excludes masked_identifier. A masked display excludes public_alias and requires a nonempty approved value containing an asterisk or bullet. This local validation convention needs confirmation from the data owner. It cannot certify anonymization. Amounts are removed with their currency when hidden. Both fields are required for display. Preserve original observation and event instants on refetch. Manual fixture tests demonstrate these properties for local snapshots only. Existing retained releases are immutable. Review and republish any older results content before real use. Do not restore releases with unreviewed legacy data projections.

Leaderboard order is ascending published rank with ascending stable record ID as the tie breaker. Row order follows the rendered list.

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

### English only

Text is an object with one `en` key. Content saved while a second language was offered is reduced to English when it is read. A filled text is not required in a draft, but publication names the first empty required field.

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

The Studio publishes with `POST /api/v1/studio/brands/{brand}/{kind}/{id}/publish`. Send the saved `version` and an `Idempotency-Key`. The answer comes when the page is live. Parts that were never published go first and are listed in `published`. `GET` on the same address shows what would happen. A 409 answer with `needs` asks for one more field: `links` (send `unlinked` true to publish buttons without a link), `reason`, `restore` (the page is offline) or `review` (send the `preview_grant` of an opened preview). A 422 answer names the problem and changes nothing. `scheduled_at` and `timezone` publish later, and `include` publishes newer versions of listed parts too.

`POST pages/{id}/back` with `release_id` shows an earlier version again. `POST pages/{id}/offline` and `pages/{id}/online` need `If-Match` and do not change the draft or its version. `POST {kind}/{id}/remove` moves an item to the trash.

For a rolled-back page, use `POST /api/v1/studio/brands/{brand}/pages/{id}/previews` with `rejoin` true. Check the returned proposed revisions and open the private URL as the reviewing publisher. A normal preview cannot authorize rejoining. Submit the current impact review to the page publications endpoint with `rejoin` true, the grant UUID in `preview_grant` and a fresh idempotency key. Unopened, revoked, expired, superseded and other actors' reviews are ineligible at submission. The worker checks the submitted base and rebuilt dependencies. On conflict re-open the latest page, review and submit again. Never log a private URL or grant.

A disabled page requires a separate `restore_delivery` confirmation. Activation rechecks the disabled state, page version and base and audits the restoration. This leaves disabled placements disabled. The original management operations remain unchanged. Use Studio for explicit rejoin and restoration. Studio media usage separates directly editable drafts from indirect draft consumers through shared nodes, frozen revisions and footers. Replacing media requires a current usage token. Review linked consumers again before publishing.

### Placement lifecycle

Use distinct approved placements and instance IDs for simultaneous mounts of the same public module. Await a validated source and exact origin for each frame. With the loader already running, retrieve `window[Symbol.for("modular-cms:" + cmsOrigin)]` using the CMS origin without trailing slash. Call `destroy(instanceId)` to stop one mount and `remount(element)` to restore it. A parameterless destroy stops the entire loader. Analytics default off. Only pass `data-consent-state="granted"` after affirmative host consent with approved event collection. A client flag is no proof of consent for a production audit. A new placement must point at a document of the same brand and kind. Public event releases must belong to that brand. Leaderboard updates use new published snapshots. No live provider is polled.

### Studio lists

For Studio pages, templates, modules, footers, datasets, form-definitions, media and members, add `?page=1&sort=recent` for 25 results per window and the fields items, page, pages and total. Optional sort=name uses case-insensitive ordering with ID as the tie breaker.  Staff search covers name, email, role and ID. The recent staff sort uses account creation time. Search treats percent and underscore literally across name, slug and ID or media name, ID, folder and tags. The unpaged array remains available for existing pickers. The separate management API retains its cursor contract.

The same 25-row window applies to audit-events and submissions with sort=recent or oldest. These endpoints filter authorized metadata only. Search matches event, actor, target or ID for audit and form or receipt ID for submissions. Inbox permission is required before listing, counting or decrypting. Unpaged reads of these two lists retain their legacy limit of 100.

For the version history request `releases?page=1&sort=recent&jobs[page]=2&jobs[sort]=oldest&jobs[search]=failed`. Top-level search matches release, target or actor. Jobs search matches operation ID, status, reason or release. Both support recent and oldest. Read release_window and job_window for separate page, pages and total alongside releases, jobs, live and entries. Omitting page preserves the older 100-item limits. Search strings are limited to 200 characters. Page numbers must be positive integers through 1000000. Out-of-range results clamp to the last available page. Lists can shift during concurrent updates.

### Reviewed private restoration

Within `/api/v1/studio/brands/{brand}`, GET `{kind}/{id}/revisions` returns a review_token on each distinct published version. Compare the current draft with the selected entry. POST `{kind}/{id}/restore-draft` with its release UUID in `release`, the review_token, `replace_draft: true` and the current draft ETag in If-Match. Requires edit authority or brand administration for settings and destinations. Review binds the staff user, brand, resource, draft version, live base, source release and entry. Missing precondition returns 428, stale draft 412, stale review 409. Refetch and compare again. The server checks retained artifacts, document contract, scope and dataset kind, clears archival and advances the draft version. Only the document is replaced. Changes do not rewind naming, permissions, consent policy, jobs or public history. Review dependencies before normal publication. Showing an earlier page version to visitors at once is a separate request (`pages/{id}/back`).

Retained form entry reads check artifact integrity before final shared locks recheck the consumer, current form and live base. A concurrent change can require a fresh submission review. Keep the same key and payload for a lost acknowledgement. Collection remains disabled by default. These Studio extensions and receipt checks do not change the 95/96 successful management-operation count. Live refreshConnector still requires approved transport and verification.

### Studio dependency windows after 2ad23ad

Studio now always requests a page for document, media, replacement, invitation and publication version choices. The array response without window parameters remains for older clients. Management cursors are unchanged. Editor requests use the same 25-record windows as list views.

- For document or media choices use `?page=1&picker=1&search=...`. This excludes archived documents and restricts media to ready assets. Optional `mime_group=image|video|text` and `dataset_kind=leaderboard|results|agents` apply only to their respective collections. For exact hydration send `page=1&picker=1&ids[]=UUID&ids[]=UUID` separately from search. Supply 1–25 distinct UUIDs. Unknown, inaccessible or unavailable records yield no option. Preserve the saved reference until an explicit edit. Module windows include the current published_revision for creating a new pin. An existing revision_id stays fixed.
- For a cross-brand copy send `windowed: true` on both copy-review and copies. Use each resource's filter on the target brand collection. The review still binds the inventory of compatible target IDs and names. The server checks both brands, source ETag and exact submitted replacements again. Legacy requests without windowed retain their old choices array. Comparing the complete target inventory still requires database work proportional to its size.
- Use `invitations?page=1&search=...` for authorized email, role or ID search. For `{kind}/{id}/revisions?page=1` search matches version, revision or containing release ID after selecting one latest release per revision. Both support recent and oldest. Review tokens remain bound to the current live and draft versions. On releases, entries[]=UUID limits manifest entries to up to 25 visible list IDs. An empty entries parameter omits the entries. Job and release windows remain independent.
- Collection remains disabled by default. Submission POST requires JSON. Disabled collection returns 403, unavailable forms can return 410, and a stale retained binding returns 409. The active definition still accepts its own revision directly. Only older bindings need a qualifying live consumer. Check its immutable visibility again after waiting for final locks. Receipt comparison ignores object key order and distinguishes exact answer types and strings. Retry lost acknowledgements unchanged. Review changes before a new submission.

### Controlled Cloud test

For the [temporary test owner](LARAVEL_CLOUD.md#temporary-test-owner-sign-in), GET mfa and profile report `paused: true` after password sign-in. MFA setup, verification and replacement are disabled during the pause. Enrollment is preserved. A password-only session reports `mfa_verified: false`. DELETE session and device revocation remain effective.

For Studio selected-ID reads the returned rows determine the count. Media picker rows omit usage_count, which remains on library rows. Module windows read the revision field from the scoped live release. On window focus Studio refreshes choices and dependent selections. Missing references raise a warning and keep their saved ID. Saves check authority again under workspace and brand locks. When CMS_HOSTED_TEST is enabled the owner's release history also includes pulses.worker_age_s and pulses.scheduler_age_s, with null for missing signals. No queue contents or other brands' job data are returned.

The Redis cache setting selects atomic Laravel Redis throttling. Initial limits per minute include 120 management mutations or Studio document writes, 30 previews, 20 upload starts, 20 upload byte transfers, six connector refresh attempts, eight public form submissions and 60 public events. Specific auth and invitation limits still apply. Respect Retry-After on 429. Form attempts share the IP bucket across form IDs. Verify forwarded client addresses on the real ingress. Production tuning and abuse review remain open.

