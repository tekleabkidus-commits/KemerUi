# Local evidence, 21 December 2026 UTC

Candidate 80de43d on work. Frontend and tooling checks ran at c1c3b0b between 11:49 and 11:50. The later commits changed backend audit, conflict handling and tests only. Backend suite, service probe, mobile browser and restore reran at 80de43d between 11:52 and 11:54. The machine ran Debian 13, PHP 8.4.27, PostgreSQL 17.12, Redis 7, Node 24.22.3, Chromium 156.0.8078.79 and FFmpeg 7.1.5. Local disk and synthetic records only.

| Command | Result | Scope |
|---|---|---|
| composer validate --no-check-publish and composer check-platform-reqs | PASS | Composer 2.11.4, installed PHP extensions |
| php artisan migrate and php artisan migrate:status | PASS | Three framework migrations plus two CMS migrations on development PostgreSQL |
| php artisan cms:check | PASS | Database version, private write/read/delete, real queue and cache round trip |
| php artisan schedule:run and php artisan schedule:work | PASS | Scheduled callback observed, including 11:53 UTC. No real production timing proof |
| php vendor/bin/phpunit --colors=never | [PASS](evidence/phpunit.txt) | 22 tests and 619 assertions. kemer_test with sync jobs, mocked storage for publication and controlled failures |
| npm run build | [PASS](evidence/build.txt) | TypeScript and Vite. Lucide client-directive warnings. Public JS chunks total about 85 kB gzip. Loader gzip measured 1326 bytes |
| npm test | [PASS](evidence/catalogue.txt) | 28 server rendering smoke tests using the 86 variant names and examples, checking output selector and no injected footer |
| node tests/responsive.mjs | [PASS](evidence/responsive.txt) | Synthetic rendered sections, document scroll width at 320, 360, 390, 430, 768, 1024, 1440. EN and AM with fallback, one expanded Amharic heading. Popup Escape restores focus. No claim of translated copy throughout, real image fit, independent mobile device or screen-reader testing |
| KEMER_TEST_LOCAL=yes npm run browser | [PASS](evidence/browser.txt) | Real login, brand creation, hero draft, 390px editing and autosave, private preview creation/revocation, publication, public heading, two 320px same-origin frame placements resizing and remounting. Browser test uses an interactive UI and worker. It leaves synthetic records |
| time bash scripts/restore-local.sh | PASS, limited | Final local database copy kemer_restore_1797854003. Role/owner and live pointer comparison plus 6 artifact byte comparisons in 1.373 seconds. No production files, real incident, large media library or managed-store restore |

## Evidence map

- tests/Unit/ContractTest.php loads 29 complete example documents and rejects invalid variant keys. CatalogueTest checks all IDs, defaults, counts and per-family variant uniqueness. These checks do not prove field behavior.
- tests/Feature/PublishTest.php test_full_catalogue_page uploads a generated PNG and a short synthetic H.264 MP4. It publishes approved manual data, a form definition and destinations. It saves and reloads a single page with 28 families and verifies their type keys in the published embed response. This exercises one example per family. It does not test every edit or variant combination. No provider was called.
- BootstrapTest, BrandTest, DraftTest, ResolverTest and MediaTest cover owner creation, staff isolation, revocation, missing and stale ETags, invalid input, footer modes, spoof rejection, image widths and unauthorized access. test_queued_membership_recheck checks a revoked publisher at activation. test_graph_limits checks 100 vs 101 and depth three vs four.
- The remaining tests in PublishTest cover failed second artifact writes, stale review, late and superseded schedules, overlapping queued candidates executed sequentially, rollback, footer reassignment, shared and pinned uses, rejoin, preview expiry and revocation, immutable manual data, form consent, duplicates and access. A real concurrent multi-worker race and worker kill have not been exercised.
- Early development failures included missing PHP dependencies, a rejected vulnerable SVG library, a loader 404 with the plain PHP server, a fixture MIME mismatch and a broken CSS lookup in the width harness. The final run used the verified Debian packages, rasterization, Laravel router, file byte detection and Vite manifest imports.

## Evidence boundary

[Acceptance register](ACCEPTANCE_TESTS.csv) tracks original scenarios. PASS requires the specific scenario. NOT RUN includes scenarios with only partial checks. BLOCKED identifies a required external input. No omitted row is treated as accepted. The configuration, logs and measurements describe the local build. Remote CI, S3, real email, partner hosts, provider data, production restore, accessibility audit and deployment were not verified.

Lockfile SHA-256 values

- composer.lock 5dc7257fc23d3eb1e37a36642ee5275bae76bd5770567c52ae11ef348f870073
- package-lock.json 3b35ec141ef5eaae1a5f623a61887651086402d40efe63c98ac8225795fdcc65
