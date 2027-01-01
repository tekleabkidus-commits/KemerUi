<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

class PageCopies
{
    private int $count = 0;

    private function detach($nodes, $source, $entries, $path = [])
    {
        foreach ($nodes as $i => $n) {
            abort_if(++$this->count > 300 || count($path) > 3, 422, 'Too many nested shared modules.');
            if ($n->kind === 'shared_module') {
                $id = $n->shared_module_id;
                abort_if(in_array($id, $path, true), 422, 'Circular shared reference.');
                $manifest = $entries;
                if ($n->mode === 'pinned') {
                    $release = Resolver::pinnedRelease($source, $id, $n->revision_id);
                    $manifest = Resolver::manifest($source, $release);
                }
                $module = $manifest[$id]->document ?? Documents::find($source, 'modules', $id)->document;
                $node = json_decode(json_encode($module, JSON_THROW_ON_ERROR));
                $node->id = $n->id;
                $nodes[$i] = $this->detach([$node], $source, $manifest, [...$path, $id])[0];
            } elseif (isset($n->children)) {
                $n->children = $this->detach($n->children, $source, $entries, $path);
            }
        }

        return $nodes;
    }

    private function referenceList($document, $source, $target, $windowed, &$eligible)
    {
        $resources = [];
        $urls = [];
        $add = function ($kind, $id) use (&$resources, $source, $target, $windowed, &$eligible) {
            if (isset($resources[$id])) {
                return;
            }
            Contract::reference($source, $kind, $id);
            $query = $kind === 'media' ? DB::table('media')->whereState('ready') : DB::table('documents')->whereKind($kind)->whereArchived(false);
            $src = (clone $query)->whereBrand($source)->whereId($id)->first();
            $filter = ['picker' => 1];
            if ($kind === 'media') {
                $filter['mime_group'] = explode('/', $src->mime)[0];
                $query->where('mime', 'like', $filter['mime_group'].'/%');
            }
            if ($kind === 'datasets') {
                $filter['dataset_kind'] = json_decode($src->document)->kind;
                $query->where('document->kind', $filter['dataset_kind']);
            }
            $query->whereBrand($target);
            $eligible[$id] = clone $query;
            $resources[$id] = ['kind' => $kind, 'name' => $src->name];
            if ($windowed) {
                // Bind the same inventory (IDs and names) without returning
                // every possible replacement for every referenced object.
                $inventory = $query->selectRaw("encode(sha256(convert_to(coalesce(string_agg(json_build_array(id, name)::text, ',' order by id), ''), 'UTF8')), 'hex') as fingerprint")->first();
                $resources[$id] += ['filter' => $filter, 'inventory' => $inventory->fingerprint];
            } else {
                $resources[$id]['choices'] = $query->orderBy('name')->orderBy('id')->get(['id', 'name']);
            }
        };
        Contract::visit($document, function ($o) use ($add, &$urls) {
            foreach (['asset_id' => 'media', 'page_public_id' => 'pages', 'dataset_id' => 'datasets', 'form_definition_id' => 'form-definitions'] as $field => $kind) {
                if (isset($o->$field)) {
                    $add($kind, $o->$field);
                }
            }
            foreach ($o->captions ?? [] as $id) {
                $add('media', $id);
            }
            if ($url = self::url($o)) {
                $urls[hash('sha256', $url)] = $url;
            }
        });

        return compact('resources', 'urls');
    }

    private static function url($action)
    {
        return match ($action->type ?? null) {
            'open_url' => $action->payload->url ?? null,
            'telegram' => isset($action->payload->username) ? 'https://t.me/'.$action->payload->username.(isset($action->payload->start) ? '?start='.$action->payload->start : '') : null,
            default => null
        };
    }

    public function handle(Request $request, $brand)
    {
        Scope::check($brand, 'edit');
        $request->validate(['windowed' => 'sometimes|boolean', 'source_brand' => 'required|uuid', 'source_id' => 'required|uuid', 'detach' => 'required|boolean']);
        $source = $request->source_brand;
        $b = Scope::check($source, 'edit');
        $page = Documents::find($source, 'pages', $request->source_id);
        abort_if($page->archived, 409, 'Restore the source page first.');
        $doc = $page->document;
        $cross = $brand !== $source;
        $detach = $cross || $request->boolean('detach');
        if ($detach) {
            $doc->nodes = $this->detach($doc->nodes, $source, Resolver::manifest($source, $b->live));
        }
        if ($cross) {
            $doc->footer = (object) ['mode' => 'brand_default'];
            unset($doc->settings->theme_overrides);
        }
        $eligible = [];
        $review = $cross ? $this->referenceList($doc, $source, $brand, $request->boolean('windowed'), $eligible) : ['resources' => [], 'urls' => []];
        $token = hash('sha256', json_encode([$page->id, $page->version, $brand, $detach, $doc, $review], JSON_THROW_ON_ERROR));
        if ($request->is('*/copy-review')) {
            return $review + ['review_token' => $token, 'etag' => $page->etag, 'detached' => $detach];
        }
        $request->validate(['name' => 'required|string|max:120', 'review_token' => 'required|string', 'retain' => 'sometimes|array', 'resources' => 'sometimes|array']);
        abort_unless($request->hasHeader('If-Match'), 428);
        abort_unless($request->header('If-Match') === $page->etag, 412, 'Source page changed. Review the copy again.');
        abort_unless(hash_equals($token, $request->review_token), 409, 'Copy inputs changed. Review again.');
        $map = $request->input('resources', []);
        $files = [];
        foreach ($review['resources'] as $id => $resource) {
            if ($resource['kind'] === 'media' && ! ($map[$id] ?? null)) {
                // Without another choice the page brings its own file.
                $files[$id] = $map[$id] = (string) Str::uuid();

                continue;
            }
            abort_unless(Str::isUuid($map[$id] ?? null) && $eligible[$id]->whereId($map[$id])->exists(), 422, 'Choose a replacement in the target brand.');
        }
        $retain = $request->input('retain', []);
        if ($cross) {
            Contract::visit($doc, function ($o) use ($map, $retain) {
                if (isset($o->actions)) {
                    $o->actions = array_values(array_filter($o->actions, function ($action) use ($retain) {
                        $url = self::url($action);

                        return ! $url || in_array(hash('sha256', $url), $retain, true);
                    }));
                }
                if (isset($o->asset_id)) {
                    Media::replaceReference($o, $map[$o->asset_id]);
                }
                foreach (['page_public_id', 'dataset_id', 'form_definition_id'] as $field) {
                    if (isset($o->$field)) {
                        $o->$field = $map[$o->$field];
                    }
                }
                if (isset($o->captions)) {
                    foreach ($o->captions as $key => $id) {
                        $o->captions->$key = $map[$id];
                    }
                }
            });
        }
        // Re-key each occurrence separately before remapping page-level references.
        foreach ($doc->nodes as $node) {
            self::rekeyChildren($node);
        }
        $doc = Documents::rekey($doc);
        $doc->settings->title ??= (object) [];
        $doc->settings->title->{$doc->default_locale} = $request->name;
        $body = ['name' => $request->name, 'document' => $doc];
        $r = Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode($body, JSON_THROW_ON_ERROR));
        $written = [];
        try {
            return DB::transaction(function () use ($r, $brand, $source, $page, $files, &$written) {
                foreach ($files as $id => $new) {
                    Media::copyTo($brand, $new, DB::table('media')->whereBrand($source)->whereId($id)->sharedLock()->first(), $written);
                }
                $response = (new Documents)->write($r, $brand, 'pages');
                Scope::audit($brand, 'page.copied', $response->getData()->id, 1);
                Scope::audit($source, 'page.copy_source', $page->id, $page->version);

                return $response;
            });
        } catch (Throwable $e) {
            Media::discard($written);
            throw $e;
        }
    }

    private static function rekeyChildren($node)
    {
        if (! isset($node->children)) {
            return;
        }
        foreach ($node->children as $child) {
            self::rekeyChildren($child);
        }
        if (($node->type_key ?? null) === 'tabs') {
            $id = $node->id;
            Documents::rekey($node);
            $node->id = $id;
        }
    }
}
