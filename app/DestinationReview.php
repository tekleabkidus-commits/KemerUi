<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpKernel\Exception\HttpException;

class DestinationReview
{
    // Match the resolver's local action precedence. A matching string in a
    // label, or an unused inline action, is not a dependency.
    private function keys(object $doc, array $datasets = []): array
    {
        $keys = [];
        $scan = function ($node) use (&$keys, $datasets) {
            $local = array_column($node->actions ?? [], null, 'id');
            $dataset = $datasets[$node->content->dataset_id ?? ''] ?? null;
            Contract::visit([$node->content ?? $node, $dataset], function ($value) use ($local, &$keys) {
                foreach ($value as $field => $id) {
                    if (! is_string($id) || ! Resolver::actionField($field)) {
                        continue;
                    }
                    $action = $local[$id] ?? null;
                    if (! $action) {
                        $keys[$id] = true;
                    } elseif ($action->type === 'brand_destination') {
                        $keys[$action->payload->destination_key] = true;
                    }
                }
            });
        };
        if (isset($doc->nodes) || isset($doc->type_key)) {
            Contract::visit($doc, function ($node) use ($scan) {
                if (isset($node->type_key, $node->content)) {
                    $scan($node);
                }
            });
        } else {
            $scan($doc);
        }

        return array_keys($keys);
    }

    // Traverse the unpublished follow graph without rewriting stored documents.
    // Frozen pins keep their historical registry. They do not follow this draft.
    private function expand(array $nodes, array $modules, int &$remaining, int $depth = 1, array $path = []): array
    {
        foreach ($nodes as $i => $node) {
            abort_if($depth > 3, 422, 'Review nested draft module depth.');
            if ($node->kind === 'shared_module') {
                $id = $node->shared_module_id;
                if ($node->mode === 'pinned' || ! isset($modules[$id])) {
                    continue;
                }
                abort_if(isset($path[$id]), 422, 'Review a circular draft module reference.');
                $child = $this->expand([$modules[$id]], $modules, $remaining, $depth, $path + [$id => true])[0];
                $child->id = $node->id;
                $nodes[$i] = $child;
                continue;
            }
            if (isset($node->type_key)) {
                abort_if(--$remaining < 0, 422, 'Review draft module count.');
            }
            $nodes[$i] = clone $node;
            if (isset($node->children)) {
                $nodes[$i]->children = $this->expand($node->children, $modules, $remaining, $depth + 1, $path);
            }
        }

        return $nodes;
    }

    private function sources(string $brand, ?string $release): iterable
    {
        $drafts = DB::table('documents')->whereBrand($brand)->whereArchived(false)
            ->orderBy('id')->get(['id', 'kind', 'name', 'document']);
        $byKind = [];
        $aliases = [];
        $defaultFooter = null;
        foreach ($drafts as $row) {
            $row->document = English::only(json_decode($row->document));
            $byKind[$row->kind][$row->id] = $row->document;
            if ($row->kind === 'settings') {
                $defaultFooter = $row->document->default_footer_id ?? null;
            }
            if ($row->kind === 'destinations') {
                foreach ($row->document->actions as $action) {
                    if ($action->type === 'brand_destination') {
                        $aliases[$action->id] = $action->payload->destination_key;
                    }
                }
            }
        }
        foreach ($drafts as $row) {
            if (in_array($row->kind, ['settings', 'destinations'])) {
                continue;
            }
            $doc = clone $row->document;
            $direct = $this->keys($doc);
            $footer = null;
            $remaining = 100;
            if (isset($doc->nodes)) {
                $doc->nodes = $this->expand($doc->nodes, $byKind['modules'] ?? [], $remaining);
            } elseif ($row->kind === 'modules') {
                $doc = $this->expand([$doc], $byKind['modules'] ?? [], $remaining)[0];
            }
            $keys = $this->keys($doc, $byKind['datasets'] ?? []);
            if ($row->kind === 'pages') {
                $footerId = match ($doc->footer->mode ?? 'none') {
                    'selected' => $doc->footer->footer_id ?? null,
                    'brand_default' => $defaultFooter,
                    default => null,
                };
                if (isset($byKind['footers'][$footerId])) {
                    $footer = clone $byKind['footers'][$footerId];
                    $footer->nodes = $this->expand($footer->nodes, $byKind['modules'] ?? [], $remaining);
                    $keys = array_merge($keys, $this->keys($footer, $byKind['datasets'] ?? []));
                }
            }
            foreach ($keys as $key) {
                if (isset($aliases[$key])) {
                    $keys[] = $aliases[$key];
                }
            }
            yield [$row, 'draft', array_unique($keys), $doc, $footer, $direct];
        }
        foreach (Resolver::manifest($brand, $release) as $entry) {
            if (! in_array($entry->kind, ['modules', 'pages', 'footers'])) {
                continue;
            }
            $snapshot = ReleaseAudit::read($entry);
            abort_unless(isset($snapshot->actions), 503, 'Live consumer inventory unavailable.');
            yield [$entry, $entry->pinned ? 'pinned' : 'live', array_column($snapshot->actions, 'id'), $snapshot->document, $snapshot->footer ?? null, null];
        }
    }

    // A historical registry entry may have the same key but a different URL.
    // Return identifiers separately so it never inflates the impact of a draft edit.
    private function pins(string $brand, $row, $state, $doc, $footer): array
    {
        $pins = [];
        $scan = function ($node) use (&$pins) {
            if (($node->kind ?? null) === 'shared_module' && $node->mode === 'pinned') {
                // Multiple modules can refer to the same legacy release ID.
                $pins[$node->shared_module_id.':'.$node->revision_id] = [$node->shared_module_id, $node->revision_id];
            }
        };
        Contract::visit($state === 'draft' ? [$doc, $footer] : $row->document, $scan);
        foreach ($row->bindings ?? [] as $binding) {
            if ($binding->kind === 'modules' && ($row->deps->{$binding->id} ?? null) !== $binding->revision) {
                $pins[$binding->id.':'.$binding->revision] = [$binding->id, $binding->revision];
            }
        }
        if ($state !== 'draft' && ! isset($row->bindings) && (array) ($row->deps ?? [])) {
            // Pre-binding snapshots expand away shared_module references.
            // Inspect dependencies from the publication that built this exact
            // revision, never from a newer registry or unpublished drafts.
            $manifest = DB::table('releases')->whereBrand($brand)
                ->whereRaw("manifest -> ? ->> 'revision' = ?", [$row->id, $row->revision])
                ->oldest()->orderBy('id')->value('manifest');
            $entries = (array) English::only(json_decode($manifest ?? '{}'));
            foreach ($row->deps as $id => $revision) {
                $source = $entries[$id] ?? null;
                if (($source->revision ?? null) === $revision && in_array($source->kind, ['footers', 'modules'])) {
                    Contract::visit($source->document, $scan);
                }
            }
        }

        return array_values($pins);
    }

    public function consumers(string $brand)
    {
        $b = Scope::check($brand);
        $uses = $retained = $cache = [];
        foreach ($this->sources($brand, $b->live) as [$row, $state, $keys, $doc, $footer, $direct]) {
            $consumer = ['id' => $row->id, 'kind' => $row->kind, 'name' => $row->name, 'state' => $state];
            foreach ($keys as $key) {
                $uses[$key][] = $consumer + ['indirect' => $direct !== null && ! in_array($key, $direct, true)];
            }
            $pending = $this->pins($brand, $row, $state, $doc, $footer);
            $seen = [];
            while ($pending) {
                [$id, $revision] = array_pop($pending);
                if (isset($seen[$id][$revision])) {
                    continue;
                }
                $seen[$id][$revision] = true;
                if (! isset($cache[$id][$revision])) {
                    $release = Resolver::pinnedRelease($brand, $id, $revision);
                    $source = Resolver::manifest($brand, $release)[$id];
                    $snapshot = ReleaseAudit::read($source);
                    abort_unless(isset($snapshot->actions), 503, 'Pinned consumer inventory unavailable.');
                    $cache[$id][$revision] = [$source->revision, array_column($snapshot->actions, 'id'), $this->pins($brand, $source, 'pinned', null, null)];
                }
                [$actual, $references, $nested] = $cache[$id][$revision];
                array_push($pending, ...$nested);
                foreach ($references as $key) {
                    $retained[$key][$state.':'.$row->id.':'.$actual] = $consumer + ['module' => $id, 'revision' => $actual];
                }
            }
        }

        return ['release' => $b->live, 'uses' => (object) $uses, 'retained' => (object) array_map('array_values', $retained)];
    }

    public function check(Request $request, string $brand)
    {
        $b = Scope::check($brand, 'admin');
        abort_if(strlen($request->getContent()) > 16000, 413);
        $action = json_decode($request->getContent());
        Contract::check('destinations', (object) ['actions' => [$action]], $brand);
        $p = $action->payload;
        if ($action->type === 'host_action' || ($action->target ?? '') === 'host') {
            return ['state' => 'unavailable', 'detail' => 'No approved native host adapter is configured.'];
        }
        if ($action->type === 'open_page') {
            try {
                [, $snapshot] = Delivery::live($p->page_public_id);
            } catch (HttpException $e) {
                if (! in_array($e->getStatusCode(), [404, 410, 503])) {
                    throw $e;
                }

                return ['state' => 'unavailable', 'detail' => 'Page is unpublished, disabled, expired or unavailable.'];
            }
            $mode = ($action->target ?? '') === 'embed' ? 'embed' : 'standalone';
            if (! Resolver::pageAvailable($action, $snapshot->document)) {
                return ['state' => 'unavailable', 'detail' => 'Requested delivery mode or language is unavailable.'];
            }

            return ['state' => 'ready', 'detail' => 'Published brand page available for '.$mode.' delivery.'];
        }
        if ($action->type === 'download') {
            $file = substr($p->variant_id, strlen($p->asset_id) + 1);
            $exists = Storage::exists("variants/$p->asset_id/$file");

            return $exists ? ['state' => 'ready', 'detail' => 'Ready variant exists in storage.'] : ['state' => 'unavailable', 'detail' => 'Variant file missing.'];
        }

        if (in_array($action->type, ['scroll_to', 'open_dialog'])) {
            $checked = 0;
            $at = now()->getTimestamp();
            $issues = [];
            foreach ($this->sources($brand, $b->live) as [$row, $state, $keys, $doc, $footer]) {
                if ($state === 'pinned' || ! in_array($action->id, $keys, true) || ! in_array($row->kind, ['pages', 'modules'])) {
                    continue;
                }
                $checked++;
                $hidden = [];
                foreach ($doc->locales ?? ['en'] as $locale) {
                    foreach (['mobile', 'tablet', 'desktop'] as $band) {
                        if (! Resolver::nodeAvailable($action, $doc, $footer, $at, $locale, $band)) {
                            $hidden[] = "$locale/$band";
                        }
                    }
                }
                if ($hidden) {
                    $issues[] = "$state · $row->name ($row->id) ".implode(', ', $hidden);
                }
            }
            if (! $checked) {
                return ['state' => 'context required', 'detail' => 'No page or module consumers to check.'];
            }
            if ($issues) {
                return ['state' => 'review required', 'detail' => 'Missing, hidden or incompatible targets now in '.implode(' · ', $issues).'.'];
            }

            return ['state' => 'target found', 'detail' => "Matched $checked page or module contexts across current languages and screen sizes. Check dynamic tabs in preview."];
        }

        if ($action->type === 'open_url' && SiteLink::short($p->url)) {
            $main = SiteLink::main(json_decode($b->origins));

            return $main
                ? ['state' => 'format only', 'detail' => 'Opens '.SiteLink::on($p->url, $main).', or the same page on the website that the player is on. Whether that page exists is not checked.']
                : ['state' => 'unavailable', 'detail' => 'Add your website first, under Share, Allowed websites.'];
        }

        return match ($action->type) {
            'open_url', 'telegram' => ['state' => 'format only', 'detail' => 'Valid external address format. Reachability and approval are unverified.'],
            default => ['state' => 'unavailable', 'detail' => 'Use a concrete destination instead of another registry key.'],
        };
    }
}
