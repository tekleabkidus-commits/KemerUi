<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Throwable;

/**
 * The single step between a saved draft and the public page. It works out what
 * the draft still needs, publishes those parts first and puts the draft live
 * before the request returns, using the same guarded operations as the API.
 */
final class GoLive
{
    /** Parts that must be published first because visitors have never seen them, dependencies first. */
    public static function missing(string $brand, object $entry, array $entries): array
    {
        return self::parts($brand, $entry, $entries)[0];
    }

    /** @return array{0: array<string, object>, 1: array<string, object>} never published, and newer than live */
    private static function parts(string $brand, object $entry, array $entries): array
    {
        $new = $newer = [];
        $seen = [$entry->id => true];
        $registry = Documents::find($brand, 'destinations');
        $settings = Documents::find($brand, 'settings');
        $links = array_column($entries[$registry->id]->document->actions ?? [], null, 'id');
        $drafted = array_column($registry->document->actions, null, 'id');
        $add = function (string $kind, ?string $id) use (&$add, &$walk, &$new, &$newer, &$seen, $brand, $entries) {
            if (! $id || isset($seen[$id]) || ! Str::isUuid($id)) {
                return;
            }
            $seen[$id] = true;
            $row = DB::table('documents')->whereBrand($brand)->whereKind($kind)->whereId($id)->whereArchived(false)->first();
            if (! $row) {
                return; // The publication check explains an unavailable part.
            }
            $part = Resolver::entry(Documents::decode($row));
            // A live part keeps serving its published version, so follow what that version uses.
            $walk($entries[$id] ?? $part);
            if (! isset($entries[$id])) {
                $new[$id] = $part;
            } elseif ($entries[$id]->version !== $part->version) {
                $newer[$id] = $part;
            }
        };
        $walk = function (object $part) use (&$add, &$new, &$seen, $settings, $registry, $links, $drafted) {
            $own = $used = [];
            Contract::visit($part->document, function ($o) use (&$add, &$own, &$used) {
                if (($o->kind ?? null) === 'shared_module' && ($o->mode ?? null) === 'follow') {
                    $add('modules', $o->shared_module_id ?? null);
                }
                foreach (['dataset_id' => 'datasets', 'form_definition_id' => 'form-definitions', 'default_footer_id' => 'footers'] as $field => $kind) {
                    if (is_string($o->$field ?? null)) {
                        $add($kind, $o->$field);
                    }
                }
                foreach (is_array($o->actions ?? null) ? $o->actions : [] as $action) {
                    $own[$action->id ?? ''] = true;
                }
                foreach ($o as $field => $value) {
                    if (is_string($value) && ($field === 'destination_key' || Resolver::actionField((string) $field))) {
                        $used[$value] = true;
                    }
                }
            });
            if ($part->kind === 'pages') {
                $mode = $part->document->footer->mode ?? 'none';
                $add('footers', $mode === 'selected' ? $part->document->footer->footer_id : ($mode === 'brand_default' ? $settings->document->default_footer_id : null));
            }
            // A link that exists only in the draft list has to be published with the page.
            if (array_intersect_key(array_diff_key($used, $own, $links), $drafted)) {
                $seen[$registry->id] = true;
                $new[$registry->id] ??= Resolver::entry($registry);
            }
        };
        if (! in_array($entry->kind, ['settings', 'destinations'], true)) {
            $add('settings', $settings->id);
            $add('destinations', $registry->id);
            if (isset($new[$registry->id]) && ! $registry->document->actions) {
                unset($new[$registry->id]);
            }
        }
        $walk($entry);

        return [$new, $newer];
    }

    private static function label(object $entry): string
    {
        return match ($entry->kind) {
            'settings' => 'Brand look',
            'destinations' => 'Links',
            'pages' => 'Page “'.$entry->name.'”',
            'modules' => 'Section “'.$entry->name.'”',
            'footers' => 'Footer “'.$entry->name.'”',
            'templates' => 'Template “'.$entry->name.'”',
            'datasets' => 'Table “'.$entry->name.'”',
            default => 'Form “'.$entry->name.'”',
        };
    }

    private static function describe(array $parts): array
    {
        return array_values(array_map(fn ($e) => ['id' => $e->id, 'kind' => $e->kind, 'name' => $e->name, 'label' => self::label($e)], $parts));
    }

    /** Build everything in memory first, so a problem is reported before anything changes. */
    private static function rehearse(string $brand, array $entries, array $steps): ?array
    {
        foreach ($steps as $step) {
            $entries[$step->id] = $step;
            try {
                (new Resolver($brand, $entries))->build($step);
                $end = $step->document->settings->visibility->ends_at ?? null;
                abort_if($step->kind === 'pages' && $end && now()->gte($end), 409, 'The end date of this page has passed. Change it in Page settings.');
            } catch (HttpException $e) {
                if ($e->getStatusCode() >= 500) {
                    throw $e;
                }

                return ['id' => $step->id, 'kind' => $step->kind, 'label' => self::label($step), 'message' => $e->getMessage()];
            }
        }

        return null;
    }

    /** What pressing Publish would do, without doing it. */
    public function check(string $brand, string $kind, string $id): array
    {
        $scope = Scope::check($brand);
        $target = Documents::find($brand, $kind, $id);
        $entry = Resolver::entry($target);
        $entries = Resolver::manifest($brand, $scope->live);
        [$new, $newer] = self::parts($brand, $entry, $entries);
        $review = (new Publishing)->impact($brand, $kind, $id);
        $affected = array_diff_key(Publishing::impactOf($entries, $entry), [$id => true]);

        return [
            'version' => $target->version,
            'live_version' => $entries[$id]->version ?? null,
            'schedule' => DB::table('operations')->whereBrand($brand)->whereStatus('scheduled')
                ->whereRaw("candidate::jsonb->'entry'->>'id' = ?", [$id])->orderBy('due')->first(['id', 'due']),
            'disabled' => $review['disabled'], 'pinned' => $review['pinned'], 'requires_reason' => $review['requires_reason'],
            'problem' => self::rehearse($brand, $entries, [...array_values($new), $entry]),
            'first' => self::describe($new), 'newer' => self::describe($newer),
            'affected' => array_values(array_map(fn ($key) => $entries[$key]->name, array_keys($affected))),
        ];
    }

    public function publish(Request $r, string $brand, string $kind, string $id)
    {
        $scope = Scope::check($brand, 'publish');
        $data = $r->validate(['version' => 'required|integer|min:1', 'reason' => 'nullable|string|max:500', 'restore' => 'sometimes|boolean',
            'preview_grant' => 'nullable|uuid', 'scheduled_at' => 'nullable|date_format:Y-m-d\TH:i:sP,Y-m-d\TH:i:s.v\Z|after:now', 'timezone' => 'nullable|timezone',
            'unlinked' => 'sometimes|boolean', 'include' => 'sometimes|array|max:50', 'include.*' => 'uuid']);
        $key = $r->header('Idempotency-Key');
        abort_unless(is_string($key) && $key !== '' && strlen($key) <= 128, 400, 'Provide Idempotency-Key.');
        $prior = DB::table('operations')->whereBrand($brand)->whereActor(auth()->id())
            ->whereRequestKey(self::key($key, 'publications', $id, $data['version']))->first();
        if ($prior) {
            abort_unless(in_array($prior->status, ['published', 'scheduled'], true), 409, $prior->reason ?: 'Publishing did not finish. Try again.');

            return ['status' => $prior->status, 'job' => $prior->id, 'release' => $prior->release, 'scheduled_at' => $prior->due, 'published' => [], 'newer' => [], 'version' => $data['version']];
        }
        $target = Documents::find($brand, $kind, $id);
        abort_if($target->version !== $data['version'], 409, 'This draft changed in another window. Reload it, then publish.');
        $entry = Resolver::entry($target);
        $entries = Resolver::manifest($brand, $scope->live);
        $review = (new Publishing)->impact($brand, $kind, $id);
        $need = fn ($what, $message) => response()->json(['message' => $message, 'needs' => $what], 409);
        if ($review['requires_reason'] && ! trim($data['reason'] ?? '')) {
            return $need('reason', 'This page has an urgent notice or a hidden legal section. Write a short reason for the record.');
        }
        if ($review['disabled'] && ! ($data['restore'] ?? false)) {
            return $need('restore', 'This page is offline. Publishing puts it back online.');
        }
        if ($review['pinned'] && empty($data['preview_grant'])) {
            return $need('review', 'This page was put back to an older version. Look at the new version before replacing it.');
        }
        [$new, $newer] = self::parts($brand, $entry, $entries);
        $include = array_flip($data['include'] ?? []);
        // Registry and brand look come first because every other part is built with them.
        $steps = $new;
        foreach (array_intersect_key($newer, $include) as $part) {
            $steps += self::missing($brand, $part, $entries) + [$part->id => $part];
        }
        $steps = array_values($steps);
        if ($problem = self::rehearse($brand, $entries, [...$steps, $entry])) {
            $own = $problem['id'] === $id;

            return response()->json(['message' => ($own ? '' : $problem['label'].': ').$problem['message'], 'problem' => $problem], 422);
        }
        $open = array_sum(array_map(fn ($part) => Resolver::unlinked($part->document), [...$steps, $entry]));
        if ($open && ! ($data['unlinked'] ?? false)) {
            return $need('links', $open === 1 ? 'One button has no link yet.' : $open.' buttons have no link yet.');
        }
        $renew = $review['pinned'] && $steps;
        if ($renew) {
            Publishing::reviewed($brand, $entry, $scope->live, $data['preview_grant']);
        }
        foreach ($steps as $step) {
            $this->run($brand, $step->kind, $step->id, 'publications', $key, [
                'reason' => $data['reason'] ?? 'Published with '.self::label($entry),
            ]);
        }
        if ($renew) {
            Publishing::renew($brand, $entry, $data['preview_grant']);
        }
        $op = $this->run($brand, $kind, $id, 'publications', $key, [
            'reason' => $data['reason'] ?? null, 'restore_delivery' => $data['restore'] ?? false,
            'rejoin' => $review['pinned'], 'preview_grant' => $data['preview_grant'] ?? null,
            'scheduled_at' => $data['scheduled_at'] ?? null, 'timezone' => $data['timezone'] ?? null,
        ], $target->version);

        return ['status' => $op->status, 'job' => $op->id, 'release' => $op->release, 'scheduled_at' => $data['scheduled_at'] ?? null,
            'published' => self::describe($steps), 'newer' => self::describe(array_diff_key($newer, $include)),
            'version' => $target->version];
    }

    /** Each step has its own stable key, so repeating a request cannot publish twice. */
    private static function key(string $key, string $action, string $id, int $version): string
    {
        return hash('sha256', "$key/$action/$id/$version");
    }

    /** Record one guarded operation and finish it now instead of waiting for a worker. */
    private function run(string $brand, string $kind, ?string $id, string $action, string $key, array $input = [], ?int $version = null): object
    {
        $review = $id ? (new Publishing)->impact($brand, $kind, $id) : ['impact_token' => null, 'requested_version' => 0];
        abort_if($version !== null && $version !== $review['requested_version'], 409, 'This draft changed in another window. Reload it, then publish.');
        $path = "/api/v1/studio/brands/$brand/$kind/$id/$action";
        $request = Request::create($path, 'POST', server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
            content: json_encode(array_filter($input, fn ($v) => $v !== null) + ['impact_token' => $review['impact_token'], 'requested_version' => $review['requested_version']]));
        $request->headers->set('Idempotency-Key', self::key($key, $action, $id ?? $input['release_id'], $review['requested_version']));
        $op = (new Publishing)->submit($request, $brand, $kind, $id, $action, false)->getData()->job_id;
        try {
            (new Activate($op))->handle();
        } catch (Throwable $e) {
            report($e);
            abort(503, 'Publishing did not finish. What visitors see has not changed. Try again.');
        }
        $row = DB::table('operations')->whereId($op)->first(['id', 'status', 'reason', 'release']);
        abort_unless(in_array($row->status, ['published', 'scheduled'], true), 409, $row->reason ?: 'Publishing did not finish. Try again.');

        return $row;
    }

    /** Put an earlier published version back at once: one page, or everything visitors see. */
    public function back(Request $r, string $brand, ?string $id = null)
    {
        Scope::check($brand, 'publish');
        $data = $r->validate(['release_id' => 'required|uuid', 'base_release_id' => ($id ? 'nullable' : 'required').'|uuid']);
        $op = $this->run($brand, $id ? 'pages' : 'releases', $id, 'rollbacks', $r->header('Idempotency-Key') ?: (string) Str::uuid(), $data);

        return ['status' => $op->status, 'job' => $op->id, 'release' => $op->release];
    }

    /**
     * Stop showing a page at once, or show the same version again. Its script
     * stays valid, and the draft is not touched.
     */
    public function delivery(Request $r, string $brand, string $id, string $state)
    {
        Scope::check($brand, 'publish');
        abort_unless($r->hasHeader('If-Match'), 428, 'Reload the page first.');
        $offline = $state === 'offline';

        return DB::transaction(function () use ($r, $brand, $id, $state, $offline) {
            DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
            Scope::check($brand, 'publish');
            $page = Documents::find($brand, 'pages', $id);
            abort_unless($r->header('If-Match') === $page->etag, 412, 'This page changed in another window. Reload it first.');
            abort_if($page->archived, 409, 'This page is in the trash.');
            abort_if((bool) $page->disabled === $offline, 409, "This page is already $state.");
            DB::table('documents')->whereId($id)->update(['disabled' => $offline]);
            PageKept::forget();
            Scope::audit($brand, $offline ? 'page.disabled' : 'page.enabled', $id, $page->version);

            return (new Documents)->read($brand, 'pages', $id);
        });
    }

    /** Move a draft to the archive, taking its public copy down first when there is one. */
    public function remove(Request $r, string $brand, string $kind, string $id)
    {
        $scope = Scope::check($brand, 'edit');
        abort_unless($r->hasHeader('If-Match'), 428, 'Reload the item first.');
        $row = Documents::find($brand, $kind, $id);
        abort_unless($r->header('If-Match') === $row->etag, 412, 'This item changed in another window. Reload it first.');
        $users = DB::table('documents')->whereBrand($brand)->whereArchived(false)->where('id', '!=', $id)
            ->whereRaw('strpos(document::text, ?) > 0', [$id])->orderBy('name')->limit(4)->pluck('name');
        abort_if($users->isNotEmpty(), 409, 'Still used in '.$users->join(', ', ' and ').'. Remove it there first.');
        if (isset(Resolver::manifest($brand, $scope->live)[$id])) {
            Scope::check($brand, 'publish');
            $this->run($brand, $kind, $id, 'archive', $r->header('Idempotency-Key') ?: (string) Str::uuid());
        }
        DB::table('operations')->whereBrand($brand)->whereIn('status', ['queued', 'scheduled'])
            ->whereRaw("candidate::jsonb->'entry'->>'id' = ?", [$id])->update(['status' => 'cancelled']);

        return (new StudioWorkspace)->archiveDraft($r, $brand, $kind, $id);
    }
}
