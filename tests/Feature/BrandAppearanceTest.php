<?php

namespace Tests\Feature;

use App\Documents;
use App\Models\User;
use App\ReleaseAudit;
use App\Resolver;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class BrandAppearanceTest extends BrandCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake();
        $this->withoutVite();
    }

    private function asset(?string $brand = null, string $mime = 'image/png', string $state = 'ready'): string
    {
        $id = (string) Str::uuid();
        $bytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4qsAAAAASUVORK5CYII=');
        DB::table('media')->insert(['id' => $id, 'brand' => $brand ?? $this->brand, 'name' => 'Brand appearance fixture',
            'mime' => $mime, 'state' => $state, 'bytes' => strlen($bytes), 'width' => 1, 'height' => 1,
            'variants' => json_encode([['file' => 1, 'type' => $mime, 'width' => 1, 'height' => 1, 'size_bytes' => strlen($bytes)]]),
            'metadata' => json_encode(['alt' => ['en' => 'Brand logo']])]);
        Storage::put('originals/'.$id, $bytes);
        Storage::put('variants/'.$id.'/1', $bytes);

        return $id;
    }

    private function logo(string $asset): object
    {
        return (object) ['asset_id' => $asset, 'kind' => 'image', 'decorative' => false,
            'alt' => (object) ['en' => 'Brand logo'], 'fit' => 'contain',
            'focal_point' => (object) ['x' => 0.5, 'y' => 0.5]];
    }

    private function settingsPath(): string
    {
        return $this->url.'/settings/'.Documents::find($this->brand, 'settings')->id;
    }

    private function saveSettings(object $document): array
    {
        $path = $this->settingsPath().'/draft';
        $etag = $this->getJson($path)->assertOk()->json('etag');

        return $this->putJson($path, ['document' => $document], ['If-Match' => $etag])->assertOk()->json();
    }

    private function page(): object
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $node = json_decode(file_get_contents(base_path('contracts/examples/modules/M10_rich_text.json')));
        $page->nodes = [$node];

        return $page;
    }

    public function test_optional_brand_appearance_is_validated_persisted_and_removable_through_both_api_shapes(): void
    {
        $document = Documents::find($this->brand, 'settings')->document;
        $this->assertFalse(property_exists($document->theme, 'logo'));
        $this->assertFalse(property_exists($document->theme, 'corner_radius_px'));
        $logo = $this->asset();
        $document->theme->logo = $this->logo($logo);
        $document->theme->corner_radius_px = 16;
        $saved = $this->saveSettings($document);
        $this->assertSame($logo, $saved['document']['theme']['logo']['asset_id']);
        $this->assertSame(16, $saved['document']['theme']['corner_radius_px']);
        $api = '/api/v1/brands/'.$this->brand.'/settings/draft';
        $management = $this->getJson($api)->assertOk()->assertJsonPath('settings.theme.logo.asset_id', $logo)->json();
        $document->theme->corner_radius_px = 0;
        $updated = $this->putJson($api, (array) $document, ['If-Match' => $management['etag']])->assertOk()
            ->assertJsonPath('settings.theme.corner_radius_px', 0)->json();
        $this->putJson($api, (array) $document, ['If-Match' => $management['etag']])->assertStatus(412);

        foreach ([8, 24] as $radius) {
            $document->theme->corner_radius_px = $radius;
            $updated = $this->putJson($api, (array) $document, ['If-Match' => $updated['etag']])->assertOk()
                ->assertJsonPath('settings.theme.corner_radius_px', $radius)->json();
        }
        foreach ([12, -1, 25, '16', null] as $radius) {
            $invalid = json_decode(json_encode($document));
            $invalid->theme->corner_radius_px = $radius;
            $this->putJson($api, (array) $invalid, ['If-Match' => $updated['etag']])->assertUnprocessable();
        }
        $this->getJson($api)->assertJsonPath('version', $updated['version'])->assertJsonPath('settings.theme.corner_radius_px', 24);
        $viewer = User::factory()->create();
        $this->assign($viewer, 'Viewer');
        $this->actingAs($viewer)->putJson($api, (array) $document, ['If-Match' => $updated['etag']])->assertForbidden();
        $this->actingAs($this->owner);
        unset($document->theme->logo, $document->theme->corner_radius_px);
        $this->putJson($api, (array) $document, ['If-Match' => $updated['etag']])->assertOk()
            ->assertJsonMissingPath('settings.theme.logo')->assertJsonMissingPath('settings.theme.corner_radius_px');
        $this->assertDatabaseHas('media', ['id' => $logo, 'state' => 'ready']);
    }

    public function test_a_brand_keeps_its_own_small_words_and_only_known_ones(): void
    {
        $document = Documents::find($this->brand, 'settings')->document;
        $document->words = (object) ['Days' => 'ቀን', 'This content has ended.' => 'አልቋል'];
        $saved = $this->saveSettings($document);
        $this->assertSame(['Days' => 'ቀን', 'This content has ended.' => 'አልቋል'], $saved['document']['words']);
        $this->assertSame('published', $this->release($this->settingsPath())['status']);

        $path = $this->settingsPath().'/draft';
        $etag = $this->getJson($path)->assertOk()->json('etag');
        foreach ([['Weeks' => 'ሳምንት'], ['Days' => 7], ['Days' => str_repeat('a', 81)]] as $words) {
            $invalid = json_decode(json_encode($document));
            $invalid->words = (object) $words;
            $this->putJson($path, ['document' => $invalid], ['If-Match' => $etag])->assertUnprocessable();
        }
        unset($document->words);
        $this->saveSettings($document);
        $this->getJson($path)->assertOk()->assertJsonMissingPath('document.words');
    }

    public function test_logo_rejects_foreign_unready_non_image_and_undescribed_publication_references(): void
    {
        $foreign = $this->brandFor($this->owner);
        $document = Documents::find($this->brand, 'settings')->document;
        $path = $this->settingsPath().'/draft';
        $etag = $this->getJson($path)->assertOk()->json('etag');
        $invalid = [$this->asset($foreign), $this->asset(null, 'video/mp4'), $this->asset(null, 'image/png', 'processing'),
            $this->asset(null, 'image/png', 'archived'), (string) Str::uuid()];
        foreach ($invalid as $asset) {
            $document->theme->logo = $this->logo($asset);
            $this->putJson($path, ['document' => $document], ['If-Match' => $etag])->assertUnprocessable();
        }
        $document->theme->logo = $this->logo($this->asset());
        $document->theme->logo->kind = 'icon';
        $this->putJson($path, ['document' => $document], ['If-Match' => $etag])->assertUnprocessable();
        $this->getJson($path)->assertJsonPath('version', 1)->assertJsonMissingPath('document.theme.logo');

        $document->theme->logo->kind = 'image';
        $document->theme->logo->alt = (object) ['en' => ' '];
        $this->saveSettings($document);
        $job = $this->release($this->settingsPath());
        $this->assertSame('failed', $job['status']);
        $this->assertStringContainsString('Describe the brand logo', $job['reason']);
        $this->assertNull(DB::table('brands')->whereId($this->brand)->value('live'));
        $document->theme->logo->alt = (object) ['en' => 'Brand logo'];
        $this->saveSettings($document);
        $this->assertSame('published', $this->release($this->settingsPath())['status']);
    }

    public function test_logo_snapshots_pin_media_replacement_history_and_retained_page_rollbacks(): void
    {
        $logo = $this->asset();
        $replacement = $this->asset();
        $document = Documents::find($this->brand, 'settings')->document;
        $document->theme->logo = $this->logo($logo);
        $document->theme->corner_radius_px = 8;
        $saved = $this->saveSettings($document);
        $settingsPath = $this->settingsPath();
        $preview = $this->postJson($settingsPath.'/previews')->assertOk()->json('grant_id');
        $snapshot = json_decode(DB::table('previews')->whereId($preview)->value('snapshot'));
        $this->assertSame($logo, $snapshot->document->theme->logo->asset_id);
        $this->assertSame('image/png', $snapshot->media->{$logo}[0]->type);
        $job = $this->release($settingsPath);
        $this->assertSame('published', $job['status'], $job['reason'] ?? '');
        $settingsEntry = Resolver::manifest($this->brand, $job['release'])[$saved['id']];
        $this->assertContains($logo, $settingsEntry->media_ids);
        $pagePath = $this->make('pages', $this->page());
        $first = $this->release($pagePath);
        $this->assertSame('published', $first['status'], $first['reason'] ?? '');
        $pageId = basename($pagePath);
        $old = Resolver::manifest($this->brand, $first['release'])[$pageId];
        $bytes = Storage::get($old->artifact);
        $oldSnapshot = ReleaseAudit::read($old, true);
        $this->assertSame($logo, $oldSnapshot->settings->theme->logo->asset_id);
        $this->assertContains($logo, $old->media_ids);

        // The Studio endpoint exposes the reviewed replacement token.
        $studioUsage = $this->url.'/media/'.$logo.'/usage';
        $review = $this->getJson($studioUsage)->assertOk()->json();
        $this->assertArrayHasKey($saved['id'], $review['drafts']);
        $this->postJson($studioUsage, ['token' => $review['token'], 'replacement' => $replacement])->assertNoContent();
        $changed = Documents::find($this->brand, 'settings')->document;
        $this->assertSame($replacement, $changed->theme->logo->asset_id);
        $this->assertSame($bytes, Storage::get($old->artifact));
        $next = $this->release($settingsPath);
        $this->assertSame('published', $next['status'], $next['reason'] ?? '');
        $new = Resolver::manifest($this->brand, $next['release'])[$pageId];
        $this->assertSame($replacement, ReleaseAudit::read($new, true)->settings->theme->logo->asset_id);
        $this->assertContains($replacement, $new->media_ids);
        $this->assertNotContains($logo, $new->media_ids);
        $this->assertSame($bytes, Storage::get($old->artifact));
        DB::table('previews')->whereId($preview)->delete();
        $this->assertSame(0, DB::table('documents')->whereBrand($this->brand)->whereRaw('document::text like ?', ["%$logo%"])->count());
        $this->postJson($this->url.'/media/'.$logo.'/archive')->assertConflict();

        $rollback = $this->release($pagePath, ['release_id' => $first['release']], 'rollbacks');
        $this->assertSame('published', $rollback['status'], $rollback['reason'] ?? '');
        $pinned = Resolver::manifest($this->brand, $rollback['release'])[$pageId];
        $this->assertTrue($pinned->pinned);
        $this->assertSame($logo, ReleaseAudit::read($pinned, true)->settings->theme->logo->asset_id);
        $this->assertSame($bytes, Storage::get($pinned->artifact));
    }

    public function test_brand_copy_drops_unselected_logo_and_remaps_explicitly_copied_logo(): void
    {
        $logo = $this->asset();
        $document = Documents::find($this->brand, 'settings')->document;
        $document->theme->logo = $this->logo($logo);
        $document->theme->corner_radius_px = 24;
        $this->saveSettings($document);
        $workspace = DB::table('brands')->whereId($this->brand)->value('workspace');
        $base = ['workspace' => $workspace, 'clone' => $this->brand, 'name' => 'Independent brand'];
        $simple = $this->postJson('/api/v1/studio/brands', $base)->assertOk()->json('id');
        $simpleTheme = Documents::find($simple, 'settings')->document->theme;
        $this->assertFalse(property_exists($simpleTheme, 'logo'));
        $this->assertSame(24, $simpleTheme->corner_radius_px);

        $review = $this->postJson('/api/v1/studio/brands/clone-review', $base)->assertOk()->json();
        $this->assertArrayHasKey($logo, $review['items']);
        foreach ([[], [$logo]] as $include) {
            $copy = $this->postJson('/api/v1/studio/brands', $base + ['review_token' => $review['token'], 'include' => $include],
                ['Idempotency-Key' => (string) Str::uuid()])->assertOk()->json('id');
            $theme = Documents::find($copy, 'settings')->document->theme;
            $this->assertSame(24, $theme->corner_radius_px);
            if (! $include) {
                $this->assertFalse(property_exists($theme, 'logo'));
                continue;
            }
            $this->assertNotSame($logo, $theme->logo->asset_id);
            $this->assertSame('Brand logo', $theme->logo->alt->en);
            $this->assertDatabaseHas('media', ['brand' => $copy, 'id' => $theme->logo->asset_id, 'state' => 'ready']);
            $this->assertSame(Storage::get('originals/'.$logo), Storage::get('originals/'.$theme->logo->asset_id));
            $this->assertSame(Storage::get('variants/'.$logo.'/1'), Storage::get('variants/'.$theme->logo->asset_id.'/1'));
        }
        $this->assertSame($logo, Documents::find($this->brand, 'settings')->document->theme->logo->asset_id);
    }
}
