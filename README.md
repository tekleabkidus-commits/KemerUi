# KemerUi

Kemer Studio is a local implementation of the Modular CMS v1 specification. See [implementation status](IMPLEMENTATION_STATUS.md) for acceptance limits and [deployment](docs/OPERATIONS.md) for release gates. No public deployment or default account is included.

See the [development support matrix](docs/SUPPORT.md) for tested versions, service prerequisites and pending approvals.

## Deploy the isolated test

Use [Laravel Cloud setup](docs/LARAVEL_CLOUD.md), the [candidate evidence](validation/HOSTED_TEST.md) and the [tester checklist](docs/HOSTED_TEST_CHECKLIST.md). The following Docker commands are for local development only.

## Start locally

For the media worker use Linux with Python 3, /proc and PHP POSIX support. Use Node 24 with npm, PHP 8.4 with Composer 2, PDO PostgreSQL, GD, intl, curl, XML, mbstring, zip, fileinfo, FFmpeg with H.264 and ffprobe, Docker and OpenSSL. Commands below assume the project root. On the provided Debian 13 amd64 cloud computer, this optional setup installs PHP and Composer under the ignored .runtime directory.

```bash
bash scripts/debian-tools.sh
source .runtime/activate
```

In subsequent shells with that runtime, only repeat the source command. First inspect the existing configuration, database volume, private files and live pointers without displaying secrets. If any state survives, follow [recovery](docs/RECOVERY.md) and retain the matching key. Only for a confirmed empty, isolated development installation run the following once.

```bash
bash scripts/services.sh
composer install --no-interaction
php artisan key:generate
php artisan migrate
php artisan migrate:status
php artisan cms:audit-placements
npm ci
npm run build
php artisan cms:owner your-address@example.org "Editorial team"
```

Replace the email before running. The prompt accepts a private password of at least 14 characters. Each call creates a **new workspace** with a new owner. There is no public registration. Never rotate APP_KEY as a routine setup step on an existing installation. Encrypted sessions and submissions depend on it. The setup script creates .env only when absent, generates a local database password, and starts PostgreSQL and Redis on loopback ports 5432 and 6379. It expects those ports and the container names kemer-db and kemer-cache to be reserved for this project. For existing infrastructure, copy .env.example to .env and configure isolated production and test databases manually instead.

Run in three terminals with the same PHP and Node paths.

```bash
bash scripts/serve.sh
php artisan queue:work --tries=2 --timeout=75
php artisan schedule:work
```

The server listens on 127.0.0.1 port 8000. Use /admin. Rebuild assets with npm run build after frontend changes. Restart long-running workers after a code or configuration change. Stop foreground commands with Ctrl+C. Stop local services with docker stop kemer-cache kemer-db and resume with bash scripts/services.sh. Create an owner for your own workspace before first sign-in.

## Make a page and show it on another website

1. Open `/admin`, choose **Pages → New page**, type a name and pick a starting layout.
2. Click a text on the page to change it. Sections are on the left, their settings on the right. Changes are saved while you work.
3. Press **View** (the eye) to see the finished page on a phone, tablet or desktop. Visitors see nothing yet.
4. Press **Publish**. Parts the page needs, such as a new shared section, the links and the brand look, go live with it.
5. Press **Share**, allow the address of the website once, and copy the script of this page:

```html
<script async src="https://your-cms.example/embed/v1/loader.js?page=PAGE-ID"></script>
```

Put that line where the page must appear. Every page has its own script. It never changes, so later versions appear without touching the website again. The other places of the Studio and the rules behind each step are described in [Studio](docs/STUDIO_UI.md). Nothing may depend on the domain of the website: see [When a domain changes](docs/DOMAINS.md).

## Recover interrupted work

Before starting the scheduler verify migrations 000010 (leases), 000011 (reviews and delivery receipts) and 000012 (placement and event scope). Restart workers with matching code and assets. The scheduler retries lost publication and media dispatches and pending local release markers and optional purge receipts. Use `php artisan cms:inspect-release BRAND_UUID --inventory` for a read-only audit. See [the recovery procedure](docs/OPERATIONS.md#dispatch-and-artifact-reconciliation) for interpretation and escalation. Keep the existing APP_KEY with any retained encrypted state.

## Verification

Run only on isolated development data. PHPUnit refreshes the kemer_test database. Never point it at a shared database.

```bash
composer check-platform-reqs
php artisan cms:check
php artisan cms:integrations
php vendor/bin/phpunit --colors=never
npm run build
npm test
python3 scripts/check-registers.py
```

The browser checks use Chromium at /usr/bin/chromium or CHROMIUM. These two need only the build:

```bash
node tests/behaviors.mjs                      # KEMER_OVERLAYS=yes adds popups and sticky bars
node tests/responsive.mjs
node tests/embed-loader.mjs
node tests/embed-fit.mjs                       # KEMER_UI_OUTPUT names a directory for pictures
node tests/studio-motion.mjs
```

The Studio checks need the disposable brand of `tests/studio-fixtures.php` and a server on it. [The CI job](.github/workflows/check.yml) shows the exact steps for `studio-pages`, `studio-publish`, `studio-places`, `studio-settings`, `studio-brands`, `studio-promo`, `studio-personal`, `studio-promo-site` and `studio-accounts`.

The checks of public pages create synthetic workspaces and releases in a local database with `APP_ENV=local`. Start the app first and set KEMER_ORIGIN when it is not on port 8000:

```bash
export KEMER_TEST_LOCAL=yes
php tests/concurrency.php                     # with the local scheduler stopped
for check in hero slider families video contrast evidence rank-refresh collections content placements; do node "tests/$check.mjs"; done
node tests/placements.mjs sticky
for layout in stacked two_column compact; do node tests/forms.mjs "$layout"; done
node tests/load.mjs                           # without competing work
```

`collections.mjs` and `content.mjs` accept group names, for example `node tests/content.mjs images movies`. KEMER_SCREENSHOTS names an existing directory for mobile and desktop captures.

These drills start their own disposable PostgreSQL and Redis with Docker: `tests/queue-drill.sh`, `tests/form-races.sh`, `tests/encrypted-restore.sh`, `tests/store-drill.sh`, `tests/shared-limit.sh`. `scripts/restore-local.sh` restores a copy of the development database while nothing writes to it.

See the [requirements](validation/Modular_CMS_Requirements.csv), the [acceptance register](validation/ACCEPTANCE_TESTS.csv) and the [evidence](validation/CONTINUATION.md). Differences between the contracts and the running system are recorded in the status file.
