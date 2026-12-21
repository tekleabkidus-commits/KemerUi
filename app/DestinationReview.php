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
    private function keys(object $doc): array
    {
        $keys = [];
        $scan = function ($node) use (&$keys) {
            $local = array_column($node->actions ?? [], null, 'id');
            Contract::visit($node->content ?? $node, function ($value) use ($local, &$keys) {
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

    private function sources(string $brand, ?string $release): iterable
    {
        $drafts = DB::table('documents')->whereBrand($brand)->whereArchived(false)
            ->whereNotIn('kind', ['destinations', 'settings'])->orderBy('id')->cursor();
        foreach ($drafts as $row) {
            $doc = json_decode($row->document);
            yield [$row, 'draft', $this->keys($doc), $doc, null];
        }
        foreach (Resolver::manifest($brand, $release) as $entry) {
            if (! in_array($entry->kind, ['modules', 'pages', 'footers'])) {
                continue;
            }
            $snapshot = json_decode(Storage::get($entry->artifact) ?? 'null');
            abort_unless(isset($snapshot->actions), 503, 'Live consumer inventory unavailable.');
            yield [$entry, $entry->pinned ? 'pinned' : 'live', array_column($snapshot->actions, 'id'), $snapshot->document, $snapshot->footer ?? null];
        }
    }

    public function consumers(string $brand)
    {
        $b = Scope::check($brand);
        $uses = [];
        foreach ($this->sources($brand, $b->live) as [$row, $state, $keys]) {
            foreach ($keys as $key) {
                $uses[$key][] = ['id' => $row->id, 'kind' => $row->kind, 'name' => $row->name, 'state' => $state];
            }
        }

        return ['release' => $b->live, 'uses' => (object) $uses];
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
            $issues = [];
            foreach ($this->sources($brand, $b->live) as [$row, $state, $keys, $doc, $footer]) {
                if (! in_array($action->id, $keys, true) || ! in_array($row->kind, ['pages', 'modules'])) {
                    continue;
                }
                $checked++;
                if (! Resolver::nodeAvailable($action, $doc, $footer)) {
                    $issues[] = "$state · $row->name ($row->id)";
                }
            }
            if (! $checked) {
                return ['state' => 'context required', 'detail' => 'No direct page or module consumers to check.'];
            }
            if ($issues) {
                return ['state' => 'review required', 'detail' => 'Check for missing, disabled, duplicate or incompatible nodes in '.implode(', ', $issues).'. Drafts exclude linked content.'];
            }

            return ['state' => 'target found', 'detail' => "Matched $checked direct page or module contexts. Verify visibility at the intended time and screen width."];
        }

        return match ($action->type) {
            'open_url', 'telegram' => ['state' => 'format only', 'detail' => 'Valid external address format. Reachability and approval are unverified.'],
            default => ['state' => 'unavailable', 'detail' => 'Use a concrete destination instead of another registry key.'],
        };
    }
}
