# Current public continuation through 3c4804e

**128 PASS, 4 BLOCKED, 43 NOT RUN** out of 175. **26 locally qualified variants** across M01–06, M08 and M09. All 28 families and 86 variants remain in the catalogue. The 60 other layouts retain their original smoke or partial evidence. The [232 requirements](SUMMARY.md) include 30 implemented, 198 in progress, two not started and two blocked. No production release is approved.

- **91b719a** checks section and popup IDs in direct draft and live consumers, and verifies the expanded module or page plus footer before release. Registry aliases retain their target. The tests include a rejected destination update with the prior published dialog intact. Time, locale and device visibility and indirect draft consumers still need review.
- **97917b4 and 837a0ee** isolate the responsive fixture assets from a local HTTP server and distinguish the standalone guide from a closing payment dialog. GitHub Verify failed on b0145b8 in the combined browser step and on 97917b4 when the guide selector matched two elements. [Hosted Verify passed at 837a0ee](https://github.com/tekleabkidus-commits/KemerUi/actions/runs/50835149859) with [recorded steps](evidence/3c4804e/ci-837a0ee.txt). The support matrix, staging and independent operational review remain open.
- **3c4804e** displays plain localized tournament terms and complete currency strings, applies campaign dates, checks ready images and requires recorded rights for game artwork. There is no independent license verification. The horizontal rail supports manual controls and tab focus. Missing destinations cannot launch an action. Demo addresses were inspected locally. The curated gallery uses synthetic records and the shared renderer. Gallery data is illustrative and does not exercise upstream services.

| Local run on the 3c4804e implementation | Result |
|---|---|
| `KEMER_TRACE_CONTRACTS=yes php vendor/bin/phpunit --colors=never` | [74 tests and 3,643 assertions](evidence/3c4804e/phpunit.txt). 95 distinct management successes verified out of 96. Also checked error envelopes on unauthenticated and foreign-brand requests, malformed JSON for all 43 operations with input, 400, 403, 409, 412, 415, 422 and 428 paths, replay after demotion, suspension and restoration. Live connector refresh is unavailable. |
| `KEMER_TEST_LOCAL=yes node tests/collections.mjs` | [T-M03 to T-M06](evidence/3c4804e/collections.txt) passed in local Chromium. Each layout covers minimum and maximum fixtures, nine invalid inputs, draft readback, publish, follower update, independent copy and removal, style reset, failed release isolation, seven widths, 360px iframe, English and Amharic, 200 percent type, expiry and interaction. M05 included ten tiers, terms and a 24-character amount. M06 used 60 items, mixed action targets, 16:9 logos and keyboard, touch and button checks. No wallet, host or vendor integration was invoked. |
| `npm run build`, `npm test`, `node tests/behaviors.mjs`, `node tests/responsive.mjs` | Build passed with third-party directive warnings. [28 family renders](evidence/3c4804e/npm.txt), [focused checks](evidence/3c4804e/behaviors.txt) and [two-language responsive fixtures](evidence/3c4804e/widths.txt) passed. |
| `KEMER_TEST_LOCAL=yes node tests/gallery.mjs` after rebuilding | [Viewer test](evidence/3c4804e/gallery.txt) and [gallery screenshot](evidence/3c4804e/gallery.png). Two languages, 86 variants, register labels, M05 prize tiers and terms, M06 controls, M03 sizes, style change and reset. No writes or external requests. |

[Mobile and desktop captures](evidence/3c4804e/) use filenames ending in the language and viewport width in CSS pixels. Reproduce by setting KEMER_SCREENSHOTS to an existing directory and running the collection test on disposable local data. The test also accepts group names navigation, promotions, tournaments and games. These images show the actual published module embed. They do not establish screen reader, physical device, cross-origin host or production acceptance. T-DATA-01/02 and T-EMB-06/07 remain blocked. See [current next tasks](../IMPLEMENTATION_STATUS.md#11-continuation-record).

# Earlier public checkpoint through 253ffbb

Public main began at 175281a with 124 cases and 14 layouts passed. The new counts are **126 PASS, 4 BLOCKED and 45 NOT RUN** across 175 cases, with **20 of 86 variants** locally qualified in six of 28 families. The new register entries use their public test commit directly. Historical evidence and its [mapping](COMMIT_MAP.csv) are unchanged.

The environment was a fresh synthetic installation with PHP 8.4, PostgreSQL 17, Redis, private local files and Chromium 156. No schema or dependency upgrade was required. The build passed with third-party directive warnings. The local storage, database and queue probe passed. Use README.md to reproduce the services. Browser seed scripts require an isolated local database.

| Work and command | Evidence and limits |
|---|---|
| ed400e8 and bd8c9f9, `KEMER_TRACE_CONTRACTS=yes php vendor/bin/phpunit --colors=never` | [70 tests and 3,321 assertions](evidence/253ffbb/phpunit.txt). Success status, schema or empty body, request ID and cache policy for 95 of 96 operations. All operations exercised for 401 and all brand routes for out-of-scope 404 with the error schema. Includes stale review, conflicts, retry receipts, reviewed releases, recovery of missing original bytes and preserved download selection. Live refreshConnector success is blocked. These tests do not exhaust every failure or race. |
| `KEMER_TEST_LOCAL=yes node tests/roles.mjs` | [Five roles and two workspaces](evidence/253ffbb/roles.txt) on the ed400e8 implementation. HTTPS to Telegram change and reload for Owner and Administrator. Read-only roles and denied direct actions verified. PHP tests cover local address and media checks, consumer inventory and sanitized denial logs. No external link was followed to claim approval. |
| 253ffbb, `KEMER_TEST_LOCAL=yes node tests/collections.mjs` | [T-M03 and T-M04](evidence/253ffbb/collections.txt). Per layout, minimum and maximum data, nine invalid fixtures, draft write and readback, linked changes, independent copy, removal, style reset and previous output retained after rejected publication. Published pages and embeds in English and Amharic at seven widths plus a 360px frame, text at 200 percent, interaction and time changes. Fixed narrow pill wrapping. [Rail](evidence/253ffbb/rail-am.png) and [carousel](evidence/253ffbb/cards_carousel-en.png) examples. |
| `npm run build` then `KEMER_TEST_LOCAL=yes node tests/gallery.mjs` | [Viewer journey](evidence/253ffbb/gallery.txt) and [screenshot](evidence/253ffbb/gallery.png) after rebuilding with the new register. All layouts use the production Page component with sample data. M03 viewport changes, color and reset were exercised. No writes or outbound calls. This is smoke evidence only. |
| `npm test`, `node tests/responsive.mjs`, `node tests/behaviors.mjs` | [28 family renders](evidence/253ffbb/npm.txt), [86 layout fixtures in both languages](evidence/253ffbb/widths.txt), [focused interactions](evidence/253ffbb/behaviors.txt). These do not qualify other layouts. |

T-DATA-01, T-DATA-02, T-EMB-06 and T-EMB-07 remain blocked. B00 hosted CI and support review, physical devices and assistive technology, external approvals, secure service configuration, restore and failure drills remain open. No staging or release acceptance.

# Local verification after 96dd2bb

The work branch matched the supplied handoff. Original specification text, the 232 requirement IDs and all 175 test IDs were compared to the attachment. No later changes existed when this run began. The original 12 passes were reviewed against their test methods and the suites were rerun. The initial checkpoint rerun had 22 tests and 637 PHP assertions, 28 render passes and two successful locale width runs. The previous record of 619 assertions is historical.

## Historical verification at dc6bd5e

The 175 cases comprise **124 PASS, 4 BLOCKED and 47 NOT RUN in full**. The register gained T-M02 and retains all previous case IDs. [Four families and 14 layouts](VARIANTS.csv) meet local QA-003. The remaining 24 families and 72 layouts have partial evidence. The product is still a local development candidate. No staging account or hosted pipeline was used.

| Local command or change | Observed evidence |
|---|---|
| f961416, php vendor/bin/phpunit --colors=never | [63 tests and 2,935 assertions](evidence/f961416/phpunit.txt). BrandLifecycleTest checked password, role and scope, stale plan, explicit withdrawal, cancellation of scheduled and queued work, old preview, manifest, standalone, page and module embed, placement, file access, private restore and explicit republication. [Render regression](evidence/f961416/npm.txt) passed. |
| 3325208, KEMER_TEST_LOCAL=yes node tests/roles.mjs | [Five mobile role journeys](evidence/3325208/roles.txt) on the f961416 server. Two synthetic workspaces, four assigned staff and an owner using Chromium at 390 px. Tested invitation and destination denial, active permissions, invalid scheme, HTTPS save and reload, expiry, renewal, revocation, archive and restoration. The local array mailer made no deliveries. |
| dc6bd5e, KEMER_TEST_LOCAL=yes node tests/slider.mjs | [Three banner slider variants](evidence/dc6bd5e/slider.txt), valid minimum and full, maximum length, 51 invalid cases, edits and published followers, copy and removal, independent embeds, failed dependency publication, two languages at seven widths. Keyboard, pointer and browser touch events, previous and next, optional dots, 5-second timer, focus and hover pause, transitions, one eligible slide and fully expired cases passed. No physical touch device was used. |
| dc6bd5e, npm run build, npm test and php vendor/bin/phpunit --colors=never | [TypeScript and Vite build](evidence/dc6bd5e/build.txt) passed with Lucide directive warnings. [28 render tests](evidence/dc6bd5e/npm.txt) and [63 tests and 2,935 assertions](evidence/dc6bd5e/phpunit.txt) passed. |
| dc6bd5e, node tests/behaviors.mjs and node tests/responsive.mjs | [Interaction checks](evidence/dc6bd5e/behaviors.txt) including expiry and reduced motion, [86 fixtures in each locale](evidence/dc6bd5e/widths.txt). Existing screen reader and vendor exclusions still apply. |
| dc6bd5e, KEMER_TEST_LOCAL=yes node tests/hero.mjs | [Five hero variants](evidence/dc6bd5e/hero.txt) rechecked after sharing publication and visual rules with sliders. |

KEMER_TEST_LOCAL=yes node tests/scopes.mjs [passed again](evidence/dc6bd5e/scopes.txt) on dc6bd5e after the staff screen refresh and scope changes. A suspended user lost API and open-screen access. The initial negative link and privileged origin change checks also passed.

An initial archive fixture failed because the module lacked a translation required by the brand. The test now publishes the intended one-language settings before checking withdrawal. A streamed-file assertion was corrected to use the HTTP response method. The first role run timed out waiting for the revoked rows after successful database revocation. The staff screen now limits refreshes to membership, invitations and ownership and prevents overlapping polls. The browser wait allows 40 seconds on the local server. The complete five-role rerun passed. The first slider fixture used an unsupported typography size and was corrected to a supported design value. The final fixture exercised the same schema as the application.

Historical sections below preserve earlier runs. Refer to [the current checkpoint](../IMPLEMENTATION_STATUS.md#11-continuation-record) and [external prerequisites](#external-prerequisites) to resume.

## Studio navigation at 022c54e

The UI now preserves a brand URL across password sign-in and MFA enrollment or verification. A user who lacks permission sees a neutral access message and can return to the studio explicitly. [Chromium scope evidence](evidence/022c54e/scopes.txt) from KEMER_TEST_LOCAL=yes node tests/scopes.mjs covers two workspaces, the Viewer, an unrelated account and a brand Administrator. Tested inaccessible deep links, hidden staff controls, denied writes, administrative escalation and origin changes, permission refresh after suspension and server denial. This re-verifies T-AUTH-03. The latest UI build [passed](evidence/022c54e/build.txt). Composer [platform checks](evidence/022c54e/platform.txt) and [service diagnostics](evidence/022c54e/services.txt) passed. The prior full PHP run applies to the unchanged server code. The additional navigation test used a 390 px Chromium viewport. Hosted and physical device checks remain outstanding.

## Application 9bd4d0b and CI changes in 01947a9

Local results through this checkpoint are **123 PASS, 4 BLOCKED and 48 NOT RUN** out of 175. There are no outstanding failed executions counted as passes. A case with partial assertions stays NOT RUN until all conditions have been exercised. Requirement implementation status is separate from the linked test coverage. The 11 qualified layouts are listed below and in VARIANTS.csv. Two additional form scenarios now have evidence. Full M26 acceptance still requires assistive technology and the complete layout matrix.

| Command or procedure | Local evidence |
|---|---|
| php artisan migrate:status, php artisan cms:check, php artisan cms:integrations | [Migrations applied](evidence/9bd4d0b/migrations.txt), [services](evidence/b13d64e/services.txt), [configuration gaps](evidence/b13d64e/integrations.txt). No staging secrets were supplied. |
| php vendor/bin/phpunit --colors=never | [61 tests with 2,817 assertions](evidence/9bd4d0b/phpunit.txt) on PHP 8.4.27 and PostgreSQL 17. BrandSetupTest exercises local blank state, pagination, scope denial, provider and link checks, strict rejection, resolved media alt and body values, changes to default language and immutable authored content. FormLifecycleTest exercises receipt, encrypted inbox, conflict and burst behavior, canonical option validation, incompatible publication, rollback, acceptance policy, disabled pages and archived forms. |
| npm run build, npm test, node tests/behaviors.mjs, node tests/responsive.mjs | [Build](evidence/b13d64e/build.txt), [28 renderer smokes](evidence/b13d64e/render.txt), [interactions](evidence/b13d64e/behaviors.txt), [two locale runs](evidence/b13d64e/widths.txt). The later changes in 9bd4d0b affect form acceptance only. |
| KEMER_TEST_LOCAL=yes node tests/forms.mjs | [Browser receipt and localization test](evidence/9bd4d0b/forms.txt). A temporary PHP process on loopback enables the private inbox for synthetic submissions. Chromium sends an invalid option to the real endpoint and verifies rejection. The next valid response is dropped after acceptance. Unchanged retry returns the original receipt. Localized submissions use one canonical key. The PHP test checks throttling across requests. The browser test does not verify a distributed limiter. |
| KEMER_TEST_LOCAL=yes npm run browser | [Mobile brand setup, English and Amharic field paths, private preview, public language selection, publication, footer modes, mixed embeds, clone review and authenticator replacement](evidence/9bd4d0b/lifecycle.txt). |
| KEMER_TEST_LOCAL=yes php tests/concurrency.php | [Publication contention and crash recovery rerun](evidence/b13d64e/concurrency.txt). |
| python3 scripts/check-registers.py | All 232 requirement IDs, 175 case records, 28 families and 86 variants matched. The hosted workflow now includes this check and both Chromium fixture suites. Hosted execution remains NOT RUN. |

The new full cases since 1f888fc are T-LOC-01, T-FORM-01, T-FORM-02, AT-M26-01 and AT-M26-02. An initial scope fixture ran as the second brand owner and was corrected to restore the original actor before the denial check. An initial published-link test appended a second locale parameter. The corrected test replaces the existing value. The form fixture exposed a PHP array-to-object conversion when resolving fallback, corrected by copying just the document and footer. A dropped-response browser test stalled while trying to inspect an unread response. The client now reads and validates the receipt before acknowledging it. Failure simulation is limited to the first accepted English response. Delivery ends at the encrypted local inbox. No external form, SMTP, S3, host or provider service was contacted.


## Candidate 5c79b80 and checks through 9adad87

The local environment remained PHP 8.4.27, PostgreSQL 17.12, Redis 7, private local files, Node 24 and Chromium 156. The tests seeded synthetic accounts and data. The application changed after 3ea3c24. Previous passes remain historical results at their recorded commits. This continuation focused re-verification on authentication, administration, hero layouts, shared releases and rollback. No external service, real mailbox, staging, production, physical-device or assistive technology acceptance is implied.

| Procedure | Observed result |
|---|---|
| php vendor/bin/phpunit --colors=never | [54 tests and 2,585 assertions on d298156](evidence/d298156/phpunit.txt), [56 tests and 2,663 assertions on 5c79b80](evidence/5c79b80/phpunit.txt). AccessTest includes fresh-factor replacement, invitation privilege and renewal checks. BrandCopyTest covers isolation, new IDs, private storage rollback, owner scope, stale reviews and replay. SharedGraphTest covers cycle, depth and size limits and missing artifact rollback on both paths. |
| php artisan cms:check and php artisan cms:integrations | [Database, queue, cache and storage passed](evidence/5c79b80/services.txt). [Unconfigured services](evidence/5c79b80/integrations.txt) remain unverified. |
| npm run build and npm test | [TypeScript and Vite passed with directive warnings](evidence/5c79b80/build.txt), [28 rendering smoke tests passed](evidence/5c79b80/render.txt). |
| node tests/behaviors.mjs and node tests/responsive.mjs | [Focused behavior groups](evidence/5c79b80/behaviors.txt), [86 layout wrappers at seven widths in both locales](evidence/5c79b80/widths.txt). Existing limitations on screen-reader and integration cases still apply. |
| KEMER_TEST_LOCAL=yes npm run browser | [Owner enrollment, release, mixed embeds, private mobile brand copy and MFA replacement on d298156](evidence/d298156/lifecycle.txt). The 390 px copy preserved two pages, two footers and the default mapping, with no public release. |
| KEMER_TEST_LOCAL=yes node tests/staff.mjs | [Editor publication rejection, conflicts, offline recovery and publisher revocation](evidence/d298156/staff.txt). |
| KEMER_TEST_LOCAL=yes node tests/editor.mjs | [Two staff sessions, concurrent button edits, keyboard-only add, reorder and private preview, duplication, undo and redo](evidence/d3b4334/editor.txt). The live page kept the published link and original identity. |
| KEMER_TEST_LOCAL=yes node tests/rollback.mjs | [Following pages, independent copy, expired offer and page rollback in Chromium](evidence/5c79b80/rollback.txt). The test uses the local queue for the rollback. The initial fixture releases invoke the activation handler directly. |
| KEMER_TEST_LOCAL=yes php tests/concurrency.php | [Real lock contention and worker exit, followed by replay](evidence/5c79b80/concurrency.txt). |
| KEMER_TEST_LOCAL=yes KEMER_SCREENSHOT=/tmp/large-am.png node tests/hero.mjs | [Original five published hero variants](evidence/d298156/hero.txt) and [rerun including large text](evidence/9adad87/hero.txt). Reviewed the [320 px Amharic screenshot](evidence/9adad87/large-am.png). The test doubles authored font size from 20 to 40 px. This is a text scaling check and does not certify browser zoom or WCAG. |
| KEMER_TEST_LOCAL=yes node tests/families.mjs | [Three step guides and three FAQ layouts rechecked](evidence/9adad87/families.txt). |

### Corrections during verification

The initial brand-copy test referred to the wrong table for placements. Corrected it to integrations. Added an explicit mobile viewport reset before the wizard. The first hero fixture selected a size outside the schema and omitted defaults used in round-trip comparison. Chose a valid 20 px size and normalized defaults. Limited the variant selector to the inspector and the login readiness check to the first hero when multiple instances exist. The first rollback journey timed out waiting for the page list during concurrent browser work. The isolated rerun passed with a 60-second wait limit. Only successful full reruns count. The original 12 passes, the 109-pass checkpoint and this register are successive measurements of the same 175 cases.

Newly demonstrated full cases are T-M01, T-LOC-02, T-DRAFT-03, UX-A01, UX-A02, T-SHARE-01, T-SHARE-02, T-PUB-06 and T-PUB-09. The brand-copy and authenticator checks add coverage without adding new acceptance IDs. T-DATA-01, T-DATA-02, T-EMB-06 and T-EMB-07 are still BLOCKED as detailed in the external prerequisites below.

## Candidate 3ea3c24

Application code at 3ea3c24, responsive fixture correction at c5fc211, additional verification scripts at 55e5b6d. All evidence below used this same application build. Environment was local PHP 8.4.27, Laravel 13, PostgreSQL 17.12, Redis 7, private local Flysystem, Node 24.22.3 and Chromium 156.0.8078.79. Source data was synthetic. No staging, live vendor, mailbox or hosted CI tests were performed.

| Procedure | Actual local evidence |
|---|---|
| php vendor/bin/phpunit --colors=never | [47 tests and 1,503 assertions](evidence/3ea3c24/phpunit.txt), then [49 tests and 2,445 assertions](evidence/3ea3c24/phpunit-expanded.txt) with ContractCoverageTest at 55e5b6d. Anonymous requests covered 96 management operations. Foreign-brand requests covered all 92 brand-scoped operations. Both checks include error shape and request ID. Successful input and output conformance still needs a complete operation matrix. |
| php artisan cms:check and php artisan cms:integrations | [PostgreSQL, private store and queue](evidence/3ea3c24/services.txt) and [missing external settings](evidence/3ea3c24/integrations.txt). |
| npm run build and npm test | [TypeScript and Vite](evidence/3ea3c24/build.txt) with Lucide directive warnings. [28 render smoke checks](evidence/3ea3c24/render.txt). |
| node tests/behaviors.mjs | [49 focused assertion groups](evidence/3ea3c24/behaviors.txt). AT-M11-02 still lacks screen-reader testing and AT-M12-01 lacks provider rejection. Both are excluded from full passes. |
| node tests/responsive.mjs | [First attempt](evidence/3ea3c24/widths-first-attempt.txt) displayed 83 of 86 sections in Amharic. Three empty FAQs hid because the fixture set Amharic as the default despite relying on English fallback. [Corrected fixture](evidence/3ea3c24/widths.txt) uses English as the default, explicitly requests each locale and checks the translated headline, fallback question, overflow and Escape focus. |
| KEMER_TEST_LOCAL=yes node tests/families.mjs | [Six variant checks](evidence/3ea3c24/families.txt). Each starts from a persisted, published module and follows the same occurrence on a page. PHP checks typed minimum and maximum counts, invalid inputs, repeated items and versioned edits. Browser checks cover the published result. |
| KEMER_TEST_LOCAL=yes npm run browser | [Owner sign-in, enrollment, private preview, live release, interrupted response, all three footer modes, module and page embeds, keyboard resize, locale, origin rejection and teardown](evidence/3ea3c24/lifecycle.txt). |
| KEMER_TEST_LOCAL=yes node tests/staff.mjs | [Two-editor recovery, offline retry, mobile publication denial and live role change](evidence/3ea3c24/staff.txt). |
| KEMER_TEST_LOCAL=yes php tests/concurrency.php | [Competing workers and process termination](evidence/3ea3c24/concurrency.txt). An observed PostgreSQL lock wait proves actual overlap. A separate worker exited immediately after the pointer SQL statement, before commit. The old artifact still resolved and retry plus replay created one successful release. The test runs a local activation handler in each process. |
| bash scripts/restore-local.sh | [Restored 141 referenced object paths](evidence/3ea3c24/restore.txt). Compared the isolated database and copied private store with the synthetic source. The output omits local temporary directory and DB names. This does not qualify the production backup chain, key recovery, S3 or RTO/RPO. |
| KEMER_TEST_LOCAL=yes node tests/evidence.mjs | [Chromium, gzip measurements and frame checks](evidence/3ea3c24/screenshots.txt) at 55e5b6d. Local loader and renderer gzip sizes were 1,737 and 85,804 bytes. Critical media and field metrics remain unmeasured. |

### QA-003 family results

The local M08 step guide and M09 FAQ matrices combine tests/seed-families.php, tests/families.mjs, tests/behaviors.mjs, tests/delivery.mjs and PublishTest. Each of the six layouts was saved, reloaded, changed and republished. Checks cover ID order, independent duplication and removal, a reset color inheriting the theme, per-band padding, linked updates, failed publication isolation, both language modes, seven widths and public delivery. Browser checks use loopback with no external requests to destination services. Add, duplicate and remove use server document writes. The keyboard-only authoring journey is a separate open case. Empty sections hide in the renderer. Invalid answers and guide bodies fail publication. Optional guide screenshot failures preserve the written instructions. FAQs have no external data loading state. The guide dialog also has a keyboard focus test. Physical devices, screen-reader and other browser qualification remain open under QA-004.

- M08 covers vertical, cards and compact. The cards use a one-column mobile grid. Ordered steps follow saved IDs. The fixtures exercise 12 and 13 steps, image alternatives and removal, 200 percent long Amharic text and actions.
- M09 covers single_open, multiple_open and grouped. The fixtures exercise 50 and 51 questions, stale open IDs, empty and oversized answers, group headings outside controls, expanded state, control IDs, links, Enter, Space, touch and resizing. Screenshots show [390 English](evidence/3ea3c24/faq-390-en.png), [390 Amharic](evidence/3ea3c24/faq-390-am.png), [360 English frame](evidence/3ea3c24/faq-frame-360-en.png) and [360 Amharic frame](evidence/3ea3c24/faq-frame-360-am.png). Both 360 px frames were mounted inside a 1440 px host.
- The remaining families have individual evidence as recorded in the case register. A layout smoke pass confers no family acceptance. Recheck after any renderer, catalogue, editor, validation or publication change.

The initial M08 test fixture omitted the normalized decorative flag and used padding values outside the contract enum. The snapshot assertion omitted the schema default for expiry behavior. Tests now use the documented values and validate normalization before comparison.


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
