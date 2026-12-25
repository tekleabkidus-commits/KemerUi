<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class BrandCopies
{
    private const REFERENCES = ['page_public_id', 'shared_module_id', 'footer_id', 'asset_id'];

    private array $written = [];

    private array $documents = [];

    private array $files = [];

    private function inventory($source, $workspace, $lock)
    {
        $b = Scope::check($source, 'owner');
        abort_unless($b->workspace === $workspace, 403);
        $docs = DB::table('documents')->whereBrand($source)->whereArchived(false)->whereIn('kind', ['settings', 'pages', 'modules', 'footers', 'templates'])->orderBy('id');
        $media = DB::table('media')->whereBrand($source)->whereState('ready')->orderBy('id');
        if ($lock) {
            $docs->lockForUpdate();
            $media->lockForUpdate();
        }
        $items = [];
        foreach ($docs->get() as $row) {
            $d = Documents::decode($row);
            if ($d->kind === 'settings') {
                $settings = $d;

                continue;
            }
            $this->documents[$d->id] = $d;
            $refs = [];
            $blocked = false;
            $urls = [];
            Contract::visit($d->document, function ($o) use (&$refs, &$blocked, &$urls) {
                foreach (self::REFERENCES as $field) {
                    if (isset($o->$field)) {
                        $refs[] = $o->$field;
                    }
                }
                foreach ($o->captions ?? [] as $asset) {
                    $refs[] = $asset;
                }
                foreach (['connector_id', 'dataset_id', 'map_provider_id', 'provider_id', 'form_definition_id'] as $field) {
                    if (isset($o->$field)) {
                        $blocked = true;
                    }
                }
                if (isset($o->data_source->mode) && $o->data_source->mode !== 'manual') {
                    $blocked = true;
                }
                if (isset($o->payload->url)) {
                    $urls[] = $o->payload->url;
                }
                if (isset($o->payload->username)) {
                    $urls[] = 'https://t.me/'.$o->payload->username.(isset($o->payload->start) ? '?start='.$o->payload->start : '');
                }
            });
            $items[$d->id] = ['kind' => $d->kind, 'name' => $d->name, 'version' => $d->version, 'requires' => array_values(array_unique($refs)), 'links' => array_values(array_unique($urls)), 'excluded' => $blocked];
        }
        foreach ($media->get() as $m) {
            $this->files[$m->id] = $m;
            $items[$m->id] = ['kind' => 'media', 'name' => $m->name, 'version' => $m->version, 'bytes' => $m->bytes, 'requires' => [], 'links' => [], 'excluded' => false];
        }
        do {
            $changed = false;
            foreach ($items as $id => $item) {
                if ($item['excluded']) {
                    continue;
                }
                foreach ($item['requires'] as $dependency) {
                    if ($items[$dependency]['excluded'] ?? true) {
                        $items[$id]['excluded'] = true;
                        $changed = true;
                        break;
                    }
                }
            }
        } while ($changed);
        $review = ['items' => $items, 'theme' => $settings->document->theme, 'locales' => $settings->document->locales, 'default_footer_id' => $settings->document->default_footer_id];
        $review['token'] = hash('sha256', json_encode([$workspace, $source, $settings->version, $review], JSON_THROW_ON_ERROR));

        return $review;
    }

    public function review(Request $request)
    {
        $request->validate(['workspace' => 'required|uuid', 'clone' => 'required|uuid']);

        return $this->inventory($request->clone, $request->workspace, false);
    }

    public function create(Request $r)
    {
        $r->validate(['review_token' => 'required|string', 'include' => 'present|array', 'include.*' => 'required|uuid|distinct', 'retain_links' => 'sometimes|boolean']);
        $actor = auth()->id();
        $key = $r->header('Idempotency-Key');
        abort_unless(is_string($key) && strlen($key) >= 8 && strlen($key) <= 120, 400, 'Provide Idempotency-Key.');
        try {
            return DB::transaction(function () use ($actor, $key, $r) {
                DB::table('workspaces')->whereId($r->workspace)->whereOwner($actor)->lockForUpdate()->firstOrFail();
                $receipt = ['actor' => $actor, 'path' => $r->path(), 'request_key' => $key];
                $digest = hash('sha256', $r->getContent());
                if ($previous = DB::table('api_requests')->where($receipt)->first()) {
                    abort_if($previous->digest !== $digest, 409, 'The copy request changed.');

                    return json_decode($previous->response, true);
                }
                $review = $this->inventory($r->clone, $r->workspace, true);
                abort_unless(hash_equals($review['token'], $r->review_token), 409, 'The source changed. Refresh the review.');
                $map = [];
                foreach ($r->include as $id) {
                    $item = $review['items'][$id] ?? null;
                    abort_if(! $item || $item['excluded'], 422, 'Choose available drafts and media in the source brand.');
                    abort_if(array_diff($item['requires'], $r->include), 422, 'Include resources required by '.$item['name'].'.');
                    $map[$id] = (string) Str::uuid();
                }
                $result = (new Studio)->create(Request::create('/', 'POST', $r->only(['name', 'workspace', 'clone'])));
                $brand = $result['id'];
                foreach ($map as $id => $new) {
                    if (isset($this->files[$id])) {
                        $this->copyFile($brand, $new, $this->files[$id]);
                    }
                }
                foreach ($map as $id => $new) {
                    if (! isset($this->documents[$id])) {
                        continue;
                    }
                    $d = $this->documents[$id];
                    $doc = Documents::rekey($d->document);
                    Contract::visit($doc, function ($o) use ($map, $r) {
                        if (isset($o->actions)) {
                            $o->actions = array_values(array_filter($o->actions, fn ($a) => $a->type !== 'host_action' && ($r->boolean('retain_links') || ! in_array($a->type, ['open_url', 'telegram']))));
                        }
                        if (($o->kind ?? null) === 'shared_module') {
                            $o->mode = 'follow';
                            unset($o->revision_id);
                        }
                        foreach (self::REFERENCES as $field) {
                            if (! isset($o->$field)) {
                                continue;
                            }
                            if ($field === 'asset_id' && isset($o->variant_id)) {
                                $o->variant_id = str_replace($o->$field, $map[$o->$field], $o->variant_id);
                            }
                            $o->$field = $map[$o->$field];
                        }
                        if (isset($o->captions)) {
                            foreach ($o->captions as $language => $asset) {
                                $o->captions->$language = $map[$asset];
                            }
                        }
                    });
                    DB::table('documents')->insert(['brand' => $brand, 'id' => $new, 'name' => $d->name, 'kind' => $d->kind, 'slug' => $d->slug, 'template_kind' => $d->template_kind, 'document' => json_encode($doc, JSON_THROW_ON_ERROR)]);
                }
                // All IDs now exist, including forward page links and circular draft references.
                foreach ($map as $id => $new) {
                    if (! isset($this->documents[$id])) {
                        continue;
                    }
                    $draft = $this->documents[$id];
                    Contract::check($draft->kind, $draft->document, $brand);
                    Scope::audit($brand, 'copied '.$draft->kind, $new, 1);
                }
                $footer = $map[$review['default_footer_id']] ?? null;
                $logo = $review['theme']->logo ?? null;
                $logoId = $logo ? ($map[$logo->asset_id] ?? null) : null;
                if ($footer || $logoId) {
                    $settings = Documents::find($brand, 'settings');
                    if ($footer) {
                        $settings->document->default_footer_id = $footer;
                    }
                    if ($logoId) {
                        $settings->document->theme->logo = clone $logo;
                        Media::replaceReference($settings->document->theme->logo, $logoId);
                    }
                    Contract::check('settings', $settings->document, $brand);
                    DB::table('documents')->whereId($settings->id)->update(['document' => json_encode($settings->document)]);
                }
                Scope::audit($r->clone, 'brand.copy_source', $brand);
                Scope::audit($brand, 'brand.copied', $r->clone);
                DB::table('api_requests')->insert($receipt + ['response' => json_encode($result), 'digest' => $digest]);

                return $result;
            });
        } catch (\Throwable $e) {
            // Clean only this attempt's new object keys when the database rolls back.
            foreach ($this->written as $key) {
                try {
                    Storage::delete($key);
                } catch (\Throwable $error) {
                    report($error);
                }
            }
            throw $e;
        }
    }

    private function copyFile($brand, $id, $m)
    {
        $paths = ["originals/$m->id" => "originals/$id"];
        foreach (json_decode($m->variants) as $variant) {
            $paths["variants/$m->id/$variant->file"] = "variants/$id/$variant->file";
        }
        foreach ($paths as $from => $to) {
            abort_unless(Storage::copy($from, $to), 503, 'Could not copy private media.');
            $this->written[] = $to;
        }
        DB::table('media')->insert(['brand' => $brand, 'id' => $id, 'name' => $m->name, 'uploader' => auth()->id(), 'mime' => $m->mime, 'bytes' => $m->bytes, 'width' => $m->width, 'height' => $m->height, 'state' => 'ready', 'variants' => $m->variants, 'metadata' => $m->metadata]);
        Scope::audit($brand, 'media.copied', $id, 1);
    }
}
