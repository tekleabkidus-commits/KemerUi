<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class Publishing
{
    public static function impactOf($entries, $entry)
    {
        $scope = [$entry->id => $entries[$entry->id]->revision ?? null];
        foreach ($entries as $id => $e) {
            if ($e->pinned) {
                continue;
            }
            $global = in_array($entry->kind, ['settings', 'destinations']) && in_array($e->kind, ['pages', 'modules', 'footers']);
            if ($entry->kind === 'settings' && isset($entries[$entry->id])) {
                $old = clone $entries[$entry->id]->document;
                $new = clone $entry->document;
                unset($old->default_footer_id,$new->default_footer_id);
                if ($old == $new) {
                    $global = ($e->document->footer->mode ?? null) === 'brand_default';
                }
            }
            if ($global || isset($e->deps->{$entry->id})) {
                $scope[$id] = $e->revision;
            }
        }
        ksort($scope);

        return $scope;
    }

    public function impact($brand, $kind, $id)
    {
        $b = Scope::check($brand);
        $document = Documents::find($brand, $kind, $id);
        $entry = Resolver::entry($document);
        $entries = Resolver::manifest($brand, $b->live);
        $scope = self::impactOf($entries, $entry);
        if ($kind === 'settings' && request()->routeIs('api.*')) {
            $dest = Resolver::entry(Documents::find($brand, 'destinations'));
            $scope += self::impactOf($entries, $dest);
            $scope['destination_version'] = $dest->version;
        }

        $requiresReason = false;
        if (in_array($kind, ['pages', 'modules', 'footers'], true)) {
            Contract::visit($entry->document, function ($node) use (&$requiresReason) {
                if (($node->type_key ?? null) === 'announcement' && ($node->content->tone ?? null) === 'urgent') {
                    $requiresReason = true;
                }
                if (($node->type_key ?? null) === 'legal') {
                    foreach (['mobile', 'tablet', 'desktop'] as $band) {
                        if (($node->responsive->$band->visible ?? true) === false ||
                            (isset($node->visibility->devices) && ! in_array($band, $node->visibility->devices, true))) {
                            $requiresReason = true;
                        }
                    }
                }
            });
        }

        return ['disabled' => $kind === 'pages' && $document->disabled, 'requires_reason' => $requiresReason, 'base_release_id' => $b->live, 'requested_version' => $entry->version, 'impact_token' => hash('sha256', json_encode([$b->live, $entry->id, $entry->version, $scope])), 'affected' => array_map(fn ($k) => $entries[$k]->name ?? $entry->name, array_keys($scope)), 'previous' => $entries[$id]->document ?? null, 'pinned' => $entries[$id]->pinned ?? false];
    }

    public function preview($brand, $kind, $id, $minutes = 30, $expected = null)
    {
        $b = Scope::check($brand);
        $d = Documents::find($brand, $kind, $id);
        abort_if($expected !== null && $d->version !== $expected, 409);
        $entries = Resolver::manifest($brand, $b->live);
        $rejoin = request()->boolean('rejoin');
        if ($rejoin) {
            Scope::check($brand, 'publish');
            abort_unless($kind === 'pages' && ($entries[$id]->pinned ?? false), 409, 'Page is no longer pinned.');
        }
        // Ordinary drafts may be incomplete. A rejoin review must use the
        // publication resolver, including frozen pins, forms and actions.
        $entry = Resolver::entry($d);
        // Show parts that Publish would put live together with this draft.
        $entries += GoLive::missing($brand, $entry, $entries);
        $resolver = new Resolver($brand, $entries, ! $rejoin);
        $snapshot = $resolver->build($entry);
        $review = $rejoin ? self::review($entry, $b->live, $resolver, $snapshot) : null;
        $grant = (string) Str::uuid();
        DB::transaction(function () use ($brand, $grant, $snapshot, $minutes, $review) {
            DB::table('brands')->whereId($brand)->sharedLock()->firstOrFail();
            Scope::check($brand);
            DB::table('previews')->insert(['id' => $grant, 'brand' => $brand, 'snapshot' => json_encode($snapshot), 'review' => $review ? json_encode($review, JSON_THROW_ON_ERROR) : null, 'actor' => auth()->id(), 'expires' => now()->addMinutes($minutes)]);
        });

        return ['grant_id' => $grant, 'url' => '/preview/'.$grant] + ($review ? ['review' => $review] : []);
    }

    private static function review(object $entry, ?string $base, Resolver $resolver, object $snapshot): array
    {
        return ['page' => $entry->id, 'version' => $entry->version, 'base' => $base,
            'bindings' => $resolver->bindings(), 'media' => $snapshot->media];
    }

    /** What this person saw before a page that was put back follows its shared parts again. */
    public static function reviewed(string $brand, object $entry, ?string $base, ?string $grant): object
    {
        abort_unless(Str::isUuid($grant), 409, 'Preview and confirm rejoining published dependencies.');
        $row = DB::table('previews')->whereBrand($brand)->whereActor(auth()->id())->whereId($grant)
            ->whereNotNull('opened_at')->where('expires', '>', now())->sharedLock()->first();
        $review = json_decode($row->review ?? 'null');
        abort_unless($review && $review->page === $entry->id && $review->version === $entry->version
            && $review->base === $base, 409, 'Open a new preview of the current draft and shared dependencies.');

        return $review;
    }

    /** Keep a review valid after the new parts it showed went live just before the page. */
    public static function renew(string $brand, object $entry, string $grant): void
    {
        $base = Scope::check($brand, 'publish')->live;
        $resolver = new Resolver($brand, Resolver::manifest($brand, $base));
        $snapshot = $resolver->build($entry);
        DB::table('previews')->whereId($grant)->update(['review' => json_encode(self::review($entry, $base, $resolver, $snapshot), JSON_THROW_ON_ERROR)]);
    }

    public function revoke($brand, $grant)
    {
        Scope::check($brand);
        DB::table('previews')->whereBrand($brand)->whereActor(auth()->id())->whereId($grant)->delete();

        return response()->noContent();
    }

    public function submit(Request $r, $brand, $kind, $id, $action, bool $queue = true)
    {
        $b = Scope::check($brand, 'publish');
        $actor = auth()->id();
        $key = $r->header('Idempotency-Key');
        abort_unless(is_string($key) && strlen($key) > 0 && strlen($key) <= 128, 400, 'Provide Idempotency-Key.');
        $digest = hash('sha256', $r->path().$r->getContent());
        $op = DB::transaction(function () use ($r, $brand, $kind, $id, $action, $actor, $key, $digest) {
            $b = DB::table('brands')->whereId($brand)->lockForUpdate()->first();
            Scope::check($brand, 'publish', $actor);
            $prior = DB::table('operations')->whereBrand($brand)->whereActor($actor)->whereRequestKey($key)->first();
            if ($prior) {
                abort_if($prior->digest !== $digest, 409, 'Key reused for a different request.');

                return $prior->id;
            }
            $r->validate(['release_id' => 'required_if:rollback,true|nullable|uuid', 'scheduled_at' => 'nullable|date_format:Y-m-d\TH:i:sP,Y-m-d\TH:i:s.v\Z|after:now']);
            $base = $b->live;
            $entry = null;
            $editorial_reason = null;
            $rejoinReview = null;
            $restoreDelivery = false;
            if ($kind !== 'releases') {
                $target = Documents::find($brand, $kind, $id);
                abort_if($target->archived && $action === 'publications', 409, 'Restore the archived draft before publication.');
                $entry = Resolver::entry($target);
                $review = $this->impact($brand, $kind, $id);
                abort_if($r->impact_token !== $review['impact_token'] || $r->requested_version !== $entry->version, 409, 'Inputs changed. Review again.');
                if ($review['requires_reason'] && $action === 'publications') {
                    $editorial_reason = $r->validate(['reason' => 'required|string|max:500'])['reason'];
                }
                if ($review['disabled'] && $action === 'publications') {
                    abort_unless($r->boolean('restore_delivery'), 409, 'Confirm restoring public page delivery.');
                    $restoreDelivery = true;
                }
                if ($review['pinned'] && $action === 'publications') {
                    abort_unless($r->boolean('rejoin'), 409, 'Preview and confirm rejoining published dependencies.');
                    $rejoinReview = self::reviewed($brand, $entry, $base, $r->preview_grant);
                }
            } else {
                abort_if($r->base_release_id !== $base, 409, 'Release changed.');
            }
            $source = $r->release_id;
            if ($action === 'rollbacks') {
                abort_unless($source && in_array($kind, ['pages', 'releases']), 422, 'Choose a release.');
            }
            $destination = null;
            if ($kind === 'settings' && $r->routeIs('api.*')) {
                $destination = Resolver::entry(Documents::find($brand, 'destinations'));
                abort_if($destination->version !== $r->destination_version, 409, 'Destinations changed.');
            }
            $candidate = json_encode(compact('entry', 'action', 'base', 'source', 'destination', 'editorial_reason', 'rejoinReview', 'restoreDelivery'));
            $op = (string) Str::uuid();
            DB::table('operations')->insert(['id' => $op, 'brand' => $brand, 'actor' => $actor, 'request_key' => $key, 'digest' => $digest, 'candidate' => $candidate, 'due' => $r->scheduled_at, 'timezone' => $r->timezone ?? 'Africa/Addis_Ababa', 'status' => $r->scheduled_at ? 'scheduled' : 'queued']);

            return $op;
        });
        $job = DB::table('operations')->whereId($op)->first();
        if ($queue && $job->status === 'queued' && ! $r->routeIs('api.createTemplateVersion')) {
            DispatchRecovery::afterCommit(new Activate($op));
        }

        return response()->json(['job_id' => $op, 'base_release_id' => json_decode($job->candidate)->base, 'requested_version' => $r->requested_version, 'status_url' => "/api/v1/brands/$brand/jobs/$op"], 202);
    }

    public function rollback(Request $r, $brand)
    {
        return $this->submit($r, $brand, 'releases', null, 'rollbacks');
    }

    public function cancel($brand, $id)
    {
        Scope::check($brand, 'publish');
        abort_unless(DB::table('operations')->whereBrand($brand)->whereId($id)->whereIn('status', ['queued', 'scheduled'])->update(['status' => 'cancelled']), 409);
        Scope::audit($brand, 'cancel', $id);

        return response()->noContent();
    }

    private function restorationToken($current, $base, $source, $entry): string
    {
        return hash('sha256', json_encode([auth()->id(), $current->brand, $current->id, $current->version, $base, $source, $entry], JSON_THROW_ON_ERROR));
    }

    public function restoreDraft(Request $r, $brand, $kind, $id)
    {
        $ability = in_array($kind, ['settings', 'destinations'], true) ? 'admin' : 'edit';
        Scope::check($brand, $ability);
        $r->validate(['release' => 'required|uuid', 'review_token' => 'required|string|size:64', 'replace_draft' => 'accepted']);
        abort_unless($r->hasHeader('If-Match'), 428, 'If-Match required.');
        $entry = Resolver::manifest($brand, $r->release)[$id] ?? null;
        abort_unless($entry && $entry->kind === $kind && $entry->id === $id, 422, 'Choose a version of this resource.');
        ReleaseAudit::read($entry, true);
        Contract::check($kind, $entry->document, $brand);

        return DB::transaction(function () use ($r, $brand, $kind, $id, $ability, $entry) {
            $base = DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail()->live;
            Scope::check($brand, $ability);
            $current = Documents::find($brand, $kind, $id);
            abort_if($current->etag !== $r->header('If-Match'), 412, 'Draft changed. Compare versions again.');
            abort_unless(hash_equals($this->restorationToken($current, $base, $r->release, $entry), $r->review_token),
                409, 'Review the current draft and release again.');
            abort_if($kind === 'datasets' && $entry->document->kind !== $current->document->kind, 409, 'Dataset type changed.');
            $version = $current->version + 1;
            $updated = DB::table('documents')->whereBrand($brand)->whereId($id)->whereVersion($current->version)->update([
                'version' => $version, 'document' => json_encode($entry->document, JSON_THROW_ON_ERROR),
                'updated_at' => now(), 'archived' => false,
            ]);
            abort_unless($updated, 412, 'Draft changed. Compare versions again.');
            Scope::audit($brand, 'restore.draft source='.$entry->revision, $id, $version);

            return (new Documents)->read($brand, $kind, $id);
        });
    }

    public function versions($brand, $kind, $id)
    {
        $base = Scope::check($brand)->live;
        $current = Documents::find($brand, $kind, $id);
        if (request()->has('page')) {
            // Pick the latest containing release per revision before filtering.
            $entries = DB::table('releases')->whereBrand($brand)
                ->selectRaw('id, created_at, manifest -> ?::text as entry', [$id]);
            $latest = DB::query()->fromSub($entries, 'entries')->whereNotNull('entry')
                ->selectRaw("distinct on (entry->>'revision') *")
                ->orderByRaw("entry->>'revision', created_at desc, id desc");

            return StudioList::window(DB::query()->fromSub($latest, 'versions'), 'revisions', function ($row) use ($current, $base) {
                $entry = English::only(json_decode($row->entry));

                return ['release' => $row->id, 'at' => $row->created_at, 'entry' => $entry,
                    'review_token' => $this->restorationToken($current, $base, $row->id, $entry)];
            });
        }
        $versions = [];
        foreach (DB::table('releases')->whereBrand($brand)->latest()->cursor() as $release) {
            $e = English::only(json_decode($release->manifest)->$id ?? null);
            if ($e && ! isset($versions[$e->revision])) {
                $versions[$e->revision] = ['release' => $release->id, 'at' => $release->created_at, 'entry' => $e,
                    'review_token' => $this->restorationToken($current, $base, $release->id, $e)];
            }
        }

        return array_values($versions);
    }

    public function history($brand)
    {
        $b = Scope::check($brand);
        $entries = request()->has('entries') && ! request()->filled('entries')
            ? [] : Resolver::manifest($brand, $b->live);
        if (request()->filled('entries')) {
            $ids = request()->validate(['entries' => 'array|list|max:25', 'entries.*' => 'uuid'])['entries'];
            $entries = array_intersect_key((array) $entries, array_flip($ids));
        }
        $releaseQuery = DB::table('releases')->whereBrand($brand)->select(['id', 'actor', 'target', 'created_at']);
        $jobQuery = DB::table('operations')->whereBrand($brand)->select(['id', 'status', 'reason', 'due', 'release', 'created_at']);
        $windows = [];
        if (request()->has('page')) {
            $params = request()->validate(['jobs' => 'sometimes|array:page,search,sort']);
            $releaseWindow = StudioList::window($releaseQuery, 'releases');
            $jobWindow = StudioList::window($jobQuery, 'operations', query: $params['jobs'] ?? ['page' => 1]);
            $releases = $releaseWindow['items'];
            $jobs = $jobWindow['items'];
            unset($releaseWindow['items'], $jobWindow['items']);
            $windows = ['release_window' => $releaseWindow, 'job_window' => $jobWindow];
        } else {
            $releases = $releaseQuery->latest()->limit(100)->get();
            $jobs = $jobQuery->latest()->limit(100)->get();
        }

        if (config('cms.hosted_test') && $b->role === 'Owner') {
            try {
                $windows['pulses'] = HostedTest::pulses();
            } catch (\Throwable) {
                // A cache incident must not take down durable release history.
                $windows['pulses'] = ['worker_age_s' => null, 'scheduler_age_s' => null];
            }
        }
        $markers = DB::table('outbox')->whereIn('release', $jobs->pluck('release'))->get()->keyBy('release');
        foreach ($jobs as $job) {
            if ($job->release) {
                $row = $markers->get($job->release);
                $job->cache_marker = ! $row ? 'missing' : ($row->delivered_at ? 'acknowledged' : 'pending retry');
                $job->purge = ! $row ? 'missing' : (! $row->purge_required ? 'not configured' : ($row->purged_at ? 'acknowledged' : 'pending retry'));
            }
        }

        return ['live' => $b->live, 'entries' => $entries, 'releases' => $releases, 'jobs' => $jobs] + $windows;
    }

    public function job($brand, $id)
    {
        Scope::check($brand);

        return DB::table('operations')->whereBrand($brand)->whereId($id)->firstOrFail(['id', 'status', 'reason', 'release', 'due']);
    }
}
