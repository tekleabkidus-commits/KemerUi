<?php

namespace App\Api;

use App\Documents;
use App\Resolver;
use App\Scope;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class Content
{
    private array $live;

    private function item($d)
    {
        $rev = $this->live[$d->id]->revision ?? null;
        $fields = ['id' => $d->id, 'brand_id' => $d->brand, 'version' => $d->version, 'etag' => $d->etag];
        $state = $d->archived ? 'archived' : ($rev ? 'published' : 'draft');
        $status = $d->archived ? 'archived' : 'active';
        $public = ['public_id' => $d->id, 'live_revision_id' => $rev];
        if ($d->kind === 'pages') {
            return $fields + $public + ['title' => $d->name, 'slug' => $d->slug ?? $d->id, 'state' => $state, 'current_draft_version' => $d->version, 'delivery_state' => $d->disabled ? 'disabled' : ($rev ? 'active' : 'unavailable')];
        }
        $fields['name'] = $d->name;

        return $fields + match ($d->kind) {
            'datasets' => compact('status') + ['kind' => $d->document->kind, 'live_snapshot_id' => $rev],
            'form-definitions' => compact('status') + $public + ['acceptance_state' => $d->disabled ? 'disabled' : 'enabled'],
            'templates' => compact('status') + ['kind' => $d->template_kind, 'selectable_version_id' => $rev],
            default => compact('state') + $public
        };
    }

    private function draft($d)
    {
        $ver = ['version' => $d->version, 'etag' => $d->etag];
        if ($d->kind === 'destinations') {
            return $ver + ['actions' => $d->document->actions];
        }
        $ver['updated_at'] = date(DATE_ATOM, strtotime($d->updated_at));
        if ($d->kind === 'settings') {
            return $ver + ['brand_id' => $d->brand, 'settings' => $d->document, 'destination_version' => Documents::find($d->brand, 'destinations')->version];
        }
        $key = match ($d->kind) {
            'datasets' => 'dataset_id','templates' => 'template_id','form-definitions' => 'form_definition_id',default => 'id'
        };
        $doc = $d->document;
        if ($d->kind === 'modules') {
            $settings = Documents::find($d->brand, 'settings')->document;
            $doc = ['schema_version' => '1.0', 'default_locale' => $settings->default_locale, 'locales' => $settings->locales, 'settings' => (object) [], 'footer' => ['mode' => 'none'], 'nodes' => [$doc]];
        }

        return $ver + [$key => $d->id, ($d->kind === 'datasets' ? 'content' : 'document') => $doc];
    }

    private function save($r, $kind, $b, $id, $body)
    {
        $req = Request::create($r->getUri(), $r->method(), [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode($body));
        $req->headers->set('If-Match', $r->header('If-Match'));
        $result = (new Documents)->write($req, $b, $kind, $id);
        if (! $result->isSuccessful()) {
            return $result;
        }
        $doc = $result->getData();
        if ($r->isMethod('post') && $kind === 'templates') {
            $doc->template_kind = $r->kind;
            DB::table('documents')->whereId($doc->id)->update(['template_kind' => $r->kind]);
        }

        return $r->isMethod('put') ? $this->draft($doc) : $this->item($doc);
    }

    public function handle($op, $r, $b)
    {
        $brand = Scope::check($b);
        $this->live = Resolver::manifest($b, $brand->live);
        $kind = $r->segment(5);
        $path = $r->segment(7);
        $id = $r->segment(6);
        if (in_array($kind, ['schedules', 'jobs', 'releases'])) {
            return (new Releases)->handle($op, $r, $brand, $this->live);
        }
        abort_unless(in_array($kind, Documents::KINDS), 404);
        if (in_array($kind, ['settings', 'destinations'])) {
            $path = $id ?? 'draft';
            $id = Documents::find($b, $kind)->id;
        }
        if (! $id && $r->isMethod('get')) {
            return Pages::of(DB::table('documents')->whereBrand($b)->whereKind($kind), fn ($d) => $this->item(Documents::decode($d)));
        }
        $d = $id ? Documents::find($b, $kind, $id) : null;
        if ($d && $r->hasHeader('If-Match')) {
            Gateway::precondition($d->version);
        }
        if ($path && $path !== 'draft') {
            return (new Releases)->document($op, $r, $brand, $d, $this->live);
        }
        if ($r->isMethod('get')) {
            return $path ? $this->draft($d) : $this->item($d);
        }
        if ($r->isMethod('patch')) {
            return DB::transaction(function () use ($r, $d, $b, $kind, $id) {
                $changes = ['version' => $d->version + 1, 'updated_at' => now(), 'name' => $r->title ?? $r->name ?? $d->name, 'slug' => $r->slug ?? $d->slug];
                if (isset($r->slug)) {
                    abort_if(DB::table('documents')->whereBrand($b)->whereKind($kind)->whereSlug($r->slug)->where('id', '!=', $id)->exists(), 409, 'Slug already taken.');
                }
                if ($r->has('status')) {
                    // Serialize with the live switch. The initial list snapshot may be stale.
                    $base = DB::table('brands')->whereId($b)->lockForUpdate()->firstOrFail()->live;
                    abort_if($r->status === 'archived' && isset(Resolver::manifest($b, $base)[$id]), 409, 'Remove the published version first.');
                    $changes['archived'] = $r->status === 'archived';
                }
                if ($r->has('acceptance_state')) {
                    Scope::check($b, 'publish');
                    $changes['disabled'] = $r->acceptance_state === 'disabled';
                }
                if (! DB::table('documents')->whereBrand($b)->whereId($id)->whereVersion($d->version)->update($changes)) {
                    Gateway::precondition(Documents::find($b, $kind, $id)->version);
                }
                Scope::audit($b, 'metadata '.$kind, $id, $changes['version']);

                return $this->item(Documents::find($b, $kind, $id));
            });
        }
        $body = json_decode($r->getContent());
        if ($r->isMethod('put') && $kind !== 'templates') {
            $body = (object) ['document' => $body];
        }
        if (! $id && $kind === 'datasets') {
            $body->document = (object) ['kind' => $body->kind, 'records' => []];
        }
        if ($kind === 'modules') {
            abort_unless(count($body->document->nodes) === 1 && $body->document->footer->mode === 'none' && $body->document->nodes[0]->kind === 'module', 422, 'Supply exactly one module and no footer.');
            $body->document = $body->document->nodes[0];
        }
        if ($kind === 'templates' && ($d->template_kind ?? $r->kind) === 'module') {
            abort_unless(count($body->document->nodes) === 1 && $body->document->nodes[0]->kind === 'module',422,'Expected one module.');
        }

        return $this->save($r,$kind,$b,$id,$body);
    }
}
