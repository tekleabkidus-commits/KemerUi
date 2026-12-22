# Development support matrix

Recorded on 2026-12-21. These are observed development combinations and proposed verification targets. EXT-11 requires engineering owner approval of the dependency support window, deployment images and supported browser versions before release.

| Area | Verified combination | Still required |
|---|---|---|
| Local tooling | Debian 13 amd64, PHP 8.4.27, Composer 2.11.4, Laravel 13.48.0, Node 24.22.3 and the checked-in lockfiles | Recheck upstream security support dates, patch versions and deployment extensions before each release. The Composer minimum alone does not establish a tested PHP version. |
| Local services | PostgreSQL 17.12, Redis 7.4.12, Predis, private local disk, FFmpeg 7.1.5, queue and scheduler | Verify the proposed production database, TLS, private object store, isolated processors, mail, queue supervision, expiry, outbox delivery and restore in staging. |
| Hosted Verify | GitHub Actions Ubuntu runner, PHP 8.4, Node 24, PostgreSQL 17, FFmpeg and Playwright Chromium. [Baseline run](https://github.com/tekleabkidus-commits/KemerUi/actions/runs/50836008155) | Recheck the exact candidate SHA. This job uses test drivers for queues and storage. Verify the real services separately. |
| Browser | Local Chromium 156 on Linux in English and Amharic at 320, 360, 390, 430, 768, 1024 and 1440 CSS pixels | Propose current and previous stable Chrome, Edge, Firefox and Safari, physical Android Chrome and iOS Safari, and the actual embedding WebViews. Record exact builds and operating systems before signoff. |
| Accessibility | Focus, keyboard, reflow, enlarged text and reduced-motion checks in selected Chromium scenarios | Complete T-A11Y-01 through 03, including NVDA, VoiceOver and TalkBack journeys on the approved combinations. |
| External services | Local checks are non-destructive. No automatic contact with external destinations. | Secure sessions, approved senders, host CSP, exact origins, provider contracts and adapters. Keep live refreshConnector, T-DATA-01/02 and T-EMB-06/07 blocked. |

## Upstream maintenance windows

Checked on 2026-12-21 against upstream repositories. [Laravel 13](https://github.com/laravel/docs/blob/13.x/releases.md#support-policy) lists PHP 8.3–8.6, bug fixes through Q3 2027 and security fixes through 2028-03-17. [PHP 8.4](https://github.com/php/web-php/blob/master/include/branches.inc) moves to security fixes after 2026-12-31, with security support through 2028-12-31. [Node 24](https://github.com/nodejs/Release/blob/main/schedule.json) entered maintenance on 2026-10-20, scheduled to end 2028-04-30. [PostgreSQL 17.12](https://github.com/postgres/postgres/blob/REL_17_STABLE/doc/src/sgml/release-17.sgml) was released on 2026-11-12. The engineering owner still needs to verify deployment patch sources and service support, including Redis and processors, approve a patch calendar and test upgrades before these deadlines.

## Release review

1. Engineering records versions from the actual candidate, checks supported lifetimes and proposes upgrades where support expires before the planned maintenance window. Keep both lockfiles and verify the build, platform requirements, database migrations and previous renderer compatibility.
2. Operations verifies the [service and recovery procedures](OPERATIONS.md) and records real SMTP delivery, last-owner identity verification, monitored restart and restore evidence. The local mail driver and test identities do not satisfy this review.
3. QA records each device and assistive technology result independently from the catalogue. Product and integration owners approve rights, copy and destinations. Require separate authorization for deployment.

## Reusable cloud configuration

The environment draft was saved with an install script and a startup guide. On 2026-12-21 the draft was updated from revision 2 to revision 3 and both fields matched on readback. The installer ran against the retained development installation. Locked dependencies, platform checks, migrations, build, smoke tests, registers, admin HTTP and the queue round trip passed. The .env file and both service container IDs stayed unchanged. Setup now refuses to generate credentials if the local database volume, cache container or private files survive without .env. The save returned `requires_publish`. The instance source and latest published version were still the draft's original base. No separate user review or settings save was observed and the changed draft had not been published. A new task from the published revision must verify startup, the matching retained key, database and queue before claiming reproducibility. A passing hosted build does not verify cloud settings.

## Checks after eaf7e52

The local combination above also ran the PostgreSQL and Redis pre-dispatch drill, a same-origin application rollback between different renderer builds, and keyboard, language and iframe checks. Chromium emulated portrait and landscape safe-area insets. Physical devices, actual assistive technology, external service qualification and support-window approval remain open. See the [current continuation record](../validation/CONTINUATION.md) for the tested commits. Cloud draft revision 3 still requires publication and fresh-task startup verification.


### Environment publication check after 34d9edf

The cloud environment reported the same instance source and latest published identifier, `d350263894080a65d2c8282bf386840eb6901361c29946a22aae2e4840571c1a~cecfgver_6b2980fdff7481a0aa70909ebb7ad8d2`. No draft publication control or evidence linking that identifier to revision 3 was available. No settings were rewritten. This checkout began without retained development state. Synthetic bootstrap verifies the local instructions only.

The environment owner should open Settings → Codex Cloud → Environments, review and save the **existing** draft and publish it. Record the published revision and start a genuinely new task from it. Match its source version to the recorded revision. Before generating anything check for the original .env, database volume, retained live pointers and private files. Use [recovery](RECOVERY.md) if the key and state do not match. Verify decryption of a synthetic retained record without printing contents, private object hashes, migration status through 000012, worker and queue/cache round trip, scheduler list and a known standalone and embedded release. Record only redacted results.

### Check after 4f1e434 on 22 December 2026

The instance again identified the same source and latest published version shown above. No supported control linked it to draft 3 or published that draft. No settings were saved. Keep the owner action and genuinely new-task check above open. This task used a newly initialized synthetic installation and a [separate disposable recovery](RECOVERY.md#synthetic-matching-key-rehearsal). Neither establishes retained-state continuity.

The media worker now requires Linux process groups, readable /proc process statistics, Python 3 with resource and ctypes, PHP POSIX, Node with Sharp, ffprobe and FFmpeg. Review deployment isolation and quotas in [operations](OPERATIONS.md#media-processor-limits). Local Chromium 156 exercises and the instrumented same-machine host do not qualify a device, reader, DG field or approved integration.

### Task from public 2ad23ad

The task source and latest published version still matched the identifier under the [environment owner action](#environment-publication-check-after-34d9edf). Running-instance status and change requests do not confirm draft 3 or publish it. No change request, draft save or publication was made. The owner must review the existing saved draft in Settings, save any approved changes, publish and record the resulting identifier. Follow the new-task provenance checks above and verify scheduler execution and ongoing supervision separately. This clean synthetic install cannot verify retained data or its original key.
