<?php

use App\DispatchRecovery;
use App\HostedProbe;
use App\HostedTest;
use App\Models\User;
use App\Probe;
use App\ReleaseAudit;
use Illuminate\Support\Env;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

Artisan::command('cms:owner {email} {workspace}', function () {
    $email = strtolower($this->argument('email'));
    $password = $this->secret('Password (minimum 14 characters)');
    validator(compact('email', 'password'), ['email' => 'required|email|unique:users', 'password' => 'required|string|min:14'])->validate();
    DB::transaction(function () use ($email, $password) {
        $user = User::create(['name' => strstr($email, '@', true), 'email' => $email, 'password' => $password]);
        DB::table('workspaces')->insert(['id' => Str::uuid(), 'name' => $this->argument('workspace'), 'owner' => $user->id]);
    });
    $this->info('Workspace created');
});
Artisan::command('cms:reconcile', function () {
    $result = DispatchRecovery::run();
    $this->line(json_encode($result));

    return $result['failed'] ? 1 : 0;
})->purpose('Requeue eligible publications and conversions and retry pending local cache markers');

Artisan::command('cms:inspect-release {brand} {release?} {--inventory}', function () {
    $report = ReleaseAudit::inspect($this->argument('brand'), $this->argument('release'), $this->option('inventory'));
    $this->line(json_encode($report));

    return ! $report['job'] || $report['invalid'] || $report['purge'] === 'pending' || $report['cache_marker'] !== 'acknowledged' ? 1 : 0;
})->purpose('Read retained artifacts, renditions, publication job and local outbox status');

Schedule::command('cms:reconcile')->everyMinute()->onSuccess(function () {
    if (config('cms.hosted_test')) {
        $tick = time();
        Cache::put('cms:scheduler', $tick, 300);
        Probe::dispatch('cms:worker', $tick);
    }
});

Schedule::call(function () {
    foreach (DB::table('upload_grants')->where('expires', '<', now())->limit(100)->get() as $grant) {
        DB::transaction(function () use ($grant) {
            $row = DB::table('upload_grants')->whereId($grant->id)->lockForUpdate()->first();
            if (! $row) {
                return;
            }
            if (! $row->completed) {
                Storage::delete('originals/'.$row->id);
            }
            DB::table('upload_grants')->whereId($row->id)->delete();
        });
    }
    DB::table('previews')->where('expires', '<', now())->delete();
    DB::table('submissions')->where('expires', '<', now())->delete();
})->everyMinute();

Artisan::command('cms:check', function () {
    $id = 'probe/'.Str::uuid();
    $this->line('PostgreSQL '.DB::selectOne('show server_version')->server_version);
    $store = Storage::disk();
    if (! $store->put($id, 'check') || $store->get($id) !== 'check') {
        throw new RuntimeException('Object storage failed');
    }
    $store->delete($id);
    $this->line('Private storage read and write OK');
    Probe::dispatch($id);
    for ($i = 0; $i < 20; $i++) {
        if (Cache::pull($id)) {
            $this->line('Queue and cache round trip OK');

            return 0;
        }
        sleep(1);
    }
    $this->error('Queue probe timed out');

    return 1;
});

Artisan::command('cms:integrations {--strict}', function () {
    // Read-only preflight. Never print credentials, origins, account IDs or connection strings.
    $mailer = config('mail.default');
    $disk = config('filesystems.default');
    $endpoints = config('cms.provider_endpoints', []);
    $invalid = array_filter($endpoints, fn ($url) => ! filter_var($url, FILTER_VALIDATE_URL)
        || parse_url($url, PHP_URL_SCHEME) !== 'https'
        || parse_url($url, PHP_URL_USER) !== null
        || parse_url($url, PHP_URL_FRAGMENT) !== null);
    $approved = DB::table('brands')->whereRaw('jsonb_array_length(origins::jsonb)>0')->count();
    $checks = [
        'HTTPS and secure sessions' => str_starts_with(config('app.url'), 'https://') && config('session.secure') && ! config('app.debug'),
        'SMTP and sender' => $mailer === 'smtp' && config('mail.mailers.smtp.host') && config('mail.mailers.smtp.port')
            && filter_var(config('mail.from.address'), FILTER_VALIDATE_EMAIL) && ! str_ends_with(config('mail.from.address'), '@example.com'),
        'Private S3 configuration' => $disk === 's3' && config('filesystems.disks.s3.bucket') && config('filesystems.disks.s3.region')
            && config('filesystems.disks.s3.visibility', 'private') === 'private',
        'Brand host allowlist' => $approved > 0,
        'Provider URL allowlist' => count($endpoints) > 0 && ! $invalid,
    ];
    foreach ($checks as $label => $present) {
        $this->line($label.'  '.($present ? 'configured, unverified' : 'missing or development only'));
    }
    $this->line('Approved vendor transport and native host adapters  unavailable');
    $this->line('No external requests made. Run the staging verification procedures separately.');

    return $this->option('strict') && in_array(false, $checks, true) ? 1 : 0;
})->purpose('Check integration configuration without exposing values or contacting external services');

Artisan::command('cms:audit-placements', function () {
    // Compare as text so malformed legacy JSON is reported rather than cast to UUID.
    $rows = DB::select(<<<'SQL'
        SELECT 'placement' AS issue, i.id AS placement, NULL::uuid AS release
        FROM integrations i
        WHERE i.kind = 'placements' AND NOT EXISTS (
            SELECT 1 FROM documents d WHERE d.brand = i.brand
            AND d.id::text = lower(i.settings->>'target_public_id')
            AND d.kind IN ('pages','modules') AND d.kind = (i.settings->>'target_kind') || 's'
        )
        UNION
        SELECT 'event', e.placement, e.release FROM public_events e
        WHERE NOT EXISTS (
            SELECT 1 FROM integrations i JOIN releases r ON r.brand = i.brand
            WHERE i.kind = 'placements' AND i.id = e.placement AND r.id = e.release
        )
        ORDER BY 1, 2, 3
    SQL);
    $this->line(json_encode(['invalid' => count($rows), 'relationships' => $rows], JSON_THROW_ON_ERROR));

    return $rows ? 1 : 0;
})->purpose('Read-only audit of legacy placement targets and distinct event release bindings');

Artisan::command('cms:first-owner {origin} {email} {workspace}', function () {
    // Never pass a password through command history, cached configuration or logs.
    $hash = base64_decode((string) Env::get('CMS_OWNER_VERIFIER'), true);
    $origin = $this->argument('origin');
    $email = strtolower($this->argument('email'));
    $workspace = trim($this->argument('workspace'));
    if (! app()->environment('staging') || config('cms.hosted_test') !== true
        || config('app.debug') || ! config('app.key') || ! config('session.secure')
        || ! preg_match('~^https://[a-z0-9.-]+$~D', $origin) || $origin !== config('app.url')
        || ! filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 254
        || ! $workspace || mb_strlen($workspace) > 120
        || ! is_string($hash) || ! preg_match('/^\$2y\$12\$[.\/A-Za-z0-9]{53}$/D', $hash)) {
        $this->error('Check the isolated staging origin, owner inputs and injected verifier.');

        return 1;
    }
    try {
        $created = DB::transaction(function () use ($hash, $email, $workspace) {
            // Serialize competing first runs and ordinary owner creation.
            DB::statement("SET LOCAL lock_timeout = '5s'");
            DB::statement('LOCK TABLE users, workspaces IN SHARE ROW EXCLUSIVE MODE');
            if (DB::table('users')->exists() || DB::table('workspaces')->exists()) {
                return false;
            }
            $user = User::create(['name' => strstr($email, '@', true), 'email' => $email, 'password' => $hash]);
            DB::table('workspaces')->insert(['id' => Str::uuid(), 'name' => $workspace, 'owner' => $user->id]);

            return true;
        });
    } catch (Throwable) {
        $this->error('Bootstrap failed. Check the database and hash configuration.');

        return 1;
    }
    if (! $created) {
        $this->error('Refusing bootstrap on a populated installation.');

        return 1;
    }
    $this->info(config('cms.mfa_enabled') === true
        ? 'Owner created. Remove the verifier and enroll MFA at /admin.'
        : 'Owner created. Remove the verifier and sign in at /admin. Authenticator verification is paused.');

    return 0;
})->purpose('Initialize one empty isolated hosted test workspace');

Artisan::command('cms:cloud-test {--configuration} {--wiring} {--status}', function () {
    $this->line('Deferred: SMTP, provider refusal, live data, native host, CDN and managed recovery.');
    if (config('cms.mfa_enabled') !== true) {
        $this->line('Authenticator verification is paused. Password sign-in and existing access permissions remain required.');
    } elseif (App\HostedOwner::enabled()) {
        $this->warn('Test owner password-only mode is enabled. Restore MFA before security qualification.');
    }
    $checks = HostedTest::configuration();
    foreach ($checks as $name => $ok) {
        $this->line(($ok ? 'OK ' : 'FAIL ').$name);
    }
    if (in_array(false, $checks, true)) {
        return 1;
    }
    if ($this->option('configuration')) {
        $this->line('Configuration only. Services not contacted.');

        return 0;
    }
    $stage = 'database and migrations';
    try {
        $ran = DB::table('migrations')->pluck('migration')->all();
        foreach (glob(database_path('migrations/*.php')) as $file) {
            if (! in_array(basename($file, '.php'), $ran, true)) {
                $this->error('Missing migration '.basename($file));

                return 1;
            }
        }
        $this->line('PostgreSQL '.DB::selectOne('show server_version')->server_version.' migrations present');
        $stage = 'placement audit';
        if ($this->call('cms:audit-placements') !== 0) {
            return 1;
        }
        $stage = 'cache and queue';
        $status = HostedTest::status();
        $this->line(json_encode($status));
        if ($this->option('wiring')) {
            $this->line('Wiring only. Worker media, heartbeat and delivery unverified.');

            return 0;
        }
        if (! $this->option('status')) {
            $stage = 'private object write';
            $key = 'probe/'.Str::uuid();
            $nonce = Str::random(48);
            if (! Storage::put($key, encrypt($nonce, false))) {
                throw new RuntimeException;
            }
            try {
                $stage = 'worker configuration, key, shared object read and supervised media conversion';
                HostedProbe::dispatch($key, hash('sha256', $nonce));
                for ($i = 0; $i < 40 && ! Cache::has($key); $i++) {
                    sleep(1);
                }
                if (Cache::pull($key) !== 'passed') {
                    throw new RuntimeException;
                }
                $this->info('Worker read, decryption, WebP, SVG, H.264, AAC and cache return passed.');
            } finally {
                if (! Storage::delete($key)) {
                    $this->error('Probe cleanup failed.');

                    return 1;
                }
            }
            $status = HostedTest::status();
        }
        foreach (['scheduler_age_s', 'worker_age_s'] as $clock) {
            if ($status[$clock] === null || $status[$clock] < 0 || $status[$clock] > 150) {
                $this->error("Missing or stale $clock");

                return 1;
            }
        }
        if (max($status['oldest_due_s'], $status['oldest_processing_s']) > 240) {
            $this->error('Work outstanding beyond two dispatch leases.');

            return 1;
        }
        $this->info('Recent pulses present. Confirm sustained progress, HTTPS, MFA, object privacy and retained delivery separately.');

        return 0;
    } catch (Throwable) {
        $this->error("Failed during $stage. Check restricted service logs.");

        return 1;
    }
})->purpose('Verify controlled test wiring, inspect pulse ages or challenge a running worker');

Artisan::command('cms:media-runtime', function () {
    if (! HostedTest::media()) {
        $this->error('Worker runtime failed. Check PHP, Python supervisor, Node native modules, FFmpeg and scratch.');

        return 1;
    }
    $this->info('Supervised worker media checks passed.');

    return 0;
})->purpose('Check the current container before starting a media worker');
