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

## Module gallery

Sign in, select a brand and open **Module gallery** at `/admin/brands/{brand}/gallery`. Choose a family, layout, width and language. Adjust colors and padding or reset the style. These illustrative examples use the shared renderer and local sample artwork. Changes stay in the preview. The register distinguishes browser smoke coverage from detailed local qualification. Use the editor and a private preview for actual brand content.

### Choosing a banner

Open **Design & motion** or search the module picker by code. The collection includes payment actions **P1–P5**, countdowns **C1–C5**, social channels **S1–S5** and floating actions **F1–F5**. Choose **Explore** to preview the banner in English or Amharic. Each selection starts with its matching animation. In **Motion**, choose another effect or **No animation**.

To update a saved module, select the module in the outline and enable **Combined banner** under **Design**. It switches to the corresponding layout while keeping existing text, destinations and item settings. Turn it off to use the individual card settings again. **Content** holds the eyebrow and optional banner text. **Design** includes independent text styles by role and the module background. New samples need real destinations and a reviewed campaign deadline before publication.

## Editorial workflow

1. Choose **New brand** for a blank brand or select another brand in a workspace you own. Inspect the theme and select drafts and media. Selecting a draft includes its dependencies. Review each external link before enabling retention. Copies have no staff assignments or publications. Use **Brand setup** to inspect missing links, translation paths, domain policy and integration requirements. Check dependencies again before publishing. Under **Brand theme** choose the languages and colors. **Destinations** stores named HTTPS links, brand pages, Telegram links, section and dialog targets, and specific download variants. Expand **Where destinations are used** before renaming or removing a key. **Check destination** tests local references or syntax without opening the target. Review external approvals separately. Publish each resource via Review release and check Publish history. Keep deposit, withdrawal, login, games and support separate. Do not put provider secrets in content.
2. Upload through **Media**. Wait for ready variants. Use **Edit details** to record rights, folders, tags, localized alt text and focal points. Game showcase artwork requires a rights entry before publication. Confirm licensing separately. Linked updates change drafts only. You can also upload directly from a module image selector. Use an image selector, ratio and focal controls to change a single draft use. Used on lists references and offers a separate replacement across drafts of matching format. Releases retain their existing files.
3. Create and publish a **Standard footer** with content modules. To make it the default select it under Brand theme and publish the settings. On each page use Page settings to choose brand_default, selected or none. For a quick start without a footer choose none. Module-only embeds never add a footer.
4. Create a page, add Hero banner and enter a headline. The text-only variant needs no image. Choose a language to edit and enable Amharic in page settings when needed. Check translations or allow fallback. Select a node in the outline to edit, move or duplicate it. A selected group accepts new children. Wait for Saved. Preview creates a private 30-minute snapshot for authorized reviewers. Use Revoke to end access early.
5. Publish shared modules before using Follow. Copy makes a local instance. Pin freezes a module revision. Duplicate a page to keep or detach shared links. Copying to another editable brand always detaches links. Review source URLs, match media and data to destination resources, and publish a default footer in the target brand before publishing its copy. Save template creates a draft copy. Publish its version before applying it. The reference homepage layout is a starting structure without approved media or links.
6. Use **Review release** to see affected resources, then confirm. For a scheduled release use Addis Ababa local time. Inspect Publish history for confirmation or errors. Retry after correcting the cause. Published pages and modules expose Embed with selectable language, standalone or module URL, auto-height snippet and plain iframe. Add approved HTTPS host origins in Settings → Embeds & domains first. Host integration still needs acceptance.
7. For recovery use Rollback on a live page and choose a prior revision. Inspect the theme, destination, module, footer and media inventory before confirmation. Its old dependencies stay pinned. Select Prepare private review, inspect the proposed dependencies, open the private preview and confirm rejoining. Review again if the base changes. Restoring disabled page delivery requires its own confirmation. Restore brand in Publish history replaces the entire active composition with a new release. Withdrawal makes the public page unavailable while preserving revisions.
8. Manual data uses **Datasets** and a separately published snapshot. Bind it to the matching module. Forms require an approved privacy destination, definition, consent policy and CMS_FORMS_ENABLED. Inbox read permission is separate. No live feed or provider account is bundled.

Use the list search and sort controls to browse 25 records at a time. Publish history has separate controls for operations and releases. In the editor, follow the translation or validation link to the affected field. After a failed save, **Keep in this tab and close** saves a local copy in this browser tab. Reopen the same resource as the same staff user and compare before recovering or discarding it. The browser stores this copy in readable sessionStorage. Avoid this on shared devices. If storage is denied, the editor stays open so you can keep working. Closing the tab can lose the copy. Recovery is a manual comparison in the same tab, account and brand. It does not provide durable offline synchronization. If permission changes, check current access before resuming work.

Use the search and page controls beside a dependency to find records outside the current results. Saved selections remain attached when a search changes. Replace unavailable references explicitly. Search invitations separately from members and search Versions by revision, containing release or version number. For errors, choose **Go to invalid field** to reopen the affected item and locale, including Module actions and individual rich text blocks. Correct the value and wait for Saved.

For non-page content, open **Versions**, inspect the current draft and the desired publication, then **Restore as private draft**. This replaces the draft content. It retains the resource identity, existing public release and scheduled jobs. Review those jobs and the dependencies before separately publishing the restored draft.

### Recovering interrupted work

Before starting the scheduler verify migrations 000010 (leases), 000011 (reviews and delivery receipts) and 000012 (placement and event scope). Restart workers with matching code and assets. The scheduler retries lost publication and media dispatches and pending local release markers and optional purge receipts. Use `php artisan cms:inspect-release BRAND_UUID --inventory` for a read-only audit. See [the recovery procedure](docs/OPERATIONS.md#dispatch-and-artifact-reconciliation) for interpretation and escalation. Keep the existing APP_KEY with any retained encrypted state.

## Verification

Run only on isolated development data. PHPUnit refreshes the kemer_test database. Never point it at a shared database. Browser tests use Chromium at /usr/bin/chromium or CHROMIUM and the built server and worker above. They create synthetic workspaces and releases. Run the concurrency check with the local scheduler stopped so its paused worker controls activation. Leave the queue worker running for cms:check and the browser journey. Run the restore drill with no active writers. It creates an isolated PostgreSQL database and a private copy under the system temporary directory. The screenshot command writes into storage/app/private/test-evidence by default.

```bash
composer check-platform-reqs
php artisan cms:check
php artisan cms:integrations
php vendor/bin/phpunit --colors=never
npm run build
npm test
node tests/behaviors.mjs
node tests/responsive.mjs
KEMER_TEST_LOCAL=yes php tests/concurrency.php
KEMER_TEST_LOCAL=yes bash tests/queue-drill.sh
KEMER_TEST_LOCAL=yes bash tests/form-races.sh
KEMER_TEST_LOCAL=yes bash tests/encrypted-restore.sh
KEMER_TEST_LOCAL=yes node tests/paging.mjs
KEMER_TEST_LOCAL=yes node tests/amharic.mjs
KEMER_TEST_LOCAL=yes node tests/contrast.mjs
KEMER_TEST_LOCAL=yes node tests/keyboard.mjs
KEMER_TEST_LOCAL=yes node tests/placements.mjs
KEMER_TEST_LOCAL=yes node tests/placements.mjs sticky
KEMER_TEST_LOCAL=yes bash tests/renderer-drill.sh
KEMER_TEST_LOCAL=yes node tests/content.mjs
KEMER_TEST_LOCAL=yes node tests/content-editor.mjs
KEMER_TEST_LOCAL=yes node tests/content-editor.mjs manual
KEMER_OVERLAYS=yes node tests/behaviors.mjs
KEMER_TEST_LOCAL=yes node tests/families.mjs
KEMER_TEST_LOCAL=yes KEMER_SCREENSHOT=/tmp/large-am.png node tests/hero.mjs
for layout in stacked two_column compact; do KEMER_TEST_LOCAL=yes node tests/forms.mjs "$layout"; done
KEMER_TEST_LOCAL=yes node tests/editor.mjs
KEMER_TEST_LOCAL=yes node tests/core-editor.mjs
KEMER_TEST_LOCAL=yes node tests/video.mjs
KEMER_TEST_LOCAL=yes node tests/rollback.mjs
KEMER_TEST_LOCAL=yes node tests/evidence.mjs
KEMER_TEST_LOCAL=yes npm run browser
KEMER_TEST_LOCAL=yes node tests/staff.mjs
KEMER_TEST_LOCAL=yes node tests/scopes.mjs
KEMER_TEST_LOCAL=yes node tests/roles.mjs
KEMER_TEST_LOCAL=yes node tests/slider.mjs
KEMER_TEST_LOCAL=yes node tests/collections.mjs
KEMER_TEST_LOCAL=yes node tests/gallery.mjs
bash scripts/restore-local.sh
python3 scripts/check-registers.py
```

The [queue drill](docs/API.md#concurrent-requests-and-redelivery) launches its own disposable PostgreSQL and Redis services and workers. It does not require stopping the development scheduler. For M07 and M10 alone run `KEMER_TEST_LOCAL=yes node tests/collections.mjs payments editorial`. Set KEMER_SCREENSHOTS to an existing directory for mobile and desktop captures.

See [evidence](validation/CONTINUATION.md), the [requirements](validation/Modular_CMS_Requirements.csv) and the [acceptance register](validation/ACCEPTANCE_TESTS.csv). The original schemas, fixtures and proposed API are retained in contracts. They describe the target. Differences from the running system are recorded in the status file.

### First sign-in

Run migrations and rebuild the client after updating. Register an authenticator at first privileged sign-in. Keep the single-use recovery codes in secure storage. Local array mail does not deliver invitations or reset links. See [staff access](docs/OPERATIONS.md#staff-access).

The [application rollback drill](tests/renderer-drill.sh) needs the public eaf7e52 checkpoint in local Git, Docker, installed dependencies and a current build. It starts isolated services and a fresh private store. The content suite uses its own loopback server and synthetic brands on the local development database. Pass group names after `tests/content.mjs` to select images, movies, notices, timers, support, social, panels, comparison, downloads, policy, rankings, results, metrics, agents, locations, contacts, sticky or popups. Run the Studio tests against port 8000. The gallery reads the CSV during the build. Rebuild after changing qualification status.


Run `KEMER_TEST_LOCAL=yes node tests/keyboard.mjs` and `node tests/rollback.mjs` with KEMER_TEST_LOCAL exported, the app and a real local queue worker. Use `node tests/rank-refresh.mjs`, `node tests/content-editor.mjs manual` and `node tests/gallery.mjs` against the app. Set KEMER_ORIGIN for an alternate local port. The guarded placements, forms and load scripts start their own loopback apps. Run the load script without competing work. See [operations](docs/OPERATIONS.md) for the optional fault emulator and retained-schema rollback order.

For Studio pages and templates use Sort by, Filter by language and Previous or Next page. Search matches literal text across the brand's list. Page settings can retain Amharic alone, English alone or both. Removing a language preserves authored copy. Run `KEMER_TEST_LOCAL=yes node tests/paging.mjs` with the Studio server for the 27-draft journey.
