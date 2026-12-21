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
        $this->getJson("$url/consumers")->assertOk()->assertJsonCount(2, 'uses.privacy_policy')->assertJsonPath('uses.support.0.state', 'live');
    }
}
