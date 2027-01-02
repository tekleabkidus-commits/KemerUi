<?php

namespace App\Api;

use App\English;
use App\Activate;
use App\PageKept;
use App\Publishing;
use App\Resolver;
use App\Scope;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class Releases
{
    private function schedule($row)
    {
        $entry = json_decode($row->candidate)->entry;
        $version = $row->status === 'scheduled' ? 1 : 2;

        return ['id' => $row->id, 'version' => $version, 'etag' => '"v'.$version.'"', 'target_id' => $entry->id, 'target_kind' => rtrim($entry->kind, 's'), 'draft_version' => $entry->version, 'run_at' => date(DATE_ATOM, strtotime($row->due)), 'timezone' => $row->timezone, 'state' => match ($row->status) {
            'published' => 'succeeded','conflict' => $row->reason === 'Schedule expired.' ? 'missed' : 'conflicted',default => $row->status
        }];
    }

    private function job($b, $id)
    {
        $row = DB::table('operations')->whereBrand($b)->whereId($id)->firstOrFail();
        $c = json_decode($row->candidate);
        $job = ['job_id' => $id, 'state' => match ($row->status) {
            'published' => 'succeeded','scheduled' => 'queued',default => $row->status
        }, 'status_url' => url("/api/v1/brands/$b/jobs/$id"), 'release_id' => $row->release, 'base_release_id' => $c->base];
        if ($c->entry) {
            $job['requested_version'] = $c->entry->version;
        }
        if ($row->reason) {
            $job['errors'] = [['code' => 'publication_'.$row->status, 'message' => $row->reason, 'request_id' => $id]];
        }

        return $job;
    }

    public function handle($op, $r, $brand, $live)
    {
        $b = $brand->id;
        $publisher = new Publishing;
        $id = $r->segment(6);
        $schedules = DB::table('operations')->whereBrand($b)->whereNotNull('due');
        switch ($op) {
            case 'listReleases':return Pages::of(DB::table('releases')->whereBrand($b), fn ($row) => ['id' => $row->id, 'created_at' => date(DATE_ATOM, strtotime($row->created_at)), 'state' => $brand->live === $row->id ? 'live' : 'superseded', 'actor_id' => (string) $row->actor]);
            case 'rollbackRelease':
                Resolver::manifest($b, $r->release_id);

                return $this->job($b, $publisher->rollback($r, $b)->getData()->job_id);
            case 'cancelJob':$publisher->cancel($b, $id);
            case 'getJob':return $this->job($b, $id);
            case 'listSchedules':return Pages::of($schedules, $this->schedule(...));
            case 'cancelSchedule':
                $row = $schedules->whereId($id)->lockForUpdate()->firstOrFail();
                Gateway::precondition($row->status === 'scheduled' ? 1 : 2);
                $publisher->cancel($b, $id);

                return $this->schedule($schedules->first());
            case 'createSchedule':
                $r->validate(['timezone' => 'required|timezone', 'run_at' => 'required|date|after:now', 'local_time' => 'required|date']);
                $run = Carbon::parse($r->run_at)->setTimezone($r->timezone);
                abort_if($run->format('Y-m-d H:i:s') !== Carbon::parse($r->local_time, $r->timezone)->format('Y-m-d H:i:s'), 422, 'Time zone and local time do not match.');
                $kind = $r->target_kind.'s';
                $id = $r->target_id;
                abort_if(($live[$id]->revision ?? null) !== $r->expected_live_revision_id, 409, 'Live revision changed.');
                $input = $publisher->impact($b, $kind, $id);
                if ($kind !== 'pages') {
                    abort_unless($r->impact_token, 422, 'Review the impact.');
                }
                $r->merge(['requested_version' => $r->draft_version, 'scheduled_at' => $run->toIso8601String(), 'impact_token' => $r->impact_token ?? $input['impact_token']]);
                $job = $publisher->submit($r, $b, $kind, $id, 'publications')->getData()->job_id;

                return $this->schedule($schedules->whereId($job)->firstOrFail());
        }
        abort(404);
    }

    private function revision($d, $release)
    {
        $e = English::only(json_decode($release->manifest)->{$d->id});
        $info = ['id' => $e->revision, 'source_draft_version' => $e->version];
        $date = date(DATE_ATOM, strtotime($release->created_at));
        $approved = ['approved_by' => (string) $release->actor, 'approved_at' => $date];

        return $info + match ($d->kind) {
            'templates' => ['template_id' => $d->id, 'kind' => $d->template_kind, 'document' => $e->document, 'created_at' => $date, 'created_by' => (string) $release->actor],
            'datasets' => ['dataset_id' => $d->id, 'content' => $e->document] + $approved,
            'form-definitions' => ['form_definition_id' => $d->id, 'document' => $e->document] + $approved,
            default => ['resource_id' => $d->id, 'created_at' => $date, 'renderer_version' => 'kemer-1', 'dependency_revision_ids' => array_values((array) $e->deps), 'release_id' => $release->id]
        };
    }

    public function document($op, $r, $brand, $d, $live)
    {
        $b = $brand->id;
        $kind = $d->kind;
        $id = $d->id;
        $publisher = new Publishing;
        if (str_starts_with($op, 'list')) {
            $rows = DB::table('releases')->whereBrand($b)->whereRaw('jsonb_exists(manifest,?)', [$id])->selectRaw("*,row_number() over (partition by manifest -> ? ->> 'revision' order by created_at,id) as occurrence", [$id]);

            return Pages::of(DB::query()->fromSub($rows, 'history')->where('occurrence', 1), fn ($row) => $this->revision($d, $row));
        }
        if ($op === 'createPagePreview') {
            abort_if($r->draft_version !== $d->version, 409);
            $result = $publisher->preview($b, $kind, $id, $r->expires_in_minutes ?? 30, $d->version);
            $grant = $result['grant_id'];

            return ['grant_id' => $grant, 'snapshot_id' => $grant, 'preview_url' => url($result['url']).($r->locale ? '?locale='.$r->locale : ''), 'expires_at' => date(DATE_ATOM, strtotime(DB::table('previews')->whereId($grant)->value('expires')))];
        }
        if ($op === 'disablePage') {
            abort_unless($r->fallback === 'unavailable', 422, 'Only unavailable fallback is configured.');
            abort_unless(DB::table('documents')->whereBrand($b)->whereId($id)->whereVersion($d->version)->update(['disabled' => true, 'version' => $d->version + 1]), 409);
            PageKept::forget();
            Scope::audit($b, 'page.disabled', $id, $d->version + 1);

            return (new Content)->handle('getPage', Request::create("/api/v1/brands/$b/pages/$id"), $b);
        }
        $input = $publisher->impact($b, $kind, $id);
        if (str_ends_with($op, 'Impact')) {
            $result = ['impact_token' => $input['impact_token'], 'base_release_id' => $input['base_release_id'], 'following_consumers' => [], 'pinned_consumers' => []];
            foreach ($live as $k => $e) {
                if ($k === $id || ! in_array($e->kind, ['pages', 'modules'])) {
                    continue;
                }
                if (! isset($e->deps->$id) && $kind !== 'settings') {
                    continue;
                }
                $v = ['id' => $k, 'kind' => rtrim($e->kind, 's'), 'revision_id' => $e->revision];
                if ($e->pinned) {
                    $result['pinned_consumers'][] = $v;
                } else {
                    $result['following_consumers'][] = $v + ['title' => $e->name];
                }
            }

            return $result;
        }
        $action = 'publications';
        if ($op === 'rollbackPage') {
            $action = 'rollbacks';
            $version = collect($publisher->versions($b, $kind, $id))->first(fn ($v) => $v['entry']->revision === $r->revision_id);
            abort_unless($version && $r->acknowledge_pinned_dependencies, 422, 'Acknowledge a known dependency set.');
            $r->merge(['release_id' => $version['release']]);
        } elseif ($op === 'archivePage') {
            abort_unless($r->fallback === 'unavailable', 422, 'Only unavailable fallback is configured.');
            $action = 'archive';
        }
        if ($op !== 'createTemplateVersion') {
            abort_if($input['base_release_id'] !== $r->base_release_id, 409, 'Live composition changed.');
        }
        if ($action === 'publications' && ! in_array($kind, ['pages', 'templates'])) {
            abort_unless($r->impact_token, 422, 'Review the affected resources.');
        }
        $r->merge(['requested_version' => $r->draft_version ?? $d->version, 'impact_token' => $r->impact_token ?? $input['impact_token']]);
        $job = $publisher->submit($r, $b, $kind, $id, $action)->getData()->job_id;
        if ($op === 'createTemplateVersion') {
            (new Activate($job))->handle();
            $release = DB::table('operations')->whereId($job)->value('release');
            abort_unless($release,422,'Template version could not be published.');

            return $this->revision($d,DB::table('releases')->find($release));
        }

        return $this->job($b,$job);
    }
}
