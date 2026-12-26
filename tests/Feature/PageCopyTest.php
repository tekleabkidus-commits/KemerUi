<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class PageCopyTest extends BrandCase
{
    public function test_cross_brand_review_references_and_independence()
    {
        Storage::fake();
        $load = fn ($name) => json_decode(file_get_contents(base_path("contracts/examples/$name.json")));
        $other = $this->brandFor($this->owner);
        $target = '/api/v1/studio/brands/'.$other;
        $support = $load('modules/M15_support_panel');
        $module = $this->make('modules', $support);
        $page = $load('page_shared_bindings');
        $page->nodes = [$page->nodes[0]];
        $page->nodes[0]->shared_module_id = basename($module);
        $path = $this->make('pages', $page);
        $source = ['source_brand' => $this->brand, 'source_id' => basename($path), 'detach' => false];
        $review = fn ($base, $body) => $this->postJson($base.'/pages/copy-review', $body)->assertOk()->json();
        $copy = function ($base, $body, $preview, $retain = []) {
            $key = ['If-Match' => $preview['etag'], 'Idempotency-Key' => (string) Str::uuid()];
            $data = $body + ['review_token' => $preview['review_token'], 'name' => 'Second', 'retain' => $retain];
            $call = fn () => $this->postJson($base.'/pages/copies', $data, $key);
            $response = $call()->assertOk();
            $call()->assertOk()->assertJsonPath('id', $response->json('id'));

            return $response->json();
        };
        $same = $copy($this->url, $source, $review($this->url, $source));
        $this->assertSame(basename($module), $same['document']['nodes'][0]['shared_module_id']);
        $this->assertNotSame($same['document']['nodes'][0]['id'], $page->nodes[0]->id);
        $detach = ['detach' => true] + $source;
        $independent = $copy($this->url, $detach, $review($this->url, $detach));
        $this->assertSame('support_panel', $independent['document']['nodes'][0]['type_key']);
        $preview = $review($target, $source);
        $this->assertTrue($preview['detached']);
        $this->assertEquals(['https://demo.example/information'], array_values($preview['urls']));
        $this->postJson($target.'/pages/copies', $source + ['review_token' => 'forged', 'name' => 'Fake'], ['If-Match' => '"v1"'])->assertConflict();
        $dest = $copy($target, $source, $preview);
        $this->assertSame([], $dest['document']['nodes'][0]['actions']);
        $this->assertSame('brand_default', $dest['document']['footer']['mode']);
        $this->assertArrayNotHasKey('shared_module_id', $dest['document']['nodes'][0]);
        $this->get('/p/'.$dest['id'])->assertNotFound();
        $old = $this->url;
        $this->url = $target;
        $op = $this->release($target.'/pages/'.$dest['id']);
        $this->assertSame('failed', $op['status']);
        $this->assertStringContainsString('Resolve destination', $op['reason']);
        $this->url = $old;
        $approved = $copy($target, $source, $preview, array_keys($preview['urls']));
        $this->assertSame('https://demo.example/information', $approved['document']['nodes'][0]['actions'][0]['payload']['url']);
        $support->actions[0]->payload->url = 'https://demo.example/changed';
        $this->putJson($module.'/draft', ['document' => $support], ['If-Match' => '"v1"'])->assertOk();
        $this->postJson($target.'/pages/copies', $source + ['review_token' => $preview['review_token'], 'name' => 'Stale'], ['If-Match' => '"v1"'])->assertConflict();
        $this->getJson($target.'/pages/'.$approved['id'].'/draft')->assertJsonPath('document.nodes.0.actions.0.payload.url', 'https://demo.example/information');
        $editor = User::factory()->create();
        $this->assign($editor, 'Editor');
        $this->actingAs($editor)->postJson($target.'/pages/copy-review', $source)->assertNotFound();
        $this->postJson($this->url.'/pages/copy-review', ['source_brand' => $other, 'source_id' => $approved['id']] + $source)->assertNotFound();
    }

    public function test_copy_brings_its_files_or_uses_a_chosen_one_and_checks_stale_page()
    {
        Storage::fake();
        $other = $this->brandFor($this->owner);
        $target = '/api/v1/studio/brands/'.$other;
        $upload = fn ($base) => $this->postJson($base.'/media/uploads', ['file' => UploadedFile::fake()->image('a.png', 380, 380)])->assertOk()->json('id');
        $doc = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $doc->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M01_hero.json')))];
        $doc->nodes[0]->content->image->asset_id = $id = $upload($this->url);
        $new = $upload($target);
        $page = $this->make('pages', $doc);
        $source = ['source_brand' => $this->brand, 'source_id' => basename($page), 'detach' => true];
        $review = $this->postJson($target.'/pages/copy-review', $source)->assertOk()->json();
        $this->assertSame([$new], array_column($review['resources'][$id]['choices'], 'id'));
        $copy = fn ($replacement) => $this->postJson($target.'/pages/copies', $source + ['name' => 'Test', 'review_token' => $review['review_token'], 'resources' => [$id => $replacement]], ['If-Match' => '"v1"']);
        $bounded = ['windowed' => true] + $source;
        $window = $this->postJson($target.'/pages/copy-review', $bounded)->assertOk()
            ->assertJsonMissingPath("resources.$id.choices")->json();
        $filter = $window['resources'][$id]['filter'];
        $this->getJson($target.'/media?page=1&'.http_build_query($filter))->assertJsonPath('items.0.id', $new);
        $apply = fn () => $this->postJson($target.'/pages/copies', $bounded + ['name' => 'Window', 'review_token' => $window['review_token'], 'resources' => [$id => $new]], ['If-Match' => '"v1"']);
        $apply()->assertOk()->assertJsonPath('document.nodes.0.content.image.asset_id', $new);
        $copy($id)->assertUnprocessable();
        $copy($new)->assertOk()->assertJsonPath('document.nodes.0.content.image.asset_id', $new)->assertJsonMissingPath('document.nodes.0.content.image.variant_id');
        $files = count(Storage::allFiles());
        $own = $copy('')->assertOk()->json('document.nodes.0.content.image.asset_id');
        $this->assertNotContains($own, [$id, $new]);
        $this->assertDatabaseHas('media', ['id' => $own, 'brand' => $other, 'state' => 'ready', 'name' => 'a.png']);
        $this->assertGreaterThan($files, count(Storage::allFiles()));
        $this->get('/media/'.$own.'/320')->assertOk();
        $apply()->assertConflict();
        $this->putJson($page.'/draft',['document' => $doc],['If-Match' => '"v1"'])->assertOk();
        $copy($new)->assertStatus(412);
    }
}
