# Security and operations

Version 1.0. The following controls and targets are implementation requirements or proposed operating defaults. None is a claim that the system has passed testing, reached a service level, or been deployed.

## Administrative access and separation

SEC-001. Require authenticated back-office sessions and server-side authorization for every object and action. Owner, Administrator, Editor, Publisher and Viewer permissions are enforced through a centralized policy layer, with brand scope applied before object lookup and again before a mutation or publication activation. Removing access invalidates pending privileged work at its next authorization checkpoint.

SEC-002. Use established framework authentication and session facilities. Require MFA for owners and publishers before production launch; record recovery procedures and access revocation. Cookies use appropriate Secure, HttpOnly and SameSite settings. State-changing administrative requests require CSRF protection. Rotate sessions at authentication/privilege changes through supported framework methods. Do not invent new cryptographic mechanisms.

SEC-003. Keep production secrets in managed environment/secret storage, never in page JSON, uploaded files, frontend bundles, screenshots or documentation examples. Distinguish application secrets, connector credentials and storage upload grants. Staff-facing diagnostics expose safe identifiers and failure categories, not credentials or raw downstream authorization headers.

SEC-004. Administrative previews and publication artifacts must be separated. Drafts, private originals, form submissions and connector details are not public just because a brand has a public page. Backups preserve access restrictions. Error responses should not confirm inaccessible object names or cross-brand membership.

## Content and media handling

SEC-005. Rich text uses a constrained document model with an allowlist of nodes, marks and link protocols. Sanitize on the server and render through trusted components. Strip event attributes, scripts, unsafe URLs and unexpected embedded objects. Pasted content is normalized. An advanced code-edit feature is outside the standard editorial role and cannot bypass publication validation.

SEC-006. Media enters a quarantine storage zone before public use. Check the actual file signature and decoded content, not just extension or browser MIME type. Proposed accepted upload limits are raster images up to 10 MiB and 40 megapixels, SVG icons up to 256 KiB after sanitization policy, videos up to 100 MiB and 300 seconds, and WebVTT captions up to 1 MiB. Caption processing validates text/vtt syntax, safe cue text and timing, then creates an approved nondimensional variant; captions do not use the raster-image decoder or require width/height. Reject malformed, unsupported and over-limit inputs with a useful message.

SVG icons must be sanitized with a maintained library and a narrow policy, or rasterized. Remove scripts, event handlers, foreign objects and unapproved external references. Decode images under resource limits. Strip unnecessary sensitive metadata from public derivatives. Do not upscale beyond source resolution. Produce approved image widths of 320, 640, 960, 1440 and 1920 where the source supports them.

SEC-007. Asset replacement creates a new immutable variant/version. The usage graph distinguishes this occurrence from intentionally linked uses. Deletion is refused while an asset is referenced by a live or retained historical revision. Quarantined originals are stored separately from public variants; upload keys must not be usable for arbitrary object overwrite or cross-brand paths.

Media processing jobs need execution time, memory and retry limits, and an operational rejection state. A media processor outage must leave the current published page intact and keep the new image unavailable for publication until processing succeeds.

## Embed and connection controls

SEC-008. The embed origin policy follows the exact-origin contract. Configure CSP and frame permissions for the intended placements rather than disabling site protections broadly. Use a minimal sandbox/capability policy appropriate to the chosen renderer and approved user actions, and test that policy against required behavior. Do not use sandbox settings as a substitute for validating messages.

SEC-009. Connector endpoints must come from authorized configuration. Server fetches use allowlisted schemes/hosts, DNS and redirect checks, blocked private/link-local/metadata destinations, bounded response size, timeouts and normalized output schemas. Do not let a page visitor submit an arbitrary URL for the server to fetch. Redirects reapply the same destination checks.

Connector credentials remain server-side. A connector must document its scope, request fields, authentication mechanism, rate limits, refresh cadence and failure behavior. Each consumer records whether stale data may remain visible, how long it remains acceptable, and how the update time is shown. A failing source must not be displayed as a live successful operation.

SEC-010. Host adapters may invoke documented capabilities only. They cannot collect the host's session tokens or forward account data without a separately scoped, authorized integration. Content visibility based on a login signal is presentation logic, not access control for sensitive data.

## Forms, analytics and retained data

SEC-011. M26 forms have an allowlisted field schema, actual submission handling, spam/rate limits, acknowledgement behavior and a scoped staff inbox. Do not collect account passwords, payment credentials, government identifiers or unnecessary sensitive data through a generic contact form. File attachments are disabled by default until separately specified and protected.

Publish validation checks the intended recipient/workflow, required consent text where applicable, retention setting and error/success messages. Never show a successful submission message before durable acceptance. Retry after a network error must not create duplicate submissions; use a submission idempotency token.

SEC-012. Analytics is configurable by brand. The initial scope is page/module impressions, approved action clicks, delivery errors and aggregate performance. Actual deposits, profits or player balances are not inferred from clicks. Those measures require a documented authorized data integration.

Prefer aggregate reporting and minimal event data. Do not collect browser fingerprinting signals or scrape account identifiers. If identifiers or non-essential storage are used, record the relevant consent and retention decision before launch. Honor applicable consent choices; legal wording/jurisdictional obligations need owner review and are not resolved by this engineering specification.

SEC-013. Proposed initial retention defaults are 90 days for raw analytics events, 12 months for aggregate counts and administrative audit history, and 90 days for generic form submissions. These are product defaults to approve, not legal retention advice. Each data class has an owner, deletion schedule, backup handling and export policy. User/deletion requests must be evaluated against retained backups and published audit references.

## Abuse limits and safe diagnostics

SEC-014. Apply separate rate limits to authentication, administrative edits, uploads, previews, forms, public events and connector refreshes. Initial limits must be load-tested and tuned; one global rate limit is insufficient. Return Retry-After for temporary throttling and preserve editor work. Administrative mass exports and expensive searches require bounded scopes and job processing.

Logs record correlation IDs, actor/scope, operation, result and relevant immutable version IDs. Redact grant tokens, passwords, authorization headers and form bodies by default. Troubleshooting bundles contain configuration summaries and safe error data rather than whole production sessions.

Audit events record draft edits, publish requests/activation, footer impact, role changes, domain changes, media replacements, deletion/archive operations, connector changes and rollback. Record unsuccessful privileged actions without logging sensitive input. Audit read/export permissions are distinct from basic content editing.

## Environments and deployment

OPS-001. Maintain separate development, staging and production environments, with separate databases, storage buckets, secrets, allowed origins and analytics destinations. A staging brand must not accidentally publish to production IDs or submit real financial actions. Seeded sample pages use synthetic non-personal records and disabled/explicit demonstration actions.

OPS-002. CI builds must install locked dependencies, run server/editor/public-renderer checks, validate all registered module schemas and examples, and produce versioned software artifacts. Content schemas and renderer compatibility are release assets. Record commit, dependency versions, schema versions and migration plan in release metadata.

Database changes use an expand/migrate/contract sequence when needed: add compatible structures, deploy code that can coexist, migrate data in bounded jobs, verify, then remove obsolete structures in a later release. Do not run irreversible production data deletion as an implicit deployment step. Backups and a validated restoration path precede destructive migrations.

OPS-003. Deployment must configure workers and the scheduler explicitly. Verify each required queue with a real benign job and verify the scheduler claims a due fixture in staging. A configured command in a dashboard is not evidence that jobs are being consumed. Public delivery should remain functional while admin workers restart.

Use health endpoints that distinguish process liveness, database readiness, object-storage access, worker freshness, scheduler freshness and publication backlog. A public simple health response must not disclose connection strings or internal service inventories.

## Backup, restore and service targets

OPS-004. Proposed initial recovery targets are RPO 15 minutes for authoritative database state and RTO four hours for the management/publication service. They require provider capability confirmation and a restore drill before being called achieved. Published artifact recovery and independent public-delivery availability should be tested separately.

Back up the relational database with the selected point-in-time or equivalent capability, retain immutable object versions needed by live/history references, and keep infrastructure/configuration definitions in version control. Storage/version retention settings must match the published-history policy. A database-only backup does not recover images or built page artifacts.

OPS-005. Run a staging restore drill before launch and at an owner-approved recurring interval. Restore to isolated storage, verify row counts and scoped access, resolve live-release references, check representative media, render selected pages, and verify no outgoing production integrations are activated. Record elapsed recovery time and actual recovery point.

OPS-006. Establish explicit service objectives after the first load test. Proposed initial budgets include a small loader separate from editor code, lazy loading for below-fold media, optimized image variants, bounded JSON documents and no synchronous connector calls on the critical public render path. Performance tests must declare region, network profile, device, page fixture, media sizes, concurrency and cache state.

Do not claim every page meets a timing goal simply because a minimal page does. Test a normal homepage, a maximum supported module page, a large promotion collection, an Amharic page, and a page with an expanded guide at the supported widths. Measure layout shift and interaction responsiveness as well as initial loading.

## Monitoring and incident procedures

OPS-007. Alert on repeated publication failures/conflicts, growing job age, missing worker/scheduler heartbeats, upload/processing rejection spikes, elevated public delivery errors, stale connectors, object-store failures and unusual authorization denials. Alerts must identify the affected brand/release without exposing user-submitted content.

A publication incident runbook follows this order: identify last known good live release; stop or cancel only the affected queued activation; inspect durable job and release state; restore the intended pointer through the normal audited rollback mechanism if needed; invalidate the live lookup; verify representative pages and exact footer/media versions; then investigate failed workers or dependencies.

A media incident must distinguish upload rejection from missing published bytes. For missing published variants, recover the exact immutable object from storage/version backup or publish a reviewed replacement. Do not overwrite a known versioned URL with different bytes and assume caches will update consistently.

A connector incident disables or degrades only the affected feature according to its freshness policy. A host integration incident uses its registered fallback and can disable the affected adapter without taking down static page content.

OPS-008. A software rollback selects a compatible application/renderer build and verifies database compatibility. A content rollback creates a new release of prior content snapshots. Document which one an operator needs; mixing them can produce a functioning server that renders the wrong content or the correct content with an incompatible renderer.

## Operational acceptance

SEC-015. Acceptance must include permission-boundary tests, CSRF/session handling, rich-text/SVG validation, upload type/size/decoder limits, SSRF prevention, origin/source message rejection, private-preview separation, redacted logs and generic-form idempotency. Use established defensive testing methods without weakening production controls.

OPS-009. Acceptance must include worker/scheduler consumption, idempotent retried publication, recovery after a pointer-switch notification failure, a failed shared-footer build leaving the current release unchanged, restoration of database plus media, and a host-embed failure showing its defined fallback.

All these implementation tests are initially NOT RUN. Owners must record evidence and outstanding exceptions before production acceptance. Code inspection and successful document generation are not substitutes for these operational tests.

## Technical references

Laravel validation: https://laravel.com/php/docs/validation . Laravel file storage: https://laravel.com/php/docs/filesystem . OWASP File Upload Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html . OWASP SSRF Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html . MDN postMessage: https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage . These are engineering references; required legal policy wording and provider-specific permissions remain owner/vendor decisions.
