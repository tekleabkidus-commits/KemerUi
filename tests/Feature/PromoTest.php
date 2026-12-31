<?php

namespace Tests\Feature;

use App\Models\User;
use App\Promo;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class PromoTest extends BrandCase
{
    private const SITE = 'https://betting.example';

    protected function setUp(): void
    {
        parent::setUp();
        // 13:00 in Ethiopia, on a day without a holiday.
        $this->travelTo('2027-02-01T10:00:00Z');
        DB::table('brands')->whereId($this->brand)->update(['origins' => json_encode([self::SITE])]);
    }

    private function member(string $role): User
    {
        $user = User::factory()->create();
        DB::table('members')->insert(['staff' => $user->id, 'brand' => $this->brand, 'role' => $role]);

        return $user;
    }

    private function slot(string $code, string $from, string $to): array
    {
        return ['code' => $code, 'starts_at' => $from, 'ends_at' => $to];
    }

    private function add(array $slots, array $look = [])
    {
        return $this->postJson($this->url.'/promo/codes', $look + ['codes' => $slots, 'amount' => 100, 'design' => 'ticket', 'rule' => 'r1', 'own_rule' => null]);
    }

    /** Change the settings the way the Studio does. */
    private function change(callable $change, ?string $etag = null)
    {
        $now = $this->getJson($this->url.'/promo')->assertOk();
        $doc = json_decode($now->getContent())->document;
        $change($doc);

        return $this->putJson($this->url.'/promo', ['document' => $doc], ['If-Match' => $etag ?? $now->json('etag')]);
    }

    private function open(string $page, array $headers = [])
    {
        return $this->get('/embed/promo/'.$this->brand.'/'.$page, $headers);
    }

    public function test_a_brand_starts_with_ten_designs_and_saves_whole_settings_by_version(): void
    {
        $start = $this->getJson($this->url.'/promo')->assertOk()->assertHeader('ETag', '"v0"')
            ->assertJsonCount(10, 'document.designs')->assertJsonPath('document.notice.enabled', false)
            ->assertJsonPath('document.notice.account', '')->assertJsonPath('codes', []);
        $this->putJson($this->url.'/promo', ['document' => $start->json('document')])->assertStatus(428);
        $this->change(fn ($doc) => $doc->rules[0]->text = 'አዲስ ደንብ')->assertOk()->assertJsonPath('version', 1)->assertJsonPath('document.rules.0.text', 'አዲስ ደንብ');
        $this->change(fn ($doc) => $doc->enabled = false, '"v0"')->assertStatus(412);
        $this->change(fn ($doc) => $doc->enabled = false)->assertOk()->assertHeader('ETag', '"v2"');
        $this->assertDatabaseHas('audit', ['brand' => $this->brand, 'event' => 'promo.off', 'version' => 2]);
        // A second brand of the same owner has its own.
        $other = $this->brandFor($this->owner);
        $this->getJson('/api/v1/studio/brands/'.$other.'/promo')->assertOk()->assertJsonPath('version', 0);
    }

    public function test_only_people_who_may_publish_change_promos_and_see_codes_before_they_start(): void
    {
        $this->add([$this->slot('LIVE1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z'), $this->slot('LATER1', '2027-02-01T11:00:00Z', '2027-02-01T12:00:00Z')])->assertOk();
        $row = $this->getJson($this->url.'/promo')->json('codes.1');
        $body = $this->slot('NEW', '2027-02-02T09:00:00Z', '2027-02-02T10:00:00Z') + ['design' => 'ticket'];
        foreach (['Administrator' => true, 'Publisher' => true, 'Editor' => false, 'Viewer' => false] as $role => $may) {
            $this->actingAs($this->member($role));
            $seen = $this->getJson($this->url.'/promo')->assertOk()->assertJsonPath('codes.0.code', 'LIVE1');
            $this->assertSame($may ? 'LATER1' : null, $seen->json('codes.1.code'), $role);
            if (! $may) {
                $this->assertStringNotContainsString('LATER1', $seen->getContent());
                $this->change(fn ($doc) => $doc->enabled = false)->assertForbidden();
                $this->add([$this->slot('X', '2027-02-02T09:00:00Z', '2027-02-02T10:00:00Z')])->assertForbidden();
                $this->putJson($this->url.'/promo/codes/'.$row['id'], $body, ['If-Match' => $row['etag']])->assertForbidden();
                $this->deleteJson($this->url.'/promo/codes/'.$row['id'], [], ['If-Match' => $row['etag']])->assertForbidden();
            } else {
                $this->change(fn ($doc) => $doc->messages->soon = $role)->assertOk();
            }
        }
        $this->actingAs(User::factory()->create());
        $this->getJson($this->url.'/promo')->assertNotFound();
        $this->add([$this->slot('X', '2027-02-02T09:00:00Z', '2027-02-02T10:00:00Z')])->assertNotFound();
        auth()->logout();
        $this->getJson($this->url.'/promo')->assertUnauthorized();
        $this->assertSame(2, DB::table('promo_codes')->count());
    }

    public function test_codes_never_overlap_and_wrong_input_changes_nothing(): void
    {
        $this->add([$this->slot('A', '2027-02-01T11:00:00Z', '2027-02-01T12:00:00Z'), $this->slot('B', '2027-02-01T12:00:00Z', '2027-02-01T13:00:00Z')])->assertOk()->assertJsonCount(2, 'codes');
        $this->add([$this->slot('C', '2027-02-01T12:30:00Z', '2027-02-01T14:00:00Z')])->assertStatus(409);
        $this->add([$this->slot('C', '2027-02-01T10:00:00Z', '2027-02-01T18:00:00Z')])->assertStatus(409);
        // All or nothing: the first of these is free, the second is not.
        $this->add([$this->slot('C', '2027-02-01T14:00:00Z', '2027-02-01T15:00:00Z'), $this->slot('D', '2027-02-01T14:30:00Z', '2027-02-01T16:00:00Z')])->assertStatus(409);
        foreach ([
            [$this->slot('HAS SPACE', '2027-02-02T09:00:00Z', '2027-02-02T10:00:00Z')],
            [$this->slot(str_repeat('A', 25), '2027-02-02T09:00:00Z', '2027-02-02T10:00:00Z')],
            [$this->slot('A', '2027-02-02T10:00:00Z', '2027-02-02T10:00:00Z')],
            [$this->slot('A', '2027-01-02T09:00:00Z', '2027-01-02T10:00:00Z')],
            [$this->slot('A', 'tomorrow', '2027-02-02T10:00:00Z')],
            [],
        ] as $slots) {
            $this->add($slots)->assertUnprocessable();
        }
        $free = [$this->slot('A', '2027-02-02T09:00:00Z', '2027-02-02T10:00:00Z')];
        $this->add($free, ['design' => 'unknown'])->assertUnprocessable();
        $this->add($free, ['rule' => 'unknown'])->assertUnprocessable();
        $this->add($free, ['amount' => 0])->assertUnprocessable();
        $rows = $this->getJson($this->url.'/promo')->assertJsonCount(2, 'codes')->json('codes');
        // Times are the same moment in every notation.
        $edit = $this->url.'/promo/codes/'.$rows[1]['id'];
        $body = $this->slot('B2', '2027-02-01T14:30:00+03:00', '2027-02-01T16:00:00+03:00') + ['design' => 'cash', 'amount' => null, 'rule' => null, 'own_rule' => 'ለዚህ ኮድ ብቻ'];
        $this->putJson($edit, $body)->assertStatus(428);
        $this->putJson($edit, $body, ['If-Match' => $rows[1]['etag']])->assertStatus(409);
        $body['starts_at'] = '2027-02-01T15:00:00+03:00';
        $this->putJson($edit, $body, ['If-Match' => $rows[1]['etag']])->assertOk()->assertJsonPath('codes.1.starts_at', '2027-02-01T12:00:00Z')
            ->assertJsonPath('codes.1.own_rule', 'ለዚህ ኮድ ብቻ')->assertJsonPath('codes.1.version', 2);
        $this->putJson($edit, $body, ['If-Match' => $rows[1]['etag']])->assertStatus(412);
        $this->deleteJson($edit, [], ['If-Match' => '"v2"'])->assertOk()->assertJsonCount(1, 'codes');
        $this->travelTo('2027-02-01T12:00:00Z');
        $this->putJson($this->url.'/promo/codes/'.$rows[0]['id'], ['ends_at' => '2027-02-01T18:00:00Z'] + $rows[0], ['If-Match' => $rows[0]['etag']])->assertStatus(409);
    }

    public function test_codes_change_by_the_clock_of_the_server_and_a_later_code_never_leaves_it(): void
    {
        $this->add([$this->slot('FIRST1', '2027-02-01T11:00:00Z', '2027-02-01T12:00:00Z'), $this->slot('SECOND2', '2027-02-01T12:00:00Z', '2027-02-01T13:00:00Z')], ['amount' => 250])->assertOk();
        $later = DB::table('promo_codes')->pluck('id', 'code');
        $answers = fn () => implode("\n", array_map(fn ($page) => $this->open($page, ['Origin' => self::SITE])->getContent(), ['widget', 'view', 'state', 'popup', 'notice']));
        $all = $answers();
        foreach (['FIRST1', 'SECOND2', ...$later->values()] as $secret) {
            $this->assertStringNotContainsString($secret, $all);
        }
        $this->open('view')->assertOk()->assertJsonPath('view.kind', 'soon')->assertJsonPath('view.starts_at', '2027-02-01T11:00:00Z')
            ->assertJsonPath('view.amount', 250)->assertJsonPath('changes_at', '2027-02-01T11:00:00Z')->assertJsonPath('now', '2027-02-01T10:00:00.000Z');
        $this->open('state')->assertOk()->assertJsonPath('popups', [])->assertJsonPath('code', null);
        $this->open('popup')->assertStatus(410);

        $this->travelTo('2027-02-01T11:00:00Z');
        $this->open('view')->assertJsonPath('view.code', 'FIRST1')->assertJsonPath('view.ends_at', '2027-02-01T12:00:00Z')->assertJsonPath('view.rule', 'ባለፉት 3 ወራት ውስጥ ቢያንስ 100 ብር ዲፖዚት ላደረጉ ብቻ');
        $this->open('popup')->assertOk()->assertSee('FIRST1');
        $this->assertStringNotContainsString('SECOND2', $all = $answers());
        $this->assertStringNotContainsString($later['SECOND2'], $all);
        $this->open('state')->assertJsonPath('code', 'FIRST1')->assertJsonPath('popups', [['id' => $later['FIRST1'], 'once' => true, 'page' => '/popup']]);

        $this->travelTo('2027-02-01T11:59:59Z');
        $this->open('view')->assertJsonPath('view.code', 'FIRST1');
        $this->travelTo('2027-02-01T12:00:00Z');
        $this->open('view')->assertJsonPath('view.code', 'SECOND2');
        $this->assertStringNotContainsString('FIRST1', $answers());
        $this->travelTo('2027-02-01T13:00:00Z');
        $this->open('view')->assertJsonPath('view.kind', 'empty')->assertJsonPath('view.title', 'አጓጊ ቦነሶች በቅርብ ቀን');
        $this->open('state')->assertJsonPath('popups', []);
    }

    public function test_switches_holidays_and_the_amount_before_a_code_starts(): void
    {
        $this->add([$this->slot('NOW1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z'), $this->slot('NEXT1', '2027-02-01T20:00:00Z', '2027-02-02T11:00:00Z')])->assertOk();
        $this->change(fn ($doc) => $doc->enabled = false)->assertOk();
        $this->open('view')->assertJsonPath('view.kind', 'empty');
        $this->open('state')->assertJsonPath('popups', [])->assertJsonPath('code', null);
        $this->change(function ($doc) {
            $doc->enabled = true;
            $doc->settings->show_amount_before = false;
        })->assertOk();
        // One code can be off by itself. The next one is then what players wait for.
        $row = $this->getJson($this->url.'/promo')->json('codes.0');
        $this->putJson($this->url.'/promo/codes/'.$row['id'], ['enabled' => false] + $row, ['If-Match' => $row['etag']])->assertOk()->assertJsonPath('codes.0.enabled', false);
        $this->open('view')->assertJsonPath('view.kind', 'soon')->assertJsonPath('view.amount', null);
        // Its time stays taken, so that it can be switched on again.
        $this->add([$this->slot('OTHER', '2027-02-01T10:00:00Z', '2027-02-01T10:30:00Z')])->assertStatus(409);
        // A holiday lasts from midnight to midnight in Ethiopia, and a live code comes before it.
        $this->change(function ($doc) {
            $doc->holidays[0]->from = $doc->holidays[0]->to = '2027-02-02';
        })->assertOk();
        $this->open('view')->assertJsonPath('changes_at', '2027-02-01T20:00:00Z');
        $this->travelTo('2027-02-01T20:59:59Z');
        $this->open('view')->assertJsonPath('view.code', 'NEXT1');
        $this->travelTo('2027-02-02T11:00:00Z');
        $this->open('view')->assertJsonPath('view.kind', 'holiday')->assertJsonPath('view.title', 'መልካም ገና!')->assertJsonPath('changes_at', '2027-02-02T21:00:00Z');
        $this->travelTo('2027-02-02T21:00:00Z');
        $this->open('view')->assertJsonPath('view.kind', 'empty');
    }

    public function test_the_notice_needs_an_account_before_it_can_be_switched_on(): void
    {
        $this->change(fn ($doc) => $doc->notice->enabled = true)->assertUnprocessable()->assertJsonPath('message', 'Type the new Telegram account before you switch the notice on.');
        $this->change(function ($doc) {
            $doc->notice->account = 'not a name';
        })->assertUnprocessable();
        $this->open('notice')->assertStatus(410);
        $this->change(function ($doc) {
            $doc->notice->account = 'Test_support1';
            $doc->notice->enabled = true;
        })->assertOk();
        $this->assertDatabaseHas('audit', ['event' => 'promo.notice_on']);
        $this->open('notice')->assertOk()->assertSee('Test_support1');
        $first = $this->open('state')->assertJsonCount(1, 'popups')->assertJsonPath('popups.0.page', '/notice')->assertJsonPath('popups.0.once', false)->json('popups.0.id');
        // It does not depend on the promos, and it opens before them.
        $this->change(fn ($doc) => $doc->enabled = false)->assertOk();
        $this->open('state')->assertJsonPath('popups.0.id', $first);
        $this->change(function ($doc) {
            $doc->enabled = true;
            $doc->notice->text = 'አዲስ ጽሑፍ';
            $doc->notice->popup = 'once';
        })->assertOk();
        $this->add([$this->slot('NOW1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z')])->assertOk();
        $popups = $this->open('state')->assertJsonCount(2, 'popups')->assertJsonPath('popups.0.once', true)->assertJsonPath('popups.1.page', '/popup')->json('popups');
        $this->assertNotSame($first, $popups[0]['id'], 'a changed notice shows again');
        $this->change(fn ($doc) => $doc->notice->account = '')->assertUnprocessable();
    }

    public function test_designs_and_rules_in_use_stay_and_bad_settings_are_refused(): void
    {
        $this->add([$this->slot('NOW1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z')], ['design' => 'clock', 'rule' => 'r2'])->assertOk();
        $drop = fn ($list, $id) => function ($doc) use ($list, $id) {
            $doc->$list = array_values(array_filter($doc->$list, fn ($one) => $one->id !== $id));
        };
        $this->change($drop('designs', 'clock'))->assertUnprocessable();
        $this->change($drop('designs', 'ticket'))->assertUnprocessable();
        $this->change($drop('designs', 'timket'))->assertUnprocessable();
        $this->change($drop('rules', 'r2'))->assertUnprocessable();
        $this->change($drop('designs', 'coffee'))->assertOk();
        $this->change($drop('rules', 'r1'))->assertOk();
        foreach ([
            fn ($doc) => $doc->designs[0]->colors->background = 'red;background:url(//x)',
            fn ($doc) => $doc->designs[0]->shape = 'x" onclick="',
            fn ($doc) => $doc->designs[0]->image = (string) Str::uuid(),
            fn ($doc) => $doc->designs[] = clone $doc->designs[0],
            fn ($doc) => $doc->messages->soon = '   ',
            fn ($doc) => $doc->holidays[0]->from = '2027-02-30',
            fn ($doc) => $doc->holidays[0]->to = '2026-01-01',
            fn ($doc) => $doc->redeem->url = 'javascript:alert(1)',
            fn ($doc) => $doc->redeem->url = 'http://betting.example/',
            fn ($doc) => $doc->redeem->route = '/en/account/withdraw',
            fn ($doc) => $doc->redeem->mode = 'here',
            fn ($doc) => $doc->unknown = true,
        ] as $i => $bad) {
            $this->assertSame(422, $this->change($bad)->status(), 'case '.$i);
        }
        // After the code has ended nothing holds its design.
        $this->travelTo('2027-02-01T11:00:00Z');
        $this->change($drop('designs', 'clock'))->assertOk();
    }

    public function test_only_allowed_websites_show_the_frames_and_search_engines_leave_them_out(): void
    {
        $this->add([$this->slot('NOW1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z')])->assertOk();
        auth()->logout();
        foreach (['widget', 'popup'] as $page) {
            $answer = $this->open($page)->assertOk()->assertHeader('X-Robots-Tag', 'noindex')->assertSee('noindex')->assertCookieMissing(config('session.cookie'));
            $this->assertStringContainsString("frame-ancestors 'self' ".self::SITE.';', $answer->headers->get('Content-Security-Policy'));
            $this->assertStringContainsString('no-store', $answer->headers->get('Cache-Control'));
        }
        $this->open('state', ['Origin' => self::SITE])->assertHeader('Access-Control-Allow-Origin', self::SITE)->assertHeader('Vary', 'Origin')->assertHeader('X-Robots-Tag', 'noindex')
            ->assertJsonPath('redeem.box', 'input[name="promoCode"]');
        $this->assertNull($this->open('state', ['Origin' => 'https://other.example'])->headers->get('Access-Control-Allow-Origin'));
        $this->get('/embed/promo/'.Str::uuid().'/widget')->assertNotFound();
        DB::table('brands')->whereId($this->brand)->update(['archived_at' => now()]);
        $this->open('widget')->assertNotFound();
        $this->open('state')->assertNotFound();
    }

    public function test_a_picture_of_a_design_is_public_only_while_the_design_uses_it(): void
    {
        Storage::fake();
        $id = (string) Str::uuid();
        Storage::put("variants/$id/0", 'picture');
        DB::table('media')->insert(['id' => $id, 'brand' => $this->brand, 'name' => 'Own', 'mime' => 'image/webp', 'state' => 'ready',
            'variants' => json_encode([['file' => 0, 'type' => 'image/webp', 'width' => 640]])]);
        $anyone = function () use ($id) {
            auth()->logout();
            $status = $this->get("/media/$id/0")->getStatusCode();
            $this->actingAs($this->owner);

            return $status;
        };
        $this->assertSame(404, $anyone());
        $this->change(fn ($doc) => $doc->designs[0]->image = $id)->assertOk();
        $this->assertSame(200, $anyone());
        $this->open('view')->assertJsonPath('view.design.image', "/media/$id/0");
        $this->postJson($this->url."/media/$id/archive")->assertStatus(409);
        $this->change(fn ($doc) => $doc->designs[0]->image = null)->assertOk();
        $this->assertSame(404, $anyone());
        $this->postJson($this->url."/media/$id/archive")->assertNoContent();
    }

    public function test_a_page_holds_only_the_place_of_the_widget(): void
    {
        $this->add([$this->slot('NOW1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z')])->assertOk();
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->nodes = [(object) ['id' => 'promo', 'kind' => 'promo_widget']];
        $path = $this->make('pages', $page);
        $live = $this->postJson($path.'/publish', ['version' => 1], ['Idempotency-Key' => (string) Str::uuid()]);
        $live->assertOk()->assertJsonPath('status', 'published');
        $html = $this->get('/embed/pages/'.basename($path))->assertOk()->getContent();
        $this->assertStringContainsString('promo_widget', $html);
        $this->assertStringContainsString($this->brand, $html);
        $this->assertStringNotContainsString('NOW1', $html);
        // The page has no way to change the widget.
        $page->nodes = [(object) ['id' => 'promo', 'kind' => 'promo_widget', 'code' => 'MINE']];
        $this->postJson($this->url.'/pages', ['name' => 'Other', 'document' => $page])->assertUnprocessable();
    }

    public function test_the_ready_settings_follow_their_own_contract(): void
    {
        $doc = Promo::defaults();
        \App\Contract::schema('promo', $doc);
        $this->assertSame('', $doc->notice->account);
        $this->assertFalse($doc->notice->enabled);
    }
}
