<?php

namespace Tests\Feature;

use App\Promo;
use App\PromoKept;
use App\Websites;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;

/** The domain of the betting website can change. Nothing here may depend on one. */
class WebsitesTest extends BrandCase
{
    private const OLD = 'https://old.example';

    private const NEW = 'https://new.example';

    private function allow(string ...$sites): void
    {
        $this->putJson($this->url.'/origins', ['origins' => $sites])->assertNoContent();
    }

    private function unlisted(): array
    {
        return array_column($this->getJson($this->url.'/workspace')->assertOk()->json('unlisted'), 'origin');
    }

    private function section(array $urls): object
    {
        $node = json_decode(file_get_contents(base_path('contracts/examples/modules/M03_icon_navigation.json')));
        $action = $node->actions[0];
        $item = $node->content->items[0];
        $node->actions = $node->content->items = [];
        foreach ($urls as $i => $url) {
            $node->actions[] = (object) (['id' => "link-$i", 'type' => 'open_url', 'target' => 'new_tab', 'payload' => (object) ['url' => $url]] + (array) $action);
            $node->content->items[] = (object) (['id' => "item-$i", 'action' => "link-$i"] + (array) $item);
        }

        return $node;
    }

    private function page(array $nodes): object
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->footer = (object) ['mode' => 'none'];
        $page->nodes = $nodes;

        return $page;
    }

    private function publish(string $path, int $version = 1)
    {
        return $this->postJson($path.'/publish', ['version' => $version, 'unlinked' => true], ['Idempotency-Key' => (string) Str::uuid()])->assertOk();
    }

    public function test_no_domain_of_a_betting_website_is_written_in_the_product(): void
    {
        foreach (['app', 'resources', 'contracts', 'config', 'routes', 'database'] as $folder) {
            foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator(base_path($folder), RecursiveDirectoryIterator::SKIP_DOTS)) as $file) {
                if (preg_match('~\.(php|tsx?|m?js|css|json|html)$~', $file->getFilename())) {
                    $this->assertDoesNotMatchRegularExpression('~(?<![a-z])(kemer\.co(?![a-z])|kemerbet\.)~i', file_get_contents($file->getPathname()), $file->getPathname());
                }
            }
        }
        $this->assertSame('/en/casino/popup/promocodes', Promo::defaults()->redeem->url);
    }

    public function test_a_new_domain_that_is_not_in_the_list_is_noted_until_it_is_allowed(): void
    {
        $this->withoutVite();
        $this->allow(self::OLD);
        $path = $this->make('pages', $this->page([$this->section(['/en/promotions'])]));
        $this->publish($path);
        $promo = "/embed/promo/$this->brand/";

        // What the list has, Kemer UI itself and a page that is opened on its own are not noted.
        $this->get($promo.'state', ['Origin' => self::OLD])->assertOk()->assertHeader('Access-Control-Allow-Origin', self::OLD);
        $this->get($promo.'widget', ['Sec-Fetch-Dest' => 'iframe', 'Referer' => self::OLD.'/'])->assertOk();
        $this->get($promo.'widget', ['Sec-Fetch-Dest' => 'iframe', 'Referer' => url('/admin')])->assertOk();
        $this->get($promo.'widget', ['Sec-Fetch-Dest' => 'document', 'Referer' => 'https://search.example/'])->assertOk();
        foreach (['null', 'https://', 'https://bad_name.example', 'https://x.example/path', 'ftp://x.example', 'https://<b>.example', 'https://old-example.translate.goog'] as $odd) {
            $this->get($promo.'state', ['Origin' => $odd])->assertOk();
        }
        $this->assertSame([], $this->unlisted());

        // The script of the website, a frame, and a page through the loader.
        $this->get($promo.'state', ['Origin' => self::NEW])->assertOk()->assertHeaderMissing('Access-Control-Allow-Origin');
        $this->get($promo.'widget', ['Sec-Fetch-Dest' => 'iframe', 'Referer' => 'https://www.new.example/en'])->assertOk();
        foreach (['feature', 'winners'] as $part) {
            $this->get($promo.$part, ['Sec-Fetch-Dest' => 'iframe', 'Referer' => "https://$part.new.example/en"])->assertOk();
            $this->postJson($this->url.'/origins/ignored', ['origin' => "https://$part.new.example"])->assertNoContent();
            $this->assertArrayHasKey("https://$part.new.example", \Illuminate\Support\Facades\Cache::get("unlisted:$this->brand"));
        }
        $this->get('/embed/pages/'.basename($path).'?parent=https://m.new.example', ['Sec-Fetch-Dest' => 'iframe', 'Referer' => 'https://m.new.example/'])->assertOk();
        $this->assertEqualsCanonicalizing([self::NEW, 'https://www.new.example', 'https://m.new.example'], $this->unlisted());

        // Allowed, it works and the warning is gone. The old one works as before.
        $this->allow(self::OLD, self::NEW);
        foreach ([self::OLD, self::NEW] as $site) {
            $this->get($promo.'state', ['Origin' => $site])->assertHeader('Access-Control-Allow-Origin', $site);
            $this->assertStringContainsString($site, $this->get('/embed/pages/'.basename($path))->headers->get('Content-Security-Policy'));
        }
        $this->postJson($this->url.'/origins/ignored', ['origin' => 'https://www.new.example'])->assertNoContent();
        $this->assertSame(['https://m.new.example'], $this->unlisted());
        $this->postJson($this->url.'/origins/ignored', ['origin' => 'nonsense'])->assertUnprocessable();
        $this->travel(8)->days();
        $this->assertSame([], $this->unlisted());
    }

    public function test_somebody_who_claims_many_websites_cannot_fill_the_list(): void
    {
        $this->allow(self::OLD);
        $ask = fn ($site) => $this->get("/embed/promo/$this->brand/state", ['Origin' => $site])->assertOk();
        $ask(self::NEW);
        $this->travel(11)->minutes();
        $ask(self::NEW);
        for ($i = 0; $i < 30; $i++) {
            $ask("https://made-up-$i.example");
        }
        $this->assertCount(10, $this->unlisted());
        $this->assertContains(self::NEW, $this->unlisted());
    }

    public function test_kept_answers_let_a_website_outside_the_list_through_now_and_then(): void
    {
        config(['cms.promo_keep' => 3]);
        $this->allow(self::OLD);
        $kept = fn (string $page, array $more) => PromoKept::answer($more + ['REQUEST_METHOD' => 'GET', 'HTTP_HOST' => 'localhost', 'REQUEST_URI' => "/embed/promo/$this->brand/$page"], now()->getTimestampMs());
        foreach (['state' => fn ($site) => ['HTTP_ORIGIN' => $site], 'widget' => fn ($site) => ['HTTP_SEC_FETCH_DEST' => 'iframe', 'HTTP_REFERER' => "$site/en"]] as $page => $from) {
            $visit = function () use ($page) {
                $this->withoutVite()->get("/embed/promo/$this->brand/$page", ['Origin' => self::OLD])->assertOk();
            };
            $visit();
            $this->assertNotNull($kept($page, $from(self::OLD)), $page);
            $this->assertNotNull($kept($page, $from('http://localhost')), $page);
            $site = "https://$page.example";
            $this->assertNull($kept($page, $from($site)), $page);
            $this->assertNotNull($kept($page, $from($site)), $page);
            $this->assertStringNotContainsString($site, implode("\n", $kept($page, $from($site))[0]));
            $this->travel(11)->minutes();
            $visit();
            $this->assertNull($kept($page, $from($site)), $page);
        }
        // A website that has just been allowed gets its answer at once, and not in three seconds.
        $this->allow(self::OLD, 'https://state.example');
        $this->assertNull($kept('state', ['HTTP_ORIGIN' => 'https://state.example']));
        // No more than fifty in a day.
        $this->get("/embed/promo/$this->brand/state", ['Origin' => self::OLD])->assertOk();
        for ($i = $through = 0; $i < 70; $i++) {
            $through += $kept('state', ['HTTP_ORIGIN' => "https://made-up-$i.example"]) === null ? 1 : 0;
        }
        $this->assertLessThanOrEqual(50, $through);
        $this->assertGreaterThan(40, $through);
    }

    public static function full(): array
    {
        return [
            ['https://old.example/en/promotions', '/en/promotions'],
            ['https://old.example', '/'],
            ['https://old.example/', '/'],
            ['https://old.example?a=1#top', '/?a=1#top'],
            ['https://old.example/en?next=https://old.example/x', '/en?next=https://old.example/x'],
            ['https://old.example.evil.example/en', null],
            ['https://old.example:8443/en', null],
            ['https://old.example//evil.example', null],
            ['https://t.me/old.example', null],
            ['/en/promotions', null],
            ['', null],
        ];
    }

    #[DataProvider('full')]
    public function test_the_short_form_opens_the_same_page(string $url, ?string $short): void
    {
        $this->assertSame($short, Websites::shorter($url, [self::NEW, self::OLD]));
    }

    public function test_full_links_to_the_own_websites_become_short_in_one_go(): void
    {
        $this->allow(self::OLD);
        $links = [self::OLD.'/en/promotions', 'https://t.me/support', '/en/sport', self::OLD];
        $live = $this->make('pages', $this->page([$this->section($links)]));
        $this->publish($live);
        $edited = $this->make('pages', $this->page([$this->section([self::OLD.'/en/live'])]));
        $this->publish($edited);
        $changed = $this->section([self::OLD.'/en/live']);
        $changed->content->items[0]->label->en = 'Another word';
        $this->putJson($edited.'/draft', ['document' => $this->page([$changed])], ['If-Match' => $this->getJson($edited.'/draft')->json('etag')])->assertOk();
        $none = $this->make('pages', $this->page([$this->section(['/en/sport'])]));
        $promo = $this->getJson($this->url.'/promo')->assertOk();
        $doc = json_decode($promo->getContent())->document;
        $doc->redeem->url = self::OLD.'/en/casino/popup/promocodes?code={code}';
        $doc->features->list[0]->url = self::OLD.'/en/feature';
        $doc->notices[0]->url = self::OLD.'/en/help';
        $doc->notices[0]->note = [(object) ['runs' => [(object) ['t' => 'Read ', 'a' => self::OLD.'/en/rules'], (object) ['t' => 'this', 'a' => 'https://t.me/x']]]];
        $this->putJson($this->url.'/promo', ['document' => $doc], ['If-Match' => $promo->json('etag')])->assertOk();

        $items = collect($this->getJson($this->url.'/full-links')->assertOk()->json('items'))->keyBy('id');
        $this->assertEqualsCanonicalizing([basename($live), basename($edited), 'promo'], $items->keys()->all());
        $this->assertSame(['/en/promotions', '/'], array_column($items[basename($live)]['links'], 'short'));
        $this->assertSame([true, true], [$items[basename($live)]['live'], $items[basename($live)]['clean']]);
        $this->assertSame([true, false], [$items[basename($edited)]['live'], $items[basename($edited)]['clean']]);
        $this->assertCount(4, $items['promo']['links']);
        // Looking changes nothing.
        $this->assertSame(1, $this->getJson($live.'/draft')->json('version'));

        $changed = $this->postJson($this->url.'/full-links', ['items' => [basename($live), 'promo']])->assertOk()->json('changed');
        $this->assertSame([[basename($live), 2, true]], array_map(fn ($one) => [$one['id'], $one['version'], $one['clean']], $changed));
        $now = json_decode($this->getJson($live.'/draft')->getContent());
        $this->assertSame(['/en/promotions', 'https://t.me/support', '/en/sport', '/'], array_map(fn ($one) => $one->payload->url, $now->document->nodes[0]->actions));
        // Players see it when it is published, and only then.
        $this->withoutVite();
        $page = '/p/'.basename($live);
        $this->assertStringContainsString('old.example\/en\/promotions', $this->get($page)->getContent());
        $this->publish($live, 2);
        $this->assertStringNotContainsString('old.example\/en\/promotions', $this->get($page)->getContent());
        $doc = Promo::of($this->brand)->document;
        $this->assertSame('/en/feature', $doc->features->list[0]->url);
        $this->assertSame(['/en/casino/popup/promocodes?code={code}', '/en/help', '/en/rules', 'https://t.me/x'],
            [$doc->redeem->url, $doc->notices[0]->url, $doc->notices[0]->note[0]->runs[0]->a, $doc->notices[0]->note[0]->runs[1]->a]);
        $this->assertSame([basename($edited)], array_column($this->getJson($this->url.'/full-links')->json('items'), 'id'));
        $this->assertSame(1, $this->getJson($none.'/draft')->json('version'));
        $this->assertSame(1, DB::table('audit')->whereBrand($this->brand)->whereEvent('save pages')->whereTarget(basename($live))->whereVersion(2)->count());

        // A second press does nothing, and other brands stay out of reach.
        $this->postJson($this->url.'/full-links', ['items' => [basename($live), 'promo']])->assertOk()->assertJsonPath('changed', []);
        $this->actingAs(\App\Models\User::factory()->create())->getJson($this->url.'/full-links')->assertNotFound();
        $this->postJson($this->url.'/full-links', ['items' => ['promo']])->assertNotFound();
        $this->postJson($this->url.'/origins/ignored', ['origin' => self::NEW])->assertNotFound();
    }
}
