<?php

namespace App\Api;

use App\Documents;
use App\Provider;
use App\Scope;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class Integrations
{
    private function view($row)
    {
        $s = json_decode($row->settings);
        $common = ['id' => $row->id, 'version' => $row->version, 'etag' => '"v'.$row->version.'"', 'name' => $s->name];
        if ($row->kind === 'connectors') {
            return $common + ['adapter' => $s->adapter, 'status' => $row->state];
        }
        unset($s->initial_height);

        return $common + (array) $s + ['state' => $row->state];
    }

    public function handle($op, $r, $b)
    {
        $kind = $r->segment(5);
        $id = $r->segment(6);
        $q = DB::table('integrations')->whereBrand($b)->whereKind($kind);
        if ($r->isMethod('get')) {
            return $id ? $this->view($q->whereId($id)->firstOrFail()) : Pages::of($q, $this->view(...));
        }

        return DB::transaction(function () use ($op, $r, $b, $kind, $id, $q) {
            $brand = DB::table('brands')->whereId($b)->whereNull('archived_at')->lockForUpdate()->firstOrFail();
            $old = $id ? (clone $q)->whereId($id)->lockForUpdate()->firstOrFail() : null;
            if ($op === 'refreshConnector') {
                abort_if($old->state === 'disabled', 409, 'Enable the connector first.');
                abort(503, 'No approved provider adapter is installed for this source.');
            }
            if ($old) {
                Gateway::precondition($old->version);
            }
            $config = $old ? json_decode($old->settings) : new \stdClass;
            if ($op === 'disablePlacement') {
                abort_unless($r->fallback === 'unavailable', 422, 'Only unavailable fallback is configured.');
                $state = 'disabled';
            } else {
                foreach (json_decode($r->getContent()) as $k => $value) {
                    $config->$k = $value;
                }
                if ($kind === 'placements') {
                    abort_unless(preg_match('~^https://[a-z0-9.-]+(:[0-9]{1,5})?$~D', $config->exact_origin) && in_array($config->exact_origin, json_decode($brand->origins), true), 422, 'Approve this exact HTTPS origin first.');
                    Documents::find($b, $config->target_kind.'s', $config->target_public_id);
                    abort_if((clone $q)->where('settings->placement_key', $config->placement_key)->when($id, fn ($q) => $q->where('id', '!=', $id))->exists(), 409);
                    $state = array_diff($config->capabilities, ['resize', 'open_url']) || isset($config->adapter_key) ? 'unverified' : 'active';
                } else {
                    Provider::check($config);
                    $state = $config->enabled ? 'unverified' : 'disabled';
                }
            }
            $values = ['state' => $state, 'settings' => json_encode($config), 'version' => ($old->version ?? 0) + 1];
            if (! $id) {
                $id = (string) Str::uuid();
                DB::table('integrations')->insert($values + compact('id', 'kind') + ['brand' => $b]);
            } else {
                (clone $q)->whereId($id)->update($values);
            }
            Scope::audit($b, $op, $id, $values['version']);

            return $this->view($q->whereId($id)->first());
        });
    }
}
