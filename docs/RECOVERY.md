# KemerUi recovery

## Recover the code

The GitHub target is `tekleabkidus-commits/KemerUi` on `main`. Check the handoff receipt for the push result. Compare the remote SHA to the receipt and inspect any newer commits. Preserve later work. Run these checks from the restored repository.

```bash
git status -sb
git log -5 --oneline
git rev-parse HEAD^{tree}
python3 scripts/check-registers.py
```

The private Git bundle contains the original `work` history, including its original author metadata. Keep it private. The public copy has different commit IDs because its author and committer addresses were replaced with a GitHub no-reply identity. See [the SHA and tree mapping](../validation/COMMIT_MAP.csv). Do not merge the private history into the public repository. To recover offline, start in the folder with the downloaded files. The commands assume empty destination paths.

```bash
sha256sum -c SHA256SUMS
git clone --branch work KemerUi-work.bundle KemerUi-private
git -C KemerUi-private bundle verify ../KemerUi-work.bundle
git -C KemerUi-private fsck --full
python3 KemerUi-private/scripts/check-registers.py
```

For the public-compatible branch use `git clone --branch main KemerUi-work.bundle KemerUi-main`. A bundle clone points origin at the local bundle. Connect only the public-compatible checkout to GitHub when needed. The source ZIP has the same tracked files including CI, both lockfiles, the contracts, migrations and evidence. It omits Git metadata. Extract into a fresh directory. Install dependencies using [README](../README.md). Neither code artifact includes the installed runtime, built assets, live configuration, uploads or database.

## Choose a state recovery path

For a fresh development database, follow the README setup steps in a new workspace. The migration and owner commands create an empty CMS. Re-upload originals and publish approved content to create new derivatives and releases. Test commands create synthetic records. They cannot recover previous content, identifiers, MFA secrets or publication history.

For exact retained content, restore the separate private development snapshot. Store the passphrase separately from the encrypted files. Keep all three out of version control. The application key is sealed separately from the state archive. The original environment file and database login credentials are excluded. Use new isolated service credentials. Do not generate a replacement application key for existing encrypted values.

1. Use a private offline directory outside all source checkouts. Use a Unix shell with GnuPG, tar and sha256sum. Verify the handoff checksums, then decrypt and check the files. The envelope contains one APP_KEY assignment. Never print or paste its value into a ticket, commit or build log.

```bash
set -euo pipefail
umask 077
mkdir -m 700 restored
gpg --batch --pinentry-mode loopback --passphrase-file recovery-passphrase.txt --decrypt KemerUi-state.tar.gpg | tar -xf - -C restored
gpg --batch --pinentry-mode loopback --passphrase-file recovery-passphrase.txt --output restored/app-key.env --decrypt KemerUi-app-key.gpg
(cd restored && sha256sum -c SHA256SUMS)
```

2. Use an **empty** isolated PostgreSQL 17 database. Leave the scheduler and workers stopped and outgoing mail, forms and events disabled. Use the normal PostgreSQL client with the intended isolated connection settings. For example, with PostgreSQL configured for a new local instance, run the following.

```bash
createdb kemer_recovered
pg_restore --exit-on-error --no-owner --no-privileges -d kemer_recovered restored/kemer.dump
```

3. In a fresh, isolated install, configure `DB_DATABASE=kemer_recovered`, a matching local database role, `FILESYSTEM_DISK=local`, a fresh cache and queue, and `MAIL_MAILER=array`. Load the recovered APP_KEY through a private environment or secret manager. Copy the **contents** of `restored/private/` into the empty `storage/app/private/` of this install. Preserve every path under originals, variants and artifacts. Rebuild frontend assets from the lockfile. Do not reuse a live Redis instance.
4. Run `php artisan migrate:status` and `php artisan cms:check`. Check stored release IDs, branding, staff scope, private reads, media, representative embeds and decryption in isolation. Confirm expiry and integration settings before starting any workers. Review pending invitations and access with the owner. Session rows, password reset tokens, cache entries and locks, previews and upload grants were deliberately excluded. Redis, logs and the test database are excluded. Keep the decrypted files in protected temporary storage only as long as required.

This is a development recovery procedure. The hosted staging, operational restore and release approval gates remain open. See [operations](OPERATIONS.md) and [implementation status](../IMPLEMENTATION_STATUS.md).

## Checks after upgrading a restored copy

Keep the backup key with its original encrypted data. After restoring the matching database and objects, apply migrations through 000012 with workers and automatic publication paused. Run the read-only `php artisan cms:audit-placements` and investigate every mismatched resource, brand, kind or event release without editing retained publications. Inspect the desired retained release with `php artisan cms:inspect-release BRAND_UUID RELEASE_UUID --inventory` before authorizing any restored queued work. Reconcile old requests with operators before enabling workers and the scheduler, especially when restoring a historical point in time. Follow the [dispatch and artifact procedure](OPERATIONS.md#dispatch-and-artifact-reconciliation). The isolated renderer drill is application compatibility evidence. It does not restore or certify a retained customer backup.


## Synthetic matching-key rehearsal

With Docker and the locked dependencies installed, run `KEMER_TEST_LOCAL=yes bash tests/encrypted-restore.sh` in a disposable development environment. The script creates a fresh isolated source cluster, ephemeral key and synthetic encrypted MFA sample. It restores a dump into a different database and copies the private object tree to a separate location. It compares decryption in memory, owner, live pointer, revision and file hashes, audits references and checks standalone and embedded output. It disables forms, events and purge and dispatches no restored work. Do not adapt key generation to a retained installation. Keep credentials, dump and decrypted values out of evidence.

The [matching-key result](../validation/evidence/50beb48/encrypted.txt) and [1,224-object copy](../validation/evidence/8b66c43/restore.txt) are separate local exercises. A managed restore requires an approved recovery point, original matching key and object versions, isolated staging destination, operator review of pending jobs and receipts, actual point-in-time and elapsed recovery measurements, plus RTO/RPO approval. Neither drill recovered the original development installation.
