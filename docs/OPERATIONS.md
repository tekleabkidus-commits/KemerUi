# Deployment and incident guide

**Development candidate only.** No authorization to provision infrastructure or deploy was assumed. Laravel Cloud is the proposed target. Confirm worker runtime support, object store, domain and PostgreSQL capabilities before staging.

## Isolation and prerequisites

- Operations owns separate database, queue, cache, private object bucket, backups, logs, certificate and hostname per environment. Use a secret manager for APP_KEY, DB_PASSWORD, REDIS_PASSWORD, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY and SMTP credentials. Scope access to only the required environment. Set APP_ENV, APP_URL, DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME, REDIS_HOST, REDIS_PORT, REDIS_PREFIX, CACHE_PREFIX, FILESYSTEM_DISK=s3, AWS_ENDPOINT, AWS_BUCKET, AWS_DEFAULT_REGION and AWS_USE_PATH_STYLE_ENDPOINT as appropriate. No public object ACL. Use managed workload identity when available.
- Serve only public/ through the HTTPS web server. Forward non-files to index.php, including /embed/pages and /embed/modules. Set APP_DEBUG=false, SESSION_SECURE_COOKIE=true and the canonical host. Restrict administrative paths to an identity gateway enforcing MFA before any real access. Provide a secure recovery and offboarding process. Production MFA enforcement is an open release gate.
- Configure MAIL_MAILER, MAIL_HOST, MAIL_PORT, MAIL_SCHEME, MAIL_USERNAME, MAIL_PASSWORD and MAIL_FROM_ADDRESS for invitations and recovery. The array mailer discards messages locally. Validate allowed domains and sender. Do not log tokens, preview paths, submission bodies or credentials.
- Keep CMS_FORMS_ENABLED=false until privacy approval, retention, consent, form revision and spam tests pass. The inbox stores encrypted data. No export, webhook or external delivery is enabled. Keep provider and host capabilities disabled pending contracts.
- Require isolated processing workers with Node, Sharp, resvg, PHP, ffprobe and FFmpeg, bounded temporary storage, restricted network and resource limits. Match proxy/body limits to PHP upload_max_filesize=101M and post_max_size=105M. Validate the actual codec and object storage paths on staging.

## Candidate deployment

1. Verify commit, both lockfiles, CI, browser journeys, staging backup and approval gates in IMPLEMENTATION_STATUS.md. Build with composer install --no-dev --prefer-dist --optimize-autoloader and npm ci followed by npm run build. Retain Node runtime packages for the media worker. Ship contracts and scripts with the server. Preserve the previous build and its assets.
2. Back up PostgreSQL, objects and encryption keys. Apply php artisan migrate --force only after review in staging. Set php artisan config:cache. Retain compatible readers until all old releases and jobs have migrated. No incompatible renderer change is safe without migration tests.
3. Install a supervised php artisan queue:work --tries=2 --timeout=75 and run php artisan schedule:run every minute. Use php artisan queue:restart during deployment. Verify /up and php artisan cms:check, then a real synthetic upload, publish, footer update, withdrawal and rollback. Use the controlled owner command in README once. Validate iframe CSP and allowed origins on the intended host.
4. Have engineering and content owners sign off permissions, MFA, audit, delivery, accessibility, restore, data rights and retention. Obtain separate production authorization. Do not promote this candidate with unresolved release gates.

## Monitoring and recovery

Operations should monitor /up, queue and scheduler age, failed_jobs, media in failed or processing state, operations with conflict or failed status, outbox delivery lag, database saturation, object errors and public 5xx. These are monitoring requirements. External alerts are not configured. Check php artisan queue:failed, php artisan schedule:list and Publish history. Reconcile a job by its ID before retrying. Inspect the immutable live pointer before any rollback. Pending outbox work does not imply that the release failed. Public resolution reads the database directly. No CDN purge integration exists.

For a bad page, withdraw or create a pinned page rollback. For a shared change, restore an approved prior brand release. For an application regression, pause new publications, drain compatible jobs, restore the prior code and assets, restart workers and recheck retained snapshots. Do not reverse schema migrations under newer writes. In a credential incident revoke access, rotate the affected binding, invalidate sessions and investigate scoped audit history.

Use PostgreSQL point-in-time recovery and versioned object backups. Restore to a separate environment with outbound jobs and mail disabled. Restore the compatible app and key material from managed backups. Compare roles, release IDs, artifacts, media hashes and decryption before routing traffic. Record elapsed time, missing objects and latest recoverable timestamp. The supplied local drill creates an additional PostgreSQL database and a temporary object copy and leaves both for inspection. It is limited to synthetic local data. RPO 15 minutes and RTO four hours remain proposals.
