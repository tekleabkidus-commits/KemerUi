<?php

namespace Tests\Feature;

use App\Activate;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;

class RestoreDraftTest extends BrandCase
{
    private function load($key)
    {
        return json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
    }

    private function review($path)
    {
        $v = $this->getJson($path.'/revisions')->assertOk()->json('0');

        return ['release' => $v['release'], 'review_token' => $v['review_token'], 'replace_draft' => true];
    }

    public function test_private_restore_of_all_non_page_documents_preserves_other_drafts_and_the_live_base()
    {
        Storage::fake();
        $page = $this->load('page_shared_bindings');
        $node = $this->load('modules/M10_rich_text');
        $node->content->body->am = $node->content->body->en;
        $page->nodes = [$node];
        $other = $this->make('pages', $page);
        foreach (['modules' => $node, 'footers' => $page, 'templates' => $page,
            'datasets' => $this->load('datasets/leaderboard_draft')->content,
            'form-definitions' => $this->load('forms/definition_draft')->document,
            'settings' => null, 'destinations' => null] as $kind => $doc) {
            $path = $doc ? $this->make($kind, $doc) : $this->url.'/'.$kind.'/'.DB::table('documents')->whereBrand($this->brand)->whereKind($kind)->value('id');
            $draft = $this->getJson($path.'/draft')->assertOk()->json();
            $job = $this->release($path);
            $this->assertSame('published', $job['status'], $kind.' '.($job['reason'] ?? ''));
            $review = $this->review($path);
            $h = ['If-Match' => $draft['etag']];
            $this->postJson($path.'/restore-draft', $review)->assertStatus(428);
            $this->postJson($path.'/restore-draft', ['replace_draft' => false] + $review, $h)->assertUnprocessable();
            $this->postJson($path.'/restore-draft', $review, $h)->assertOk()->assertJsonPath('version', 2)
                ->assertJsonPath('id', $draft['id'])->assertJsonPath('document', $draft['document']);
            $this->postJson($path.'/restore-draft', $review, $h)->assertStatus(412);
            $this->assertSame($job['release'], DB::table('brands')->find($this->brand)->live);
            $this->getJson($other.'/draft')->assertJsonPath('version', 1);
        }
        $this->assertDatabaseCount('releases', 7);
    }

    public function test_withdrawn_module_must_be_reviewed_and_republished_and_archive_blocks_queued_activation()
    {
        Storage::fake();
        $this->withoutVite();
        $node = $this->load('modules/M10_rich_text');
        $node->content->body->am = $node->content->body->en;
        $path = $this->make('modules', $node);
        $id = basename($path);
        $url = '/embed/modules/'.$id;
        $this->release($path);
        $other = $this->make('modules', $node);
        $this->release($other);
        $node->content->body->en->children[0]->children[0]->text = 'Private edit';
        $this->putJson($path.'/draft', ['document' => $node], ['If-Match' => '"v1"'])->assertOk();
        $stale = $this->review($path);
        $withdraw = $this->release($path, [], 'archive');
        $this->assertSame('published', $withdraw['status']);
        $h = ['If-Match' => '"v2"'];
        $this->postJson($path.'/restore-draft', $stale, $h)->assertConflict();
        $review = $this->review($path);
        $viewer = User::factory()->create();
        $this->assign($viewer, 'Viewer');
        $this->actingAs($viewer)->postJson($path.'/restore-draft', $review, $h)->assertForbidden();
        $this->actingAs($this->owner);
        $foreign = $this->brandFor($this->owner);
        $this->postJson(str_replace($this->brand, $foreign, $path).'/restore-draft', $review, $h)->assertUnprocessable();
        $this->postJson($path.'/restore-draft', $review, $h)->assertOk()->assertDontSee('Private edit');
        $this->get($url)->assertNotFound();
        $this->assertSame('published', $this->release($path)['status']);
        $this->get($url)->assertOk()->assertDontSee('Private edit');
        $this->release($path, [], 'archive');
        Queue::fake();
        $pending = $this->release($path);
        DB::table('documents')->whereId($id)->update(['archived' => true]);
        (new Activate($pending['id']))->handle();
        $this->assertSame('conflict', DB::table('operations')->find($pending['id'])->status);
        $this->get($url)->assertNotFound();
        $this->get('/embed/modules/'.basename($other))->assertOk();
    }
}
