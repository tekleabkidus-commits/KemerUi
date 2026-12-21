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
                $b = DB::table('brands')->whereId($brand)->lockForUpdate()->first();
                Scope::check($brand, 'publish', $op->actor);
                $c = json_decode($op->candidate);
                $release = (string) Str::uuid();
                $entry = $c->entry;
                $entries = Resolver::manifest($brand, $b->live);
                if (! $entry) {
                    abort_if($b->live !== $c->base, 409, 'Brand release changed.');
                    $entries = Resolver::manifest($brand, $c->source);
                    foreach ($entries as $e) {
                        abort_unless(Storage::exists($e->artifact), 503, 'A retained artifact is unavailable.');
                        $this->campaign($e);
                    }
                } else {
                    $id = $entry->id;
                    $scope = Publishing::impactOf($entries, $entry);
                    if ($c->base !== $b->live) {
                        $old = Resolver::manifest($brand, $c->base);
                        abort_if($scope !== Publishing::impactOf($old, $entry) || $op->due || $c->action !== 'publications', 409, 'Live targets changed.');
                        foreach (array_unique([...array_keys($entries), ...array_keys($old)]) as $k) {
                            if (($entries[$k]->revision ?? null) === ($old[$k]->revision ?? null)) {
                                continue;
                            }
                            abort_if(($entries[$k]->kind ?? '') !== 'pages' || $entry->kind === 'settings' || $entry->kind === 'destinations', 409, 'Review dependency changes.');
                        }
                    }
                    if ($c->action === 'archive') {
                        abort_if(count($scope) > 1 || in_array($entry->kind, ['settings', 'destinations']), 409, 'Resource has live consumers.');
                        unset($entries[$id]);
                    } elseif ($c->action === 'rollbacks') {
                        $past = Resolver::manifest($brand, $c->source);
                        abort_unless(isset($past[$id]), 422, 'Page absent from selected release.');
                        abort_unless(Storage::exists($past[$id]->artifact), 503, 'The retained page artifact is unavailable.');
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
                            abort_unless(Storage::put($e->artifact, $bytes), 503, 'Artifact write failed.');
                        }
                    }
                }
                Scope::check($brand, 'publish', $op->actor);
                DB::table('releases')->insert(['id' => $release, 'brand' => $brand, 'actor' => $op->actor, 'manifest' => json_encode((object) $entries, JSON_THROW_ON_ERROR), 'target' => $entry->id ?? 'brand']);
                DB::table('brands')->whereId($brand)->update(['live' => $release]);
                DB::table('operations')->whereId($this->id)->update(['status' => 'published', 'release' => $release]);
                DB::table('outbox')->insert(['release' => $release]);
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

    private function campaign($e)
    {
        if ($e->kind !== 'pages') {
            return;
        }
        $end = $e->document->settings->visibility->ends_at ?? null;
        abort_if($end && now()->gte($end), 409, 'Campaign expired.');
    }
}
