<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class BrandLifecycle
{
    public static function archived()
    {
        return DB::table('brands as b')->join('workspaces as w', 'w.id', 'b.workspace')
            ->where('w.owner', auth()->id())->whereNotNull('b.archived_at')->orderByDesc('b.archived_at')
            ->get(['b.id', 'b.name', 'b.version', 'b.archived_at', 'w.name as workspace_name']);
    }

    private function jobs($id)
    {
        return DB::table('operations')->whereBrand($id)->whereIn('status', ['scheduled', 'queued'])->orderBy('id');
    }

    private function plan($b)
    {
        $resources = [];
        foreach (Resolver::manifest($b->id, $b->live) as $entry) {
            $resources[] = ['kind' => $entry->kind, 'name' => $entry->name, 'id' => $entry->id, 'revision' => $entry->revision];
        }
        $jobs = $this->jobs($b->id)->get(['id', 'due', 'status', 'candidate'])->map(function ($row) {
            $c = json_decode($row->candidate);

            return ['id' => $row->id, 'due' => $row->due, 'action' => $c->action, 'name' => $c->entry->name ?? 'Brand rollback'];
        });
        $placements = DB::table('integrations')->whereBrand($b->id)->whereKind('placements')->where('state', '!=', 'disabled')->orderBy('id')
            ->get(['id', 'version', 'settings'])->map(function ($row) {
                $config = json_decode($row->settings);

                return ['id' => $row->id, 'version' => $row->version, 'origin' => $config->exact_origin, 'key' => $config->placement_key];
            });
        $plan = ['id' => $b->id, 'version' => $b->version, 'name' => $b->name, 'live' => $b->live,
            'resources' => $resources, 'jobs' => $jobs, 'placements' => $placements];

        return $plan + ['review_token' => hash('sha256', json_encode($plan, JSON_THROW_ON_ERROR))];
    }

    public function review($brand)
    {
        return $this->plan(Scope::check($brand, 'owner'));
    }

    private function confirm(Request $r)
    {
        $r->validate(['password' => 'required|string']);
        abort_unless(Hash::check($r->password, $r->user()->password), 403, 'Confirm your password.');
    }

    public function archive(Request $r, $brand)
    {
        $b = Scope::check($brand, 'owner');
        $r->validate(['review_token' => 'required|string|size:64', 'withdrawal' => 'required|in:unavailable', 'cancel_pending' => 'accepted']);
        $this->confirm($r);

        return DB::transaction(function () use ($r, $brand, $b) {
            DB::table('workspaces')->whereId($b->workspace)->whereOwner(auth()->id())->lockForUpdate()->firstOrFail();
            // Workers lock the job before the brand. Re-read the plan after both locks.
            $this->jobs($brand)->lockForUpdate()->get(['id']);
            DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
            $current = Scope::check($brand, 'owner');
            $plan = $this->plan($current);
            abort_unless(hash_equals($plan['review_token'], $r->review_token), 409, 'Live resources or scheduled jobs changed. Review again.');
            $now = now();
            $this->jobs($brand)->update(['status' => 'cancelled', 'reason' => 'Brand archived']);
            foreach ($plan['jobs'] as $job) {
                Scope::audit($brand, 'archive.cancelled', $job['id']);
            }
            DB::table('invitations')->whereBrand($brand)->whereStatus('pending')->update(['status' => 'revoked']);
            DB::table('ownership_offers')->whereBrand($brand)->delete();
            DB::table('previews')->whereBrand($brand)->delete();
            DB::table('upload_grants')->whereBrand($brand)->whereCompleted(false)->update(['expires' => $now]);
            DB::table('integrations')->whereBrand($brand)->update(['state' => 'disabled', 'version' => DB::raw('version+1')]);
            DB::table('members')->whereBrand($brand)->update(['suspended' => true, 'version' => DB::raw('version+1')]);
            // Retain immutable manifests. Their previous public media grants must not revive on restoration.
            DB::table('releases')->whereBrand($brand)->whereNull('withdrawn_at')->update(['withdrawn_at' => $now]);
            DB::table('brands')->whereId($brand)->update(['archived_at' => $now, 'live' => null, 'origins' => '[]', 'version' => $current->version + 1]);
            PageKept::forget();
            Scope::audit($brand, 'brand.archive.unavailable base='.($current->live ?? 'initial').' review='.$plan['review_token'], $brand, $current->version + 1);

            return response()->noContent();
        }, 3);
    }

    public function restore(Request $r, $brand)
    {
        $find = fn () => DB::table('brands')->whereId($brand)->whereNotNull('archived_at')
            ->whereIn('workspace', DB::table('workspaces')->whereOwner(auth()->id())->select('id'));
        $archived = $find()->firstOrFail();
        $r->validate(['version' => 'required|integer']);
        $this->confirm($r);

        return DB::transaction(function () use ($r, $find, $archived, $brand) {
            DB::table('workspaces')->whereId($archived->workspace)->whereOwner(auth()->id())->lockForUpdate()->firstOrFail();
            $b = $find()->lockForUpdate()->firstOrFail();
            abort_if($r->integer('version') !== $b->version, 409, 'Refresh the archived list first.');
            DB::table('brands')->whereId($brand)->update(['archived_at' => null, 'version' => $b->version + 1]);
            Scope::audit($brand, 'brand.restore.draft', $brand, $b->version + 1);

            return response()->noContent();
        });
    }
}
