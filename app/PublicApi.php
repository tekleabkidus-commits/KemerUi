<?php

namespace App;

use App\Api\Gateway;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Opis\JsonSchema\Validator;
use Symfony\Component\HttpKernel\Exception\HttpException;

class PublicApi
{
    public static function placement($id, $target = null)
    {
        abort_unless(Str::isUuid($id), 404);
        $row = DB::table('integrations')->whereId($id)->whereKind('placements')->first();
        abort_unless($row, 404);
        $s = json_decode($row->settings);
        abort_unless(Str::isUuid($s->target_public_id ?? '') &&
            in_array($s->target_kind ?? null, ['page', 'module'], true) &&
            DB::table('documents')->whereBrand($row->brand)->whereId($s->target_public_id)
                ->whereKind($s->target_kind.'s')->exists(), 404);
        abort_if($target && $target !== $s->target_public_id, 404);
        abort_unless($row->state === 'active' && in_array($s->exact_origin, json_decode(DB::table('brands')->whereId($row->brand)->value('origins')), true), 410);

        return $s;
    }

    public function actions(Request $r, $id)
    {
        $s = self::placement($id);
        [$brand,$snapshot] = Delivery::live($s->target_public_id);
        abort_unless($brand->live === $r->query('release_id'), 409);
        abort_if($r->header('Origin') && $r->header('Origin') !== $s->exact_origin, 403);
        $actions = [];
        Contract::visit($snapshot, function ($item) use ($s, &$actions) {
            if (($item->type ?? null) === 'open_url' && isset($item->id,$item->payload->url) && SiteLink::valid($item->payload->url) && in_array('open_url', $s->capabilities, true)) {
                // A placement belongs to one website, so its links are complete.
                $item->payload->url = SiteLink::on($item->payload->url, $s->exact_origin);
                $actions[$item->id] = $item;
            }
        });

        return response()->json(['placement_id' => $id, 'target_public_id' => $s->target_public_id, 'release_id' => $brand->live, 'exact_origin' => $s->exact_origin, 'actions' => array_values($actions), 'capabilities' => $s->capabilities, 'checked_at' => now()->toIso8601String()])->header('Access-Control-Allow-Origin', $s->exact_origin)->header('Vary', 'Origin');
    }

    public function status(Request $r, $id)
    {
        try {
            [$b,$snapshot] = Delivery::live($id);
            if ($r->query('placement_id')) {
                self::placement($r->query('placement_id'), $id);
            }
            PageKept::page($r, $b->id, [], $snapshot->document->settings->visibility->ends_at ?? null);
            $state = 'active';
        } catch (HttpException $e) {
            if (! in_array($e->getStatusCode(), [404, 410])) {
                throw $e;
            }
            $state = $e->getStatusCode() === 410 ? 'disabled' : 'unavailable';
        }

        return ['state' => $state, 'public_id' => $id, 'release_id' => $b->live ?? null, 'checked_at' => now()->toIso8601String(), 'refresh_after_seconds' => 30];
    }

    public function manifest($id)
    {
        $b = DB::table('brands')->whereId($id)->whereNotNull('live')->firstOrFail();
        $release = DB::table('releases')->whereBrand($id)->whereId($b->live)->firstOrFail();
        $result = ['brand_public_id' => $id, 'release_id' => $b->live, 'generated_at' => date(DATE_ATOM, strtotime($release->created_at)), 'schema_version' => '1.0', 'pages' => [], 'modules' => []];
        $disabled = DB::table('documents')->whereBrand($id)->whereDisabled(true)->pluck('id')->all();
        foreach (English::only(json_decode($release->manifest)) as $e) {
            if (! in_array($e->kind, ['pages', 'modules']) || in_array($e->id, $disabled)) {
                continue;
            }
            $visibility = $e->document->settings->visibility ?? null;
            if (($visibility->enabled ?? true) === false || isset($visibility->ends_at) && now()->gte($visibility->ends_at) || isset($visibility->starts_at) && now()->lt($visibility->starts_at)) {
                continue;
            }
            $prefix = $e->kind === 'modules' ? 'embed/modules' : (($e->document->settings->delivery->standalone ?? true) ? 'p' : 'embed/pages');
            if ($prefix !== 'p' && ! ($e->document->settings->delivery->embed ?? true)) {
                continue;
            }
            $result[$e->kind][] = ['public_id' => $e->id, 'revision_id' => $e->revision, 'artifact_url' => url("/$prefix/$e->id"), 'renderer_version' => 'kemer-1', 'locale' => $e->document->default_locale ?? 'en'];
        }

        return $result;
    }

    public function event(Request $r)
    {
        abort_unless(config('cms.events'), 403);
        abort_if(strlen($r->getContent()) > 4096, 413);
        $data = json_decode($r->getContent());
        abort_if((new Validator)->validate($data, Gateway::schema(config('management.schemas.EventInput')))->hasError(), 422);
        abort_unless($data->consent_state === 'granted', 403);
        $placement = self::placement($data->placement_id);
        [$b] = Delivery::live($placement->target_public_id);
        abort_unless($b->live === $data->release_id, 409);
        DB::table('public_events')->insertOrIgnore(['id' => $data->event_id, 'placement' => $data->placement_id, 'release' => $b->live, 'kind' => $data->event_type, 'occurred_at' => $data->occurred_at]);

        return response()->noContent();
    }
}
