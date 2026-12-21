# 11. Deployment, operation and incident runbooks

## 11.1 Environment layout

OPS-101: Maintain separate development, staging and production databases, object buckets or equivalent strict prefixes, cache namespaces, queues, credentials and domains. Staging must not receive production player data. Published artifacts, media and backups belong in durable storage; an application container's local disk is temporary working space.

The recommended deployment shape is a Laravel application/API, a compiled editor, a separately compiled public renderer, PostgreSQL, S3-compatible object storage and Redis/Valkey. Run background workers for media processing, publication and approved data synchronization. Run the scheduler through the hosting platform's supported mechanism. Laravel Cloud is the intended baseline, but worker, scheduler, storage, domain, certificate, database and restore capabilities must be confirmed in the selected account. The official resources and deployment documentation are listed in R06 and R07.

Use a small environment inventory rather than embedding secrets in documentation: application URL, public content URL, asset URL, allowed editor origin, approved embed origins, database connection, object-storage bucket, queue connection, mail provider, timezone, storage limits and feature flags. Record secret names and owners; store values in the platform's secret manager. Only explicitly approved data integrations receive credentials.

## 11.2 First deployment sequence

1. Record the approved repository, runtime versions, lockfiles and hosting resources. Run the contract, backend and renderer gates against the release commit.
2. Provision isolated storage and database resources. Configure HTTPS, restrictive permissions, private originals and public published variants as designed.
3. Apply backward-compatible migrations. Create the owner through a controlled bootstrap command or invitation; never ship a shared production password.
4. Deploy the API, editor and renderer assets. Start the worker processes and scheduler, then verify a real queued probe is consumed. A running process label alone is insufficient evidence.
5. Configure the first workspace, brand, theme, locales, destinations and standard footer. Import only approved media and starter templates. Publish the initial footer and brand settings before publishing a page that follows brand_default; choose none when no footer is intended.
6. Publish a synthetic staging page. Test standalone, script-loader and plain-iframe modes on the intended host platform, including CSP and SPA route changes.
7. Run the publication-failure, rollback and restore exercises. Confirm audit events, alerts, logs and retention jobs.
8. Prepare the exact production change set and its rollback plan. Obtain deployment authorization where it is not already part of the user's instruction, then perform the approved production release.

These steps are future operational instructions. No production resources are provisioned by this documentation package.

## 11.3 Daily and periodic checks

OPS-102: The operational dashboard must expose publication queue age, failed jobs, upload/processing failures, scheduler heartbeat, connector last success, public-render error rate, storage capacity, database health and backup age. Distinguish a stale monitor from a healthy service. Monitoring should identify a specific brand/release without logging private form content or preview tokens.

Daily checks review failed publications, stuck uploads, expired campaigns, broken destinations and worker/scheduler health. Weekly checks review dependency and access changes, storage growth and known exceptions. Monthly checks sample restore readiness, staff access and approved host origins. A quarterly full restore drill is the proposed starting cadence; revise it according to business recovery needs.

Proposed recovery objectives are RPO 15 minutes and RTO 4 hours. They are not guaranteed service levels. Database backup frequency, object versioning, retention, region availability and tested restore speed must demonstrate those objectives before they are promised. Measure the actual recovery point and elapsed recovery time during each drill.

## 11.4 Runbook: a page or footer update is wrong

Identify the affected brand, public ID, release and whether the issue affects a single page, all followers of a shared dependency or the whole brand. Use the publication history to inspect the exact frozen revisions and impact list. If the content must disappear immediately, use the authorized emergency disable/unpublish control and verify live resolution and cache behavior.

For a single-page rollback, select a prior page publication, review its pinned theme/footer/destination/media dependencies, create a new release, verify public output and record the reason. Other pages must remain unchanged. For a whole-brand incident, select a prior complete manifest, create a new brand release and verify several representative page/module URLs. Historical records must not be edited.

Unpublishing is not remote deletion of content that a browser has already downloaded, an external screenshot, or a copied file. Public immutable URLs must be treated according to the revocation and retention policy. The renderer and resolver must enforce the emergency tombstone policy described in the technical specification; operators must not promise immediate universal recall.

## 11.5 Runbook: publication jobs are stuck

Inspect the operation ID, job state, queue age and worker heartbeat. Confirm that the configured worker consumes the exact queue lane, then run an authorized synthetic probe. Check object-storage writes, database locks, dependency version conflicts and retry exhaustion. Do not manually switch the live pointer to a partially built release.

If a safe retry is possible, retry the idempotent operation and monitor it to a terminal state. If its input revisions are stale, cancel or mark it conflicted and start a new impact review. Preserve failure evidence and explain the current live release to staff. Repeated failures should alert the operator and stop unbounded retry loops.

## 11.6 Runbook: media or an external feed is unavailable

For media, compare the stored asset and variant state with the published reference. Check storage reachability, permissions, processing status and retention jobs. Restore or rebuild the exact referenced variant; do not substitute a different crop into an existing immutable release. A deliberate replacement requires a new publication.

For external data, show the source's last successful update and the module's stale/unavailable state. Stop displaying a value as live after its allowed freshness interval. Disable the connector if its content is invalid or unsafe. Investigate credentials and approved endpoints on the server; do not place provider secrets in the browser. Synthetic examples must never become a fallback for real winners, balances or available agents.

## 11.7 Runbook: application or database release fails

OPS-103: Use an expand/migrate/contract approach for changes that affect active renderers or jobs. Introduce compatible fields first, migrate data with progress and restartability, deploy compatible readers, and remove legacy support only after retained content and running jobs are accounted for. Destructive schema changes require a tested recovery path.

Pause new publication work if integrity is uncertain, preserve the last valid public release, and roll the application back to a compatible build. Restore a database only after reviewing its effects on publication history, permissions and post-backup changes. Reconcile the live pointer and object inventory after recovery. Record incident timeline, affected scope, restoration evidence and follow-up actions.
