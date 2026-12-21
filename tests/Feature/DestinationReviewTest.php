<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

class DestinationReviewTest extends BrandCase
{
    public function test_checks_only_local_state_and_lists_draft_and_live_uses_without_shadowed_actions()
    {
        Storage::fake();
        Http::preventStrayRequests();
        $url = $this->url.'/destinations';
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $action = $load('brand_destinations_draft')->actions[1];
        $this->postJson("$url/check", (array) $action)->assertOk()->assertJsonPath('state', 'format only');
        $this->postJson("$url/check", ['payload' => ['url' => 'https://0:password@example.org']] + (array) $action)->assertUnprocessable();
        $this->postJson("$url/check", ['target' => 'host'] + (array) $action)->assertOk()->assertJsonPath('state', 'unavailable');
        $this->assertDatabaseCount('operations', 0);
        $this->assertDatabaseCount('releases', 0);
        $id = $this->putJson($url, ['document' => ['actions' => [$action]]], ['If-Match' => '"v1"'])->assertOk()->json('id');
        $this->assertSame('published', $this->release("$url/$id")['status']);
        $page = $load('page_shared_bindings');
        $page->footer = (object) ['mode' => 'none'];
        $node = $load('modules/M03_icon_navigation');
        $node->actions[0]->id = $node->content->items[0]->action = 'support';
        $this->make('modules', $node);
        $node->actions = [];
        $page->nodes = [$node];
        $path = $this->make('pages', $page);
        $target = ['type' => 'open_page', 'payload' => ['page_public_id' => basename($path)]] + (array) $action;
        $this->postJson("$url/check", $target)->assertOk()->assertJsonPath('state', 'unavailable');
        $this->assertSame('published', $this->release($path)['status']);
        $this->postJson("$url/check", $target)->assertOk()->assertJsonPath('state', 'ready');
        $this->getJson("$url/consumers")->assertOk()->assertJsonCount(2, 'uses.support')
            ->assertJsonPath('uses.support.0.state', 'draft')->assertJsonPath('uses.support.1.state', 'live');
        $this->assertDatabaseCount('operations', 2);
        $other = $this->brandFor(User::factory()->create());
        $this->getJson("$url/consumers")->assertNotFound();
        $this->postJson("$url/check", $target)->assertNotFound();
        $this->postJson("/api/v1/studio/brands/$other/destinations/check", $target)->assertUnprocessable();
        $user = User::factory()->create();
        $this->assign($user, 'Editor');
        $this->actingAs($user)->postJson("$url/check", $target)->assertForbidden();
        $this->assertDatabaseHas('audit', ['actor' => $user->id, 'brand' => $this->brand, 'result' => 'denied']);
        Http::assertNothingSent();
    }

    public function test_only_the_selected_ready_download_variant_is_available()
    {
        Storage::fake();
        $image = UploadedFile::fake()->image('asset.png', 900, 480);
        $id = $this->postJson($this->url.'/media/uploads', ['file' => $image])->assertOk()->json('id');
        $file = $this->getJson($this->url.'/media')->assertOk()->json('0.variants.0.file');
        $check = $this->url.'/destinations/check';
        $action = ['type' => 'download', 'label' => ['en' => 'Download'], 'id' => 'download', 'payload' => ['asset_id' => $id, 'variant_id' => $id.'_'.$file]];
        $this->postJson($check, $action)->assertOk()->assertJsonPath('state', 'ready');
        $this->putJson($this->url.'/destinations', ['document' => ['actions' => [$action]]], ['If-Match' => '"v1"'])->assertOk();
        $replacement = $this->postJson($this->url.'/media/uploads', ['file' => UploadedFile::fake()->image('new.png', 900, 480)])->assertOk()->json('id');
        $usage = $this->url."/media/$id/usage";
        $token = $this->getJson($usage)->assertOk()->json('token');
        $this->postJson($usage, compact('token', 'replacement'))->assertNoContent();
        $this->getJson($this->url.'/destinations')->assertJsonPath('document.actions.0.payload.variant_id', $replacement.'_'.$file);
        Storage::delete("variants/$id/$file");
        $this->postJson($check, $action)->assertOk()->assertJsonPath('state', 'unavailable');
        $action['payload']['variant_id'] = 'different';
        $this->postJson($check, $action)->assertUnprocessable();
    }

    public function test_consumer_context_checks_and_release_validation_keep_the_last_usable_dialog()
    {
        Storage::fake();
        $url = $this->url.'/destinations';
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $action = ['type' => 'open_dialog', 'id' => 'support', 'target' => 'embed', 'label' => ['en' => 'Help'], 'payload' => ['node_id' => 'node_m27']];
        $this->postJson("$url/check", $action)->assertOk()->assertJsonPath('state', 'context required');
        $save = fn ($a, $version) => $this->putJson($url, ['document' => ['actions' => [$a]]], ['If-Match' => '"v'.$version.'"'])->assertOk()->json('id');
        $id = $save($action, 1);
        $this->assertSame('published', $this->release("$url/$id")['status']);
        $page = $load('page_shared_bindings');
        $node = $load('modules/M03_icon_navigation');
        $node->actions = [];
        $node->content->items[0]->action = 'support';
        $page->nodes = [$node, $load('modules/M27_popup')];
        $path = $this->make('pages', $page);
        $this->assertSame('published', $this->release($path)['status']);
        $this->postJson("$url/check", $action)->assertOk()->assertJsonPath('state', 'target found');
        $action['payload']['node_id'] = 'node_m03';
        $this->postJson("$url/check", ['type' => 'scroll_to'] + $action)->assertOk()->assertJsonPath('state', 'target found');
        $this->postJson("$url/check", $action)->assertOk()->assertJsonPath('state', 'review required');
        $action['payload']['node_id'] = 'missing';
        $this->postJson("$url/check", $action)->assertOk()->assertJsonPath('state', 'review required');
        $save($action, 2);
        $this->assertSame('failed', $this->release("$url/$id")['status']);
        [, $snapshot] = \App\Delivery::live(basename($path));
        $this->assertSame('node_m27', $snapshot->actions[0]->payload->node_id);
    }

    public function test_registry_alias_keeps_both_keys_in_publication_and_usage()
    {
        Storage::fake();
        $url = $this->url.'/destinations';
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $actions = $load('brand_destinations_draft')->actions;
        $actions[0]->type = 'brand_destination';
        $actions[0]->payload = (object) ['destination_key' => 'support'];
        $id = $this->putJson($url, ['document' => compact('actions')], ['If-Match' => '"v1"'])->assertOk()->json('id');
        $this->assertSame('published', $this->release("$url/$id")['status']);
        $page = $load('page_shared_bindings');
        $node = $load('modules/M03_icon_navigation');
        $node->actions = [];
        $node->content->items[0]->action = 'privacy_policy';
        $page->nodes = [$node];
        $path = $this->make('pages', $page);
        $this->assertSame('published', $this->release($path)['status']);
        [, $snapshot] = \App\Delivery::live(basename($path));
        $this->assertSame(['privacy_policy', 'support'], array_column($snapshot->actions, 'id'));
        $this->getJson("$url/consumers")->assertOk()->assertJsonCount(2, 'uses.privacy_policy')->assertJsonPath('uses.support.0.indirect', true)->assertJsonPath('uses.support.1.state', 'live');
    }

    public function test_followed_content_and_selected_and_default_footers_have_indirect_consumers()
    {
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $node = $load('modules/M03_icon_navigation');
        $node->actions = [];
        $node->content->items[0]->action = 'hours';
        $id = basename($this->make('modules', $node));
        $page = $load('page_shared_bindings');
        $follow = $page->nodes[0];
        $follow->shared_module_id = $id;
        $footer = $load('standard_footer_publish_input');
        $footer->nodes = [$follow];
        $fid = basename($this->make('footers', $footer));
        $settings = $this->getJson($this->url.'/settings/draft')->json();
        $settings['document']['default_footer_id'] = $fid;
        $this->putJson($this->url.'/settings/draft', $settings, ['If-Match' => '"v1"'])->assertOk();
        $page->nodes = [$load('modules/M27_popup')];
        $page->footer = (object) ['mode' => 'selected', 'footer_id' => $fid];
        $selected = basename($this->make('pages', $page));
        $page->footer = (object) ['mode' => 'brand_default'];
        $default = basename($this->make('pages', $page));
        $page->footer = (object) ['mode' => 'none'];
        $this->make('pages', $page);
        $uses = $this->getJson($this->url.'/destinations/consumers')->assertOk()->json('uses.hours');
        $this->assertCount(4, $uses);
        $this->assertEqualsCanonicalizing([$fid, $default, $selected], array_column(array_filter($uses, fn ($row) => $row['indirect']), 'id'));
        $this->assertSame('shared_occurrence_1', $this->getJson($this->url.'/footers/'.$fid.'/draft')->json('document.nodes.0.id'));
    }

    public function test_dry_run_checks_active_time_and_each_target_language_and_breakpoint()
    {
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $node = $load('modules/M03_icon_navigation');
        $node->actions = [];
        $node->content->items[0]->action = 'guide';
        $page = $load('page_shared_bindings');
        $page->locales = ['en', 'am'];
        $popup = $load('modules/M27_popup');
        $popup->visibility->starts_at = now()->addHour()->toAtomString();
        $popup->visibility->ends_at = now()->addHours(2)->toAtomString();
        $popup->visibility->devices = ['mobile', 'tablet'];
        $popup->visibility->locales = ['am'];
        $popup->responsive->tablet = (object) ['visible' => false];
        $page->nodes = [$node, $popup];
        $this->make('pages', $page);
        $action = ['type' => 'open_dialog', 'id' => 'guide', 'target' => 'embed', 'label' => ['en' => 'Guide'], 'payload' => ['node_id' => 'node_m27']];
        $check = fn () => $this->postJson($this->url.'/destinations/check', $action)->assertOk()->assertJsonPath('state', 'review required')->json('detail');
        $this->assertStringContainsString('am/mobile', $check());
        $this->travel(90)->minutes();
        $detail = $check();
        $this->assertStringNotContainsString('am/mobile', $detail);
        foreach (['en/mobile', 'am/tablet', 'am/desktop'] as $hidden) {
            $this->assertStringContainsString($hidden, $detail);
        }
        $this->travel(31)->minutes();
        $this->assertStringContainsString('am/mobile', $check());
    }

    public function test_retained_destinations_are_separate_from_current_action_checks()
    {
        Storage::fake();
        $url = $this->url.'/destinations';
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $actions = $load('brand_destinations_draft')->actions;
        $registry = $this->putJson($url, ['document' => compact('actions')], ['If-Match' => '"v1"'])->assertOk()->json('id');
        $this->assertSame('published', $this->release("$url/$registry")['status']);
        $node = $load('modules/M03_icon_navigation');
        $node->actions = [];
        $node->content->items[0]->label->am = 'ድጋፍ';
        $node->content->items[0]->action = 'support';
        $module = $this->make('modules', $node);
        $this->assertSame('published', $this->release($module)['status']);
        [$live, $snapshot] = \App\Delivery::live(basename($module));
        $page = $load('page_shared_bindings');
        $pin = $page->nodes[1];
        $pin->shared_module_id = basename($module);
        $pin->revision_id = $live->live;
        $page->nodes = [$pin];
        $path = $this->make('pages', $page);
        $this->assertSame('published', $this->release($path)['status']);
        $this->getJson("$url/consumers")->assertOk()->assertJsonCount(2, 'uses.support')
            ->assertJsonCount(2, 'retained.support')->assertJsonPath('retained.support.0.state', 'draft')
            ->assertJsonPath('retained.support.1.state', 'live')->assertJsonPath('retained.support.1.id', basename($path))
            ->assertJsonPath('retained.support.1.revision', $snapshot->revision)->assertDontSee('demo.example');
        $actions[1]->payload->url = 'https://demo.example/new';
        $this->putJson($url, ['document' => compact('actions')], ['If-Match' => '"v2"'])->assertOk();
        $this->assertSame('published', $this->release("$url/$registry")['status']);
        [, $frozen] = \App\Delivery::live(basename($path));
        $this->assertSame('https://demo.example/support', $frozen->document->nodes[0]->actions[0]->payload->url);
        $this->getJson("$url/consumers")->assertOk()->assertJsonCount(2, 'retained.support')
            ->assertJsonPath('retained.support.1.revision', $snapshot->revision);
    }

    public function test_a_legacy_page_follows_a_tab_module_with_two_pins_to_the_same_release()
    {
        Storage::fake();
        $url = $this->url.'/destinations';
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $actions = $load('brand_destinations_draft')->actions;
        $registry = $this->putJson($url, ['document' => compact('actions')], ['If-Match' => '"v1"'])->assertOk()->json('id');
        $this->release("$url/$registry");
        $tabs = $load('modules/M17_tabs');
        $page = $load('page_shared_bindings');
        $ids = [];
        foreach ([0, 1] as $i) {
            $node = $load('modules/M03_icon_navigation');
            $node->content->items[0]->label->am = 'ድጋፍ';
            $node->content->items[0]->action = 'support';
            $node->actions = [];
            $path = $this->make('modules', $node);
            $ids[] = basename($path);
            $release = $this->release($path)['release'];
        }
        foreach ($tabs->children as $i => $child) {
            $pin = clone $page->nodes[1];
            $pin->id = $child->id;
            $pin->shared_module_id = $ids[$i];
            $pin->revision_id = $release;
            $tabs->children[$i] = $pin;
            $tabs->content->tabs[$i]->label->am = 'ድጋፍ';
        }
        $container = $this->make('modules', $tabs);
        $this->assertSame('published', $this->release($container)['status']);
        $page->nodes = [$page->nodes[0]];
        $page->nodes[0]->shared_module_id = basename($container);
        $path = $this->make('pages', $page);
        $id = basename($path);
        $live = $this->release($path)['release'];
        $manifest = \App\Resolver::manifest($this->brand, $live);
        unset($manifest[$id]->bindings);
        \Illuminate\Support\Facades\DB::table('releases')->whereId($live)->update(['manifest' => json_encode($manifest)]);
        $inventory = $this->getJson("$url/consumers")->assertOk()->assertDontSee('demo.example')->json('retained.support');
        foreach (['draft', 'live'] as $state) {
            $this->assertEqualsCanonicalizing($ids, collect($inventory)->where('id', $id)->where('state', $state)->pluck('module')->all());
        }
        Storage::put($manifest[$id]->artifact, '{}');
        $this->getJson("$url/consumers")->assertStatus(503);
    }
}
