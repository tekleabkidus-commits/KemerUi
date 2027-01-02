<?php

namespace Tests\Feature;

use App\Models\User;
use App\PromoKept;
use App\PromoPersonal;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class PromoPersonalTest extends BrandCase
{
    private const SITE = 'https://betting.example';

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2027-02-01T10:00:00Z');
        DB::table('brands')->whereId($this->brand)->update(['origins' => json_encode([self::SITE])]);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory(storage_path("framework/cache/promo/$this->brand"));
        File::deleteDirectory(storage_path("framework/cache/promo-asks/$this->brand.p"));
        File::delete(glob(storage_path("framework/cache/promo-asks/$this->brand.*")));
        parent::tearDown();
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

    private function answers(array $words = [], bool $dialog = false): void
    {
        $now = $this->getJson($this->url.'/promo');
        $doc = json_decode($now->getContent())->document;
        $doc->redeem->dialog = $dialog;
        $doc->redeem->answers = array_map(fn ($text, $result) => (object) compact('text', 'result'), array_keys($words), $words);
        $this->putJson($this->url.'/promo', ['document' => $doc], ['If-Match' => $now->json('etag')])->assertOk();
    }

    private function live(string ...$codes): void
    {
        $this->postJson($this->url.'/promo/codes', ['design' => 'ticket', 'amount' => 100, 'enabled' => true, 'codes' => array_map(fn ($code) => ['code' => $code, 'starts_at' => '2027-02-01T09:00:00Z', 'ends_at' => '2027-02-01T18:00:00Z'], array_slice($codes, 0, 1))])->assertOk();
        foreach (array_slice($codes, 1) as $code) {
            $this->postJson($this->url.'/promo/codes', ['design' => 'ticket', 'amount' => 100, 'enabled' => true, 'codes' => [['code' => $code, 'starts_at' => '2027-02-01T09:00:00Z', 'ends_at' => '2027-02-01T19:00:00Z']]])->assertOk();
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
        $this->assertSame('{amount} ብር ስጠኝ', $body['words']['gift']['button']);
        $body['words']['gift']['title'] = 'አዲስ ርዕስ';
        // Saved before the button got its new words.
        $body['words']['gift']['button'] = '{amount} ብር ሪደም ያድርጉ';
        $body['words']['vip']['button'] = '{amount} ብር ይውሰዱ';
        $body['words']['gift'] += ['background' => '#102030', 'button_color' => '#FF8800', 'backdrop' => 'money'];
        $save = fn (array $body, string $etag) => $this->putJson($this->url.'/promo/personal', $body, ['If-Match' => $etag]);
        $this->putJson($this->url.'/promo/personal', $body)->assertStatus(428);
        $save(['days' => 61] + $body, $now->json('etag'))->assertUnprocessable();
        $save(['words' => ['vip' => $body['words']['vip']]] + $body, $now->json('etag'))->assertUnprocessable();
        foreach ([['background' => 'red'], ['background' => '#102030;x:y'], ['backdrop' => 'rockets'], ['size' => '9']] as $wrong) {
            $words = $body['words'];
            $words['gift'] = array_merge($words['gift'], $wrong);
            $save(['words' => $words] + $body, $now->json('etag'))->assertUnprocessable();
        }
        $save($body, $now->json('etag'))->assertOk()->assertJsonPath('days', 3);
        $save($body, $now->json('etag'))->assertStatus(412);
        $this->getJson($this->url.'/promo/personal')->assertJsonPath('words.vip.button', '{amount} ብር ይውሰዱ');
        $this->player('10000001')->assertJsonPath('mine.0.words.title', 'አዲስ ርዕስ')->assertJsonPath('mine.0.words.button', '{amount} ብር ስጠኝ')->assertJsonPath('mine.0.ends_at', '2027-02-08T10:00:00Z');
        $this->upload([$this->row('10000002', 'GIFT2')])->assertOk();
        $this->getJson($this->url.'/promo/personal?q=GIFT2')->assertJsonPath('rows.0.ends_at', '2027-02-04T10:00:00Z');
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
        foreach (['', 'a b', '1', str_repeat('1', 33)] as $bad) {
            $this->player($bad)->assertUnprocessable();
        }
        $this->get('/embed/promo/'.$this->brand.'/player?player=10000001')->assertStatus(405);
        $this->travelTo('2027-02-01T12:00:00Z');
        $this->player('10000001')->assertJsonCount(2, 'mine');
    }

    /** Small numbers, so that a test can reach them. */
    private function limits(): void
    {
        [PromoKept::$phone, PromoKept::$address] = [60, 300];
        $this->beforeApplicationDestroyed(fn () => [PromoKept::$phone, PromoKept::$address] = [10000, 10000]);
    }

    public function test_very_many_players_can_share_an_address_and_a_kind_of_phone(): void
    {
        // The quick counter has sixteen bits for each number.
        $this->assertLessThan(65535, max(PromoKept::$phone, PromoKept::$address, PromoKept::COUNTS));
        config(['cms.promo_keep' => 3]);
        $this->live('ALL1');
        $this->upload([$this->row('20005000', 'MINE1')])->assertOk();
        $this->get('/embed/promo/'.$this->brand.'/state')->assertOk();
        $this->player('99999999')->assertOk();
        for ($i = $stopped = 0; $i < 5000; $i++) {
            $stopped += $this->quick('player', ['player' => (string) (20000000 + $i)], ['HTTP_USER_AGENT' => 'Phone']) === null ? 1 : 0;
        }
        $this->assertSame(0, $stopped);
        $this->assertNull($this->quick('player', ['player' => '20005000'], ['HTTP_USER_AGENT' => 'Phone']));
        $this->assertFalse(PromoKept::$over);
        $this->player('20005000', ['User-Agent' => 'Phone'])->assertOk()->assertJsonPath('mine.0.code', 'MINE1');
        config(['cms.promo_keep' => 0]);
    }

    public function test_nobody_can_go_through_the_player_ids(): void
    {
        $this->limits();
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
        // Without the website's own window or words nothing counts.
        $this->answers();
        $this->report('10000001', 'MINE1')->assertUnprocessable();
        $this->answers(['bonus added' => 'ok', 'already been used' => 'used', 'has expired' => 'expired']);
        $this->report('10000001', 'mine1')->assertNoContent()->assertHeader('Access-Control-Allow-Origin', self::SITE);
        $this->player('10000001')->assertJsonPath('mine', [])->assertJsonCount(2, 'views');
        $this->getJson($this->url.'/promo/personal')->assertJsonPath('counts.ok', 1);
        // A code for everybody goes away for one player only.
        $this->report('10000001', 'ALL1')->assertNoContent();
        $this->report('10000001', 'ALL1')->assertNoContent();
        $done = $this->player('10000001')->json('done');
        $this->assertSame([DB::table('promo_codes')->whereCode('ALL1')->value('id')], $done);
        // The widget of this player, and of nobody else, keeps both for a day. They open no pop-up.
        $this->player('10000001')->assertJsonPath('had', $done)->assertJsonPath('past.0.code', 'MINE1')->assertJsonPath('past.0.result', 'ok')->assertJsonPath('past.0.amount', 500)->assertJsonPath('keeps', true);
        $this->player('10000009')->assertJsonPath('had', [])->assertJsonPath('past', []);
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
        // No other code is waiting for anybody. The widget still asks for this player, and the pop-up has no reason to.
        DB::table('promo_codes')->update(['enabled' => false]);
        $this->get('/embed/promo/'.$this->brand.'/view')->assertJsonPath('views', [])->assertJsonPath('own', true);
        $this->get('/embed/promo/'.$this->brand.'/state')->assertJsonPath('own', false)->assertJsonPath('popups', []);
        DB::table('promo_codes')->update(['enabled' => true]);
        // How long the widget keeps them is a setting.
        $now = $this->getJson($this->url.'/promo');
        $doc = json_decode($now->getContent())->document;
        $doc->settings->redeemed_hours = 0;
        $this->putJson($this->url.'/promo', ['document' => $doc], ['If-Match' => $now->json('etag')])->assertOk();
        $this->player('10000001')->assertJsonPath('had', [])->assertJsonPath('past', [])->assertJsonPath('done', $done);
        $this->player('10000002')->assertJsonPath('past', []);
    }

    public function test_false_reports_do_little_and_tell_nothing(): void
    {
        $this->live('ALL1');
        $this->answers(['bonus added' => 'ok']);
        $this->upload([$this->row('10000001', 'MINE1')])->assertOk();
        $this->report('10000001', 'MINE1', 'ok', ['Origin' => 'https://other.example'])->assertForbidden();
        $this->report('10000001', 'MINE1', 'fail')->assertUnprocessable();
        $this->report('10000001', 'MINE1', 'won')->assertUnprocessable();
        $this->report('10000001', 'has space')->assertUnprocessable();
        // A report about somebody else touches only the codes that it spells out.
        $this->report('10000009', 'ALL1')->assertNoContent();
        $this->player('10000001')->assertJsonPath('mine.0.code', 'MINE1')->assertJsonPath('done', []);
        // Guessing looks the same as knowing, and ends.
        for ($i = 0; $i < 1000; $i++) {
            $this->report((string) (40000000 + $i), 'GUESS'.$i)->assertNoContent();
        }
        $this->report('10000001', 'MINE1')->assertStatus(429);
        $this->player('10000001')->assertJsonPath('mine.0.code', 'MINE1');
        $this->assertSame(1, DB::table('promo_redeemed')->count());
        $this->assertGreaterThan(0, $this->getJson($this->url.'/promo/personal')->json('stopped'));
    }

    private function one(string $code): object
    {
        return collect($this->getJson($this->url.'/promo')->assertOk()->json('codes'))->map(fn ($c) => (object) $c)->firstWhere('code', $code);
    }

    private function tally(string $id, string $step, array $headers = [])
    {
        return $this->post('/embed/promo/'.$this->brand.'/count', ['code' => $id, 'step' => $step], $headers);
    }

    /** The website says the same for a code that is wrong, over or taken. Its own window is the only good news. */
    public function test_a_code_that_fails_stops_a_personal_pop_up_and_keeps_a_code_for_everyone(): void
    {
        $this->live('ALL1');
        $this->upload([$this->row('10000001', 'MINE1')])->assertOk();
        // Somebody else's failed try leaves the code where it is.
        $this->report('10000002', 'MINE1', 'fail')->assertNoContent();
        $this->player('10000001')->assertJsonCount(1, 'mine');
        $this->report('10000001', 'MINE1', 'fail')->assertNoContent();
        // The widget keeps it for another try, and the pop-up leaves it out.
        $refused = $this->player('10000001')->assertJsonPath('mine.0.code', 'MINE1')->assertJsonPath('own', true)->json('refused');
        $this->assertCount(1, $refused);
        $this->getJson($this->url.'/promo/personal')->assertJsonPath('counts.fail', 1)->assertJsonPath('rows.0.status', 'fail');
        $id = $this->one('ALL1')->id;
        $this->report('10000001', 'ALL1', 'fail')->assertNoContent();
        $this->player('10000001')->assertJsonPath('done', [])->assertJsonPath('refused', [$refused[0], $id])->assertJsonPath('views.0.code', 'ALL1');
        // It works at a second try, and that is the last word.
        $this->report('10000001', 'ALL1')->assertNoContent();
        $this->report('10000001', 'ALL1', 'fail')->assertNoContent();
        $this->report('10000001', 'MINE1')->assertNoContent();
        $this->player('10000001')->assertJsonPath('done', [$id])->assertJsonPath('refused', []);
        $this->getJson($this->url.'/promo/personal')->assertJsonPath('counts.ok', 1);
    }

    public function test_a_deposit_first_keeps_the_code_and_is_no_failure(): void
    {
        $this->live('ALL1');
        $this->upload([$this->row('10000001', 'MINE1')])->assertOk();
        $id = $this->one('ALL1')->id;
        // Somebody else's answer says nothing about the owner of a personal code.
        $this->report('10000002', 'MINE1', 'deposit')->assertNoContent();
        $this->getJson($this->url.'/promo/personal')->assertJsonPath('rows.0.status', 'wait');
        $this->report('10000001', 'MINE1', 'deposit')->assertNoContent();
        $this->report('10000001', 'ALL1', 'deposit')->assertNoContent();
        // Both stay open for this player, in the widget and in the pop-up.
        $this->player('10000001')->assertJsonPath('mine.0.code', 'MINE1')->assertJsonPath('own', true)->assertJsonPath('views.0.code', 'ALL1')->assertJsonPath('done', [])->assertJsonPath('refused', []);
        $this->getJson($this->url.'/promo/personal')->assertJsonPath('counts.deposit', 1)->assertJsonPath('rows.0.status', 'deposit');
        // Many players who have to deposit are no reason for a warning, and they are counted apart.
        for ($i = 11; $i <= 16; $i++) {
            $this->report("100000$i", 'ALL1', 'deposit')->assertNoContent();
        }
        $this->report('10000017', 'ALL1', 'fail')->assertNoContent();
        $this->assertNull($this->one('ALL1')->failing);
        $this->getJson($this->url.'/promo/results')->assertJsonPath('codes.0.deposit', 7)->assertJsonPath('codes.0.failed', 1)->assertJsonPath('codes.0.won', 0)
            ->assertJsonPath('personal.deposit', 1)->assertJsonPath('personal.failed', 0);
        // A refused code that needs a deposit after all is open again.
        $this->report('10000017', 'ALL1', 'deposit')->assertNoContent();
        $this->player('10000017')->assertJsonPath('refused', [])->assertJsonPath('done', []);
        // After the deposit it works, and that is the last word.
        $this->report('10000001', 'ALL1')->assertNoContent();
        $this->report('10000001', 'MINE1')->assertNoContent();
        $this->report('10000001', 'ALL1', 'deposit')->assertNoContent();
        $this->player('10000001')->assertJsonPath('mine', [])->assertJsonPath('done', [$id]);
        $this->getJson($this->url.'/promo/results')->assertJsonPath('codes.0.deposit', 7)->assertJsonPath('codes.0.won', 1)->assertJsonPath('personal.won', 1);
        // A personal code that waits for a deposit ends with its time.
        $this->upload([$this->row('10000003', 'MINE3')])->assertOk();
        $this->report('10000003', 'MINE3', 'deposit')->assertNoContent();
        $this->travel(8)->days();
        $this->getJson($this->url.'/promo/personal?q=MINE3')->assertJsonPath('rows.0.status', 'end');
        // An answer that is not in the settings is not accepted.
        $this->answers(['The promo code does not exist' => 'fail']);
        $this->report('10000001', 'ALL1', 'deposit')->assertUnprocessable();
    }

    public function test_the_older_version_can_come_back_after_deposits(): void
    {
        $this->live('ALL1');
        $this->upload([$this->row('10000001', 'MINE1')])->assertOk();
        $this->report('10000001', 'MINE1', 'deposit')->assertNoContent();
        $this->report('10000001', 'ALL1', 'deposit')->assertNoContent();
        $step = require database_path('migrations/2027_01_01_000018_promo_deposits.php');
        $step->down();
        $this->assertSame(['wait', 0], [DB::table('promo_players')->value('state'), DB::table('promo_redeemed')->count()]);
        $step->up();
        $this->report('10000001', 'MINE1', 'deposit')->assertNoContent();
        $this->assertSame('deposit', DB::table('promo_players')->value('state'));
    }

    public function test_each_code_has_results_without_anybody_in_them(): void
    {
        $this->live('ALL1');
        $this->upload([$this->row('10000001', 'MINE1'), $this->row('10000002', 'YOURS1')])->assertOk();
        $all = $this->one('ALL1')->id;
        $mine = $this->player('10000001')->json('mine.0.id');
        foreach ([[$all, 'seen'], [$all, 'seen'], [$all, 'seen'], [$all, 'pressed'], [$mine, 'seen'], [$mine, 'pressed'], [$mine, 'seen']] as [$id, $step]) {
            $this->tally($id, $step)->assertNoContent();
        }
        $this->tally($all, 'won')->assertUnprocessable();
        $this->tally('nothing', 'seen')->assertUnprocessable();
        $this->tally($all, 'seen', ['Origin' => 'https://other.example'])->assertForbidden();
        $this->report('10000001', 'ALL1');
        $this->report('10000002', 'ALL1', 'fail');
        $this->report('10000001', 'MINE1');
        $answer = $this->getJson($this->url.'/promo/results')->assertOk()->assertJsonCount(1, 'codes')
            ->assertJsonPath('codes.0.code', 'ALL1')->assertJsonPath('codes.0.seen', 3)->assertJsonPath('codes.0.pressed', 1)->assertJsonPath('codes.0.won', 1)->assertJsonPath('codes.0.failed', 1)
            ->assertJsonPath('personal', ['codes' => 2, 'seen' => 1, 'pressed' => 1, 'won' => 1, 'deposit' => 0, 'failed' => 0]);
        $this->assertStringNotContainsString('1000000', $answer->getContent());
        // The numbers of a code go with its text.
        $row = $this->one('ALL1');
        $this->putJson($this->url.'/promo/codes/'.$all, ['code' => 'ALL9'] + array_intersect_key((array) $row, array_flip(['starts_at', 'ends_at', 'amount', 'design'])), ['If-Match' => $row->etag])->assertOk();
        $this->getJson($this->url.'/promo/results')->assertJsonPath('codes.0.seen', 0)->assertJsonPath('codes.0.won', 0);
    }

    public function test_the_studio_warns_when_a_code_fails_for_one_player_after_the_other(): void
    {
        $this->live('ALL1');
        $fails = function (int $from, int $to) {
            for ($i = $from; $i <= $to; $i++) {
                $this->report((string) (10000000 + $i), 'ALL1', 'fail')->assertNoContent();
            }
        };
        $fails(1, 4);
        // The same player again is one player.
        $fails(1, 4);
        $this->assertNull($this->one('ALL1')->failing);
        $fails(5, 5);
        $this->assertSame(['players' => 5, 'worked' => null], array_intersect_key($this->one('ALL1')->failing, ['players' => 1, 'worked' => 1]));
        // Nothing stops by itself.
        $this->get('/embed/promo/'.$this->brand.'/view')->assertJsonPath('view.code', 'ALL1');
        DB::table('promo_redeemed')->update(['created_at' => now()->subMinutes(10)]);
        $this->report('10000050', 'ALL1');
        $this->assertNull($this->one('ALL1')->failing);
        DB::table('promo_redeemed')->whereResult('ok')->update(['created_at' => now()->subMinutes(5)]);
        $fails(11, 15);
        $this->assertSame(5, $this->one('ALL1')->failing['players']);
        $this->assertNotNull($this->one('ALL1')->failing['worked']);
    }

    public function test_only_test_players_see_a_test_and_it_counts_for_nobody(): void
    {
        $this->postJson($this->url.'/promo/codes', ['design' => 'cash', 'amount' => 10, 'enabled' => false, 'codes' => [['code' => 'TRY1', 'starts_at' => '2027-02-02T09:00:00Z', 'ends_at' => '2027-02-02T10:00:00Z']]])->assertOk();
        $id = $this->one('TRY1')->id;
        $this->postJson($this->url.'/promo/tests/'.$id)->assertUnprocessable();
        $this->putJson($this->url.'/promo/testers', ['players' => ['has space']])->assertUnprocessable();
        $this->putJson($this->url.'/promo/testers', ['players' => ['10000001', '10000009']])->assertOk()->assertJsonPath('testers', ['10000001', '10000009']);
        $this->player('10000001')->assertJsonPath('views', [])->assertJsonMissingPath('tests');
        $this->postJson($this->url.'/promo/tests/'.$id)->assertOk()->assertJsonPath("tests.$id.result", null);
        $seen = $this->player('10000001')->assertJsonPath('tests', ['TRY1'])->assertJsonPath('views.0.code', 'TRY1')->assertJsonPath('views.0.test', true)->assertJsonPath('test_notices', []);
        $this->assertSame('TRY1', $seen->json('views.0.code'));
        $this->assertStringNotContainsString('TRY1', $this->player('10000002')->assertJsonMissingPath('tests')->getContent());
        foreach (['state', 'view', 'widget'] as $page) {
            $this->assertStringNotContainsString('TRY1', $this->get('/embed/promo/'.$this->brand.'/'.$page)->assertOk()->getContent());
        }
        // Nothing of it is in the results, also when it works. Then the test is over.
        $this->tally($id, 'seen')->assertNoContent();
        $this->report('10000001', 'TRY1', 'fail')->assertNoContent();
        $this->getJson($this->url.'/promo')->assertJsonPath("tests.$id.result", 'fail');
        $this->player('10000001')->assertJsonPath('views.0.code', 'TRY1');
        $this->report('10000001', 'TRY1', 'deposit')->assertNoContent();
        $this->getJson($this->url.'/promo')->assertJsonPath("tests.$id.result", 'deposit');
        $this->report('10000001', 'try1')->assertNoContent();
        $this->getJson($this->url.'/promo')->assertJsonPath("tests.$id.result", 'ok');
        $this->player('10000001')->assertJsonPath('views', []);
        $this->assertSame(0, DB::table('promo_redeemed')->count() + DB::table('promo_counts')->count());
        // An hour later, or when somebody stops it, it is over too.
        $this->postJson($this->url.'/promo/tests/'.$id)->assertOk();
        $this->travel(61)->minutes();
        $this->player('10000001')->assertJsonPath('views', []);
        $this->postJson($this->url.'/promo/tests/'.$id)->assertOk();
        $this->deleteJson($this->url.'/promo/tests/'.$id)->assertOk();
        $this->player('10000001')->assertJsonPath('views', []);
    }

    public function test_a_code_is_a_test_or_on_for_everybody_and_never_both(): void
    {
        $this->putJson($this->url.'/promo/testers', ['players' => ['10000001']])->assertOk();
        // Added as a test, and then the switch.
        $this->postJson($this->url.'/promo/codes', ['design' => 'cash', 'amount' => 10, 'enabled' => false, 'codes' => [['code' => 'TRY1', 'starts_at' => '2027-02-01T09:00:00Z', 'ends_at' => '2027-02-01T12:00:00Z']]])->assertOk();
        $id = $this->one('TRY1')->id;
        $this->postJson($this->url.'/promo/tests/'.$id)->assertOk()->assertJsonPath("tests.$id.result", null);
        $shows = fn () => str_contains($this->get('/embed/promo/'.$this->brand.'/view')->assertOk()->getContent(), 'TRY1');
        $put = function (array $more) use ($id) {
            $row = (array) $this->one('TRY1');

            return $this->putJson($this->url.'/promo/codes/'.$id, $more + $row, ['If-Match' => $row['etag']])->assertOk();
        };
        // A change of the amount leaves it a test.
        $put(['amount' => 20])->assertJsonPath("tests.$id.result", null);
        $this->assertFalse($shows());
        $put(['enabled' => true])->assertJsonMissingPath("tests.$id");
        $this->assertTrue($shows());
        $this->player('10000001')->assertJsonMissingPath('tests')->assertJsonPath('views.0.code', 'TRY1');
        // Test on a code that is on: gone for everybody, without a finished card, and there for the test player.
        $this->postJson($this->url.'/promo/tests/'.$id)->assertOk()->assertJsonPath("tests.$id.result", null)->assertJsonPath('codes.0.enabled', false)->assertJsonPath('codes.0.finished_at', null);
        $this->assertFalse($shows());
        $this->player('10000001')->assertJsonPath('tests', ['TRY1']);
        $this->player('10000002')->assertJsonPath('views', [])->assertJsonPath('over', []);
    }

    public function test_everything_stops_with_one_press_and_comes_back_as_it_was(): void
    {
        $this->live('ALL1');
        $this->postJson($this->url.'/promo/codes', ['design' => 'cash', 'amount' => 10, 'codes' => [['code' => 'TRY1', 'starts_at' => '2027-02-01T09:00:00Z', 'ends_at' => '2027-02-01T18:00:00Z'], ['code' => 'LATER1', 'starts_at' => '2027-02-01T20:00:00Z', 'ends_at' => '2027-02-01T21:00:00Z']]])->assertOk();
        $this->upload([$this->row('10000001', 'MINE1'), $this->row('10000002', 'HAD1')])->assertOk();
        $this->report('10000002', 'HAD1')->assertNoContent();
        $this->putJson($this->url.'/promo/testers', ['players' => ['10000001']])->assertOk();
        $try = $this->one('TRY1')->id;
        $this->postJson($this->url.'/promo/tests/'.$try)->assertOk();
        $this->postJson($this->url.'/promo/codes/show', ['ids' => [$this->one('LATER1')->id]])->assertOk();
        $now = $this->getJson($this->url.'/promo');
        $doc = json_decode($now->getContent())->document;
        $doc->notices[0]->enabled = true;
        $doc->notices[0]->has_button = false;
        $doc->notices[0]->note = [(object) ['runs' => [(object) ['t' => 'BIG NEWS']]]];
        $this->putJson($this->url.'/promo', ['document' => $doc], ['If-Match' => $now->json('etag')])->assertOk();
        $embed = '/embed/promo/'.$this->brand;
        $still = ['now' => 1, 'mark' => 1];
        $all = fn () => [array_diff_key($this->get("$embed/state")->assertOk()->json(), $still), array_diff_key($this->get("$embed/view")->assertOk()->json(), $still), array_diff_key($this->player('10000001')->assertOk()->json(), $still), array_diff_key($this->player('10000002')->assertOk()->json(), $still)];
        $before = $all();
        $name = $before[2]['test_notices'] ?? [];
        $text = json_encode($before, JSON_UNESCAPED_UNICODE);
        foreach (['ALL1', 'TRY1', 'MINE1', 'HAD1'] as $code) {
            $this->assertStringContainsString($code, $text);
        }
        $this->assertSame([], $name);
        $this->get("$embed/notice/support")->assertOk();
        $codes = DB::table('promo_codes')->orderBy('id')->get()->all();

        // It needs no number of a version, so nothing that somebody else does at that moment can hold it up.
        $this->postJson($this->url.'/promo/stop')->assertOk()->assertJsonPath('stopped_at', '2027-02-01T10:00:00Z');
        $text = json_encode($all(), JSON_UNESCAPED_UNICODE).$this->get("$embed/widget")->assertOk()->getContent();
        foreach (['ALL1', 'TRY1', 'MINE1', 'HAD1', 'LATER1', 'BIG NEWS'] as $code) {
            $this->assertStringNotContainsString($code, $text);
        }
        $this->get("$embed/state")->assertJsonPath('popups', [])->assertJsonPath('codes', [])->assertJsonPath('own', false);
        // The widget stays, and still counts down to the next code.
        $this->get("$embed/view")->assertJsonPath('view.kind', 'soon')->assertJsonPath('view.starts_at', '2027-02-01T20:00:00Z');
        $this->get("$embed/popup")->assertStatus(410);
        $this->get("$embed/notice/support")->assertStatus(410);
        // A second press changes nothing, and no test starts meanwhile.
        $this->travel(5)->minutes();
        $this->postJson($this->url.'/promo/stop')->assertOk()->assertJsonPath('stopped_at', '2027-02-01T10:00:00Z');
        $this->postJson($this->url.'/promo/tests/'.$try)->assertStatus(409);
        $this->travelTo('2027-02-01T10:00:00Z');

        $this->deleteJson($this->url.'/promo/stop')->assertOk()->assertJsonPath('stopped_at', null);
        $this->assertSame($before, $all());
        $this->assertEquals($codes, DB::table('promo_codes')->orderBy('id')->get()->all());
        $this->deleteJson($this->url.'/promo/stop')->assertOk();
        $this->assertSame(2, DB::table('audit')->whereBrand($this->brand)->whereIn('event', ['promo.stopped', 'promo.started'])->count());
    }

    /**
     * Every button, one after the other, in an order that nobody has thought of:
     * all orders of two presses on one code, and then a walk over two codes.
     * With PROMO_ORDERS=1 it is all orders of three, and a longer walk: that
     * takes half an hour. What players get is always what the buttons say.
     */
    public function test_no_order_of_presses_shows_a_code_to_the_wrong_players(): void
    {
        $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
        config(['cms.promo_keep' => 3]);
        $this->putJson($this->url.'/promo/testers', ['players' => ['10000001']])->assertOk();
        $at = ['starts_at' => '2027-02-01T09:00:00Z', 'ends_at' => '2027-02-01T18:00:00Z'];
        $names = $state = [];
        $stopped = false;
        $add = function (string $slot) use (&$names, &$state, $at) {
            static $number = 0;
            $name = 'WALK'.++$number.'X';
            $answer = $this->postJson($this->url.'/promo/codes', ['design' => 'cash', 'amount' => 10, 'codes' => [['code' => $name] + $at]])->assertOk();
            $row = array_column($answer->json('codes'), null, 'code')[$name];
            $names[$slot] = [$row['id'], $name];
            $state[$slot] = ['on' => false, 'test' => false, 'over' => false, 'new' => true];
        };
        $press = function (string $slot, string $button) use (&$names, &$state, &$stopped) {
            [$id, $name] = $names[$slot];
            $s = &$state[$slot];
            $row = (array) $this->one($name);
            $put = fn (array $more) => $this->putJson($this->url.'/promo/codes/'.$id, $more + array_diff_key($row, ['enabled' => 1]), ['If-Match' => $row['etag']])->assertOk();
            switch ($button) {
                case 'on': $put(['enabled' => true]); $s = ['on' => true, 'test' => false, 'over' => false, 'new' => false]; break;
                case 'off': $put(['enabled' => false]); $s['on'] = false; break;
                case 'finished': $put(['enabled' => false, 'used_up' => true]); $s['over'] = $s['over'] || $s['on']; $s['on'] = false; break;
                case 'show': $this->postJson($this->url.'/promo/codes/show', ['ids' => [$id]])->assertStatus($s['new'] ? 200 : 409); $s = $s['new'] ? ['on' => true, 'test' => false, 'over' => false, 'new' => false] : $s; break;
                case 'test':
                    $this->postJson($this->url.'/promo/tests/'.$id)->assertStatus($stopped ? 409 : 200);
                    $s = $stopped ? $s : ['on' => false, 'test' => true] + $s;
                    break;
                case 'end test': $this->deleteJson($this->url.'/promo/tests/'.$id)->assertOk(); $s['test'] = false; break;
                case 'amount': $put(['amount' => 20]); break;
                case 'text': $put(['code' => $names[$slot][1] = $name.'Y']); $s = ['on' => false, 'test' => false, 'over' => false, 'new' => true]; break;
                case 'stop': $this->postJson($this->url.'/promo/stop')->assertOk(); $stopped = true; break;
                case 'start': $this->deleteJson($this->url.'/promo/stop')->assertOk(); $stopped = false; break;
            }
        };
        $check = function (string $order) use (&$names, &$state, &$stopped) {
            $are = fn (string $what) => collect($stopped ? [] : $state)->filter(fn ($s) => $s[$what])->keys()->map(fn ($slot) => $names[$slot][1])->sort()->values()->all();
            $sorted = fn (array $codes) => collect($codes)->sort()->values()->all();
            // The clock stands still, and a player may ask only so often in a minute.
            \Illuminate\Support\Facades\Cache::flush();
            $embed = '/embed/promo/'.$this->brand;
            $view = $this->get("$embed/view")->assertOk()->json();
            $this->assertSame($are('on'), $sorted(array_column($view['views'], 'code')), "$order: everybody");
            $this->assertSame($are('over'), $sorted(array_column($view['over'], 'code')), "$order: finished");
            $this->assertSame($are('on'), $sorted($this->get("$embed/state")->json('codes')), "$order: the pop-up");
            $this->assertSame($are('on'), $sorted(array_column($this->player('10000002')->json('views'), 'code')), "$order: another player");
            $this->assertSame($sorted([...$are('on'), ...$are('test')]), $sorted(array_column($this->player('10000001')->json('views'), 'code')), "$order: the test player");
        };
        $buttons = ['on', 'off', 'finished', 'show', 'test', 'end test', 'amount', 'text', 'stop', 'start'];
        $long = (bool) getenv('PROMO_ORDERS');
        foreach ($buttons as $one) {
            foreach ($buttons as $two) {
                foreach ($long ? $buttons : ['amount'] as $three) {
                    $stopped = false;
                    DB::table('promo_personal')->update(['stopped_at' => null]);
                    DB::table('promo_codes')->delete();
                    DB::table('promo_tests')->delete();
                    $add('a');
                    foreach ([$one, $two, $three] as $button) {
                        $press('a', $button);
                    }
                    $check("$one, $two, $three");
                }
            }
        }
        mt_srand(20270102);
        $add('b');
        $order = [];
        for ($i = 0; $i < ($long ? 400 : 120); $i++) {
            [$slot, $button] = [['a', 'b'][mt_rand(0, 1)], $buttons[mt_rand(0, 9)]];
            // A text grows with each change, so now and then a code begins again.
            if (strlen($names[$slot][1]) > 20) {
                DB::table('promo_codes')->whereId($names[$slot][0])->delete();
                $add($slot);
            }
            $press($slot, $button);
            $order[] = "$slot $button";
            $check(implode(', ', array_slice($order, -6)));
        }
    }

    public function test_an_announcement_can_be_a_test_that_nobody_can_guess(): void
    {
        $now = $this->getJson($this->url.'/promo');
        $doc = json_decode($now->getContent())->document;
        $doc->notices[0]->has_button = false;
        $doc->notices[0]->note = [(object) ['runs' => [(object) ['t' => 'SECRET NEWS']]]];
        $this->putJson($this->url.'/promo', ['document' => $doc], ['If-Match' => $now->json('etag')])->assertOk();
        $this->putJson($this->url.'/promo/testers', ['players' => ['10000001']])->assertOk();
        $this->postJson($this->url.'/promo/tests/nothing')->assertNotFound();
        $this->postJson($this->url.'/promo/tests/support')->assertOk();
        $name = $this->player('10000001')->assertJsonPath('tests', [])->json('test_notices.0');
        $page = fn (string $info) => $this->get('/embed/promo/'.$this->brand.'/notice?info='.$info);
        $this->assertStringContainsString('SECRET NEWS', $page($name)->assertOk()->getContent());
        $page('support')->assertStatus(410);
        $page('t-00000000000000000000-support')->assertStatus(410);
        $this->player('10000002')->assertJsonMissingPath('test_notices');
        $this->deleteJson($this->url.'/promo/tests/support')->assertOk();
        $page($name)->assertStatus(410);
    }

    public function test_the_ready_words_fit_their_own_limits(): void
    {
        $now = $this->getJson($this->url.'/promo/personal');
        $this->putJson($this->url.'/promo/personal', ['enabled' => true, 'days' => 7, 'words' => $now->json('words')], ['If-Match' => $now->json('etag')])->assertOk();
        $this->assertSame(1, PromoPersonal::of($this->brand)->version);
    }

    /** What public/index.php does before the application starts. */
    private function quick(string $page, array $post, array $more = []): ?array
    {
        return PromoKept::answer($more + ['REQUEST_METHOD' => 'POST', 'REQUEST_URI' => "/embed/promo/$this->brand/$page", 'HTTP_HOST' => 'localhost', 'REMOTE_ADDR' => '127.0.0.1', 'HTTP_USER_AGENT' => 'Symfony'], now()->getTimestampMs(), $post);
    }

    public function test_a_player_with_nothing_of_their_own_is_answered_without_the_application(): void
    {
        config(['cms.promo_keep' => 3]);
        $this->live('ALL1');
        $this->answers(['bonus added' => 'ok', 'not exist' => 'fail']);
        $this->upload([$this->row('10000001', 'MINE1'), $this->row('10000002', 'LATER1', ['starts_at' => '2027-02-01T10:00:10Z'])])->assertOk();
        $ask = fn (string $player, array $more = []) => $this->quick('player', ['player' => $player], $more);
        $this->assertNull($ask('99999999'));
        $this->get('/embed/promo/'.$this->brand.'/state')->assertOk();
        $this->assertNull($ask('99999999'), 'nothing has been kept yet');
        $first = $this->player('99999999', ['Origin' => self::SITE])->assertOk();

        // Exactly what the application says, with the clock of that moment.
        $this->travelTo('2027-02-01T10:00:02Z');
        [$headers, $text] = $ask('99999998', ['HTTP_ORIGIN' => self::SITE]);
        $this->assertSame(['now' => '2027-02-01T10:00:02.000Z'] + $first->json(), json_decode($text, true));
        $this->assertSame(['mine' => [], 'done' => [], 'refused' => []], array_intersect_key($first->json(), ['mine' => 1, 'done' => 1, 'refused' => 1]));
        $this->assertContains('Access-Control-Allow-Origin: '.self::SITE, $headers);
        foreach (['content-type', 'cache-control', 'vary', 'x-robots-tag', 'referrer-policy', 'x-content-type-options'] as $name) {
            $this->assertContains(strtolower($name.': '.$first->headers->get($name)), array_map(strtolower(...), $headers));
        }
        $this->assertNotNull($ask('99999998', ['HTTP_ORIGIN' => 'http://localhost']));

        // Everybody else is for the application.
        $this->assertNull($ask('10000001'));
        $this->assertNull($ask('10000002'), 'a code that starts soon');
        $this->assertNull($ask('99999998', ['HTTP_ORIGIN' => 'https://other.example']));
        $this->assertNull($ask('no good'));
        $this->assertNull($this->quick('player', ['player' => ['99999998']]));
        $this->assertNull($this->quick('player', []));
        $this->assertFalse(PromoKept::$over);

        // From the moment of a report this server says so, also before the list is made again.
        $this->report('99999998', 'ALL1')->assertNoContent();
        $this->assertNull($ask('99999998'));
        $this->assertCount(1, $this->player('99999998')->json('done'));
        $this->assertNotNull($ask('99999997'));

        // A new file counts at once.
        $this->upload([$this->row('99999997', 'NEW1')])->assertOk();
        $this->assertNull($ask('99999997'));
        $this->player('99999996')->assertOk();
        $this->assertNull($ask('99999997'));
        $this->assertNotNull($ask('99999996'));

        // What another server has heard is known after twenty seconds.
        DB::table('promo_redeemed')->insert(['code' => $this->one('ALL1')->id, 'player' => '99999995', 'result' => 'ok', 'created_at' => now()]);
        $this->assertNotNull($ask('99999995'));
        $this->travelTo('2027-02-01T10:00:23Z');
        $this->assertNull($ask('99999996'), 'one visitor waits for the new list');
        $this->player('99999996')->assertOk();
        $this->assertNull($ask('99999995'));
        $this->assertNotNull($ask('99999996'));

        // No ID and no code of a player is in any file.
        foreach (File::allFiles(storage_path('framework/cache')) as $file) {
            if (str_contains($file->getPathname(), $this->brand)) {
                $this->assertDoesNotMatchRegularExpression('/MINE1|NEW1|LATER1|9999999|1000000/', $file->getFilename().$file->getContents());
            }
        }
        config(['cms.promo_keep' => 0]);
    }

    public function test_the_quick_answer_has_the_same_limits(): void
    {
        $this->limits();
        config(['cms.promo_keep' => 3]);
        $this->live('ALL1');
        $this->get('/embed/promo/'.$this->brand.'/state')->assertOk();
        $this->player('99999999')->assertOk();
        $ask = fn (int $player, string $phone = 'Phone', array $more = []) => $this->quick('player', ['player' => (string) $player], $more + ['HTTP_USER_AGENT' => $phone]);
        for ($i = 0; $i < 60; $i++) {
            $this->assertNotNull($ask(20000000 + $i), (string) $i);
        }
        $this->assertNull($ask(20000060));
        $this->assertTrue(PromoKept::$over);
        // The application then refuses it, and the Studio shows how many were stopped.
        $this->player('20000060')->assertStatus(429);
        $this->getJson($this->url.'/promo/personal')->assertJsonPath('stopped', 1);
        // The same player can ask again, and another phone too.
        $this->player('99999999')->assertStatus(200);
        $this->assertNotNull($ask(20000000));
        $this->assertFalse(PromoKept::$over);
        $this->assertNotNull($ask(20000060, 'Another phone'));
        for ($i = $more = 0; $i < 300 && ! PromoKept::$over; $i++) {
            $more += $ask(30000000 + $i, 'Phone '.intdiv($i, 50)) ? 1 : 0;
        }
        $this->assertEqualsWithDelta(239, $more, 2);
        // Behind a proxy the address is the last one that the proxy names.
        File::put(storage_path("framework/cache/promo-asks/$this->brand.way"), 'proxy');
        $this->assertNull($ask(40000000, 'New'));
        $this->assertNotNull($ask(40000001, 'New', ['HTTP_X_FORWARDED_FOR' => '127.0.0.1, 192.0.2.7']));
        $this->assertNotNull($ask(40000002, 'New', ['HTTP_X_FORWARDED_FOR' => '2001:db8::1']));
        $this->travelTo('2027-02-01T11:00:01Z');
        $this->player('99999999')->assertOk();
        $this->assertNotNull($ask(40000000, 'New'));
        config(['cms.promo_keep' => 0]);
    }

    public function test_numbers_are_kept_for_a_moment_and_added_together(): void
    {
        config(['cms.promo_keep' => 3]);
        $this->live('ALL1');
        $this->upload([$this->row('10000001', 'MINE1')])->assertOk();
        $all = $this->one('ALL1')->id;
        $mine = DB::table('promo_players')->value('id');
        $this->assertNull($this->quick('count', ['code' => $all, 'step' => 'seen']));
        $this->get('/embed/promo/'.$this->brand.'/state')->assertOk();
        foreach ([[$all, 'seen'], [$all, 'seen'], [$all, 'pressed'], [$mine, 'seen'], ['00000000-0000-4000-8000-000000000000', 'seen']] as [$code, $step]) {
            $this->assertSame(204, $this->quick('count', ['code' => $code, 'step' => $step])[2]);
        }
        $this->assertNull($this->quick('count', ['code' => $all, 'step' => 'won']));
        $this->assertNull($this->quick('count', ['code' => "$all\n", 'step' => 'seen']));
        $this->assertNull($this->quick('count', ['code' => $all, 'step' => 'seen'], ['HTTP_ORIGIN' => self::SITE]));
        $this->assertSame(0, DB::table('promo_counts')->count());
        $this->getJson($this->url.'/promo/results')->assertJsonPath('codes.0.seen', 2)->assertJsonPath('codes.0.pressed', 1)->assertJsonPath('personal.seen', 1)->assertJsonPath('personal.pressed', 0);
        $this->assertSame(1, DB::table('promo_counts')->count());
        // Later ones are added, and nothing is counted twice.
        $this->assertNotNull($this->quick('count', ['code' => $all, 'step' => 'seen']));
        $this->getJson($this->url.'/promo/results')->assertJsonPath('codes.0.seen', 3);
        $this->getJson($this->url.'/promo/results')->assertJsonPath('codes.0.seen', 3);
        // One address can't count without end.
        for ($i = 0; $i < 60000 && $this->quick('count', ['code' => $all, 'step' => 'seen']); $i++);
        $this->assertSame(59994, $i);
        config(['cms.promo_keep' => 0]);
    }
}
