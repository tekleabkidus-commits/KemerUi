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

    public function test_hundred_followers_use_four_scoped_reads_and_reject_a_stale_selection()
    {
        $page = $this->example('page_shared_bindings');
        $page->nodes = [];
        $rows = [];
        foreach (range(1, 100) as $i) {
            $id = (string) Str::uuid();
            $rows[] = ['brand' => $this->brand, 'kind' => 'modules', 'id' => $id, 'name' => "Module $i",
                'document' => json_encode($this->example('modules/M09_faq'))];
            $page->nodes[] = $this->bind("item_$i", $id);
        }
        DB::table('documents')->insert($rows);
        DB::enableQueryLog();
        $start = microtime(true);
        $url = $this->url.'/modules?page=1&picker=1&';
        foreach (array_chunk(array_column($rows, 'id'), 25) as $ids) {
            $this->getJson($url.http_build_query(compact('ids')))->assertOk()->assertJsonCount(25, 'items');
        }
        $queries = fn () => collect(DB::getQueryLog())->filter(fn ($q) => str_contains($q['query'], 'from "documents"'))->count();
        $this->assertSame(4, $queries());
        fwrite(STDERR, sprintf("100 selected modules, 4 reads, %.3fs in process\n", microtime(true) - $start));
        $path = $this->make('pages', $page);
        $this->assertSame(6, $queries()); // one validation and one draft readback
        // Interleave archive after scoping the request, immediately before the
        // selected-ID SELECT. The returned count and rows must agree.
        $waiting = true;
        DB::connection()->beforeExecuting(function ($sql) use ($id, &$waiting) {
            if ($waiting && str_starts_with($sql, 'select') && str_contains($sql, 'from "documents"')) {
                $waiting = false;
                DB::table('documents')->whereId($id)->update(['archived' => true]);
            }
        });
        $this->getJson($url.http_build_query(compact('ids')))->assertJsonPath('total', 24)->assertJsonCount(24, 'items');
        $this->putJson($path.'/draft', ['document' => $page], ['If-Match' => '"v1"'])->assertUnprocessable();
        $this->getJson($path.'/draft')->assertJsonPath('version', 1)->assertJsonPath('document.nodes.99.shared_module_id', $id);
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

    public function test_pinned_and_followed_references_cannot_bypass_footer_policy()
    {
        Storage::fake();
        $popup = $this->example('modules/M27_popup');
        $popup->content->title->am = 'ርዕስ';
        $popup->content->body->am = $popup->content->body->en;
        $module = $this->make('modules', $popup);
        $release = $this->release($module);
        $this->assertSame('published', $release['status']);
        $footer = $this->example('standard_footer_publish_input');
        $ref = $this->bind('embedded', basename($module));
        $footer->nodes = [$ref];
        foreach (['follow', 'pinned'] as $mode) {
            $ref->mode = $mode;
            if ($mode === 'pinned') {
                $ref->revision_id = $release['release'];
            }
            $path = $this->make('footers', $footer);
            $this->assertSame('Invalid footer component.', $this->release($path)['reason']);
            $this->assertSame($release['release'], $this->live());
        }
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

    public function test_followed_and_historical_ranking_projections_do_not_shadow_each_other()
    {
        Storage::fake();
        $dataset = $this->example('datasets/leaderboard_draft')->content;
        $data = $this->make('datasets', $dataset);
        $this->release($data);
        $node = $this->example('modules/M21_leaderboard');
        $node->content->title->am = 'ደረጃ';
        $node->content->score_label->am = 'ነጥቦች';
        $node->content->dataset_id = basename($data);
        $module = $this->make('modules', $node);
        $old = $this->release($module)['release'];
        $dataset->records[0]->score = '123.00';
        $this->putJson($data.'/draft', ['document' => $dataset], ['If-Match' => '"v1"'])->assertOk();
        $this->release($data);
        $page = $this->example('page_shared_bindings');
        $pin = $this->bind('historical', basename($module));
        $pin->mode = 'pinned';
        $pin->revision_id = Resolver::manifest($this->brand, $old)[basename($module)]->revision;
        $page->nodes = [$this->bind('current', basename($module)), $pin];
        foreach ([['123.00', '100.00'], ['100.00', '123.00']] as $scores) {
            $path = $this->make('pages', $page);
            $this->assertSame('published', $this->release($path)['status']);
            [, $snapshot] = \App\Delivery::live(basename($path));
            foreach ($snapshot->document->nodes as $i => $item) {
                $this->assertSame($scores[$i], $snapshot->datasets->{$item->content->dataset_id}->records[0]->score);
            }
            $bindings = fn ($s) => array_map(fn ($node) => $node->content->dataset_id, $s->document->nodes);
            $keys = $bindings($snapshot);
            $this->assertCount(2, array_unique($keys));
            $this->assertSame('published', $this->release($path)['status']);
            $this->assertSame($keys, $bindings(\App\Delivery::live(basename($path))[1]));
            $page->nodes = array_reverse($page->nodes);
        }
    }
}
