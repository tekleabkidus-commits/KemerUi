<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class StudioListTest extends BrandCase
{
    public function test_test_environment_pulses_are_owner_only_and_preserve_the_dispatch_time()
    {
        config(['cms.hosted_test' => true]);
        $viewer = User::factory()->create();
        $this->assign($viewer, 'Viewer');
        (new \App\Probe('cms:worker', time() - 180))->handle();
        $url = $this->url.'/releases?page=1&entries=';
        $response = $this->getJson($url)->assertOk()->assertJsonPath('pulses.scheduler_age_s', null);
        $this->assertGreaterThanOrEqual(180, $response->json('pulses.worker_age_s'));
        $this->actingAs($viewer)->getJson($url)->assertOk()->assertJsonMissingPath('pulses');
    }

    public function test_inbox_audit_and_media_windows_apply_scope_before_count_and_decode()
    {
        $form = basename($this->make('form-definitions', json_decode(file_get_contents(base_path('contracts/examples/forms/definition_draft.json')))->document));
        $editor = User::factory()->create();
        $this->assign($editor, 'Editor');
        foreach (range(1, 103) as $i) {
            $id = (string) Str::uuid();
            $row = ['brand' => $this->brand, 'created_at' => now()->subMinutes($i)];
            DB::table('media')->insert($row + ['id' => $id, 'state' => 'ready', 'name' => "File $i", 'metadata' => json_encode(['folder' => 'QA%_', 'alt' => ['am' => 'ምስል']])]);
            DB::table('audit')->insert($row + ['actor' => $editor->id, 'event' => 'window.event', 'target' => $id]);
            DB::table('submissions')->insert($row + ['id' => $id, 'request_key' => $id, 'form' => $form,
                'body' => encrypt(json_encode(['text' => "Private $i"]), false), 'expires' => now()->addDay()]);
        }
        $this->getJson($this->url.'/media?page=5&search=QA%25_&language=am')->assertJsonPath('items.2.name', 'File 103')->assertJsonCount(3, 'items');
        $this->getJson($this->url.'/media')->assertJsonCount(103);
        $this->getJson($this->url.'/submissions?page=5')->assertJsonPath('items.2.body.text', 'Private 103');
        $this->getJson($this->url.'/submissions?page=1&sort=oldest')->assertJsonPath('items.0.id', $id);
        $this->getJson($this->url.'/submissions?page=1&search=Private')->assertJsonPath('total', 0);
        $this->getJson($this->url.'/submissions?page=1&sort=name')->assertUnprocessable();
        $this->actingAs($editor)->getJson($this->url.'/submissions?page=5')->assertForbidden();
        $this->getJson($this->url.'/audit-events?page=5&event=window.event')->assertJsonPath('total', 103)->assertJsonPath('items.2.target', $id);
        $this->getJson($this->url.'/audit-events?page=1&search=inbox.read')->assertJsonPath('total', 0);
        $this->getJson($this->url.'/audit-events?page=1&language=am')->assertUnprocessable();
    }

    public function test_independent_release_job_and_member_windows_keep_scopes_and_receipts()
    {
        $viewer = User::factory()->create();
        $this->assign($viewer, 'Viewer');
        foreach (range(1, 102) as $i) {
            $id = (string) Str::uuid();
            $row = ['brand' => $this->brand, 'actor' => $this->owner->id, 'created_at' => now()->subMinutes($i)];
            DB::table('releases')->insert($row + ['id' => $id, 'target' => "Review $i", 'manifest' => '{}']);
            DB::table('operations')->insert($row + ['id' => (string) Str::uuid(), 'request_key' => $id, 'digest' => 'qa',
                'release' => $id, 'candidate' => '{}', 'status' => 'published']);
            if ($i <= 27) {
                $user = User::factory()->create(['name' => sprintf('Person %02d', $i)]);
                DB::table('members')->insert(['staff' => $user->id, 'brand' => $this->brand, 'role' => 'Editor']);
            }
        }
        DB::table('outbox')->insert(['release' => $id, 'delivered_at' => now(), 'purge_required' => true]);
        $this->getJson($this->url.'/members?page=2&sort=name&search=Editor')->assertJsonPath('total', 27)
            ->assertJsonPath('items.1.name', 'Person 27')->assertJsonMissingPath('items.1.password');
        $this->getJson($this->url.'/members?page=1&language=am')->assertUnprocessable();
        $this->actingAs($viewer)->getJson($this->url.'/members?page=2')->assertForbidden();
        $this->getJson($this->url.'/releases')->assertJsonCount(100, 'releases')->assertJsonCount(100, 'jobs');
        $this->getJson($this->url.'/releases?page=5&jobs[page]=1&jobs[sort]=oldest')->assertOk()
            ->assertJsonPath('releases.1.id', $id)->assertJsonPath('release_window.pages', 5)
            ->assertJsonPath('job_window.page', 1)->assertJsonPath('jobs.0.release', $id)
            ->assertJsonPath('jobs.0.cache_marker', 'acknowledged')->assertJsonPath('jobs.0.purge', 'pending retry');
        $this->getJson($this->url.'/releases?page=1&search=Review%20102&jobs[page]=5&jobs[search]=published')
            ->assertJsonPath('release_window.total', 1)->assertJsonPath('jobs.1.release', $id);
        $this->getJson($this->url.'/releases?page=2&jobs[page]=-1')->assertUnprocessable();
    }

    public function test_dependency_hydration_and_invitation_and_distinct_version_windows()
    {
        $other = $this->brandFor($this->owner);
        $settings = DB::table('documents')->whereBrand($this->brand)->whereKind('settings')->first();
        $viewer = User::factory()->create();
        $this->assign($viewer, 'Viewer');
        $ids = [];
        for ($i = 1; $i <= 27; $i++) {
            $id = (string) Str::uuid();
            $ids[] = $id;
            $row = ['id' => $id, 'brand' => $this->brand, 'created_at' => now()->subMinutes($i)];
            DB::table('media')->insert($row + ['state' => 'ready', 'name' => "File $i"]);
            $row['actor'] = $this->owner->id;
            DB::table('invitations')->insert($row + ['email' => "picker$i@example.org", 'role' => 'Editor',
                'token_hash' => $id, 'expires_at' => now()->addHour(), 'request_key' => $id, 'digest' => 'test']);
            // Two containing releases share the first revision.
            $revision = $i === 2 ? $ids[0] : $id;
            DB::table('releases')->insert($row + ['target' => 'History', 'manifest' => json_encode([
                $settings->id => ['revision' => $revision, 'version' => $i === 2 ? 1 : $i],
            ])]);
        }
        $foreign = (string) Str::uuid();
        DB::table('media')->insert(['id' => $foreign, 'brand' => $other, 'state' => 'ready', 'name' => 'Private']);
        $this->getJson($this->url."/media?page=1&ids[]=$id&ids[]=$foreign")->assertOk()->assertJsonPath('total', 1)->assertJsonPath('items.0.id', $id);
        $this->getJson($this->url.'/media?page=1&'.http_build_query(['ids' => $ids]))->assertUnprocessable();
        $this->getJson($this->url.'/modules?ids[]=bad')->assertUnprocessable();
        $this->getJson($this->url.'/footers?page=1&ids[]=bad')->assertUnprocessable();
        $this->getJson($this->url.'/invitations?page=2&search=picker')->assertJsonCount(2, 'items')
            ->assertJsonPath('items.1.email', 'picker27@example.org')->assertJsonMissingPath('items.1.token_hash');
        $url = $this->url."/settings/$settings->id/revisions";
        $this->getJson($url.'?page=2')->assertOk()->assertJsonPath('total', 26)->assertJsonPath('items.0.release', $id);
        $this->getJson($url.'?page=1&search='.$ids[0])->assertJsonPath('items.0.release', $ids[0])->assertJsonCount(1, 'items');
        $this->getJson($url.'?page=0')->assertUnprocessable();
        $this->actingAs($viewer)->getJson($this->url.'/invitations?page=1')->assertForbidden();
        DB::table('media')->whereId($id)->update(['state' => 'archived']);
        $this->getJson($this->url."/media?page=1&ids[]=$id")->assertJsonPath('total', 0);
    }
}
