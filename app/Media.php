<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class Media
{
    public function index($brand)
    {
        Scope::check($brand);

        $q = DB::table('media')->select('media.*')->selectSub(
            DB::table('documents')->selectRaw('count(*)')->whereColumn('documents.brand', 'media.brand')->whereArchived(false)
                ->whereRaw("documents.document::text like '%' || media.id::text || '%'"), 'usage_count'
        )->whereBrand($brand)->where('state', '<>', 'archived')->latest()->orderBy('id');
        if (request()->has('page') && request()->boolean('picker')) {
            // Usage belongs in the library. Avoid a full document scan per choice.
            $q->select('media.*');
        }
        $decode = function ($m) {
            $m->variants = json_decode($m->variants);
            $m->metadata = English::only(json_decode($m->metadata));

            return $m;
        };

        return request()->hasAny(['page', 'ids']) ? StudioList::window($q, 'media', $decode) : $q->get()->map($decode);
    }

    public static function inspect($path, $name, $bytes)
    {
        $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));

        $mime = mime_content_type($path);
        $valid = match ($ext) {
            'svg' => $bytes <= 262144 && $mime === 'image/svg+xml',
            'vtt' => $bytes <= 1048576 && in_array($mime, ['text/plain', 'text/vtt']),
            'mp4' => $mime === 'video/mp4',
            'png','webp','avif','jpg','jpeg' => $bytes <= 10485760 && $mime === 'image/'.($ext === 'jpg' ? 'jpeg' : $ext) && ($dim = @getimagesize($path)) && $dim[0] * $dim[1] <= 40000000,
            default => false
        };
        abort_unless($valid, 422, 'Check file format, size and dimensions.');

        return $mime;
    }

    public function upload(Request $r, $brand)
    {
        Scope::check($brand, 'edit');
        $r->validate(['file' => 'required|file|max:102400']);
        $f = $r->file('file');
        $bytes = $f->getSize();
        $mime = self::inspect($f->path(), $f->getClientOriginalName(), $bytes);
        $id = (string) Str::uuid();
        abort_unless(Storage::putFileAs('originals', $f, $id), 503);
        DB::table('media')->insert(compact('id', 'brand', 'mime', 'bytes') + ['state' => 'processing', 'uploader' => auth()->id(), 'name' => $f->getClientOriginalName()]);
        Scope::audit($brand, 'upload', $id);
        DispatchRecovery::afterCommit(new ProcessMedia($id));

        return ['id' => $id];
    }

    public function change(Request $r, $brand, $id)
    {
        Scope::check($brand, 'edit');
        return DB::transaction(function () use ($r, $brand, $id) {
            DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
            Scope::check($brand, 'edit');
            return $this->transition($r, $brand, $id);
        });
    }

    private function transition(Request $r, $brand, $id)
    {
        $q = DB::table('media')->whereBrand($brand)->whereId($id);
        if ($r->is('*/retry')) {
            abort_unless($q->whereState('failed')->update(['state' => 'processing', 'next_dispatch_at' => null]), 409);
            DispatchRecovery::afterCommit(new ProcessMedia($id));
        } else {
            abort_if(DB::table('previews')->whereBrand($brand)->where('expires', '>', now())->whereRaw('snapshot::text like ?', ["%$id%"])->exists() || DB::table('documents')->whereBrand($brand)->whereRaw('document::text like ?', ["%$id%"])->exists() || DB::table('releases')->whereBrand($brand)->whereRaw('manifest::text like ?', ["%$id%"])->exists(), 409, 'Still referenced by drafts or releases.');
            abort_if(self::promoted($brand, $id), 409, 'Still used in Promo codes.');
            abort_unless($q->whereIn('state', ['failed', 'ready'])->update(['state' => 'archived']), 409);
            PageKept::forget();
        }
        Scope::audit($brand, 'media state', $id);

        return response()->noContent();
    }

    public function metadata(Request $r, $brand, $id)
    {
        Scope::check($brand, 'edit');
        $data = $r->validate([
            'tags' => 'sometimes|array|max:20', 'tags.*' => 'string|max:40|distinct',
            'rights' => 'sometimes|nullable|string|max:1000', 'folder' => 'sometimes|nullable|string|max:120',
            'focal_point' => 'sometimes|array:x,y', 'focal_point.x' => 'required_with:focal_point|numeric|between:0,1', 'focal_point.y' => 'required_with:focal_point|numeric|between:0,1',
            'alt' => 'sometimes|array:en', 'alt.*' => 'string|max:250',
            'replacement_scope' => 'sometimes|in:this_asset_metadata,linked_uses',
        ]);
        $linked = ($data['replacement_scope'] ?? null) === 'linked_uses';
        unset($data['replacement_scope']);
        abort_unless($r->hasHeader('If-Match'), 428);

        return DB::transaction(function () use ($r, $brand, $id, $data, $linked) {
            $q = DB::table('media')->whereBrand($brand)->whereId($id)->whereState('ready');
            $m = (clone $q)->lockForUpdate()->firstOrFail();
            abort_unless($r->header('If-Match') === '"v'.$m->version.'"', 412, 'Asset changed. Reload and review.');
            $fields = array_intersect_key($data, array_flip(['alt', 'focal_point']));
            if ($fields) {
                abort_unless(str_starts_with($m->mime, 'image/'), 422, 'Only images have alt text and focal points.');
            }
            $q->update(['metadata' => json_encode($data + (array) English::only(json_decode($m->metadata))), 'version' => $m->version + 1]);
            if ($linked && $fields) {
                $drafts = DB::table('documents')->whereBrand($brand)->whereArchived(false)->whereRaw('document::text like ?', ["%$id%"])->orderBy('id')->lockForUpdate()->get();
                foreach ($drafts as $row) {
                    $doc = English::only(json_decode($row->document));
                    Contract::visit($doc, function ($usage) use ($id, $fields) {
                        if (($usage->asset_id ?? null) !== $id || ! in_array($usage->kind ?? null, ['icon', 'image'])) {
                            return;
                        }
                        if (isset($fields['focal_point'])) {
                            $usage->focal_point = (object) $fields['focal_point'];
                        }
                        if (isset($fields['alt']) && ! ($usage->decorative ?? false)) {
                            $usage->alt = (object) ($fields['alt'] + (array) ($usage->alt ?? []));
                        }
                    });
                    if ($doc == English::only(json_decode($row->document))) {
                        continue;
                    }
                    if (in_array($row->kind, ['settings', 'destinations'])) {
                        Scope::check($brand, 'admin');
                    }
                    Contract::check($row->kind, $doc, $brand);
                    DB::table('documents')->whereId($row->id)->update(['version' => $row->version + 1, 'document' => json_encode($doc), 'updated_at' => now()]);
                    Scope::audit($brand, 'media.linked', $row->id, $row->version + 1);
                }
            }
            Scope::audit($brand, 'media.metadata', $id, $m->version + 1);

            return $q->firstOrFail();
        });
    }

    /** Give another brand its own copy of a ready file. The caller discards the written files when it fails. */
    public static function copyTo(string $brand, string $id, object $m, array &$written): void
    {
        $paths = ["originals/$m->id" => "originals/$id"];
        foreach (json_decode($m->variants) as $variant) {
            $paths["variants/$m->id/$variant->file"] = "variants/$id/$variant->file";
        }
        foreach ($paths as $from => $to) {
            abort_unless(Storage::copy($from, $to), 503, 'Could not copy private media.');
            $written[] = $to;
        }
        DB::table('media')->insert(['brand' => $brand, 'id' => $id, 'name' => $m->name, 'uploader' => auth()->id(), 'mime' => $m->mime, 'bytes' => $m->bytes, 'width' => $m->width, 'height' => $m->height, 'state' => 'ready', 'variants' => $m->variants, 'metadata' => $m->metadata]);
        Scope::audit($brand, 'media.copied', $id, 1);
    }

    /** Remove the files of a copy that was rolled back. */
    public static function discard(array $written): void
    {
        foreach ($written as $key) {
            try {
                Storage::delete($key);
            } catch (\Throwable $error) {
                report($error);
            }
        }
    }

    public static function replaceReference(object $ref, string $new): void
    {
        // A download must keep its explicitly selected rendition. Ordinary
        // responsive media picks from the new asset's available variants.
        if (isset($ref->variant_id) && ! isset($ref->kind) && str_starts_with($ref->variant_id, $ref->asset_id.'_')) {
            $ref->variant_id = $new.substr($ref->variant_id, strlen($ref->asset_id));
        } else {
            unset($ref->variant_id);
        }
        $ref->asset_id = $new;
    }

    // Report prospective draft consumers separately. These rows must never
    // become write targets when replacing direct references.
    public static function indirect(string $brand, string $asset, array $direct): array
    {
        $docs = DB::table('documents')->whereBrand($brand)->whereArchived(false)
            ->whereIn('kind', ['pages', 'modules', 'templates', 'footers', 'settings'])
            ->orderBy('id')->get()->keyBy('id');
        $default = json_decode($docs->firstWhere('kind', 'settings')->document ?? '{}')->default_footer_id ?? null;
        $edges = $pins = $indirect = [];
        $found = array_fill_keys($direct, true);
        foreach ($docs as $doc) {
            $body = English::only(json_decode($doc->document));
            $mode = $body->footer->mode ?? 'none';
            $footer = $mode === 'brand_default' ? $default : ($body->footer->footer_id ?? null);
            if ($footer) {
                $edges[$footer][] = $doc->id;
            }
            Contract::visit($body, function ($node) use ($brand, $asset, $doc, &$edges, &$found, &$pins) {
                if (($node->kind ?? null) !== 'shared_module') {
                    return;
                }
                $module = $node->shared_module_id;
                if ($node->mode !== 'pinned') {
                    $edges[$module][] = $doc->id;

                    return;
                }
                $key = $module.':'.$node->revision_id;
                if (! isset($pins[$key])) {
                    $release = Resolver::pinnedRelease($brand, $module, $node->revision_id);
                    $pins[$key] = Resolver::manifest($brand, $release)[$module]->media_ids ?? [];
                }
                if (in_array($asset, $pins[$key], true)) {
                    $found[$doc->id] = true;
                }
            });
        }
        $queue = array_keys($found);
        for ($i = 0; $i < count($queue); $i++) {
            foreach ($edges[$queue[$i]] ?? [] as $consumer) {
                if (! isset($found[$consumer])) {
                    $found[$consumer] = true;
                    $queue[] = $consumer;
                }
            }
        }
        foreach (array_diff($queue, $direct) as $id) {
            $doc = $docs[$id];
            $indirect[$id] = ['name' => $doc->name, 'kind' => $doc->kind, 'version' => $doc->version];
        }

        return $indirect;
    }

    public function usage(Request $r, $brand, $id)
    {
        $b = Scope::check($brand, $r->isMethod('get') ? 'read' : 'edit');
        $asset = DB::table('media')->whereBrand($brand)->whereId($id)->firstOrFail();

        return DB::transaction(function () use ($r, $brand, $asset, $b, $id) {
            $drafts = [];
            $live = [];
            $docs = DB::table('documents')->whereBrand($brand)->whereRaw('document::text like ?', ["%$id%"])->orderBy('id')->lockForUpdate()->get();
            foreach ($docs as $doc) {
                $drafts[$doc->id] = ['name' => $doc->name, 'kind' => $doc->kind, 'version' => $doc->version];
            }
            foreach (Resolver::manifest($brand, $b->live) as $e) {
                if (in_array($id, $e->media_ids ?? [])) {
                    $live[] = $e->name;
                }
            }
            $indirect = self::indirect($brand, $id, array_keys($drafts));
            $token = hash('sha256', json_encode([$id, $drafts, $indirect, $b->live]));
            if ($r->isMethod('get')) {
                return compact('drafts', 'indirect', 'live', 'token');
            }
            abort_if($r->token !== $token, 409, 'Usage changed. Review again.');
            $new = $r->validate(['replacement' => 'required|uuid'])['replacement'];
            abort_unless(DB::table('media')->whereBrand($brand)->whereId($new)->whereState('ready')->whereMime($asset->mime)->exists(), 422, 'Choose a ready asset with matching format.');
            foreach ($docs as $doc) {
                $value = English::only(json_decode($doc->document));
                Contract::visit($value, function ($o) use ($id, $new) {
                    if (($o->asset_id ?? null) === $id) {
                        self::replaceReference($o, $new);
                    }
                    if (isset($o->captions)) {
                        foreach ($o->captions as $k => $ref) {
                            if ($ref === $id) {
                                $o->captions->$k = $new;
                            }
                        }
                    }
                });
                if ($value == English::only(json_decode($doc->document))) {
                    continue;
                }
                if (in_array($doc->kind, ['settings', 'destinations'])) {
                    Scope::check($brand, 'admin');
                }
                Contract::check($doc->kind, $value, $brand);
                DB::table('documents')->whereId($doc->id)->update(['version' => $doc->version + 1, 'document' => json_encode($value), 'updated_at' => now()]);
                Scope::audit($brand, 'replace media', $doc->id, $doc->version + 1);
            }

            return response()->noContent();
        });
    }

    private static function promoted(string $brand, string $id): bool
    {
        return DB::table('promos')->whereBrand($brand)->whereRaw('document::text like ?', ["%$id%"])->exists();
    }

    public function file($id, $file)
    {
        $m = DB::table('media')->whereId($id)->whereState('ready')->first();
        abort_unless($m && DB::table('brands')->whereId($m->brand)->whereNull('archived_at')->exists(), 404);
        $v = collect(json_decode($m->variants))->firstWhere('file', $file);
        abort_unless($v, 404);
        $published = DB::table('releases')->whereBrand($m->brand)->whereNull('withdrawn_at')->whereRaw("exists (select 1 from jsonb_each(manifest) e where jsonb_exists(e.value->'media_ids', ?))", [$id])->exists();
        // Promo codes have no draft: what is saved there is what players see.
        $published = $published || self::promoted($m->brand, $id);
        if (! $published) {
            abort_unless(auth()->check() && (! SecondFactor::required(auth()->user()) || SecondFactor::verified(request())), 404);
            Scope::check($m->brand);
        }

        $headers = ['Content-Type' => $v->type, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => $published ? 'public, max-age=31536000, immutable' : 'private, no-store'];
        if ($published && ($bytes = PageKept::picture(request(), $id, $file, $v)) !== null) {
            return response($bytes, 200, $headers + ['Content-Length' => strlen($bytes), 'Content-Disposition' => 'inline; filename='.$file]);
        }

        return Storage::response("variants/$id/$file", null, $headers);
    }
}
