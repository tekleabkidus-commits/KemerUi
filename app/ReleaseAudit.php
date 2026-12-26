<?php

namespace App;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

final class ReleaseAudit
{
    // Older kemer-1 manifests have no digest. Always verify the binding and
    // the supported reader, including when rolling back such a manifest.
    public static function read(object $entry, bool $verifyMedia = false): object
    {
        $bytes = Storage::get($entry->artifact);
        abort_unless(is_string($bytes) && (! isset($entry->artifact_sha256)
            || hash('sha256', $bytes) === $entry->artifact_sha256), 503, 'Missing or damaged release artifact.');
        $snapshot = json_decode($bytes);
        abort_unless(($snapshot->revision ?? null) === $entry->revision
            && ($snapshot->renderer_version ?? null) === 'kemer-1'
            && is_object($snapshot->document ?? null), 503, 'Unsupported or mismatched release artifact.');
        if ($verifyMedia) {
            foreach ($snapshot->media ?? [] as $id => $variants) {
                foreach ($variants as $variant) {
                    $path = "variants/$id/$variant->file";
                    abort_unless(Storage::exists($path) && (! isset($variant->size_bytes)
                        || Storage::size($path) === $variant->size_bytes), 503, 'Missing or incomplete retained media.');
                }
            }
        }

        return English::only($snapshot);
    }

    public static function inspect(string $brand, ?string $release, bool $inventory): array
    {
        abort_unless(Str::isUuid($brand), 422, 'Invalid brand.');
        $release ??= DB::table('brands')->whereId($brand)->value('live');
        abort_unless($release, 404, 'No active release.');
        $entries = Resolver::manifest($brand, $release);
        $job = DB::table('operations')->whereBrand($brand)->whereRelease($release)->whereStatus('published')->value('id');
        $outbox = DB::table('outbox')->whereRelease($release)->first();
        $invalid = [];
        $legacy = 0;
        foreach ($entries as $entry) {
            try {
                self::read($entry, true);
                $legacy += (int) ! isset($entry->artifact_sha256);
            } catch (\Throwable $e) {
                $invalid[] = $entry->id;
            }
        }
        $unreferenced = null;
        if ($inventory) {
            // Consider every historical manifest, including withdrawals and pins.
            // A concurrent writer can have uncommitted files. Never delete them.
            $retained = DB::table('releases')->whereBrand($brand)
                ->crossJoin(DB::raw('lateral jsonb_each(manifest) as e'))
                ->selectRaw("e.value->>'artifact' AS path")->distinct()->pluck('path');
            $unreferenced = count(array_diff(Storage::allFiles("artifacts/$brand"), $retained->all()));
        }

        return [
            'release' => $release, 'job' => $job, 'artifacts' => count($entries),
            'without_digest' => $legacy, 'invalid' => $invalid,
            'cache_marker' => ! $outbox ? 'missing' : ($outbox->delivered_at ? 'acknowledged' : 'pending'),
            'purge' => ! $outbox ? 'missing' : (! $outbox->purge_required ? 'not configured' : ($outbox->purged_at ? 'acknowledged' : 'pending')),
            'unreferenced_files' => $unreferenced,
        ];
    }
}
