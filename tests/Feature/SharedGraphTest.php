<?php

namespace Tests\Feature;

use App\Models\User;
use App\Resolver;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class SharedGraphTest extends BrandCase
{
    private function example($key)
    {
        return json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
    }

    private function bind($key, $id)
    {
        return (object) ['kind' => 'shared_module', 'id' => $key, 'shared_module_id' => $id, 'mode' => 'follow'];
    }

    private function live()
    {
        return DB::table('brands')->whereId($this->brand)->value('live');
    }

    public function test_expanded_boundaries_self_cycle_and_inaccessible_shared_content()
    {
        Storage::fake();
        $settings = $this->getJson($this->url.'/settings/draft')->json();
        $settings['document']['locales'] = ['en'];
        $this->putJson($this->url.'/settings/draft', $settings, ['If-Match' => '"v1"'])->assertOk();
        $this->assertSame('published', $this->release($this->url.'/settings/'.$settings['id'])['status']);
        $tabs = $this->example('modules/M17_tabs');
        $module = $this->make('modules', $tabs);
        $this->assertSame('published', $this->release($module)['status']);
        $id = basename($module);
        $page = $this->example('page_shared_bindings');
        $page->nodes = [];
        for ($i = 0; $i < 33; $i++) {
            $page->nodes[] = $this->bind('item_'.$i, $id);
        }
        $extra = $this->example('modules/M10_rich_text');
        $page->nodes[] = $extra;
        $hundred = $this->make('pages', $page);
        $this->assertSame('published', $this->release($hundred)['status']);
        $extra = clone $extra;
        $extra->id = 'last';
        $page->nodes[] = $extra;
        $tooLong = $this->make('pages', $page);
        $this->assertStringContainsString('Expanded module limit', $this->release($tooLong)['reason']);
        $group = fn ($n) => (object) ['id' => (string) Str::uuid(), 'kind' => 'group', 'children' => [$n]];
        $page->nodes = [$group($this->bind('inside', $id))];
        $three = $this->make('pages', $page);
        $this->assertSame('published', $this->release($three)['status']);
        $before = $this->live();
        $page->nodes = [$group($page->nodes[0])];
        $tooDeep = $this->make('pages', $page);
        $this->assertStringContainsString('Expanded depth', $this->release($tooDeep)['reason']);
        $tabs->children[0] = $this->bind($tabs->children[0]->id, $id);
        $this->putJson($module.'/draft', ['document' => $tabs], ['If-Match' => '"v1"'])->assertOk();
        $this->assertStringContainsString('cycle', $this->release($module)['reason']);
        $other = User::factory()->create();
        $foreign = $this->brandFor($other);
        $this->actingAs($other);
        $external = $this->postJson('/api/v1/studio/brands/'.$foreign.'/modules', ['name' => 'Other', 'document' => $extra])->assertOk()->json('id');
        $page->nodes = [$this->bind('other_brand', $external)];
        $this->actingAs($this->owner)->postJson($this->url.'/pages', ['name' => 'Out of scope', 'document' => $page])->assertUnprocessable();
        $this->assertSame($before, $this->live());
    }

    public function test_missing_retained_artifact_blocks_both_rollback_paths()
    {
        Storage::fake();
        $this->withoutVite();
        $doc = $this->example('page_shared_bindings');
        $doc->nodes = [$this->example('modules/M09_faq')];
        $path = $this->make('pages', $doc);
        $before = $this->release($path)['release'];
        $artifact = Resolver::manifest($this->brand, $before)[basename($path)]->artifact;
        $doc->nodes[0]->content->items[0]->question->en = 'Still live';
        $this->putJson($path.'/draft', ['document' => $doc], ['If-Match' => '"v1"'])->assertOk();
        $current = $this->release($path)['release'];
        Storage::delete($artifact);
        $this->assertSame('failed', $this->release($path, ['release_id' => $before], 'rollbacks')['status']);
        $job = $this->postJson($this->url.'/releases/rollbacks', ['release_id' => $before, 'base_release_id' => $current], ['Idempotency-Key' => (string) Str::uuid()])->assertAccepted()->json('job_id');
        $this->getJson($this->url.'/jobs/'.$job)->assertJsonPath('status', 'failed');
        $this->assertSame($current, $this->live());
        $this->get('/p/'.basename($path))->assertOk()->assertSee('Still live');
    }
}
