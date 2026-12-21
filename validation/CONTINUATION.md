# Local verification after 96dd2bb

The work branch matched the supplied handoff. Original specification text, the 232 requirement IDs and all 175 test IDs were compared to the attachment. No later changes existed when this run began. The original 12 passes were reviewed against their test methods and the suites were rerun. The initial checkpoint rerun had 22 tests and 637 PHP assertions, 28 render passes and two successful locale width runs. The previous record of 619 assertions is historical.

## Candidate 4465c89

The full local suite used the environment described below. The owner journey used the development HTTP server, PostgreSQL, Redis and the queue worker. Requests were confined to loopback. The generated public pages and iframes used synthetic fixture content. The new tests retain two separately authenticated editor sessions. They read back both the original and recovered copy from storage. The following logs were captured from the committed code.

| Command | Observed result |
|---|---|
| php vendor/bin/phpunit --colors=never | [45 tests and 1,378 assertions](evidence/4465c89/phpunit.txt) |
| php artisan cms:check | [PostgreSQL, private files, queue and cache](evidence/4465c89/services.txt) |
| php artisan cms:integrations | [External setup absent](evidence/4465c89/integrations.txt). Configuration only |
| npm run build | [TypeScript and Vite passed](evidence/4465c89/build.txt) |
| npm test | [28 family smoke tests](evidence/4465c89/render.txt) |
| node tests/behaviors.mjs | [35 assertion groups](evidence/4465c89/behaviors.txt) |
| node tests/responsive.mjs | [86 variants at seven widths in two locale modes](evidence/4465c89/widths.txt) |
| KEMER_TEST_LOCAL=yes npm run browser | [Authentication, publication, three footer modes, mixed frames, resize, fallback and cleanup](evidence/4465c89/lifecycle.txt) |
| KEMER_TEST_LOCAL=yes node tests/staff.mjs | [Mobile editor denial, two-session conflict, network and offline retry](evidence/4465c89/staff.txt) |

The first staff retry attempt exposed a hidden Retry button after network failure. The corrected test passed after the UI normalized errors. Initial delivery runs needed a shared Playwright context and a text locator that allowed the adjacent version label. The first template version schema check failed on the page_info envelope. Initial media preflight code let a temporary file expire before reading it. Each was corrected before the full run. The evidence for AT-M11-02 covers keyboard order only. AT-M12-01 covers missing media only. Both full cases have been reopened.

## Candidate 092df0a

Use the repository root with PHP 8.4.27, Laravel 13, PostgreSQL 17.12, Redis 7, private local storage, Node 24, Chromium and Playwright. This is a disposable cloud development deployment. No authorized staging host was supplied. Tests use the supplied synthetic documentation fixtures and no customer data. Laravel notifications were intercepted in tests. The development array mail transport discards mail.

| Command | Result and retained evidence |
|---|---|
| php vendor/bin/phpunit --colors=never | [34 tests and 981 assertions](evidence/092df0a/phpunit.txt) using kemer_test |
| php artisan cms:check | [PostgreSQL, object write/read and Redis worker probe](evidence/092df0a/services.txt) |
| npm run build | [TypeScript and Vite succeeded](evidence/092df0a/build.txt). Vite warns about discarded use-client directives in Lucide. |
| npm test | [28 render smoke tests](evidence/092df0a/render.txt) |
| node tests/behaviors.mjs | [35 focused Chromium checks](evidence/092df0a/behaviors.txt). Synthetic documents, controlled clock, local bundled renderer and no live feed. |
| node tests/responsive.mjs | [Two locale runs at seven widths](evidence/092df0a/widths.txt). The UTF-8 harness includes Amharic hero copy and English fallback elsewhere. |
| KEMER_TEST_LOCAL=yes npm run browser | [First run](evidence/092df0a/lifecycle-first-attempt.txt) stopped on a null iframe document during transition. The test-only correction at 073eeec waits for documentElement. See the [rerun](evidence/092df0a/lifecycle.txt). |

The browser journey creates a random test workspace and staff account in the local development database. Start a matching HTTP server, scheduler and Redis queue worker using README.md. Use a clean disposable database and storage for CI. Do not point the browser journey at production. Screen-reader and touch device qualification, hosted CI, production restore and load gates remain open.

## Evidence boundaries

The detailed register references assertion groups in tests/behaviors.mjs, tests/responsive.mjs, tests/browser.mjs and named methods in tests/Feature. A full module case requires the entire family matrix, including invalid data, variants, reloading after save, publication and an independent embed. Generic renderer and width checks only demonstrate the explicitly asserted conditions. See [variant tracking](VARIANTS.csv). NOT RUN means the complete scenario has no qualifying execution. The expected_result column is the case-specific test instruction, supplemented by procedure and the source chapter. Test the configured host and staging gates separately.

## External prerequisites

| Service and owner | Implemented locally | Missing input and verification after provisioning |
|---|---|---|
| SMTP, operations and identity administrators | Framework notifications, reset links and 48-hour invitation acceptance | Provide verified sender, host, port, TLS policy, secret and controlled mailbox. Configure MAIL_* and APP_URL. Issue an invite and a password reset to controlled recipients, verify delivery, single use, expiry, revocation and MFA persistence. Inspect bounced delivery and redacted logs. |
| Object storage, operations | Flysystem local and S3 support, private temporary grants, inspected bytes, generated variants and private artifacts | Provide isolated bucket, IAM, region, endpoint, encryption, versioning and backup policy. Set FILESYSTEM_DISK=s3 and AWS_* via secret manager. Run cms:check. Upload an image, publish and withdraw it, verify originals deny anonymous reads, inject staging write failure, then restore a retained release into an isolated bucket. |
| Data sources, data owner and vendor | Connector configuration, exact allowlist and normalized dataset guard. Manual snapshots work. No vendor access or network adapter installed. | EXT-07 requires approved transport, payload contract, authentication, quota, freshness, masking and sandbox. Implement the reviewed adapter. Inject invalid, oversized and private vendor payloads before projection, test stale/empty/outage/recovery and confirm observation time is preserved. T-DATA-01 and T-DATA-02 remain externally gated for vendor transport. |
| DG Builder and native actions, host integration team | Placement approval, exact-origin CSP, publication-bound action registry, resize protocol and fallback | Supply EXT-04 host origin, field type, staging access and CSP plus EXT-05 adapter contract and EXT-06 distinct approved destinations. Install two snippets on staging, check direct and blocked origins, navigation teardown, native allowed and denied actions, deposit and withdrawal separately. Test T-EMB-06 and T-EMB-07 on mobile devices. |
| Map and media providers, content owner | Address and directions fallback, uploaded video and caption pipeline | Supply approved providers, embed policy, licensed media, test identifiers and access. Verify successful loading and denied access with fallback text and no location prompt. |
| Operations, security and legal owners | Private drafts, session and publication checks, CI definition, local diagnostics | Provide authorized staging URL, test identities, recovery authority, HTTPS, monitoring, backups, retention, translations and legal approvals. Run docs/OPERATIONS.md staging gates, accessibility review, realistic concurrency, restore and failure drills before release approval. |

