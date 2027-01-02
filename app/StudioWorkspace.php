<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** Scoped operational views for the Studio interface. No provider secrets leave this class. */
class StudioWorkspace
{
    public static function defaults(): array
    {
        return ['timezone' => 'Africa/Addis_Ababa', 'autosave' => true];
    }

    public function workspace(Request $r, $brand)
    {
        $scope = Scope::check($brand, $r->isMethod('put') ? 'owner' : 'read');
        if ($r->isMethod('put')) {
            $data = $r->validate(['name' => 'required|string|max:120', 'preferences' => 'required|array:timezone,autosave',
                'preferences.timezone' => 'required|timezone', 'preferences.autosave' => 'required|boolean']);
            abort_unless($r->hasHeader('If-Match'), 428, 'Reload workspace settings before saving.');
            DB::transaction(function () use ($r, $scope, $brand, $data) {
                $w = DB::table('workspaces')->whereId($scope->workspace)->lockForUpdate()->firstOrFail();
                Scope::check($brand, 'owner');
                abort_unless($r->header('If-Match') === '"v'.$w->version.'"', 412, 'Workspace settings changed. Reload and compare.');
                DB::table('workspaces')->whereId($w->id)->update(['name' => $data['name'], 'preferences' => json_encode($data['preferences']), 'version' => $w->version + 1]);
                Scope::audit($brand, 'workspace.settings', $w->id, $w->version + 1);
            });
        }
        $w = DB::table('workspaces')->whereId($scope->workspace)->firstOrFail();
        $result = ['id' => $w->id, 'name' => $w->name, 'version' => $w->version, 'etag' => '"v'.$w->version.'"',
            'preferences' => array_intersect_key((array) json_decode($w->preferences), self::defaults()) + self::defaults(), 'can_manage' => $scope->role === 'Owner', 'origins' => json_decode($scope->origins),
            'unlisted' => Websites::unlisted($brand, json_decode($scope->origins))];
        if (in_array($scope->role, ['Owner', 'Administrator'], true)) {
            $result['delivery'] = [
                'mail_driver' => config('mail.default'), 'mail_from_name' => config('mail.from.name'), 'mail_from_address' => config('mail.from.address'),
                'storage_driver' => config('filesystems.disks.'.config('filesystems.default').'.driver'),
                'queue_driver' => config('queue.default'), 'cache_driver' => config('cache.default'),
                'purge_configured' => (bool) config('cms.purge_url'), 'provider_count' => count(config('cms.provider_endpoints', [])),
                'forms_enabled' => (bool) config('cms.forms'), 'events_enabled' => (bool) config('cms.events'),
            ];
        }
        return response()->json($result)->header('ETag', $result['etag']);
    }

    public function archive(Request $r, $brand)
    {
        Scope::check($brand);
        $r->validate(['kind' => 'sometimes|in:all,media,'.implode(',', Documents::KINDS), 'page' => 'sometimes|integer|min:1|max:1000000', 'search' => 'nullable|string|max:200']);
        $kind = $r->input('kind', 'all');
        $docs = DB::table('documents')->whereBrand($brand)->whereArchived(true)
            ->selectRaw("id,kind,name,version,updated_at as archived_at,disabled,'document'::text as source");
        $media = DB::table('media')->whereBrand($brand)->whereState('archived')
            ->selectRaw("id,'media'::text as kind,name,version,created_at as archived_at,false as disabled,'media'::text as source");
        $q = $kind === 'media' ? $media : ($kind === 'all' ? $docs->unionAll($media) : $docs->whereKind($kind));
        $q = DB::query()->fromSub($q, 'archived_resources');
        if (($search = trim($r->input('search', ''))) !== '') {
            $q->whereRaw("strpos(lower(concat_ws(' ',name,id::text,kind)),lower(?)) > 0", [$search]);
        }
        $total = (clone $q)->count();
        $pages = max(1, (int) ceil($total / 25));
        $page = min($r->integer('page', 1), $pages);
        $items = $q->orderByDesc('archived_at')->orderBy('id')->forPage($page, 25)->get()->map(function ($row) {
            $row->etag = '"v'.$row->version.'"';
            return $row;
        });
        return compact('items', 'total', 'pages', 'page');
    }

    /** Put away a draft that visitors cannot see. Published content must be withdrawn first. */
    public function archiveDraft(Request $r, $brand, $kind, $id)
    {
        $scope = Scope::check($brand, 'edit');
        abort_unless($r->hasHeader('If-Match'), 428, 'Reload the draft before archiving it.');

        return DB::transaction(function () use ($r, $brand, $kind, $id, $scope) {
            DB::table('workspaces')->whereId($scope->workspace)->sharedLock()->firstOrFail();
            // Serialize with the live switch and with new publication requests.
            $live = DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail()->live;
            Scope::check($brand, 'edit');
            $q = DB::table('documents')->whereBrand($brand)->whereKind($kind)->whereId($id);
            $row = (clone $q)->lockForUpdate()->firstOrFail();
            abort_unless($r->header('If-Match') === '"v'.$row->version.'"', 412, 'Draft changed. Reload and review.');
            abort_if($row->archived, 409, 'This draft is already archived.');
            abort_if(isset(Resolver::manifest($brand, $live)[$id]), 409, 'Withdraw the published version first.');
            abort_if(DB::table('operations')->whereBrand($brand)->whereIn('status', ['queued', 'scheduled'])
                ->whereRaw("candidate::jsonb->'entry'->>'id' = ?", [$id])->exists(), 409, 'Cancel the pending publication first.');
            $version = $row->version + 1;
            $q->update(['archived' => true, 'version' => $version, 'updated_at' => now()]);
            Scope::audit($brand, 'archive.private '.$kind, $id, $version);

            return ['id' => $id, 'kind' => $kind, 'archived' => true, 'version' => $version, 'etag' => '"v'.$version.'"'];
        });
    }

    public function restore(Request $r, $brand, $kind, $id)
    {
        $ability = in_array($kind, ['settings', 'destinations'], true) ? 'admin' : 'edit';
        $scope = Scope::check($brand, $ability);
        $r->validate(['reviewed' => 'accepted']);
        abort_unless($r->hasHeader('If-Match'), 428, 'Review the current archived version first.');
        return DB::transaction(function () use ($r, $brand, $kind, $id, $ability, $scope) {
            DB::table('workspaces')->whereId($scope->workspace)->sharedLock()->firstOrFail();
            DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
            Scope::check($brand, $ability);
            $q = DB::table($kind === 'media' ? 'media' : 'documents')->whereBrand($brand)->whereId($id);
            if ($kind !== 'media') $q->whereKind($kind);
            $row = (clone $q)->lockForUpdate()->firstOrFail();
            abort_unless($r->header('If-Match') === '"v'.$row->version.'"', 412, 'Resource changed. Reload and review.');
            $version = $row->version + 1;
            if ($kind === 'media') {
                abort_unless($row->state === 'archived', 409, 'This asset is already active.');
                abort_unless(Storage::exists('originals/'.$id), 409, 'Restore the original private file before restoring this asset.');
                // Re-run the normal processor; do not trust an old ready flag or missing renditions.
                $q->update(['state' => 'processing', 'version' => $version, 'next_dispatch_at' => null]);
                DispatchRecovery::afterCommit(new ProcessMedia($id));
                Scope::audit($brand, 'restore.media', $id, $version);
                return ['id' => $id, 'kind' => 'media', 'state' => 'processing', 'version' => $version, 'etag' => '"v'.$version.'"'];
            }
            abort_unless($row->archived, 409, 'This draft is already active.');
            $q->update(['archived' => false, 'version' => $version, 'updated_at' => now()]);
            // Public availability and the live release are deliberately untouched.
            Scope::audit($brand, 'restore.private '.$kind, $id, $version);
            return (new Documents)->read($brand, $kind, $id);
        });
    }

    public function previews(Request $r, $brand)
    {
        Scope::check($brand);
        $r->validate(['page' => 'sometimes|integer|min:1|max:1000000']);
        $q = DB::table('previews')->whereBrand($brand)->whereActor(auth()->id())->where('expires', '>', now());
        $total = (clone $q)->count();
        $pages = max(1, (int) ceil($total / 25));
        $page = min($r->integer('page', 1), $pages);
        $items = $q->orderByDesc('expires')->orderBy('id')->forPage($page, 25)->get(['id', 'expires'])->map(fn ($p) => ['id' => $p->id, 'expires' => $p->expires, 'url' => '/preview/'.$p->id]);
        return compact('items', 'total', 'pages', 'page');
    }

    public function integrations(Request $r, $brand, $kind)
    {
        Scope::check($brand, 'integration');
        $r->validate(['page' => 'sometimes|integer|min:1|max:1000000', 'search' => 'nullable|string|max:200']);
        $q = DB::table('integrations')->whereBrand($brand)->whereKind($kind);
        if (($search = trim($r->input('search', ''))) !== '') {
            $q->whereRaw("strpos(lower(concat_ws(' ',settings->>'name',id::text)),lower(?)) > 0", [$search]);
        }
        $total = (clone $q)->count();
        $pages = max(1, (int) ceil($total / 25));
        $page = min($r->integer('page', 1), $pages);
        $allowed = $kind === 'placements'
            ? ['name', 'exact_origin', 'target_kind', 'target_public_id', 'adapter_key', 'capabilities', 'initial_height', 'placement_key']
            : ['name', 'adapter', 'approved_endpoint', 'secret_reference', 'refresh_seconds', 'max_stale_seconds', 'allowed_module_types', 'enabled'];
        $items = $q->orderBy('id')->forPage($page, 25)->get()->map(function ($row) use ($allowed) {
            return ['id' => $row->id, 'version' => $row->version, 'etag' => '"v'.$row->version.'"', 'state' => $row->state, 'status' => $row->state]
                + array_intersect_key((array) json_decode($row->settings), array_flip($allowed));
        });
        return compact('items', 'total', 'pages', 'page');
    }

    public function operations(Request $r, $brand)
    {
        $scope = Scope::check($brand);
        $r->validate(['page' => 'sometimes|integer|min:1|max:1000000', 'search' => 'nullable|string|max:200']);
        $query = ['page' => $r->integer('page', 1), 'search' => $r->input('search', ''), 'sort' => 'recent'];
        $jobs = StudioList::window(DB::table('operations')->whereBrand($brand)->select(['id', 'status', 'reason', 'due', 'release', 'created_at', 'candidate']), 'operations', function ($job) {
            $candidate = json_decode($job->candidate);
            $job->target = isset($candidate->entry) ? ['id' => $candidate->entry->id ?? null, 'kind' => $candidate->entry->kind ?? null, 'name' => $candidate->entry->name ?? 'Resource'] : null;
            unset($job->candidate);
            return $job;
        }, $query);
        $counts = DB::table('operations')->whereBrand($brand)->selectRaw('status,count(*) as count')->groupBy('status')->get()->pluck('count', 'status');
        $media = DB::table('media')->whereBrand($brand)->whereState('failed')->latest()->limit(25)->get(['id', 'name', 'state', 'failed_step', 'created_at']);
        $outbox = DB::table('outbox')->join('releases', 'releases.id', 'outbox.release')->where('releases.brand', $brand);
        $result = ['jobs' => $jobs, 'counts' => $counts, 'failed_media' => $media,
            'promo_ended' => DB::table('promo_codes')->whereBrand($brand)->whereEnabled(false)->whereNotNull('refused')->where('finished_at', '>', now()->subDay())->count(),
            'pending_markers' => (clone $outbox)->whereNull('delivered_at')->count(),
            'pending_purges' => (clone $outbox)->where('purge_required', true)->whereNull('purged_at')->count(),
            'live_release' => $scope->live,
            'inbox_new' => $scope->inbox ? DB::table('submissions')->whereBrand($brand)->whereStatus('new')->where('expires', '>', now())->count() : null];
        if (config('cms.hosted_test') && $scope->role === 'Owner') {
            try { $result['pulses'] = HostedTest::pulses(); } catch (\Throwable) { $result['pulses'] = null; }
        }
        return $result;
    }

    public function submission(Request $r, $brand, $id)
    {
        $scope = Scope::check($brand, 'inbox');
        $r->validate(['status' => 'required|in:new,reviewed,closed']);
        abort_unless($r->hasHeader('If-Match'), 428, 'Reload the submission before changing its state.');
        return DB::transaction(function () use ($r, $brand, $id, $scope) {
            DB::table('workspaces')->whereId($scope->workspace)->sharedLock()->firstOrFail();
            DB::table('brands')->whereId($brand)->sharedLock()->firstOrFail();
            Scope::check($brand, 'inbox');
            $q = DB::table('submissions')->whereBrand($brand)->whereId($id)->where('expires', '>', now());
            $item = (clone $q)->lockForUpdate()->firstOrFail();
            abort_unless($r->header('If-Match') === '"v'.$item->version.'"', 412, 'Submission changed. Reload and compare.');
            $version = $item->version + 1;
            $q->update(['status' => $r->status, 'version' => $version]);
            Scope::audit($brand, 'inbox.'.$r->status, $id, $version);
            return ['id' => $id, 'status' => $r->status, 'version' => $version, 'etag' => '"v'.$version.'"'];
        });
    }
}
