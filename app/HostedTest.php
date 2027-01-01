<?php

namespace App;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Symfony\Component\Process\Process;

final class HostedTest
{
    public static function configuration(): array
    {
        $disk = config('filesystems.disks.s3');
        $url = config('app.url');
        $manifest = json_decode(@file_get_contents(public_path('build/manifest.json')) ?: '{}', true);
        $assets = isset($manifest['resources/js/admin.tsx'], $manifest['resources/js/public.tsx'])
            && is_file(public_path('embed/v1/loader.js')) && ! file_exists(public_path('hot'));
        foreach ((array) $manifest as $entry) {
            foreach ([$entry['file'], ...($entry['css'] ?? [])] as $file) {
                $assets = $assets && is_file(public_path('build/'.$file));
            }
        }

        return [
            'Isolated staging mode' => app()->environment('staging') && config('cms.hosted_test') === true && ! config('app.debug'),
            'HTTPS origin and encrypted session' => preg_match('~^https://[a-z0-9.-]+$~D', $url)
                && ! str_ends_with($url, '.invalid') && config('app.key') && config('session.driver') === 'database' && config('session.encrypt')
                && config('session.http_only') && config('session.secure') && config('session.same_site') === 'lax'
                && ! config('session.domain'),
            'PHP 8.4 and extensions' => self::php(),
            'PostgreSQL' => config('database.default') === 'pgsql',
            'Private S3 configuration' => config('filesystems.default') === 's3' && $disk['driver'] === 's3'
                && ($disk['visibility'] ?? 'private') === 'private' && ! empty($disk['bucket']) && ! empty($disk['region'])
                && (empty($disk['endpoint']) || str_starts_with($disk['endpoint'], 'https://')),
            'Redis default queue and shared cache' => config('queue.default') === 'redis'
                && config('queue.connections.redis.driver') === 'redis' && config('queue.connections.redis.queue') === 'default'
                && config('queue.connections.redis.retry_after') === 90 && config('cache.default') === 'redis'
                && config('database.redis.client') === 'predis',
            'Vite and embed loader' => $assets,
            'Collection, outbound mail, purge and providers off' => ! config('cms.events') && ! config('cms.forms')
                && ! config('cms.provider_endpoints') && ! config('cms.purge_url') && config('mail.default') === 'array',
        ];
    }

    public static function php(): bool
    {
        return PHP_MAJOR_VERSION === 8 && PHP_MINOR_VERSION === 4 && PHP_OS_FAMILY === 'Linux'
            && ! array_diff(['pdo_pgsql', 'mbstring', 'fileinfo', 'gd', 'intl', 'curl', 'dom', 'xml', 'zip', 'posix', 'pcntl', 'openssl'], get_loaded_extensions())
            && function_exists('proc_open') && function_exists('posix_geteuid') && function_exists('pcntl_alarm');
    }

    public static function media(): bool
    {
        $process = new Process(['python3', '-I', base_path('scripts/processor.py'), '20', '512', '25',
            'sh', base_path('scripts/media-check.sh')], base_path(), timeout: 30);

        return self::php() && $process->run() === 0;
    }

    public static function pulses(): array
    {
        $result = [];
        foreach (['worker', 'scheduler'] as $key) {
            $tick = Cache::get('cms:'.$key);
            $result[$key.'_age_s'] = $tick ? time() - (int) $tick : null;
        }

        return $result;
    }

    public static function status(): array
    {
        $jobs = DB::table('operations')->whereIn('status', ['scheduled', 'queued'])
            ->where(fn ($q) => $q->whereNull('due')->orWhere('due', '<=', now()));
        $media = DB::table('media')->whereState('processing');

        return [
            ...self::pulses(),
            'queue_depth' => Queue::size(),
            'oldest_due_s' => (int) $jobs->selectRaw('extract(epoch from now()-min(coalesce(due,created_at))) as age')->first()->age,
            'oldest_processing_s' => (int) $media->selectRaw('extract(epoch from now()-min(created_at)) as age')->first()->age,
            'failed_jobs' => DB::table('failed_jobs')->count(),
            'failed_media' => DB::table('media')->whereState('failed')->count(),
            'failed_or_conflicted_operations' => DB::table('operations')->whereIn('status', ['failed', 'conflict'])->count(),
            'pending_markers' => DB::table('outbox')->whereNull('delivered_at')->count(),
        ];
    }
}
