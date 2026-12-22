<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class StudioListTest extends BrandCase
{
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
}
