<?php

namespace App;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Throwable;

final class DispatchRecovery
{
    // The resource row is durable intent. A receipt replay never has to
    // reconstruct the candidate, regenerate a job ID or upload the bytes.
    public static function afterCommit(Activate|ProcessMedia $job): void
    {
        DB::afterCommit(fn () => self::send($job));
    }

    private static function waiting(bool $media)
    {
        $rows = $media
            ? DB::table('media')->whereState('processing')
            : DB::table('operations')->whereIn('status', ['queued', 'scheduled'])
                ->where(fn ($q) => $q->whereNull('due')->orWhere('due', '<=', now()));

        return $rows->where(fn ($q) => $q->whereNull('next_dispatch_at')->orWhere('next_dispatch_at', '<=', now()));
    }

    private static function send(Activate|ProcessMedia $job): string
    {
        $media = $job instanceof ProcessMedia;
        if (! self::claim($media, $job->id)) {
            return 'skipped';
        }

        return self::push($job);
    }

    private static function claim(bool $media, ?string $id = null): array
    {
        return DB::transaction(function () use ($media, $id) {
            $rows = self::waiting($media);
            if ($id) {
                $rows->whereId($id);
            }
            // An expired lease must not sit behind an endless stream of new
            // work. Skip locked rows before applying the scan limit.
            $ids = (clone $rows)->orderByRaw('coalesce(next_dispatch_at, created_at)')
                ->orderBy('id')->lock('for update skip locked')->limit(100)->pluck('id')->all();
            if ($ids) {
                $rows->whereIn('id', $ids)->update(['next_dispatch_at' => now()->addMinutes(2)]);
            }

            return $ids;
        });
    }

    private static function push(Activate|ProcessMedia $job): string
    {
        try {
            Queue::push($job);

            return 'dispatched';
        } catch (Throwable $error) {
            if (config('queue.default') === 'sync') {
                throw $error;
            }
            report($error);

            return 'failed';
        }
    }

    public static function run(): array
    {
        $totals = ['dispatched' => 0, 'skipped' => 0, 'marked' => 0, 'failed' => 0];
        foreach ([false, true] as $media) {
            foreach (self::claim($media) as $id) {
                $totals[self::push($media ? new ProcessMedia($id) : new Activate($id))]++;
            }
        }
        foreach ([false, true] as $purge) {
            $done = $purge ? 'purged_at' : 'delivered_at';
            $attempt = $purge ? 'purge_attempted_at' : 'attempted_at';
            $ids = DB::transaction(function () use ($purge, $done, $attempt) {
                $pending = DB::table('outbox')->whereNull($done);
                if ($purge) {
                    $pending->wherePurgeRequired(true);
                }
                $ids = $pending->orderByRaw("coalesce($attempt, created_at)")->orderBy('release')
                    ->lock('for update skip locked')->limit(100)->pluck('release');
                // Record the attempt before I/O so a persistently failing
                // prefix or a killed process cannot starve the next batch.
                DB::table('outbox')->whereIn('release', $ids)->update([$attempt => DB::raw('clock_timestamp()')]);

                return $ids;
            });
            foreach ($ids as $id) {
                try {
                    $ok = $purge ? self::purge($id) : Cache::put('released:'.$id, true, 3600);
                    if (! $ok) {
                        $totals['failed']++;

                        continue;
                    }
                    $written = DB::table('outbox')->whereRelease($id)->whereNull($done)->update([$done => now()]);
                    $key = $purge ? 'purged' : 'marked';
                    $totals[$key] = ($totals[$key] ?? 0) + $written;
                } catch (Throwable $error) {
                    if (! $purge) {
                        report($error);
                    }
                    $totals['failed']++;
                }
            }
        }

        return $totals;
    }

    private static function purge(string $id): bool
    {
        $url = config('cms.purge_url');
        if (! $url || (! str_starts_with($url, 'https://') &&
            ! (app()->environment('testing') && preg_match('~^http://127\.0\.0\.1:[0-9]+/~', $url)))) {
            return false;
        }
        $brand = DB::table('releases')->whereId($id)->value('brand');
        $response = Http::withoutRedirecting()->connectTimeout(1)->timeout(2)
            ->withHeaders(['Idempotency-Key' => $id])->post($url, ['brand' => $brand, 'release' => $id]);

        return $response->ok() && $response->json('release') === $id && $response->json('brand') === $brand
            && $response->json('status') === 'purged';
    }
}
