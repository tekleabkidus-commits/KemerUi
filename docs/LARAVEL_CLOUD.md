# KemerUi on Laravel Cloud · controlled test

## Current sign-in policy

The owner-requested policy now pauses authenticator prompts for staff and keeps completed database sessions signed in until logout or revocation. Deploy the latest main with additive migration `2026_12_26_000015_persistent_sign_in`; the defaults are `CMS_MFA_ENABLED=false` and `CMS_PERSISTENT_SIGN_IN=true`. Existing enrolled accounts can use their email and password. Use **Switch account → Add another account** for simultaneous accounts. See [Staff sign-in and account switching](SIGN_IN.md) for persistence, browser limits and the reversible MFA setting.

The earlier single-owner staging exception below remains a legacy option when the global pause and persistence flags are explicitly disabled.

Use the [candidate record](../validation/HOSTED_TEST.md) and the [tester checklist](HOSTED_TEST_CHECKLIST.md). This environment is for synthetic content before user acceptance. Production, retained installations and customer domains stay untouched.

## Start in the dashboard

1. Open the intended **test** application or connect GitHub and select **tekleabkidus-commits/KemerUi**. Use a dedicated test environment on **main**. Leave automatic deployments off. Do not import .env or upload a source ZIP.
2. Before accepting any new charge, check the resource settings below and the FFmpeg option. If a choice is unavailable, share only the setting name, available options and prices. Keep tokens, environment values and connection strings private.
3. Attach the test resources, set the variables and paste the two command lines into their respective Build and Deploy settings. Configure the worker and scheduler. Use the initial owner procedure below and deploy. If Cloud requires a first deployment to unlock a setting, keep access restricted and use a second deployment with the finished settings before testing.
4. Open the deployment details and Commands to verify runtime checks. For a failure, share the phase, redacted error and commit SHA. Do not send full environment dumps.

## Identify the target

Select the authorized test organization, application, environment and region in Laravel Cloud. Check GitHub access to `tekleabkidus-commits/KemerUi`, the candidate on `main`, and all existing resource attachments. Disable push-to-deploy for this environment. Deploy manually after matching GitHub Verify to the selected commit. Record the actual deployment commit_hash, environment ID, UTC and assigned HTTPS origin. If the branch moved, review the diff before deployment. The offline first-owner download lives outside public/ and runs on the owner’s computer. It makes no changes to the deployed application.

Use the Cloud-provided domain, edge cache strategy bypass, X-Robots-Tag `noindex, nofollow` and HTTPS. Restrict ingress to testers where available, allowing their iframe host and monitor. Public URLs can be opened by anyone with network access. Noindex does not restrict access. Serve only public/ and preserve Laravel routing for /admin, /api, /preview, /p, /media, /embed and /public/v1. Keep the host origin and cookies isolated.

## Proposed settings to verify in this account

| Component | Setting |
|---|---|
| Image | Laravel PHP 8.4, Node 24 at build **and runtime**, Composer 2, Linux. Match both repository locks. Select the `ffmpeg` build add-on and retain existing required add-ons. |
| App | One always-on 1 GiB or larger web replica, hibernation disabled. Scheduler toggle on here only. Health path /up. Suggested response timeout 60 s and shutdown grace 120 s. |
| Worker | Separate always-on worker cluster, one replica at least 2 GiB, one **custom background process** running `sh deploy/worker.sh` from repository root. Disable hibernation and scale-to-zero. No managed queue. |
| Database | Dedicated empty PostgreSQL 17 database/user with migration permissions, TLS, same region, direct connection, no read replicas. Enable backups. DB_POOLING=false opts out of framework pooler rewriting for Cloud Postgres. |
| Broker and cache | Dedicated persistent Redis 7 compatible store or compatible Cloud Valkey, TLS and authentication, database 0, no eviction of queue data. Require Lua, sorted sets, locks and queues. Check both Predis connections. Avoid a cache with an eviction policy that can drop jobs. |
| Files | Private Cloud Object Storage bucket with dedicated read/write/list/delete key, attached as **default** disk named `s3`. Keep public access disabled at bucket level. Alternatively use an approved private S3 bucket over HTTPS. No public disk or storage link. |
| Build commands | `sh deploy/build.sh` |
| Deploy commands | `sh deploy/migrate.sh` |
| Post-deploy commands | None required. Use Commands for checks after cutover. |

These are initial resource choices, subject to the existing entitlement. Check actual availability, cost delta, PHP upload limits and process restrictions before changing resources. No new paid plan, resource purchase or domain cutover is authorized by these instructions. If FFmpeg is unavailable, first check whether an existing compatible worker with private connectivity and the same locked code can run the exact command and media probe. Otherwise return the offered plan/add-on and actual incremental price for approval. Do not mark video available or remove the codec checks. An alternative worker also needs the same secrets, database, storage, Redis, compiled assets, supervision and egress restrictions.

## Configuration and release order

1. Compare [deploy/cloud.env.example](../deploy/cloud.env.example) to the effective settings. Supply the assigned APP_URL as an exact lowercase HTTPS origin without a trailing slash. Custom variables override automatic attachments. Prefer the platform-injected connection settings. Avoid competing DB_URL/DB_* or REDIS_URL/REDIS_* values. Use TLS for both Redis connections. The private default Cloud disk is injected through Laravel's CloudBootstrapper. When using ordinary S3 instead, supply the listed AWS variables and the correct region, endpoint and path style. Do not add per-object ACLs to R2. Both roles must see originals/, variants/ and artifacts/ through Storage.
2. For **confirmed empty** test resources, keep the Cloud-generated APP_KEY if present. Otherwise create one random 32-byte base64 Laravel key once through an approved secret channel and retain it with the database and objects. Never run key:generate during build or deployment. For existing data stop and follow [recovery](RECOVERY.md) with matching key material. Do not initialize over retained data. Keep the identity verifier separate.
3. Keep the environment in staging with secure host-only encrypted sessions. Keep mail on array, forms and events off, provider allowlist and purge URL empty. Do not approve financial destinations, live credentials or native actions. Use an approved synthetic HTTPS parent for the embed. Do not expose secrets through VITE variables or CI logs.
4. Check PHP 8.4 PDO PostgreSQL, GD, intl, curl, mbstring, fileinfo, DOM/XML, zip, OpenSSL, pcntl and POSIX. Worker needs proc_open, Python 3 resource/ctypes, Linux prctl subreaping, process groups, readable /proc process stats, Node 24 with Sharp/resvg native packages, FFmpeg and ffprobe. Laravel Cloud deletes the root node_modules after the build, so deploy/build.sh copies Sharp and resvg to scripts/node_modules. Keep scripts/ in the runtime image. The build runs TypeScript and Vite and keeps optional packages. Do not prune runtime Node or copy only public/build. Cloud handles process replacement. Do not add queue:restart, storage:link or local Docker scripts to deployment.
5. Set effective PHP upload_max_filesize at least 101M and post_max_size at least 105M for the full Studio contract. Verify ingress and timeout limits for multipart and raw PUT on the actual account. The application caps MP4 at 100 MiB and five minutes, still images at 10 MiB and 40 megapixels, SVG at 256 KiB and VTT at 1 MiB. Start with small synthetic fixtures. Report lower platform ceilings explicitly.
6. Keep writers and consumers paused during initial migration, then start the configured processes on the new release. The deploy script checks test configuration **before** migration, applies outstanding migrations with --force, prints migration status and runs `cms:cloud-test --wiring`. Require 000010 dispatch recovery, 000011 delivery review and 000012 placement scope and 000013 persistent test sessions. The last migration adds a default-false flag to sessions. Retain the column on code rollback. The read-only `cms:audit-placements` must report zero invalid links. Investigate any scoped IDs privately. Do not reset a database, delete receipts or edit historical manifests to clear a failed check.
7. The worker entry point executes `cms:media-runtime` before queue:work. Verify it remains up and the supervisor restarts failures. One Redis default consumer uses sleep 1, two attempts, timeout 75 s and PHP worker recycling at 384 MiB. Reservation expiry is 90 s, durable redispatch lease 120 s. A converter gets 20 CPU seconds, 25 s wall time, 30 s PHP subprocess timeout, 512 MiB sampled RSS and 128 MiB per output file. Use private temporary storage with at least 1 GiB available per active converter and a platform quota. Original streaming stops at declared size plus one byte and the image pipeline writes at most five widths. Use a hard container memory limit and restricted egress. Verify actual scratch capacity, permissions and cleanup after a restart. Per-file limits do not cap aggregate host storage.
8. Enable Laravel Scheduler once on the single app replica. Cloud invokes schedule:run every minute for reconciliation and expiry. Do not run schedule:work alongside it. On successful reconciliation the app timestamps the scheduler and dispatches a Redis pulse. Publish history shows owners the ages at refresh. A delayed pulse carries its original enqueue time.

## Temporary test owner sign-in

For an existing test owner on a private device, set `CMS_TEST_PASSWORD_ONLY_OWNER` to that one email in **Settings → General → Custom environment variables**. Keep `APP_ENV=staging`, `CMS_HOSTED_TEST=true` and the secure encrypted database session settings above. Deploy the latest main with the normal migration command. Sign out once if already signed in, then sign in with email and password. Existing sessions never gain the exception.

The test account skips the authenticator and keeps its session when the browser closes. Each visit renews it for 365 days. Sign out, profile revocation, a password reset or clearing site cookies ends access on that device. Other accounts keep the usual timeout and MFA rules. Keep the authenticator and recovery codes. To restore normal sign-in, remove the variable and deploy again. Verify MFA with the exception off before security qualification.

## First owner without interactive Cloud stdin

Cloud's documented remote command input is a command string with captured output. The workflow assumes no terminal. Do not use interactive cms:owner or put a password in Commands, variables, arguments, logs or seeders.

### Windows download

1. [Download the offline helper (ZIP)](https://raw.githubusercontent.com/tekleabkidus-commits/KemerUi/main/scripts/owner-setup/KemerUi-Set-Password.zip). In Windows, right-click the ZIP, choose **Extract All** and open **KemerUi-Set-Password.html** in Edge or Chrome. Alternatively, open [the HTML source](../scripts/owner-setup/KemerUi-Set-Password.html) on GitHub and select **Download raw file**. Enter data only in the downloaded local file.
2. Paste the test site’s HTTPS origin or its /admin URL. Enter your owner email and a unique 20–72 character printable ASCII password without spaces. Save the password privately. Click **Prepare Cloud setup**. The file works offline and clears the password fields after preparing a bcrypt verifier.
3. Disable clipboard history and sync. Copy the secret name and value separately into Cloud Secrets Manager. Link the secret only to this test environment under **Settings → General → Link secrets** and deploy. Keep the existing APP_KEY. Use **Copy owner command** and run it once in Cloud Commands. Check the origin and email before running it. Clear the clipboard afterwards.
4. After **Owner created**, unlink the temporary secret and redeploy with the same key. Sign in at /admin, enroll an authenticator and store the recovery codes privately. An existing owner requires the recovery process. Never rerun bootstrap to change a password.

The local file includes bcryptjs 3.0.3 from the npm package’s umd/index.js with its license. To rebuild after editing, run `python3 scripts/owner-setup/package.py` and then `python3 scripts/owner-setup/package.py --check`. The checker compares the archive with the readable file and checks the bundled library and content security policy hashes.

### Terminal alternative

1. On a trusted terminal with this checkout, Composer dependencies and Laravel Cloud CLI authenticated to the right organization, store a new random 32-character printable ASCII password in the owner's password manager. Check `cloud secret:create -h` and `cloud environment-secret:attach -h`. Run the following once, entering the password twice at the local hidden prompts. The pipe contains only the base64-encoded cost-12 bcrypt verifier. Protect it like a secret.

   ```bash
   set -o pipefail
   php scripts/owner-hash.php | cloud secret:create --name=CMS_OWNER_VERIFIER --value-stdin --json -n
   ```

   For dashboard-only secret creation, pipe the helper to an approved local password manager or a private clipboard with history and synchronization disabled (for example `php scripts/owner-hash.php | pbcopy` on macOS). Paste the **verifier** as the value of a new CMS_OWNER_VERIFIER secret in Secrets Manager, then clear the clipboard. Never use a web password-hashing service. The helper needs local PHP and Composer dependencies.

2. Attach that secret by its new ID only to the intended test environment using Secrets Manager and deploy. In **Commands** run the following once with the real origin, email and workspace replacing the examples. Account metadata may be visible in command history.

   ```sh
   php artisan cms:first-owner https://test.example.org owner@example.org "Kemer Test" --no-interaction
   ```

3. The command checks staging mode, origin and secure settings, locks users and workspaces and refuses existing identities or workspaces. On ambiguous completion inspect owner existence privately before retrying. Detach the temporary secret, redeploy the same code and verify access at /admin. Enroll TOTP and store the eight recovery codes offline. Verify a new login requires the factor. Keep APP_KEY unchanged. Recovery mail is unavailable. Existing owners must use the established access and proofing procedure.

## Verify before giving testers the URL

Use Cloud Commands on the active environment. Check the actual deployment hash in the deployment detail. Keep command output in restricted evidence.

```sh
php artisan migrate:status
php artisan cms:audit-placements
php artisan schedule:list
php artisan cms:check
php artisan cms:cloud-test
php artisan cms:cloud-test --status
php artisan cms:integrations
```

- Require HTTPS /up, correct host redirect, secure cookie flags, CSRF rejection, MFA and denial from an unrelated account. Check original and artifact requests anonymously against the bucket and require denial. The configuration diagnostic cannot detect a public bucket policy. Confirm authorized derivative delivery through the CMS.
- The default Cloud test sends a random encrypted object challenge to the real queue. It waits up to 40 s for worker decryption, SVG through resvg and Sharp to WebP, H.264 remux/probe/decode and AAC round trip, then deletes the probe. Wiring alone skips this. A timeout is a failed check, even if later reconciled. `cms:integrations --strict` includes unavailable SMTP and providers and is not the test gate.
- Sample --status over at least three separate minute ticks. Correlate changing pulses with scheduler history and supervisor uptime, two actual uploads and a scheduled publication. Alert on nonzero status, missing or older than 150 s pulses, due or processing age over 240 s, increasing failure/conflict counts, pending markers, restarts or resource pressure. Inspect failed jobs and release details before retry. Counters include historical failures. Never start a temporary worker to manufacture a passing result.
- Execute the [journeys](HOSTED_TEST_CHECKLIST.md) as engineering smoke checks first. Confirm the pinned public revision, queued operation, derivatives and both standalone and iframe URLs. Run `php artisan cms:inspect-release BRAND_UUID RELEASE_UUID --inventory` on the synthetic brand. Redeploy the same SHA, verify worker replacement, pulses, TOTP decryption, draft reload, exact public revision, media hashes and embed. Check the retained key reference without printing it. Record evidence and fix any failures before handoff.
- On regression pause writes and drain workers, preserve expanded schema, Redis reservations, receipts, leases, matching secrets and objects, and select a previously verified compatible build. Check for pending jobs unknown to older code, including HostedProbe. Use [operations](OPERATIONS.md) and [recovery](RECOVERY.md). Never run migrate:fresh or migrate:rollback on retained resources.

## Sources and limits

Checked Laravel's [CLI deployment guide](https://github.com/laravel/cloud-cli/blob/b55c1ada7386ab19c0eea1833d66c13a0910b391/skills/deploying-to-cloud/SKILL.md), [API schema](https://github.com/laravel/cloud-cli/blob/b55c1ada7386ab19c0eea1833d66c13a0910b391/openapi/cloud-api.json), [Cloud resources](https://github.com/laravel/terraform-provider-laravel/tree/1b5ba48ca8d5a81dc7abd8fa5b28ff75add4d3dd/docs/resources), [PHP base layer](https://github.com/laravel/cloud-docker-php/blob/c332a3aec0e5c7b14c708058fdabcbb00b975502/README.md) and the locked framework CloudBootstrapper. The hosted [deployments](https://laravel.com/cloud/docs/deployments), [base images](https://laravel.com/cloud/docs/base-images) and [add-ons](https://laravel.com/cloud/docs/build-add-ons) site was network-restricted. Confirm the actual image, FFmpeg entitlement, quotas, costs and process support in the selected account.

