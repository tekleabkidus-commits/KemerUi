<?php

namespace Tests\Feature;

use App\Documents;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class BrandCopyTest extends BrandCase
{
    private $base = '/api/v1/studio/brands';

    private function source()
    {
        return ['workspace' => DB::table('brands')->whereId($this->brand)->value('workspace'), 'clone' => $this->brand];
    }

    private function review()
    {
        return $this->postJson($this->base.'/clone-review', $this->source())->assertOk()->json();
    }

    private function createBody($review, $ids)
    {
        return $this->source() + ['name' => 'Second', 'review_token' => $review['token'], 'include' => $ids];
    }

    private function key()
    {
        return ['Idempotency-Key' => (string) Str::uuid()];
    }

    private function doc($file)
    {
        return json_decode(file_get_contents(base_path("contracts/examples/$file.json")));
    }

    public function test_selective_clone_rewrites_references_and_excludes_authority_and_live_state()
    {
        Storage::fake();
        $this->assign(User::factory()->create(), 'Publisher');
        $this->putJson($this->url.'/origins', ['origins' => ['https://host.example']])->assertNoContent();
        $m = $this->postJson($this->url.'/media/uploads', ['file' => UploadedFile::fake()->image('fixture.png', 450, 300)])->assertOk()->json('id');
        $hero = $this->doc('modules/M01_hero');
        $hero->content->image->asset_id = $m;
        unset($hero->content->image->variant_id);
        $module = basename($this->make('modules', $hero));
        $footerPath = $this->make('footers', $this->doc('standard_footer_publish_input'));
        $footer = basename($footerPath);
        $this->assertSame('published', $this->release($footerPath)['status']);
        $settings = $this->getJson($this->url.'/settings/draft')->json();
        $settings['document']['default_footer_id'] = $footer;
        $settings['document']['theme']['colors']['accent'] = '#881166';
        $this->putJson($this->url.'/settings/draft', $settings, ['If-Match' => '"v1"'])->assertOk();
        $d = $this->doc('page_shared_bindings');
        $d->nodes = [$d->nodes[0], $this->doc('modules/M15_support_panel')];
        $d->nodes[0]->shared_module_id = $module;
        $d->footer = (object) ['mode' => 'selected', 'footer_id' => $footer];
        $page = basename($this->make('pages', $d));
        $template = basename($this->make('templates', $d));
        $dataset = $this->doc('datasets/leaderboard_draft');
        $ds = basename($this->make('datasets', $dataset->content));
        $rank = $this->doc('modules/M21_leaderboard');
        $rank->content->dataset_id = $ds;
        $excluded = basename($this->make('modules', $rank));
        $preview = $this->review();
        $this->assertSame('#881166', $preview['theme']['colors']['accent']);
        $this->assertTrue($preview['items'][$excluded]['excluded']);
        $this->assertArrayNotHasKey($ds, $preview['items']);
        $this->assertContains('https://demo.example/information', $preview['items'][$page]['links']);
        $this->assertEqualsCanonicalizing([$footer, $module], $preview['items'][$page]['requires']);
        foreach ([[$page], [$excluded], [$module], [(string) Str::uuid()]] as $ids) {
            $this->postJson($this->base, $this->createBody($preview, $ids), $this->key())->assertUnprocessable();
        }
        $key = $this->key();
        $data = $this->createBody($preview, [$page, $module, $m, $footer, $template]);
        $b = $this->postJson($this->base, $data, $key)->assertOk()->json('id');
        $this->postJson($this->base, $data, $key)->assertJsonPath('id', $b);
        $this->postJson($this->base, ['name' => 'Another'] + $data, $key)->assertConflict();
        $this->assertDatabaseCount('brands', 2);
        $brand = DB::table('brands')->find($b);
        $this->assertNull($brand->live);
        $this->assertSame([], json_decode($brand->origins));
        foreach (['members', 'invitations', 'operations', 'releases', 'integrations', 'submissions'] as $table) {
            $this->assertDatabaseMissing($table, ['brand' => $b]);
        }
        $this->assertDatabaseCount('media', 2);
        $copy = DB::table('media')->whereBrand($b)->first();
        $this->assertNotSame($m, $copy->id);
        foreach (['originals/ID', 'variants/ID/320', 'variants/ID/640'] as $path) {
            $this->assertSame(Storage::get(str_replace('ID', $m, $path)), Storage::get(str_replace('ID', $copy->id, $path)));
        }
        $new = DB::table('documents')->whereBrand($b)->get()->map(fn ($doc) => Documents::decode($doc))->keyBy('kind');
        $this->assertCount(6, $new);
        $this->assertSame($new['footers']->id, $new['settings']->document->default_footer_id);
        $this->assertSame('#881166', $new['settings']->document->theme->colors->accent);
        $this->assertSame([], $new['destinations']->document->actions);
        $this->assertSame($copy->id, $new['modules']->document->content->image->asset_id);
        foreach (['pages', 'templates'] as $kind) {
            $doc = $new[$kind]->document;
            $this->assertSame($new['modules']->id, $doc->nodes[0]->shared_module_id);
            $this->assertNotSame($d->nodes[0]->id, $doc->nodes[0]->id);
            $this->assertSame($new['footers']->id, $doc->footer->footer_id);
            $this->assertSame([], $doc->nodes[1]->actions);
        }
        $this->get('/p/'.$new['pages']->id)->assertNotFound();
        $this->getJson($this->url.'/pages/'.$page.'/draft')->assertJsonPath('document.nodes.0.shared_module_id', $module);
    }

    public function test_copy_requires_fresh_review_and_same_workspace_ownership()
    {
        $d = $this->doc('page_shared_bindings');
        $d->nodes = [$this->doc('modules/M15_support_panel')];
        $path = $this->make('pages', $d);
        $data = $this->createBody($this->review(), [basename($path)]);
        $this->putJson($path.'/draft', ['document' => $d], ['If-Match' => '"v1"'])->assertOk();
        $this->postJson($this->base, $data, $this->key())->assertConflict();
        $ids = $this->createBody($this->review(), [basename($path)]);
        $b = $this->postJson($this->base, $ids + ['retain_links' => true], $this->key())->assertOk()->json('id');
        $this->getJson($this->base.'/'.$b.'/pages')->assertJsonPath('0.document.nodes.0.actions.0.payload.url', 'https://demo.example/information');
        $other = $this->brandFor($this->owner);
        $this->postJson($this->base.'/clone-review', ['clone' => $other] + $data)->assertForbidden();
        $this->postJson($this->base, ['clone' => $other] + $data, $this->key())->assertForbidden();
        $editor = User::factory()->create();
        $this->assign($editor, 'Administrator');
        $this->actingAs($editor)->postJson($this->base.'/clone-review', $data)->assertForbidden();
        $this->postJson($this->base, $data, $this->key())->assertForbidden();
    }

    public function test_clone_partial_storage_failure_rolls_back_private_copies()
    {
        Storage::fake();
        $m = $this->postJson($this->url.'/media/uploads', ['file' => UploadedFile::fake()->image('asset.png', 500, 320)])->assertOk()->json('id');
        $data = $this->createBody($this->review(), [$m]);
        $disk = Storage::disk();
        $before = $disk->allFiles();
        $calls = 0;
        Storage::shouldReceive('copy')->twice()->andReturnUsing(function ($from, $to) use (&$calls, $disk) {
            return ++$calls === 1 ? $disk->copy($from, $to) : false;
        });
        Storage::shouldReceive('delete')->once()->andReturnUsing(fn ($path) => $disk->delete($path));
        $this->postJson($this->base, $data, $this->key())->assertStatus(503);
        $this->assertSame($before, $disk->allFiles());
        $this->assertDatabaseCount('brands', 1);
        $this->assertDatabaseCount('media', 1);
    }
}
