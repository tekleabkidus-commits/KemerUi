<?php

namespace Tests\Feature;

use App\PageKept;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/** What public/index.php gives before the application starts, and when it must not. */
class PageKeptTest extends BrandCase
{
    private const SITE = 'https://old.example';

    private string $folder;

    /** Where the requests of a test go. */
    private string $host;

    private array $server;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cms.page_keep' => 3]);
        Storage::fake();
        $this->withoutVite();
        $this->freezeSecond();
        $this->host = preg_replace('~^http://~', '', url('/'));
        $this->server = ['REQUEST_METHOD' => 'GET', 'HTTP_HOST' => $this->host, 'SERVER_PORT' => parse_url(url('/'), PHP_URL_PORT) ?? 80];
        File::deleteDirectory($this->folder = storage_path('framework/cache/kept'));
        $this->allow(self::SITE);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->folder);
        PageKept::$room = 209715200;
        PageKept::$pages = 500;
        parent::tearDown();
    }

    private function allow(string ...$sites): void
    {
        $this->actingAs($this->owner)->putJson($this->url.'/origins', ['origins' => $sites])->assertNoContent();
    }

    private function document(string $title)
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->settings->title->en = $page->settings->metadata->title->en = $title;
        $page->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json')))];

        return $page;
    }

    /** @return array{0: string, 1: string} the path in the Studio and the ID */
    private function publish(string $title = 'First words'): array
    {
        $path = $this->make('pages', $this->document($title));
        $this->assertSame('published', $this->release($path)['status']);

        return [$path, basename($path)];
    }

    private function again(string $path, string $title, ?callable $change = null): array
    {
        $draft = $this->getJson($path.'/draft')->json();
        $document = $this->document($title);
        $change && $change($document);
        $this->putJson($path.'/draft', ['document' => $document], ['If-Match' => '"v'.$draft['version'].'"'])->assertOk();
        $job = $this->release($path);
        $this->assertSame('published', $job['status']);

        return $job;
    }

    /** What public/index.php does before the application starts. */
    private function kept(string $uri, array $more = []): ?array
    {
        parse_str((string) parse_url($uri, PHP_URL_QUERY), $query);

        return PageKept::answer($more + ['REQUEST_URI' => $uri] + $this->server, $query, now()->getTimestampMs());
    }

    /** A visit as it is in real life: the kept copy, and otherwise the application. */
    private function visit(string $uri): string
    {
        return $this->kept($uri)[1] ?? $this->get($uri)->getContent();
    }

    private function headers(array $lines): array
    {
        $all = [];
        foreach ($lines as $line) {
            [$name, $value] = explode(': ', $line, 2);
            $all[strtolower($name)] = $value;
        }
        unset($all['date'], $all['x-request-id']);
        ksort($all);

        return $all;
    }

    private function sent($response): array
    {
        $lines = [];
        foreach ($response->headers->allPreserveCaseWithoutCookies() as $name => $values) {
            $lines[] = "$name: $values[0]";
        }

        return $this->headers($lines);
    }

    public function test_the_next_visitor_gets_the_same_page_without_the_application(): void
    {
        [, $id] = $this->publish();
        foreach (["/embed/pages/$id", "/p/$id", "/public/v1/status/$id"] as $uri) {
            $this->assertNull($this->kept($uri), $uri);
            $first = $this->get($uri)->assertOk();
            [$headers, $text] = $this->kept($uri);
            $this->assertSame($first->getContent(), $text, $uri);
            $this->assertSame($this->sent($first), $this->headers($headers), $uri);
            // What the browser of each visitor adds is not in the page.
            $this->assertSame($text, $this->kept("$uri?instance_id=".Str::uuid().'&parent='.urlencode(self::SITE))[1]);
            $this->assertSame($this->get("$uri?instance_id=1&parent=x")->getContent(), $text);
        }
        $this->assertStringContainsString("frame-ancestors 'self' ".self::SITE, implode("\n", $this->kept("/embed/pages/$id")[0]));
        $this->assertStringContainsString("frame-ancestors 'none'", implode("\n", $this->kept("/p/$id")[0]));
        $numbers = [];
        foreach ([1, 2] as $_) {
            preg_match('~X-Request-ID: (\S+)~', implode("\n", $this->kept("/public/v1/status/$id")[0]), $found);
            $this->assertTrue(Str::isUuid($found[1]));
            $numbers[] = $found[1];
        }
        $this->assertNotSame(...$numbers);

        foreach ([['REQUEST_METHOD' => 'POST'], ['REQUEST_METHOD' => 'HEAD'], ['REQUEST_URI' => "/embed/pages/$id/"], ['REQUEST_URI' => "/embed/pages/../pages/$id"]] as $other) {
            $this->assertNull($this->kept("/embed/pages/$id", $other));
        }
        // Switched off, everybody gets the page from the application.
        config(['cms.page_keep' => 0]);
        File::deleteDirectory($this->folder);
        $this->get("/p/$id")->assertOk();
        $this->assertNull($this->kept("/p/$id"));
    }

    public function test_every_change_in_the_studio_shows_at_once(): void
    {
        [$path, $id] = $this->publish();
        $uri = "/embed/pages/$id";
        $this->assertStringContainsString('First words', $this->visit($uri));
        $this->assertNotNull($this->kept($uri));
        $first = DB::table('brands')->whereId($this->brand)->value('live');

        $this->again($path, 'Second words');
        foreach ([1, 2] as $_) {
            $this->assertStringContainsString('Second words', $this->visit($uri));
        }
        $this->postJson($path.'/back', ['release_id' => $first])->assertOk();
        foreach ([1, 2] as $_) {
            $this->assertStringContainsString('First words', $this->visit($uri));
        }
        $etag = fn () => ['If-Match' => $this->getJson($path.'/draft')->json('etag') ?? '"v'.$this->getJson($path.'/draft')->json('version').'"'];
        $this->postJson($path.'/offline', [], $etag())->assertOk();
        $this->assertNull($this->kept($uri));
        $this->get($uri)->assertStatus(410);
        $this->assertNull($this->kept($uri));
        $this->assertStringContainsString('disabled', $this->visit("/public/v1/status/$id"));
        $this->postJson($path.'/online', [], $etag())->assertOk();
        foreach ([1, 2] as $_) {
            $this->assertStringContainsString('First words', $this->visit($uri));
        }
        $this->assertNotNull($this->kept($uri));

        // A website is allowed or taken away.
        $this->allow('https://new.example');
        $this->assertNull($this->kept($uri));
        $this->get($uri)->assertOk();
        $policy = implode("\n", $this->kept($uri)[0]);
        $this->assertStringContainsString('https://new.example', $policy);
        $this->assertStringNotContainsString(self::SITE, $policy.$this->kept($uri)[1]);

        $this->assertSame('published', $this->release($path, [], 'archive')['status']);
        $this->assertNull($this->kept($uri));
        $this->get($uri)->assertNotFound();
        $this->assertNull($this->kept($uri));
    }

    public function test_a_change_on_another_server_shows_within_seconds_and_the_old_page_stays_away(): void
    {
        [, $id] = $this->publish();
        $uri = "/p/$id";
        $this->get($uri)->assertOk();
        DB::table('documents')->whereId($id)->update(['disabled' => true]);
        $this->travel(2999)->milliseconds();
        $this->assertNotNull($this->kept($uri));
        // One visitor asks the application. The others get the last copy for three more seconds, and never after that.
        $this->travel(1)->milliseconds();
        $this->assertNull($this->kept($uri));
        $turn = $this->hold($uri);
        $this->assertNotNull($this->kept($uri));
        $this->travel(3)->seconds();
        $this->assertNull($this->kept($uri));
        fclose($turn);
        $this->assertNull($this->kept($uri));
        $this->get($uri)->assertStatus(410);
        $this->assertNull($this->kept($uri));
        $this->assertSame([], glob($this->folder.'/pages/*'));
    }

    /** Somebody else is getting this ready. */
    private function hold(string $uri)
    {
        $server = ['REQUEST_URI' => $uri] + $this->server;
        $file = (fn () => self::file($server, []))->bindTo(null, PageKept::class)();
        $turn = fopen((fn () => self::turn($file))->bindTo(null, PageKept::class)(), 'c+');
        // What this test asked before has ended, as a request does.
        (fn () => self::$making = null)->bindTo(null, PageKept::class)();
        $this->assertTrue(flock($turn, LOCK_EX | LOCK_NB));

        return $turn;
    }

    public function test_without_a_copy_visitors_wait_a_moment_for_the_first_and_then_go_on(): void
    {
        [, $id] = $this->publish();
        $uri = "/p/$id";
        $this->assertNull($this->kept($uri));
        $turn = $this->hold($uri);
        $began = microtime(true);
        $this->assertNull($this->kept($uri));
        $this->assertEqualsWithDelta(2, microtime(true) - $began, 0.5);
        // The ones after that visitor don't wait, and everybody gets the page.
        $began = microtime(true);
        $this->assertNull($this->kept($uri));
        $this->assertLessThan(0.5, microtime(true) - $began);
        $this->get($uri)->assertOk()->assertSee('First words');
        $this->assertNull($this->kept($uri));
        fclose($turn);
        $this->get($uri)->assertOk();
        $this->assertNotNull($this->kept($uri));

        // Nobody waits for a page that is not there.
        $missing = '/p/'.Str::uuid();
        $this->get($missing)->assertNotFound();
        $turn = $this->hold($missing);
        $began = microtime(true);
        $this->assertNull($this->kept($missing));
        $this->assertLessThan(0.5, microtime(true) - $began);
        fclose($turn);
    }

    public function test_a_page_that_was_made_during_a_change_is_not_kept(): void
    {
        [$path, $id] = $this->publish();
        $uri = "/p/$id";
        DB::listen(function ($query) use (&$once) {
            if (! $once && str_contains($query->sql, '"releases"')) {
                $once = true;
                PageKept::forget();
            }
        });
        $this->get($uri)->assertOk();
        $this->assertTrue($once);
        $this->assertNull($this->kept($uri));
        $this->get($uri)->assertOk();
        $this->assertNotNull($this->kept($uri));
    }

    public function test_a_page_ends_on_time(): void
    {
        [$path, $id] = $this->publish();
        $this->again($path, 'Until soon', fn ($page) => $page->settings->visibility = (object) ['ends_at' => now()->addSeconds(61)->toAtomString()]);
        $this->travel(60)->seconds();
        $this->get("/p/$id")->assertOk();
        $this->travel(999)->milliseconds();
        $this->assertNotNull($this->kept("/p/$id"));
        $this->travel(1)->milliseconds();
        $turn = $this->hold("/p/$id");
        $this->assertNull($this->kept("/p/$id"));
        fclose($turn);
        $this->get("/p/$id")->assertStatus(410);
    }

    public function test_nothing_private_is_kept(): void
    {
        [$path, $id] = $this->publish();
        $files = fn () => [...glob($this->folder.'/pages/*'), ...glob($this->folder.'/pictures/*')];
        $preview = $this->postJson($path.'/previews')->assertOk()->json('url');
        $this->get($preview)->assertOk();
        $this->assertNull($this->kept($preview));
        $draft = basename($this->make('pages', $this->document('Secret draft')));
        foreach (["/p/$draft", "/embed/pages/$draft"] as $uri) {
            $this->get($uri)->assertNotFound();
            $this->assertNull($this->kept($uri));
        }
        $placement = (string) Str::uuid();
        DB::table('integrations')->insert(['id' => $placement, 'brand' => $this->brand, 'kind' => 'placements', 'settings' => json_encode(['target_kind' => 'page', 'placement_key' => 'header', 'exact_origin' => self::SITE, 'target_public_id' => $id, 'capabilities' => ['resize']]), 'state' => 'active']);
        foreach (["/embed/pages/$id?placement_id=$placement", "/public/v1/status/$id?placement_id=$placement"] as $uri) {
            $this->get($uri)->assertOk();
            $this->assertNull($this->kept($uri));
        }
        $this->get('/public/v1/status/'.Str::uuid())->assertJsonPath('state', 'unavailable');

        // A picture that only the Studio may see.
        $asset = $this->postJson($this->url.'/media/uploads', ['file' => UploadedFile::fake()->image('secret.png', 480, 270)])->assertOk()->json('id');
        $this->get("/media/$asset/320")->assertOk()->assertHeader('Cache-Control', 'no-store, private');
        $this->assertNull($this->kept("/media/$asset/320"));
        $this->assertSame([], $files());
        // The page of everybody is not the one of the placement.
        $this->get("/embed/pages/$id")->assertOk()->assertDontSee($placement);
        $this->assertNull($this->kept("/embed/pages/$id?placement_id=$placement"));
        $this->assertCount(1, $files());
    }

    /** A published page with one picture. */
    private function picture(): string
    {
        $asset = $this->postJson($this->url.'/media/uploads', ['file' => UploadedFile::fake()->image('banner.png', 480, 270)])->assertOk()->json('id');
        $hero = json_decode(file_get_contents(base_path('contracts/examples/modules/M01_hero.json')));
        $hero->content->image->asset_id = $asset;
        unset($hero->content->image->variant_id);
        $page = $this->document('With a picture');
        $page->nodes = [$hero];
        $this->assertSame('published', $this->release($this->make('pages', $page))['status']);
        auth()->logout();

        return $asset;
    }

    public function test_a_published_picture_is_ready_and_its_bytes_are_fetched_once(): void
    {
        $asset = $this->picture();
        $uri = "/media/$asset/320";
        $bytes = Storage::get("variants/$asset/320");
        config(['cms.page_keep' => 0]);
        $before = $this->get($uri)->assertOk();
        $this->assertSame($bytes, $before->streamedContent());
        config(['cms.page_keep' => 3]);
        $this->assertNull($this->kept($uri));
        $first = $this->get($uri)->assertOk();
        $this->assertSame($bytes, $first->getContent());
        $this->assertSame($this->sent($before), $this->sent($first));
        [$headers, $text] = $this->kept($uri);
        $this->assertSame($bytes, $text);
        $this->assertSame($this->sent($before), $this->headers($headers));
        $this->assertNull($this->kept("$uri?x=1"));
        // The cookies of the first visitor are for nobody else.
        $this->assertStringNotContainsStringIgnoringCase('cookie', file_get_contents($this->folder."/pictures/$asset.320"));

        // Later the application only says that it is still public. The store is not asked again.
        Storage::delete("variants/$asset/320");
        $this->travel(11)->seconds();
        $this->assertNull($this->kept($uri));
        $this->assertSame($bytes, $this->get($uri)->assertOk()->getContent());
        $this->assertSame($bytes, $this->kept($uri)[1]);
        $this->travel(1)->hours();
        $this->assertNull($this->kept($uri));
    }

    public function test_a_broken_copy_is_replaced(): void
    {
        $asset = $this->picture();
        $uri = "/media/$asset/320";
        $bytes = $this->get($uri)->getContent();
        foreach (['', 'nonsense', "{}\n", substr(file_get_contents($file = $this->folder."/pictures/$asset.320"), 0, -5)] as $broken) {
            file_put_contents($file, $broken);
            touch($file, now()->timestamp);
            $this->assertNull($this->kept($uri));
            $this->assertSame($bytes, $this->get($uri)->assertOk()->getContent());
            $this->assertSame($bytes, $this->kept($uri)[1]);
        }
    }

    public function test_pictures_of_an_archived_brand_are_gone_at_once(): void
    {
        $asset = $this->picture();
        $this->get("/media/$asset/320")->assertOk();
        $this->assertNotNull($this->kept("/media/$asset/320"));
        $this->actingAs($this->owner);
        $plan = $this->getJson($this->url.'/archive-review')->assertOk()->json() + ['password' => 'password', 'withdrawal' => 'unavailable', 'cancel_pending' => true];
        $this->postJson($this->url.'/archive', $plan)->assertNoContent();
        $this->assertNull($this->kept("/media/$asset/320"));
        $this->get("/media/$asset/320")->assertNotFound();
        $this->assertSame([], glob($this->folder.'/pictures/*'));
    }

    public function test_each_domain_gets_a_page_with_its_own_address(): void
    {
        [, $id] = $this->publish();
        $uri = "/embed/pages/$id";
        foreach (['one.example', 'two.example'] as $host) {
            $server = ['HTTP_HOST' => $host, 'SERVER_PORT' => 80];
            $this->assertNull($this->kept($uri, $server));
            $this->get("http://$host$uri")->assertOk();
            $this->assertStringContainsString($host, $this->kept($uri, $server)[1]);
        }
        $this->assertStringNotContainsString('two.example', $this->kept($uri, ['HTTP_HOST' => 'one.example', 'SERVER_PORT' => 80])[1]);
        foreach (['one.example', 'two.example'] as $host) {
            // The website may show it from either address, and nobody else may.
            [$headers, $text] = $this->kept($uri.'?parent='.urlencode(self::SITE), ['HTTP_HOST' => $host, 'SERVER_PORT' => 80, 'HTTP_SEC_FETCH_DEST' => 'iframe']);
            $first = $this->get("http://$host$uri");
            $this->assertSame($this->sent($first), $this->headers($headers));
            $this->assertSame($first->getContent(), $text);
            $this->assertStringContainsString("frame-ancestors 'self' ".self::SITE.';', implode("\n", $headers));
        }
        // Somebody who only says that he is the proxy can't set the address for others.
        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.9'])->get("http://one.example$uri", ['X-Forwarded-Host' => 'evil.example'])->assertOk();
        $this->assertNull($this->kept($uri, ['HTTP_HOST' => 'one.example', 'SERVER_PORT' => 80, 'HTTP_X_FORWARDED_HOST' => 'evil.example']));
        $this->assertStringNotContainsString('evil.example', $this->kept($uri, ['HTTP_HOST' => 'one.example', 'SERVER_PORT' => 80])[1]);
    }

    public function test_behind_a_proxy_that_is_trusted_the_page_names_the_address_outside(): void
    {
        [, $id] = $this->publish();
        $uri = "/embed/pages/$id";
        \Illuminate\Http\Middleware\TrustProxies::at('*');
        try {
            $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.1'])->get("http://one.example$uri", ['X-Forwarded-Proto' => 'https', 'X-Forwarded-Port' => '443', 'X-Forwarded-For' => '203.0.113.9'])->assertOk();
        } finally {
            \Illuminate\Http\Middleware\TrustProxies::flushState();
        }
        $server = ['HTTP_HOST' => 'one.example', 'SERVER_PORT' => 80, 'HTTP_X_FORWARDED_PROTO' => 'https', 'HTTP_X_FORWARDED_PORT' => '443', 'REMOTE_ADDR' => '10.0.0.2', 'HTTP_X_FORWARDED_FOR' => '198.51.100.7'];
        $this->assertStringContainsString('https:\/\/one.example', $this->kept($uri, $server)[1]);
        $this->assertNull($this->kept($uri, ['HTTP_X_FORWARDED_PROTO' => 'http'] + $server));
    }

    public function test_a_website_outside_the_list_is_still_noted(): void
    {
        [, $id] = $this->publish();
        $uri = "/embed/pages/$id";
        $this->get($uri)->assertOk();
        $frame = fn ($site) => [$uri.'?parent='.urlencode($site), ['HTTP_SEC_FETCH_DEST' => 'iframe', 'HTTP_REFERER' => "$site/"]];
        $this->assertNotNull($this->kept(...$frame(self::SITE)));
        $this->assertNotNull($this->kept(...$frame('http://'.$this->host)));
        $this->assertNull($this->kept(...$frame('https://forgotten.example')));
        $this->assertNotNull($this->kept(...$frame('https://forgotten.example')));
        $this->assertNull($this->kept($uri, ['HTTP_SEC_FETCH_DEST' => 'iframe', 'HTTP_REFERER' => 'https://second.example/en']));
        $this->get($uri.'?parent=https://forgotten.example', ['Sec-Fetch-Dest' => 'iframe'])->assertOk();
        $this->assertSame(['https://forgotten.example'], array_column($this->getJson($this->url.'/workspace')->json('unlisted') ?? \App\Websites::unlisted($this->brand, [self::SITE]), 'origin'));
    }

    public function test_the_folder_stays_small(): void
    {
        $asset = $this->picture();
        $names = array_column(json_decode(DB::table('media')->whereId($asset)->value('variants'), true), 'file');
        $sizes = [];
        foreach ($names as $i => $name) {
            $this->get("/media/$asset/$name")->assertOk();
            $sizes[] = filesize($file = $this->folder."/pictures/$asset.$name");
            touch($file, now()->timestamp + $i);
        }
        $this->assertGreaterThanOrEqual(2, count($names));
        // What was not asked for the longest makes room.
        unlink($file);
        PageKept::$room = array_sum($sizes) - 1;
        $this->get("/media/$asset/$name")->assertOk();
        $this->assertFileExists($file);
        $this->assertFileDoesNotExist($this->folder."/pictures/$asset.$names[0]");
        $this->assertLessThanOrEqual(PageKept::$room, array_sum(array_map(filesize(...), glob($this->folder.'/pictures/*'))));
        // Without any room the picture still comes.
        PageKept::$room = 10;
        $this->get("/media/$asset/$names[0]")->assertOk();
        $this->assertNull($this->kept("/media/$asset/$names[0]"));

        PageKept::$room = 209715200;
        PageKept::$pages = 3;
        [, $id] = $this->actingAs($this->owner)->publish();
        for ($i = 0; $i < 6; $i++) {
            $this->get("http://made-up-$i.example/p/$id")->assertOk();
        }
        $this->assertCount(3, glob($this->folder.'/pages/*'));
        $this->assertSame([], glob($this->folder.'/*/*~'));
        $this->assertLessThanOrEqual(256, count(glob($this->folder.'/turns/*')));
    }

    public function test_a_server_that_cannot_keep_files_answers_as_before(): void
    {
        [, $id] = $this->publish();
        File::deleteDirectory($this->folder);
        file_put_contents($this->folder, '');
        $began = microtime(true);
        $this->assertNull($this->kept("/p/$id"));
        $this->assertLessThan(0.5, microtime(true) - $began);
        $this->get("/p/$id")->assertOk()->assertSee('First words');
        $this->assertNull($this->kept("/p/$id"));
        unlink($this->folder);
    }
}
