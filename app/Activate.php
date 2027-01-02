<?php

namespace App;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;

class Activate implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $id) {}

    public function handle()
    {
        try {
            DB::transaction(function () {
                $op = DB::table('operations')->whereId($this->id)->lockForUpdate()->first();
                if (! $op || ! in_array($op->status, ['queued', 'scheduled']) || ($op->due && now()->lt($op->due))) {
                    return;
                }
                if ($op->due) {
                    abort_if(now()->subMinutes(15)->gt($op->due), 409, 'Schedule expired.');
                }
                $brand = $op->brand;
                $b = DB::table('brands')->whereId($brand)->firstOrFail();
                Scope::check($brand, 'publish', $op->actor);
                $c = English::only(json_decode($op->candidate));
                $release = (string) Str::uuid();
                $entry = $c->entry;
                $entries = Resolver::manifest($brand, $b->live);
                if (! $entry) {
                    abort_if($b->live !== $c->base, 409, 'Brand release changed.');
                    $entries = Resolver::manifest($brand, $c->source);
                    foreach ($entries as $e) {
                        ReleaseAudit::read($e, true);
                        $this->campaign($e);
                    }
                } else {
                    $id = $entry->id;
                    if ($c->action === 'publications' && ($entries[$id]->pinned ?? false)) {
                        abort_unless(isset($c->rejoinReview), 409, 'Review current dependencies before rejoining.');
                    }
                    $scope = Publishing::impactOf($entries, $entry);
                    if ($c->base !== $b->live && $op->due) {
                        // A schedule goes out with the brand as it is at that time. It stops
                        // only when the same item was published or rolled back meanwhile.
                        $before = Resolver::manifest($brand, $c->base)[$id] ?? null;
                        $after = $entries[$id] ?? null;
                        abort_if([$before?->version, $before?->pinned] !== [$after?->version, $after?->pinned], 409, 'This item was published again after it was scheduled.');
                    } elseif ($c->base !== $b->live) {
                        $this->checkMerge($c, Resolver::manifest($brand, $c->base), $entries);
                    }
                    if ($c->action === 'archive') {
                        abort_if(count($scope) > 1 || in_array($entry->kind, ['settings', 'destinations']), 409, 'Resource has live consumers.');
                        unset($entries[$id]);
                    } elseif ($c->action === 'rollbacks') {
                        $past = Resolver::manifest($brand, $c->source);
                        abort_unless(isset($past[$id]), 422, 'Page absent from selected release.');
                        ReleaseAudit::read($past[$id], true);
                        $entries[$id] = $past[$id];
                        $entries[$id]->pinned = true;
                        $this->campaign($entries[$id]);
                    } else {
                        if (isset($c->destination)) {
                            $scope += Publishing::impactOf($entries, $c->destination);
                            $entries[$c->destination->id] = $c->destination;
                        }
                        $entries[$id] = $entry;
                        $this->campaign($entry);
                        foreach ($scope as $key => $_) {
                            $entries[$key]->revision = (string) Str::uuid();
                        }
                        foreach ($scope as $key => $_) {
                            $e = $entries[$key];
                            $resolver = new Resolver($brand, $entries);
                            $artifact = $resolver->build($e);
                            if ($e->kind === 'pages') {
                                $e->bindings = $resolver->bindings();
                                if ($key === $id && isset($c->rejoinReview)) {
                                    $actual = json_decode(json_encode([$e->bindings, $artifact->media], JSON_THROW_ON_ERROR));
                                    abort_if($actual != [$c->rejoinReview->bindings, $c->rejoinReview->media], 409, 'Preview dependencies changed.');
                                }
                            }
                            $e->deps = (object) $artifact->deps;
                            $e->media_ids = array_keys($artifact->media);
                            if ($artifact->forms) {
                                $e->form_revisions = (object) array_map(fn ($form) => $form->revision, $artifact->forms);
                            } else {
                                unset($e->form_revisions);
                            }
                            $e->artifact = "artifacts/$brand/$release/$key.json";
                            $bytes = json_encode($artifact, JSON_THROW_ON_ERROR);
                            $e->artifact_sha256 = hash('sha256', $bytes);
                            abort_unless(Storage::put($e->artifact, $bytes), 503, 'Artifact write failed.');
                        }
                    }
                }
                // Artifact I/O is complete. Serialize the pointer switch and
                // recheck membership and every input against the locked base.
                $locked = DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
                if ($locked->live !== $b->live) {
                    $current = Resolver::manifest($brand, $locked->live);
                    $this->checkMerge($c, Resolver::manifest($brand, $b->live), $current);
                    foreach ($scope as $key => $_) {
                        foreach ($entries[$key]->deps as $target => $revision) {
                            abort_if(! array_key_exists($target, $scope) && ($current[$target]->revision ?? null) !== $revision, 409, 'Linked resource changed during build.');
                        }
                        $current[$key] = $entries[$key];
                    }
                    $entries = $current;
                    $b = $locked;
                }
                abort_if($op->due && now()->subMinutes(15)->gt($op->due), 409, 'Schedule expired.');
                if ($entry && $c->action !== 'archive') {
                    $this->campaign($entries[$entry->id]);
                }
                Scope::check($brand, 'publish', $op->actor);
                if ($entry && $entry->kind !== 'pages' && $c->action === 'publications') {
                    $state = DB::table('documents')->whereBrand($brand)->whereId($entry->id)->lockForUpdate()->firstOrFail();
                    abort_if($state->archived, 409, 'Publication target has been archived.');
                }
                if (($entry->kind ?? null) === 'pages' && $c->action === 'publications') {
                    $page = DB::table('documents')->whereBrand($brand)->whereId($entry->id);
                    $state = (clone $page)->lockForUpdate()->firstOrFail();
                    if ($c->restoreDelivery ?? false) {
                        abort_unless($state->disabled && $state->version === $entry->version && $c->base === $b->live,
                            409, 'Delivery review changed. Review the page again.');
                        $page->update(['disabled' => false]);
                        Scope::audit($brand, 'page.delivery_restored', $entry->id, $entry->version, $op->actor);
                    } else {
                        abort_if($state->disabled, 409, 'Page disabled. Review restoration separately.');
                    }
                }
                DB::table('releases')->insert(['id' => $release, 'brand' => $brand, 'actor' => $op->actor, 'manifest' => json_encode((object) $entries, JSON_THROW_ON_ERROR), 'target' => $entry->id ?? 'brand']);
                DB::table('brands')->whereId($brand)->update(['live' => $release]);
                // On another server the last page goes within its few seconds.
                PageKept::forget();
                DB::table('operations')->whereId($this->id)->update(['status' => 'published', 'release' => $release]);
                DB::table('outbox')->insert(['release' => $release, 'purge_required' => (bool) config('cms.purge_url')]);
                Scope::audit($brand, $c->action.' base='.($b->live ?? 'initial').' source='.($c->source ?? 'draft').' release='.$release, $entry->id ?? $release, $entry->version ?? null, $op->actor);
            });
        } catch (\Throwable $e) {
            $known = $e instanceof HttpException;
            DB::table('operations')->whereId($this->id)->whereIn('status', ['scheduled', 'queued'])->update(['status' => $known && $e->getStatusCode() === 409 ? 'conflict' : 'failed', 'reason' => $known ? $e->getMessage() : 'Build error']);
            if (! $known) {
                throw $e;
            }
        }
    }

    private function checkMerge($candidate, array $before, array $after): void
    {
        $entry = $candidate->entry;
        abort_if(! $entry || $candidate->action !== 'publications' || isset($candidate->rejoinReview)
            || in_array($entry->kind, ['settings', 'destinations'])
            || Publishing::impactOf($before, $entry) !== Publishing::impactOf($after, $entry), 409, 'Live targets changed.');

        foreach (array_unique([...array_keys($before), ...array_keys($after)]) as $key) {
            if (($before[$key]->revision ?? null) === ($after[$key]->revision ?? null)
                && ($before[$key]->pinned ?? null) === ($after[$key]->pinned ?? null)) {
                continue;
            }
            abort_if(($after[$key]->kind ?? '') !== 'pages', 409, 'Review dependency changes.');
            foreach (Publishing::impactOf($after, $entry) as $affected => $_) {
                abort_if(isset($after[$affected]->deps->$key), 409, 'Linked page changed.');
            }
        }
    }

    private function campaign($e)
    {
        if ($e->kind !== 'pages') {
            return;
        }
        $end = $e->document->settings->visibility->ends_at ?? null;
        abort_if($end && now()->gte($end), 409, 'Campaign expired.');
    }
}
