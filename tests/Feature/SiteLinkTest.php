<?php

namespace Tests\Feature;

use App\Contract;
use App\SiteLink;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\HttpKernel\Exception\HttpException;

/** Short links, such as /en/promotions, which open on the website that the player is on. */
class SiteLinkTest extends BrandCase
{
    private const SITES = ['https://first.example', 'https://second.example'];

    private function allow(array $sites = self::SITES): void
    {
        $this->putJson($this->url.'/origins', ['origins' => $sites])->assertNoContent();
    }

    /** A section whose every link opens this address. */
    private function section(string $url): object
    {
        $node = json_decode(file_get_contents(base_path('contracts/examples/modules/M03_icon_navigation.json')));
        foreach ($node->actions as $action) {
            $action->type = 'open_url';
            $action->target = 'new_tab';
            $action->payload = (object) ['url' => $url];
        }

        return $node;
    }

    private function page(string $url): object
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->footer = (object) ['mode' => 'none'];
        $page->nodes = [$this->section($url)];

        return $page;
    }

    private function snapshot(string $path): object
    {
        $html = $this->get($path)->assertOk()->getContent();
        preg_match('~<script[^>]*id="data"[^>]*>(.*?)</script>~s', $html, $found);

        return json_decode($found[1], flags: JSON_THROW_ON_ERROR);
    }

    public static function bad(): array
    {
        return array_map(fn ($url) => [$url], ['//evil.example', '/\\evil.example', "/\t/evil.example", "/en\n", "/\u{0}x", '/en x', '/a"b', '/a<b',
            'en/promotions', 'kemer.example/en', 'http://kemer.example', 'javascript:alert(1)', 'https://0:password@example.org', '']);
    }

    #[DataProvider('bad')]
    public function test_an_address_that_could_leave_the_website_is_refused_everywhere(string $url): void
    {
        $this->assertFalse(SiteLink::valid($url));
        foreach ([false, true] as $strict) {
            try {
                Contract::check('pages', $this->page($url), $this->brand, $strict);
                $this->fail('Accepted '.json_encode($url));
            } catch (HttpException $e) {
                $this->assertSame(422, $e->getStatusCode());
            }
        }
    }

    public function test_short_and_full_links_are_accepted_in_drafts_and_publications(): void
    {
        foreach (['/', '/en/promotions', '/en/casino?game=1&x={code}#top', '/en/%E1%8D%95', 'https://t.me/support'] as $url) {
            foreach ([false, true] as $strict) {
                Contract::check('pages', $this->page($url), $this->brand, $strict);
                Contract::check('modules', $this->section($url), $this->brand, $strict);
            }
        }
        $this->addToAssertionCount(1);
    }

    public function test_a_page_with_a_short_link_needs_a_website_and_then_names_the_websites_of_the_brand(): void
    {
        $this->withoutVite();
        $path = $this->make('pages', $this->page('/en/promotions'));
        $id = basename($path);
        $this->assertStringContainsString('needs your website', $this->getJson($path.'/publish')->getContent());
        $this->allow();
        $this->assertSame('published', $this->release($path)['status']);
        foreach (['/p/', '/embed/pages/'] as $way) {
            $snapshot = $this->snapshot($way.$id);
            $this->assertSame(self::SITES, $snapshot->websites);
            // The link itself stays short. The browser of the player completes it.
            $this->assertSame('/en/promotions', $snapshot->document->nodes[0]->actions[0]->payload->url);
        }
        // Another main website needs no new publication.
        $this->allow(array_reverse(self::SITES));
        $this->assertSame(array_reverse(self::SITES), $this->snapshot('/p/'.$id)->websites);
        $preview = $this->postJson($path.'/previews')->assertOk()->json('url');
        $this->assertSame(array_reverse(self::SITES), $this->snapshot($preview)->websites);

        // A named place belongs to one website. Its links are complete.
        $placement = (string) Str::uuid();
        DB::table('integrations')->insert(['id' => $placement, 'brand' => $this->brand, 'kind' => 'placements', 'state' => 'active',
            'settings' => json_encode(['name' => 'Spot', 'placement_key' => 'spot', 'exact_origin' => self::SITES[0], 'target_kind' => 'page',
                'target_public_id' => $id, 'initial_height' => 400, 'capabilities' => ['resize', 'open_url']])]);
        $this->assertSame([self::SITES[0]], $this->snapshot("/embed/pages/$id?placement_id=$placement")->websites);
        $live = DB::table('brands')->whereId($this->brand)->value('live');
        $this->getJson("/public/v1/placements/$placement/actions?release_id=$live", ['Origin' => self::SITES[0]])->assertOk()
            ->assertJsonPath('actions.0.payload.url', self::SITES[0].'/en/promotions');
    }

    public function test_the_check_of_a_link_says_where_a_short_one_opens(): void
    {
        $action = ['id' => 'promos', 'type' => 'open_url', 'target' => 'new_tab', 'label' => ['en' => 'Promotions'], 'payload' => ['url' => '/en/promotions']];
        $check = fn () => $this->postJson($this->url.'/destinations/check', $action)->assertOk();
        $check()->assertJsonPath('state', 'unavailable');
        $this->allow();
        $this->assertStringStartsWith('Opens https://first.example/en/promotions, or the same page', $check()->assertJsonPath('state', 'format only')->json('detail'));
    }

    public function test_the_links_of_announcements_and_the_redemption_page_can_be_short(): void
    {
        $this->withoutVite();
        $this->allow();
        $change = function (string $url) {
            $now = $this->getJson($this->url.'/promo')->assertOk();
            $doc = json_decode($now->getContent())->document;
            $doc->notices[0]->enabled = true;
            $doc->notices[0]->url = $url;
            $doc->notices[0]->note = [(object) ['runs' => [(object) ['t' => 'here', 'a' => $url]]]];
            $doc->redeem->url = $url;

            return $this->putJson($this->url.'/promo', ['document' => $doc], ['If-Match' => $now->json('etag')]);
        };
        foreach (self::bad() as [$bad]) {
            if (! str_starts_with($bad, 'https://')) {
                $change($bad)->assertUnprocessable();
            }
        }
        $change('/en/casino/popup/promocodes?code={code}')->assertOk();
        $data = $this->snapshot("/embed/promo/$this->brand/notice/support");
        $this->assertSame(self::SITES, $data->websites);
        $this->assertSame('/en/casino/popup/promocodes?code={code}', $data->infos[0]->button->url);
        $this->assertSame('/en/casino/popup/promocodes?code={code}', $data->redeem->url);
    }
}
