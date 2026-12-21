<?php

namespace App;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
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
        $claimed = DB::transaction(function () use ($job) {
            $rows = self::waiting($job instanceof ProcessMedia)->whereId($job->id);
            if (! (clone $rows)->lock('for update skip locked')->first(['id'])) {
                return false;
            }
            // Longer than the normal 75s worker timeout. A crash between
            // committing this lease and pushing cannot strand the job.
            return $rows->update(['next_dispatch_at' => now()->addMinutes(2)]);
        });
        if (! $claimed) {
            return 'skipped';
        }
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
            $ids = self::waiting($media)->orderByRaw('next_dispatch_at nulls first')->orderBy('created_at')->orderBy('id')->limit(100)->pluck('id');
            foreach ($ids as $id) {
                $totals[self::send($media ? new ProcessMedia($id) : new Activate($id))]++;
            }
        }
        // These acknowledgements cover the local cache marker only.
        foreach (DB::table('outbox')->whereNull('delivered_at')->orderBy('release')->limit(100)->pluck('release') as $id) {
            try {
                if (! Cache::put('released:'.$id, true, 3600)) {
                    $totals['failed']++;
                    continue;
                }
                $totals['marked'] += DB::table('outbox')->whereRelease($id)->whereNull('delivered_at')->update(['delivered_at' => now()]);
            } catch (Throwable $error) {
                report($error);
                $totals['failed']++;
            }
        }

        return $totals;
    }
}
