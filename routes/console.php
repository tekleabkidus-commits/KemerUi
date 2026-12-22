<?php

use App\DispatchRecovery;
use App\Models\User;
use App\Probe;
use App\ReleaseAudit;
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

Schedule::command('cms:reconcile')->everyMinute();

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
