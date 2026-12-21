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

        return DB::table('media')->whereBrand($brand)->where('state', '<>', 'archived')->latest()->get()->each(function ($m) {
            $m->variants = json_decode($m->variants);
            $m->metadata = json_decode($m->metadata);
        });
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
        DB::table('media')->insert(compact('id', 'brand', 'mime', 'bytes') + ['state' => 'processing', 'name' => $f->getClientOriginalName()]);
        Scope::audit($brand, 'upload', $id);
        ProcessMedia::dispatch($id);

        return ['id' => $id];
    }

    public function change(Request $r, $brand, $id)
    {
        Scope::check($brand, 'edit');
        $q = DB::table('media')->whereBrand($brand)->whereId($id);
        if ($r->is('*/retry')) {
            abort_unless($q->whereState('failed')->update(['state' => 'processing']), 409);
            ProcessMedia::dispatch($id);
        } else {
            abort_if(DB::table('previews')->whereBrand($brand)->where('expires', '>', now())->whereRaw('snapshot::text like ?', ["%$id%"])->exists() || DB::table('documents')->whereBrand($brand)->whereRaw('document::text like ?', ["%$id%"])->exists() || DB::table('releases')->whereBrand($brand)->whereRaw('manifest::text like ?', ["%$id%"])->exists(), 409, 'Still referenced by drafts or releases.');
            abort_unless($q->whereIn('state', ['failed', 'ready'])->update(['state' => 'archived']), 409);
        }
        Scope::audit($brand, 'media state', $id);

        return response()->noContent();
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
            $token = hash('sha256', json_encode([$id, $drafts, $b->live]));
            if ($r->isMethod('get')) {
                return compact('drafts', 'live', 'token');
            }
            abort_if($r->token !== $token, 409, 'Usage changed. Review again.');
            $new = $r->validate(['replacement' => 'required|uuid'])['replacement'];
            abort_unless(DB::table('media')->whereBrand($brand)->whereId($new)->whereState('ready')->whereMime($asset->mime)->exists(), 422, 'Choose a ready asset with matching format.');
            foreach ($docs as $doc) {
                $value = json_decode($doc->document);
                Contract::visit($value, function ($o) use ($id, $new) {
                    if (($o->asset_id ?? null) === $id) {
                        $o->asset_id = $new;
                        unset($o->variant_id);
                    }
                    if (isset($o->captions)) {
                        foreach ($o->captions as $k => $ref) {
                            if ($ref === $id) {
                                $o->captions->$k = $new;
                            }
                        }
                    }
                });
                if ($value == json_decode($doc->document)) {
                    continue;
                }
                Contract::check($doc->kind, $value, $brand);
                DB::table('documents')->whereId($doc->id)->update(['version' => $doc->version + 1, 'document' => json_encode($value), 'updated_at' => now()]);
                Scope::audit($brand, 'replace media', $doc->id, $doc->version + 1);
            }

            return response()->noContent();
        });
    }

    public function file($id, $file)
    {
        $m = DB::table('media')->whereId($id)->whereState('ready')->first();
        abort_unless($m, 404);
        $v = collect(json_decode($m->variants))->firstWhere('file', $file);
        abort_unless($v, 404);
        $published = DB::table('releases')->whereBrand($m->brand)->whereRaw("exists (select 1 from jsonb_each(manifest) e where jsonb_exists(e.value->'media_ids', ?))", [$id])->exists();
        if (! $published) {
            abort_unless(auth()->check() && (! SecondFactor::required(auth()->user()) || SecondFactor::verified(request())), 404);
            Scope::check($m->brand);
        }

        return Storage::response("variants/$id/$file", null, ['Content-Type' => $v->type, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => $published ? 'public, max-age=31536000, immutable' : 'private, no-store']);
    }
}
