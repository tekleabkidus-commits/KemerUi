<?php

namespace Tests\Feature;

use App\Models\User;
use App\PromoPersonal;
use Illuminate\Support\Facades\DB;

class PromoPersonalTest extends BrandCase
{
    private const SITE = 'https://betting.example';

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2027-02-01T10:00:00Z');
        DB::table('brands')->whereId($this->brand)->update(['origins' => json_encode([self::SITE])]);
    }

    private function row(string $player, string $code, array $more = []): array
    {
        return $more + ['player' => $player, 'code' => $code, 'amount' => 500, 'design' => 'gift'];
    }

    private function upload(array $rows, string $file = 'Players.xlsx')
    {
        return $this->postJson($this->url.'/promo/personal/codes', ['file' => $file, 'rows' => $rows]);
    }

    /** The way the frame on a website asks: a form, from the address of the brand's own frame. */
    private function player(string $player, array $headers = [])
    {
        return $this->post('/embed/promo/'.$this->brand.'/player', ['player' => $player], $headers);
    }

    private function report(string $player, string $code, string $result = 'ok', array $headers = ['Origin' => self::SITE])
    {
        return $this->post('/embed/promo/'.$this->brand.'/redeemed', ['player' => $player, 'code' => $code, 'result' => $result], $headers);
    }

    private function answers(): void
    {
        $now = $this->getJson($this->url.'/promo');
        $doc = json_decode($now->getContent())->document;
        $doc->redeem->answers = [(object) ['text' => 'bonus added', 'result' => 'ok'], (object) ['text' => 'already been used', 'result' => 'used'], (object) ['text' => 'has expired', 'result' => 'expired']];
        $this->putJson($this->url.'/promo', ['document' => $doc], ['If-Match' => $now->json('etag')])->assertOk();
    }

    private function live(string ...$codes): void
    {
        $this->postJson($this->url.'/promo/codes', ['design' => 'ticket', 'amount' => 100, 'codes' => array_map(fn ($code) => ['code' => $code, 'starts_at' => '2027-02-01T09:00:00Z', 'ends_at' => '2027-02-01T18:00:00Z'], array_slice($codes, 0, 1))])->assertOk();
        foreach (array_slice($codes, 1) as $code) {
            $this->postJson($this->url.'/promo/codes', ['design' => 'ticket', 'amount' => 100, 'codes' => [['code' => $code, 'starts_at' => '2027-02-01T09:00:00Z', 'ends_at' => '2027-02-01T19:00:00Z']]])->assertOk();
        }
    }

    public function test_a_file_adds_codes_that_last_seven_days_and_updates_the_same_code(): void
    {
        $this->getJson($this->url.'/promo/personal')->assertOk()->assertJsonPath('enabled', true)->assertJsonPath('days', 7)->assertJsonPath('rows', [])->assertJsonPath('words.vip.chip', 'ለ1% ተጫዋቾች ብቻ');
        $this->upload([
            $this->row('10000001', 'VIP1', ['design' => 'vip', 'message' => 'መልካም ልደት!', 'rule' => 'Rule']),
            $this->row('10000001', 'GEM1', ['design' => 'gem', 'ends_at' => '2027-02-03T07:00:00Z']),
            $this->row('10000002', 'LATER1', ['starts_at' => '2027-02-02T07:00:00Z']),
        ])->assertOk()->assertJsonPath('players', 2)->assertJsonPath('counts', ['soon' => 1, 'wait' => 2])->assertJsonPath('file', 'Players.xlsx')
            ->assertJsonPath('rows.0.code', 'VIP1')->assertJsonPath('rows.0.ends_at', '2027-02-08T10:00:00Z')->assertJsonPath('rows.1.ends_at', '2027-02-03T07:00:00Z')
            ->assertJsonPath('rows.2.ends_at', '2027-02-09T07:00:00Z')->assertJsonPath('rows.2.status', 'soon');
        $this->assertDatabaseHas('audit', ['event' => 'promo.personal_uploaded', 'version' => 3]);
        // A new file: old codes stay, and the same code is changed and not added twice.
        $this->travelTo('2027-02-02T10:00:00Z');
        $this->upload([$this->row('10000001', 'vip1', ['amount' => 900, 'design' => 'vip'])])->assertOk()->assertJsonPath('found', 3)->assertJsonPath('rows.0.amount', 900);
        $this->player('10000001')->assertJsonCount(2, 'mine')->assertJsonPath('mine.0.code', 'GEM1')->assertJsonPath('mine.1.amount', 900)->assertJsonPath('mine.1.ends_at', '2027-02-09T10:00:00Z');
        $this->getJson($this->url.'/promo/personal?q=0002')->assertJsonPath('found', 1)->assertJsonPath('rows.0.code', 'LATER1');
        $this->getJson($this->url.'/promo/personal?q=GEM')->assertJsonPath('found', 1);
        $this->getJson($this->url.'/promo/personal?q=%25')->assertJsonPath('found', 0);
        // After its days a code is gone, for the player and in the counts.
        $this->travelTo('2027-02-09T10:00:00Z');
        $this->player('10000001')->assertJsonPath('mine', [])->assertJsonPath('own', false);
        $this->getJson($this->url.'/promo/personal')->assertJsonPath('counts', ['end' => 3]);
        // Player IDs are not kept longer than they are of use.
        $this->travelTo('2027-06-01T10:00:00Z');
        $this->upload([$this->row('10000003', 'NEW1')])->assertJsonPath('found', 1);
    }

    public function test_a_file_with_mistakes_changes_nothing(): void
    {
        foreach ([
            [], [$this->row('', 'A')], [$this->row('has space', 'A')], [$this->row('10000001', 'A B')], [$this->row('10000001', str_repeat('A', 25))],
            [$this->row('10000001', 'A', ['amount' => 0])], [$this->row('10000001', 'A', ['design' => 'gold'])], [$this->row('10000001', 'OK1'), $this->row('10000002', 'ok1')],
            [$this->row('10000001', 'A', ['starts_at' => '2027-02-03T10:00:00Z', 'ends_at' => '2027-02-02T10:00:00Z'])], [$this->row('10000001', 'A', ['ends_at' => '2027-01-01T10:00:00Z'])],
            [$this->row('10000001', 'A', ['ends_at' => 'tomorrow'])], [$this->row('10000001', 'A', ['message' => str_repeat('x', 61)])],
        ] as $i => $rows) {
            $this->assertSame(422, $this->upload($rows)->status(), 'case '.$i);
        }
        $this->assertSame(0, DB::table('promo_players')->count());
    }

    public function test_the_list_is_seen_only_by_people_who_may_publish(): void
    {
        $this->upload([$this->row('10000001', 'SECRET1')])->assertOk();
        $id = DB::table('promo_players')->value('id');
        foreach (['Administrator' => true, 'Publisher' => true, 'Editor' => false, 'Viewer' => false] as $role => $may) {
            $user = User::factory()->create();
            DB::table('members')->insert(['staff' => $user->id, 'brand' => $this->brand, 'role' => $role]);
            $this->actingAs($user);
            $seen = $this->getJson($this->url.'/promo/personal')->assertOk();
            $this->assertSame($may, str_contains($seen->getContent(), 'SECRET1'), $role);
            if (! $may) {
                $this->assertStringNotContainsString('10000001', $seen->getContent());
                $this->assertStringNotContainsString('Players.xlsx', $seen->getContent());
                $this->upload([$this->row('10000001', 'X')])->assertForbidden();
                $this->deleteJson($this->url.'/promo/personal/codes/'.$id)->assertForbidden();
                $this->putJson($this->url.'/promo/personal', ['enabled' => false, 'days' => 7, 'words' => $seen->json('words')], ['If-Match' => $seen->json('etag')])->assertForbidden();
            }
        }
        $this->actingAs(User::factory()->create());
        $this->getJson($this->url.'/promo/personal')->assertNotFound();
        $this->upload([$this->row('10000001', 'X')])->assertNotFound();
        auth()->logout();
        $this->getJson($this->url.'/promo/personal')->assertUnauthorized();
        // No public address holds the list, or says who is in it.
        foreach (['state', 'view', 'widget', 'own'] as $page) {
            $text = $this->get('/embed/promo/'.$this->brand.'/'.$page)->assertOk()->getContent();
            $this->assertStringNotContainsString('SECRET1', $text, $page);
            $this->assertStringNotContainsString('10000001', $text, $page);
        }
        // Another brand has a list of its own.
        $this->actingAs($this->owner);
        $other = $this->brandFor($this->owner);
        $this->deleteJson('/api/v1/studio/brands/'.$other.'/promo/personal/codes/'.$id)->assertNotFound();
        $this->post('/embed/promo/'.$other.'/player', ['player' => '10000001'])->assertJsonPath('mine', []);
    }

    public function test_the_words_the_days_and_the_switch(): void
    {
        $this->upload([$this->row('10000001', 'GIFT1')])->assertOk();
        $now = $this->getJson($this->url.'/promo/personal');
        $body = $now->json();
        $body = ['enabled' => true, 'days' => 3, 'words' => $body['words']];
        $body['words']['gift']['title'] = 'አዲስ ርዕስ';
        $save = fn (array $body, string $etag) => $this->putJson($this->url.'/promo/personal', $body, ['If-Match' => $etag]);
        $this->putJson($this->url.'/promo/personal', $body)->assertStatus(428);
        $save(['days' => 61] + $body, $now->json('etag'))->assertUnprocessable();
        $save(['words' => ['vip' => $body['words']['vip']]] + $body, $now->json('etag'))->assertUnprocessable();
        $save($body, $now->json('etag'))->assertOk()->assertJsonPath('days', 3);
        $save($body, $now->json('etag'))->assertStatus(412);
        $this->player('10000001')->assertJsonPath('mine.0.words.title', 'አዲስ ርዕስ')->assertJsonPath('mine.0.ends_at', '2027-02-08T10:00:00Z');
        $this->upload([$this->row('10000002', 'GIFT2')])->assertJsonPath('rows.0.ends_at', '2027-02-04T10:00:00Z');
        $save(['enabled' => false] + $body, $this->getJson($this->url.'/promo/personal')->json('etag'))->assertOk();
        $this->assertDatabaseHas('audit', ['event' => 'promo.personal_off']);
        $this->player('10000001')->assertJsonPath('mine', [])->assertJsonPath('own', false);
    }

    public function test_a_player_gets_only_the_own_codes_and_only_from_this_website(): void
    {
        $this->live('ALL1');
        $this->upload([$this->row('10000001', 'MINE1', ['design' => 'vip']), $this->row('10000002', 'OTHER1'), $this->row('10000001', 'SOON1', ['starts_at' => '2027-02-01T12:00:00Z'])])->assertOk();
        $mine = $this->player('10000001', ['Origin' => self::SITE])->assertOk()->assertHeader('Access-Control-Allow-Origin', self::SITE)->assertHeader('X-Robots-Tag', 'noindex')
            ->assertJsonCount(1, 'mine')->assertJsonPath('mine.0.code', 'MINE1')->assertJsonPath('mine.0.player', '10000001')->assertJsonPath('views.0.code', 'ALL1')->assertJsonPath('done', [])
            // It looks again when the next code of this player starts.
            ->assertJsonPath('changes_at', '2027-02-01T12:00:00Z');
        $this->assertStringContainsString('no-store', $mine->headers->get('Cache-Control'));
        foreach (['OTHER1', 'SOON1', '10000002'] as $secret) {
            $this->assertStringNotContainsString($secret, $mine->getContent());
        }
        $this->player('10000099')->assertOk()->assertJsonPath('mine', [])->assertJsonPath('views.0.code', 'ALL1');
        $this->player('10000001', ['Origin' => 'https://other.example'])->assertForbidden();
        foreach (['', 'a b', '1', str_repeat('1', 33), "10000001\n"] as $bad) {
            $this->player($bad)->assertUnprocessable();
        }
        $this->get('/embed/promo/'.$this->brand.'/player?player=10000001')->assertStatus(405);
        $this->travelTo('2027-02-01T12:00:00Z');
        $this->player('10000001')->assertJsonCount(2, 'mine');
    }

    public function test_nobody_can_go_through_the_player_ids(): void
    {
        $this->upload([$this->row('20000060', 'FAR1')])->assertOk();
        for ($i = 0; $i < 60; $i++) {
            $this->player((string) (20000000 + $i))->assertOk();
        }
        $this->player('20000060')->assertStatus(429);
        // The same player can ask again, and another phone at the same address too.
        $this->player('20000000')->assertOk();
        $this->player('20000060', ['User-Agent' => 'Another phone'])->assertOk()->assertJsonPath('mine.0.code', 'FAR1');
        $this->getJson($this->url.'/promo/personal')->assertJsonPath('stopped', 1);
        // A new name for the browser every time does not help for long.
        $last = 0;
        for ($i = 0; $i < 300 && $last !== 429; $i++) {
            $last = $this->player((string) (30000000 + $i), ['User-Agent' => 'Phone '.intdiv($i, 50)])->status();
        }
        $this->assertSame(429, $last);
        $this->travel(61)->minutes();
        $this->player('30000999')->assertOk();
    }

    public function test_a_redeemed_code_is_gone_for_that_player_on_every_device(): void
    {
        $this->live('ALL1', 'ALL2');
        $this->upload([$this->row('10000001', 'MINE1'), $this->row('10000002', 'YOURS1')])->assertOk();
        // Without the website's own words nothing counts.
        $this->report('10000001', 'MINE1')->assertUnprocessable();
        $this->answers();
        $this->report('10000001', 'mine1')->assertNoContent()->assertHeader('Access-Control-Allow-Origin', self::SITE);
        $this->player('10000001')->assertJsonPath('mine', [])->assertJsonCount(2, 'views');
        $this->getJson($this->url.'/promo/personal')->assertJsonPath('counts.ok', 1);
        // A code for everybody goes away for one player only.
        $this->report('10000001', 'ALL1')->assertNoContent();
        $this->report('10000001', 'ALL1')->assertNoContent();
        $done = $this->player('10000001')->json('done');
        $this->assertSame([DB::table('promo_codes')->whereCode('ALL1')->value('id')], $done);
        $this->player('10000002')->assertJsonPath('done', [])->assertJsonPath('mine.0.code', 'YOURS1');
        $this->get('/embed/promo/'.$this->brand.'/view')->assertJsonCount(2, 'views');
        // Player 1 has given the code of player 2 away: whoever redeems it first gets it.
        $this->report('10000003', 'YOURS1')->assertNoContent();
        $this->player('10000002')->assertJsonPath('mine', []);
        // What is redeemed stays so, whatever is said later, and the Studio can show it again.
        $this->report('10000001', 'MINE1', 'used')->assertNoContent();
        $id = DB::table('promo_players')->whereCode('MINE1')->first();
        $this->assertSame('ok', $id->state);
        $this->postJson($this->url.'/promo/personal/codes/'.$id->id)->assertOk();
        $this->player('10000001')->assertJsonPath('mine.0.code', 'MINE1');
        $this->deleteJson($this->url.'/promo/personal/codes/'.$id->id)->assertOk()->assertJsonPath('found', 1);
        $this->player('10000001')->assertJsonPath('mine', []);
        // The same code in a new file does not come back to life by itself.
        $this->upload([$this->row('10000002', 'YOURS1')])->assertOk();
        $this->player('10000002')->assertJsonPath('mine', []);
    }

    public function test_false_reports_do_little_and_tell_nothing(): void
    {
        $this->live('ALL1');
        $this->answers();
        $this->upload([$this->row('10000001', 'MINE1')])->assertOk();
        $this->report('10000001', 'MINE1', 'ok', ['Origin' => 'https://other.example'])->assertForbidden();
        $this->report('10000001', 'MINE1', 'fail')->assertUnprocessable();
        $this->report('10000001', 'has space')->assertUnprocessable();
        // A report about somebody else touches only the codes that it spells out.
        $this->report('10000009', 'ALL1')->assertNoContent();
        $this->player('10000001')->assertJsonPath('mine.0.code', 'MINE1')->assertJsonPath('done', []);
        // Guessing looks the same as knowing, and ends soon.
        for ($i = 0; $i < 20; $i++) {
            $this->report('10000001', 'GUESS'.$i)->assertNoContent();
        }
        $this->report('10000001', 'MINE1')->assertStatus(429);
        $this->player('10000001')->assertJsonPath('mine.0.code', 'MINE1');
        $this->assertSame(1, DB::table('promo_redeemed')->count());
        $this->assertGreaterThan(0, $this->getJson($this->url.'/promo/personal')->json('stopped'));
    }

    public function test_the_ready_words_fit_their_own_limits(): void
    {
        $now = $this->getJson($this->url.'/promo/personal');
        $this->putJson($this->url.'/promo/personal', ['enabled' => true, 'days' => 7, 'words' => $now->json('words')], ['If-Match' => $now->json('etag')])->assertOk();
        $this->assertSame(1, PromoPersonal::of($this->brand)->version);
    }
}
