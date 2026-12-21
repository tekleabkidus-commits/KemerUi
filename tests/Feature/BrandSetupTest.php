<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Storage;

class BrandSetupTest extends BrandCase
{
    public function test_empty_and_foreign_setup_does_not_leak_or_publish_resources()
    {
        $this->getJson($this->url.'/overview')->assertOk()
            ->assertJsonPath('release', null)->assertJsonPath('hosts', [])
            ->assertJsonPath('default_footer', null)->assertJsonPath('destinations', 0)
            ->assertJsonPath('items', [])->assertJsonPath('pages', 0);
        $other = $this->brandFor(User::factory()->create());
        $this->actingAs($this->owner)->getJson('/api/v1/studio/brands/'.$other.'/overview')->assertNotFound();
        $this->getJson($this->url.'/overview?limit=0')->assertUnprocessable();
        $this->getJson($this->url.'/overview?after=invalid')->assertUnprocessable();
        $this->assertDatabaseCount('operations', 0);
    }

    public function test_review_surfaces_unresolved_links_providers_translations_and_fallback_by_path()
    {
        Storage::fake();
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $page = $load('page_shared_bindings');
        $page->nodes = [$load('modules/M15_support_panel')];
        $page->nodes[0]->actions = [];
        $link = basename($this->make('pages', $page));
        $page->nodes = [$load('modules/M28_sticky_actions')];
        $page->nodes[0]->content->scope = 'host';
        $host = basename($this->make('pages', $page));
        $page->nodes = [$load('modules/M01_hero')];
        $page->nodes[0]->variant = 'text_only';
        unset($page->nodes[0]->content->image);
        $page->locales = ['en', 'am'];
        $strict = basename($this->make('pages', $page));
        $page->settings->locale_fallback->enabled = true;
        $fallback = basename($this->make('pages', $page));
        $this->putJson($this->url.'/origins', ['origins' => ['https://host.example']])->assertNoContent();
        $this->assertDatabaseCount('operations', 0);
        $first = $this->getJson($this->url.'/overview?limit=2')->assertOk()->assertJsonPath('hosts.0', 'https://host.example')->assertJsonCount(2, 'items')->json();
        $second = $this->getJson($this->url.'/overview?limit=2&after='.$first['next'])->assertOk()->assertJsonPath('next', null)->assertJsonCount(2, 'items')->json();
        $rows = array_column([...$first['items'], ...$second['items']], null, 'id');
        $this->assertCount(4, $rows);
        $this->assertStringContainsString('Resolve destination', implode(' ', $rows[$link]['issues']));
        $this->assertContains('External integration is not configured.', $rows[$host]['issues']);
        $this->assertContains('nodes.0.content.headline · missing am', $rows[$strict]['issues']);
        $this->assertContains('nodes.0.content.headline · am uses en', $rows[$fallback]['warnings']);
        $this->assertSame([], $rows[$fallback]['issues']);
        $this->assertDatabaseCount('operations',0);
        $this->assertDatabaseCount('releases',0);
    }
}
