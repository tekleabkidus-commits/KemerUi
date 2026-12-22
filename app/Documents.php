<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class Documents
{
    const KINDS = ['pages', 'modules', 'footers', 'templates', 'settings', 'destinations', 'datasets', 'form-definitions'];

    public static function find($brand, $kind, $id = null)
    {
        abort_unless(in_array($kind, self::KINDS), 404);
        $q = DB::table('documents')->whereBrand($brand)->whereKind($kind);
        if ($id !== null) {
            abort_unless(Str::isUuid($id), 404);
            $q->whereId($id);
        } else {
            abort_unless(in_array($kind, ['settings', 'destinations']), 404);
        }
        $doc = $q->first();
        abort_unless($doc, 404);

        return self::decode($doc);
    }

    public static function decode($doc)
    {
        $doc->document = json_decode($doc->document);
        $doc->etag = '"v'.$doc->version.'"';

        return $doc;
    }

    public function index($brand, $kind)
    {
        Scope::check($brand);
        $q = DB::table('documents')->whereBrand($brand)->whereKind($kind)->orderByDesc('updated_at')->orderBy('id');

        // Keep the unpaged array for explicit dependency pickers. The
        // Studio document lists only fetch their current window.
        if (request()->has('page') && in_array($kind, ['pages', 'templates', 'modules', 'footers', 'datasets', 'form-definitions'], true)) {
            $input = request()->validate(['page' => 'required|integer|min:1|max:1000000', 'search' => 'nullable|string|max:200',
                'sort' => 'sometimes|in:recent,name', 'language' => 'nullable|in:en,am']);
            if (($input['sort'] ?? 'recent') === 'name') {
                $q->reorder()->orderByRaw('lower(name)')->orderBy('id');
            }
            if ($input['language'] ?? null) {
                if (in_array($kind, ['pages', 'templates', 'footers'], true)) {
                    $q->whereJsonContains('document->locales', $input['language']);
                } else {
                    // Module, dataset and form drafts store translations without a locale envelope.
                    $q->whereRaw('jsonb_path_exists(document, ?::jsonpath)', ['$.**.'.$input['language']]);
                }
            }
            if (($search = trim($input['search'] ?? '')) !== '') {
                $q->whereRaw("strpos(lower(concat_ws(' ',name,slug,id::text)),lower(?)) > 0", [$search]);
            }
            $total = (clone $q)->count();
            $pages = max(1, (int) ceil($total / 25));
            $page = min((int) $input['page'], $pages);
            $items = $q->forPage($page, 25)->get()->map(fn ($d) => self::decode($d));

            return compact('items', 'page', 'pages', 'total');
        }

        return $q->get()->map(fn ($d) => self::decode($d));
    }

    public function read($brand, $kind, $id = null)
    {
        Scope::check($brand);
        $d = self::find($brand, $kind, $id);

        return response()->json($d)->header('ETag', $d->etag);
    }

    private static function applyTemplate($brand, $body)
    {
        abort_if(isset($body->document), 422, 'Use a document or template, not both.');
        $b = Scope::check($brand, 'edit');
        $source = self::find($brand, 'templates', $body->template_id);
        $entry = Resolver::manifest($brand, $b->live)[$source->id] ?? null;
        if (isset($body->template_version_id)) {
            $entry = null;
            foreach (DB::table('releases')->whereBrand($brand)->latest()->cursor() as $release) {
                $version = json_decode($release->manifest)->{$source->id} ?? null;
                if (($version->revision ?? null) === $body->template_version_id) {
                    $entry = $version;
                    break;
                }
            }
        }
        abort_unless($entry, 422, 'Publish a template version first.');

        return self::rekey($entry->document);
    }

    public static function rekey($document)
    {
        $ids = [];
        Contract::visit($document, function ($o) use (&$ids) {
            if (isset($o->id,$o->kind)) {
                $ids[$o->id] = (string) Str::uuid();
            }
        });
        Contract::visit($document, function ($o) use ($ids) {
            foreach (['id', 'node_id', 'guide_module_id'] as $field) {
                if (isset($o->$field,$ids[$o->$field])) {
                    $o->$field = $ids[$o->$field];
                }
            }
            if (isset($o->child_ids)) {
                $o->child_ids = array_map(fn ($id) => $ids[$id] ?? $id, $o->child_ids);
            }
        });

        return $document;
    }

    private function conflict($brand, $kind, $id)
    {
        $latest = self::find($brand, $kind, $id);

        return response()->json(['message' => 'Draft changed to version '.$latest->version.'. Save a copy or reload.', 'current_version' => $latest->version, 'current_etag' => $latest->etag], 412)->header('ETag', $latest->etag);
    }

    public function write(Request $r, $brand, $kind, $id = null)
    {
        Scope::check($brand, in_array($kind, ['settings', 'destinations']) ? 'admin' : 'edit');
        $create = $r->isMethod('post');
        if ($r->has('title') && ! $r->has('name')) {
            $r->merge(['name' => $r->input('title')]);
        }
        abort_if($create && in_array($kind, ['settings', 'destinations']), 405);
        $r->validate(['name' => ($create ? 'required' : 'sometimes').'|string|max:120', 'slug' => 'nullable|alpha_dash:ascii|max:120']);
        abort_if(strlen($r->getContent()) > 2000000, 413);
        $body = json_decode($r->getContent());
        $doc = $body->document ?? null;
        if ($create && $kind === 'pages' && isset($body->template_id)) {
            $doc = self::applyTemplate($brand, $body);
        }
        if (! $create) {
            $old = self::find($brand, $kind, $id);
            $id = $old->id;
            abort_unless($r->hasHeader('If-Match'), 428, 'If-Match required.');
            if ($old->etag !== $r->header('If-Match')) {
                return $this->conflict($brand, $kind, $id);
            }
            if ($kind === 'datasets') {
                abort_if($old->document->kind !== ($doc->kind ?? null), 422, 'Cannot change dataset type.');
            }
        }
        Contract::check($kind, $doc, $brand);
        $version = $create ? 1 : $old->version + 1;
        $values = ['document' => json_encode($doc, JSON_THROW_ON_ERROR), 'name' => $r->name ?? $old->name, 'version' => $version, 'slug' => $r->has('slug') ? ($r->slug ?: null) : ($old->slug ?? null), 'updated_at' => now()];
        if ($values['slug']) {
            abort_if(DB::table('documents')->whereBrand($brand)->whereKind($kind)->whereSlug($values['slug'])->when($id, fn ($q) => $q->where('id', '!=', $id))->exists(), 409, 'Slug already taken.');
        }
        if ($create) {
            $id = (string) Str::uuid();
            DB::table('documents')->insert(compact('id', 'brand', 'kind') + $values);
        } else {
            if (! DB::table('documents')->whereBrand($brand)->whereId($id)->whereVersion($old->version)->update($values)) {
                return $this->conflict($brand, $kind, $id);
            }
        }
        Scope::audit($brand, 'save '.$kind, $id, $version);

        return $this->read($brand, $kind, $id);
    }
}
