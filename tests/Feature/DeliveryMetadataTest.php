<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class DeliveryMetadataTest extends BrandCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake();
        $this->withoutVite();
    }

    private function page(): object
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $node = json_decode(file_get_contents(base_path('contracts/examples/modules/M10_rich_text.json')));
        $node->content->body->am = json_decode(json_encode($node->content->body->en));
        $page->nodes = [$node];
        $page->locales = ['en', 'am'];
        $page->settings->title = (object) ['en' => 'English page title', 'am' => 'የገጹ ርዕስ'];
        $page->settings->metadata = (object) [];

        return $page;
    }

    private function publish(object $page): string
    {
        $path = $this->make('pages', $page);
        $job = $this->release($path);
        $this->assertSame('published', $job['status'], $job['reason'] ?? 'Publication should succeed.');

        return $path;
    }

    private function republish(string $path, object $page): void
    {
        $etag = $this->getJson($path.'/draft')->assertOk()->json('etag');
        $this->putJson($path.'/draft', ['document' => $page], ['If-Match' => $etag])->assertOk();
        $job = $this->release($path);
        $this->assertSame('published', $job['status'], $job['reason'] ?? 'Publication should succeed.');
    }

    private function parsedHead($response): \DOMXPath
    {
        $response->assertOk();
        $document = new \DOMDocument;
        $previous = libxml_use_internal_errors(true);
        try {
            $this->assertTrue($document->loadHTML($response->getContent(), LIBXML_NONET));
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previous);
        }

        return new \DOMXPath($document);
    }

    public function test_published_metadata_uses_requested_locale_and_escapes_head_markup_without_altering_delivery_headers(): void
    {
        $page = $this->page();
        $title = 'A <title> & "quote" </title><script>unexpected()</script>';
        $description = 'Details "quoted" & <img src=x onerror="unexpected()">';
        $page->settings->metadata = (object) [
            'title' => (object) ['en' => $title, 'am' => 'የፍለጋ ርዕስ'],
            'description' => (object) ['en' => $description, 'am' => 'የአማርኛ መግለጫ'],
        ];
        $page->settings->delivery->robots_index = true;
        $path = $this->publish($page);
        $id = basename($path);
        $response = $this->get('/p/'.$id.'?locale=en');
        $head = $this->parsedHead($response);
        $this->assertSame($title, $head->evaluate('string(/html/head/title)'));
        $this->assertSame($description, $head->evaluate('string(/html/head/meta[@name="description"]/@content)'));
        $this->assertSame(1, $head->query('/html/head/title')->length);
        $this->assertSame(1, $head->query('/html/head/meta[@name="description"]')->length);
        $this->assertSame(0, $head->query('/html/head/script | /html/head/img')->length);
        $this->assertSame('index, follow', $head->evaluate('string(/html/head/meta[@name="robots"]/@content)'));
        $snapshot = json_decode($head->evaluate('string(//script[@id="data"])'), true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame($title, $snapshot['document']['settings']['metadata']['title']['en']);
        $response->assertHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'")
            ->assertHeader('Referrer-Policy', 'no-referrer')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertTrue($response->headers->hasCacheControlDirective('private'));
        $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));
        $amharic = $this->parsedHead($this->get('/p/'.$id.'?locale=am'));
        $this->assertSame('am', $amharic->evaluate('string(/html/@lang)'));
        $this->assertSame('የፍለጋ ርዕስ', $amharic->evaluate('string(/html/head/title)'));
        $this->assertSame('የአማርኛ መግለጫ', $amharic->evaluate('string(/html/head/meta[@name="description"]/@content)'));
    }

    public function test_metadata_fallback_matches_the_enabled_default_language_policy(): void
    {
        $page = $this->page();
        $page->settings->metadata = (object) ['title' => (object) ['en' => 'English search title'],
            'description' => (object) ['en' => 'English search description']];
        $path = $this->make('pages', $page);
        $id = basename($path);
        $rejected = $this->release($path);
        $this->assertSame('failed', $rejected['status']);
        $this->assertStringContainsString('document.settings.metadata.title', $rejected['reason']);
        $this->get('/p/'.$id)->assertNotFound();
        $preview = $this->postJson($path.'/previews')->assertOk()->json('url');
        $strict = $this->parsedHead($this->get($preview.'?locale=am'));
        $this->assertSame('የገጹ ርዕስ', $strict->evaluate('string(/html/head/title)'));
        $this->assertSame(0, $strict->query('/html/head/meta[@name="description"]')->length);

        $page->settings->locale_fallback->enabled = true;
        $this->republish($path, $page);
        $fallback = $this->parsedHead($this->get('/p/'.$id.'?locale=am'));
        $this->assertSame('am', $fallback->evaluate('string(/html/@lang)'));
        $this->assertSame('English search title', $fallback->evaluate('string(/html/head/title)'));
        $this->assertSame('English search description', $fallback->evaluate('string(/html/head/meta[@name="description"]/@content)'));
        $unsupported = $this->parsedHead($this->get('/p/'.$id.'?locale=unsupported'));
        $this->assertSame('en', $unsupported->evaluate('string(/html/@lang)'));
        $this->assertSame('English search title', $unsupported->evaluate('string(/html/head/title)'));

        $page->default_locale = 'am';
        $page->settings->locale_fallback->fallback_locale = 'am';
        $page->settings->metadata = (object) ['title' => (object) ['am' => 'የፍለጋ ርዕስ'],
            'description' => (object) ['am' => 'የፍለጋ መግለጫ']];
        $this->republish($path, $page);
        $english = $this->parsedHead($this->get('/p/'.$id.'?locale=en'));
        $this->assertSame('en', $english->evaluate('string(/html/@lang)'));
        $this->assertSame('የፍለጋ ርዕስ', $english->evaluate('string(/html/head/title)'));
        $this->assertSame('የፍለጋ መግለጫ', $english->evaluate('string(/html/head/meta[@name="description"]/@content)'));
    }

    public function test_only_explicit_public_standalone_indexing_is_enabled_and_preview_and_embed_keep_noindex(): void
    {
        $page = $this->page();
        $page->settings->delivery->robots_index = true;
        $path = $this->publish($page);
        $id = basename($path);
        $public = $this->parsedHead($this->get('/p/'.$id));
        $this->assertSame('index, follow', $public->evaluate('string(/html/head/meta[@name="robots"]/@content)'));
        $embedded = $this->parsedHead($this->get('/embed/pages/'.$id.'?robots_index=true'));
        $this->assertSame('noindex', $embedded->evaluate('string(/html/head/meta[@name="robots"]/@content)'));
        $preview = $this->postJson($path.'/previews')->assertOk()->json('url');
        $private = $this->parsedHead($this->get($preview.'?robots_index=true'));
        $this->assertSame('noindex', $private->evaluate('string(/html/head/meta[@name="robots"]/@content)'));

        DB::table('brands')->whereId($this->brand)->update(['origins' => '["https://host.example"]']);
        $placement = (string) Str::uuid();
        DB::table('integrations')->insert(['id' => $placement, 'brand' => $this->brand, 'kind' => 'placements', 'state' => 'active',
            'settings' => json_encode(['name' => 'Metadata fixture', 'placement_key' => 'metadata-fixture',
                'exact_origin' => 'https://host.example', 'target_kind' => 'page', 'target_public_id' => $id,
                'initial_height' => 400, 'capabilities' => ['resize']])]);
        $placedResponse = $this->get('/embed/pages/'.$id.'?placement_id='.$placement);
        $placed = $this->parsedHead($placedResponse);
        $this->assertSame('noindex', $placed->evaluate('string(/html/head/meta[@name="robots"]/@content)'));
        $this->assertStringContainsString('frame-ancestors https://host.example;', $placedResponse->headers->get('Content-Security-Policy'));

        $page->settings->delivery->robots_index = false;
        $page->settings->delivery->embed = false;
        $this->republish($path, $page);
        $disabled = $this->parsedHead($this->get('/p/'.$id.'?robots_index=true'));
        $this->assertSame('noindex', $disabled->evaluate('string(/html/head/meta[@name="robots"]/@content)'));
        $this->get('/embed/pages/'.$id)->assertNotFound();
        DB::table('documents')->whereId($id)->update(['disabled' => true]);
        $this->get('/p/'.$id)->assertStatus(410);
    }

    public function test_legacy_pages_without_metadata_or_indexing_fields_keep_safe_defaults(): void
    {
        $page = $this->page();
        unset($page->settings->metadata, $page->settings->delivery);
        $page->settings->title = (object) ['en' => 'Legacy page title', 'am' => 'የቀድሞው ገጽ ርዕስ'];
        $path = $this->publish($page);
        $id = basename($path);
        $english = $this->parsedHead($this->get('/p/'.$id));
        $this->assertSame('Legacy page title', $english->evaluate('string(/html/head/title)'));
        $this->assertSame('noindex', $english->evaluate('string(/html/head/meta[@name="robots"]/@content)'));
        $this->assertSame(0, $english->query('/html/head/meta[@name="description"]')->length);
        $amharic = $this->parsedHead($this->get('/p/'.$id.'?locale=am'));
        $this->assertSame('የቀድሞው ገጽ ርዕስ', $amharic->evaluate('string(/html/head/title)'));
        $this->assertSame('noindex', $amharic->evaluate('string(/html/head/meta[@name="robots"]/@content)'));

        // Incomplete draft previews still need a safe title; the strict
        // publication guard must not be bypassed to manufacture this case.
        unset($page->settings->title->am);
        $etag = $this->getJson($path.'/draft')->assertOk()->json('etag');
        $this->putJson($path.'/draft', ['document' => $page], ['If-Match' => $etag])->assertOk();
        $preview = $this->postJson($path.'/previews')->assertOk()->json('url');
        $missing = $this->parsedHead($this->get($preview.'?locale=am'));
        $this->assertSame('Kemer', $missing->evaluate('string(/html/head/title)'));
        $this->assertSame('noindex', $missing->evaluate('string(/html/head/meta[@name="robots"]/@content)'));
    }
}
