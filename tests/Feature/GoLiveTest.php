<?php

namespace Tests\Feature;

use App\Activate;
use App\Models\User;
use App\Resolver;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class GoLiveTest extends BrandCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake();
        $this->withoutVite();
        // Nothing here may depend on a running worker.
        Queue::fake();
    }

    private function example(string $name): object
    {
        return json_decode(file_get_contents(base_path("contracts/examples/$name.json")));
    }

    private function page(string $module = 'M09_faq'): object
    {
        $page = $this->example('page_shared_bindings');
        $page->nodes = [$this->example('modules/'.$module)];

        return $page;
    }

    private function publish(string $path, array $input = [], ?string $key = null)
    {
        $version = $this->getJson($path.'/draft')->assertOk()->json('version');

        return $this->postJson($path.'/publish', $input + ['version' => $version], ['Idempotency-Key' => $key ?? (string) Str::uuid()]);
    }

    private function save(string $path, object $document): void
    {
        $etag = $this->getJson($path.'/draft')->json('etag');
        $this->putJson($path.'/draft', ['document' => $document], ['If-Match' => $etag])->assertOk();
    }

    public function test_one_request_puts_a_page_live_without_a_worker_and_a_repeat_does_not_publish_twice(): void
    {
        $path = $this->make('pages', $this->page());
        $id = basename($path);
        $this->get('/p/'.$id)->assertNotFound();
        $this->getJson($path.'/publish')->assertOk()->assertJsonPath('problem', null)->assertJsonPath('live_version', null)
            ->assertJsonPath('first.0.kind', 'settings');
        $first = $this->publish($path, key: 'click')->assertOk()->assertJsonPath('status', 'published')->json();
        Queue::assertNothingPushed();
        $this->get('/p/'.$id)->assertOk()->assertSee('Example');
        $releases = DB::table('releases')->count();
        $this->publish($path, key: 'click')->assertOk()->assertJsonPath('job', $first['job']);
        $this->assertDatabaseCount('releases', $releases);
        $this->getJson($this->url.'/pages?page=1')->assertJsonPath('items.0.published_version', '1')->assertJsonPath('items.0.schedule', null);
    }

    public function test_a_new_page_with_the_built_in_picture_and_open_links_can_go_live(): void
    {
        $page = $this->page('M01_hero');
        $page->footer = (object) ['mode' => 'brand_default'];
        $hero = $page->nodes[0];
        $hero->content->sample_artwork = 'stadium';
        unset($hero->content->image);
        $hero->content->buttons = [(object) ['id' => (string) Str::uuid(), 'label' => (object) ['en' => 'Join now'], 'action' => Resolver::UNLINKED, 'treatment' => 'primary']];
        $hero->actions = [];
        $path = $this->make('pages', $page);
        $this->postJson($path.'/previews')->assertOk();
        $this->publish($path)->assertStatus(409)->assertJsonPath('needs', 'links')->assertJsonPath('message', 'One button has no link yet.');
        $this->assertDatabaseCount('releases', 0);
        $this->publish($path, ['unlinked' => true])->assertOk()->assertJsonPath('status', 'published');
        // The stand-in used for the check never reaches the published page.
        $this->get('/p/'.basename($path))->assertOk()->assertSee('Join now')->assertDontSee('00000000-0000-4000-8000-000000000000');

        // Without the built-in picture a banner still needs its own.
        unset($hero->content->sample_artwork);
        $this->save($path, $page);
        $this->publish($path, ['unlinked' => true])->assertStatus(422);
    }

    public function test_a_games_showcase_with_bundled_pictures_can_go_live(): void
    {
        $page = $this->page('M06_game_showcase');
        $page->footer = (object) ['mode' => 'brand_default'];
        $games = $page->nodes[0];
        $games->actions = [];
        $item = $games->content->items[0];
        unset($item->image);
        $item->title = (object) ['en' => 'Fruity Wilds'];
        $item->action = Resolver::UNLINKED;
        $item->game_picture = 'game_fruity_wilds';
        $path = $this->make('pages', $page);
        $this->publish($path, ['unlinked' => true])->assertOk()->assertJsonPath('status', 'published');
        $this->get('/p/'.basename($path))->assertOk()->assertSee('game_fruity_wilds')->assertDontSee('00000000-0000-4000-8000-000000000000');

        // Only a picture from the list counts, and a game without any still needs one.
        $item->game_picture = 'game_not_in_the_list';
        $this->save($path, $page);
        $this->publish($path, ['unlinked' => true])->assertStatus(422);
        unset($item->game_picture);
        $this->save($path, $page);
        $this->publish($path, ['unlinked' => true])->assertStatus(422);
    }

    public function test_parts_visitors_have_never_seen_are_shown_in_view_and_published_with_the_page(): void
    {
        $registry = $this->getJson($this->url.'/destinations')->json();
        $this->putJson($this->url.'/destinations', ['document' => ['actions' => $this->example('brand_destinations_draft')->actions]], ['If-Match' => $registry['etag']])->assertOk();
        $data = basename($this->make('datasets', $this->example('datasets/leaderboard_draft')->content));
        $board = $this->example('modules/M21_leaderboard');
        $board->content->dataset_id = $data;
        $module = basename($this->make('modules', $board));
        $links = $this->example('modules/M03_icon_navigation');
        $links->actions = [];
        $links->content->items[0]->action = 'support';
        $page = $this->page();
        $page->nodes = [$links, (object) ['id' => 'shared', 'kind' => 'shared_module', 'shared_module_id' => $module, 'mode' => 'follow']];
        $path = $this->make('pages', $page);
        $view = $this->postJson($path.'/previews')->assertOk()->json('url');
        $this->get($view)->assertOk()->assertSee('Synthetic participant')
            ->assertHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'self'");
        $this->assertDatabaseCount('releases', 0);
        $kinds = array_column($this->publish($path)->assertOk()->json('published'), 'kind');
        $this->assertEqualsCanonicalizing(['settings', 'destinations', 'datasets', 'modules'], $kinds);
        $this->assertLessThan(array_search('modules', $kinds), array_search('datasets', $kinds));
        $this->get('/p/'.basename($path))->assertOk()->assertSee('Synthetic participant')->assertSee('https:\/\/demo.example\/support', false);
    }

    public function test_newer_shared_changes_wait_until_they_are_chosen(): void
    {
        $faq = $this->example('modules/M09_faq');
        $module = $this->make('modules', $faq);
        $page = $this->page();
        $page->nodes = [(object) ['id' => 'shared', 'kind' => 'shared_module', 'shared_module_id' => basename($module), 'mode' => 'follow']];
        $path = $this->make('pages', $page);
        $this->publish($path)->assertOk()->assertJsonPath('newer', []);
        $faq->content->items[0]->question->en = 'Newer shared question';
        $this->save($module, $faq);
        $this->publish($path)->assertOk()->assertJsonPath('newer.0.id', basename($module));
        $this->get('/p/'.basename($path))->assertDontSee('Newer shared question');
        $this->publish($path, ['include' => [basename($module)]])->assertOk()->assertJsonPath('newer', []);
        $this->get('/p/'.basename($path))->assertSee('Newer shared question');
    }

    public function test_a_problem_is_explained_before_anything_changes(): void
    {
        $module = $this->make('modules', $this->example('modules/M09_faq'));
        $hero = $this->example('modules/M01_hero');
        $hero->content->headline->en = ' ';
        $hero->variant = 'text_only';
        unset($hero->content->image);
        $page = $this->page();
        $page->nodes = [(object) ['id' => 'shared', 'kind' => 'shared_module', 'shared_module_id' => basename($module), 'mode' => 'follow'], $hero];
        $path = $this->make('pages', $page);
        $this->publish($path)->assertUnprocessable()->assertJsonPath('message', 'Enter a headline and label each button.');
        $this->assertDatabaseCount('releases', 0);
        $this->assertDatabaseCount('operations', 0);
        $this->postJson($path.'/publish', ['version' => 9], ['Idempotency-Key' => 'old'])->assertConflict();
    }

    public function test_offline_page_returns_only_when_confirmed_and_reasons_are_requested(): void
    {
        $page = $this->page('M20_legal');
        $path = $this->make('pages', $page);
        $id = basename($path);
        $this->publish($path)->assertOk();
        $etag = $this->getJson($path.'/draft')->json('etag');
        $this->postJson($path.'/offline', [], ['If-Match' => $etag])->assertOk()->assertJsonPath('disabled', true);
        $this->get('/p/'.$id)->assertStatus(410);
        $this->postJson($path.'/offline', [], ['If-Match' => $etag])->assertConflict();
        // Back online shows the same version, whatever happened to the draft.
        $this->save($path, $page);
        $etag = $this->getJson($path.'/draft')->json('etag');
        $this->postJson($path.'/online', [], ['If-Match' => '"v1"'])->assertStatus(412);
        $this->postJson($path.'/online', [], ['If-Match' => $etag])->assertOk()->assertJsonPath('disabled', false);
        $this->get('/p/'.$id)->assertOk();
        $this->assertSame(1, $this->getJson($path.'/publish')->json('live_version'));
        $this->postJson($path.'/offline', [], ['If-Match' => $etag])->assertOk();
        $this->publish($path)->assertConflict()->assertJsonPath('needs', 'restore');
        $this->publish($path, ['restore' => true])->assertOk();
        $this->get('/p/'.$id)->assertOk();
        $page->nodes[0]->responsive->mobile = (object) ['visible' => false];
        $this->save($path, $page);
        $this->publish($path)->assertConflict()->assertJsonPath('needs', 'reason');
        $this->publish($path, ['reason' => 'Shown in the host footer'])->assertOk();
    }

    public function test_a_page_put_back_to_an_older_version_must_be_viewed_before_it_is_replaced(): void
    {
        $page = $this->page();
        $path = $this->make('pages', $page);
        $old = $this->publish($path)->json('release');
        $page->nodes[0]->content->items[0]->question->en = 'Second edition';
        $this->save($path, $page);
        $this->publish($path)->assertOk();
        $this->postJson($path.'/back', ['release_id' => $old])->assertOk()->assertJsonPath('status', 'published');
        $this->get('/p/'.basename($path))->assertDontSee('Second edition');
        $this->publish($path)->assertConflict()->assertJsonPath('needs', 'review');
        $view = $this->postJson($path.'/previews', ['rejoin' => true])->assertOk()->json();
        $this->publish($path, ['preview_grant' => $view['grant_id']])->assertConflict();
        $this->get($view['url'])->assertOk()->assertSee('Second edition');
        $this->publish($path, ['preview_grant' => $view['grant_id']])->assertOk();
        $this->get('/p/'.basename($path))->assertSee('Second edition');

        // The next version also has a section that nobody published before.
        $this->postJson($path.'/back', ['release_id' => $old])->assertOk();
        $section = $this->example('modules/M09_faq');
        $section->content->items[0]->question->en = 'New shared question';
        $module = basename($this->make('modules', $section));
        $page->nodes[] = (object) ['id' => 'shared', 'kind' => 'shared_module', 'shared_module_id' => $module, 'mode' => 'follow'];
        $this->save($path, $page);
        $view = $this->postJson($path.'/previews', ['rejoin' => true])->assertOk()->json();
        $this->get($view['url'])->assertOk()->assertSee('New shared question');
        $this->publish($path, ['preview_grant' => $view['grant_id']])->assertOk()->assertJsonPath('published.0.id', $module);
        $this->get('/p/'.basename($path))->assertSee('New shared question');
        $live = DB::table('brands')->whereId($this->brand)->value('live');
        $this->postJson($this->url.'/releases/back', ['release_id' => $old, 'base_release_id' => $old])->assertConflict();
        $this->postJson($this->url.'/releases/back', ['release_id' => $old, 'base_release_id' => $live])->assertOk();
        $this->get('/p/'.basename($path))->assertDontSee('Second edition');
    }

    public function test_a_schedule_survives_other_changes_but_not_a_newer_version_of_the_same_page(): void
    {
        $page = $this->page();
        $path = $this->make('pages', $page);
        $this->publish($path)->assertOk();
        $page->nodes[0]->content->items[0]->question->en = 'Planned question';
        $this->save($path, $page);
        $at = now()->addHour()->toAtomString();
        $job = $this->publish($path, ['scheduled_at' => $at, 'timezone' => 'Africa/Addis_Ababa'])->assertOk()->assertJsonPath('status', 'scheduled')->json('job');
        $this->getJson($this->url.'/pages?page=1')->assertJsonPath('items.0.published_version', '1');
        $this->assertStringContainsString($job, $this->getJson($this->url.'/pages?page=1')->json('items.0.schedule'));
        $this->publish($this->make('pages', $this->page()))->assertOk();
        $settings = $this->getJson($this->url.'/settings/draft')->json();
        $document = json_decode(json_encode(Resolver::entry(\App\Documents::find($this->brand, 'settings'))->document));
        $document->theme->colors->primary = '#102030';
        $this->save($this->url.'/settings/'.$settings['id'], $document);
        $this->publish($this->url.'/settings/'.$settings['id'])->assertOk();
        $this->travel(61)->minutes();
        (new Activate($job))->handle();
        $this->getJson($this->url.'/jobs/'.$job)->assertJsonPath('status', 'published');
        $this->get('/p/'.basename($path))->assertSee('Planned question')->assertSee('#102030');
    }

    public function test_removing_takes_an_unused_item_down_and_names_what_still_uses_it(): void
    {
        $module = $this->make('modules', $this->example('modules/M09_faq'));
        $page = $this->page();
        $page->nodes = [(object) ['id' => 'shared', 'kind' => 'shared_module', 'shared_module_id' => basename($module), 'mode' => 'follow']];
        $path = $this->make('pages', $page);
        $this->publish($path)->assertOk();
        $remove = fn ($url) => $this->postJson($url.'/remove', [], ['If-Match' => $this->getJson($url.'/draft')->json('etag')]);
        $this->assertStringContainsString('Still used in Test', $remove($module)->assertConflict()->json('message'));
        $remove($path)->assertOk()->assertJsonPath('archived', true);
        $this->get('/p/'.basename($path))->assertNotFound();
        $remove($module)->assertOk();
        $this->getJson($this->url.'/archive')->assertJsonPath('total', 2);
    }

    public function test_only_people_who_may_publish_can_change_what_visitors_see(): void
    {
        $path = $this->make('pages', $this->page());
        $this->publish($path)->assertOk();
        $etag = $this->getJson($path.'/draft')->json('etag');
        $editor = User::factory()->create();
        $this->assign($editor, 'Editor');
        $this->actingAs($editor);
        $this->publish($path)->assertForbidden();
        $this->postJson($path.'/offline', [], ['If-Match' => $etag])->assertForbidden();
        $this->postJson($path.'/remove', [], ['If-Match' => $etag])->assertForbidden();
        $this->get('/p/'.basename($path))->assertOk();
    }
}
