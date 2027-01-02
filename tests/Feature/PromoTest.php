<?php

namespace Tests\Feature;

use App\Models\User;
use App\Promo;
use App\PromoKept;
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

    protected function tearDown(): void
    {
        \Illuminate\Support\Facades\File::deleteDirectory(storage_path("framework/cache/promo/$this->brand"));
        \Illuminate\Support\Facades\File::delete(glob(storage_path("framework/cache/promo-asks/$this->brand.*")));
        parent::tearDown();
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
        return $this->postJson($this->url.'/promo/codes', $look + ['codes' => $slots, 'amount' => 100, 'design' => 'ticket', 'rule' => 'r1', 'own_rule' => null, 'enabled' => true]);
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

    public function test_a_brand_starts_with_ready_designs_and_saves_whole_settings_by_version(): void
    {
        $start = $this->getJson($this->url.'/promo')->assertOk()->assertHeader('ETag', '"v0"')
            ->assertJsonCount(32, 'document.designs')->assertJsonPath('document.notices.0.enabled', false)
            ->assertJsonPath('document.notices.0.url', '')->assertJsonPath('codes', []);
        $this->putJson($this->url.'/promo', ['document' => $start->json('document')])->assertStatus(428);
        $this->change(fn ($doc) => $doc->rules[0]->text = 'አዲስ ደንብ')->assertOk()->assertJsonPath('version', 1)->assertJsonPath('document.rules.0.text', 'አዲስ ደንብ');
        $this->change(fn ($doc) => $doc->enabled = false, '"v0"')->assertStatus(412);
        $this->change(fn ($doc) => $doc->enabled = false)->assertOk()->assertHeader('ETag', '"v2"');
        $this->assertDatabaseHas('audit', ['brand' => $this->brand, 'event' => 'promo.off', 'version' => 2]);
        // Short lines of its own: only the known ones, and gone when they are taken away.
        $this->change(fn ($doc) => $doc->words = (object) ['ends' => 'ያበቃል በ'])->assertOk()->assertJsonPath('document.words', ['ends' => 'ያበቃል በ']);
        $this->change(fn ($doc) => $doc->words = (object) ['other' => 'x'])->assertUnprocessable();
        $this->change(fn ($doc) => $doc->words = (object) ['ends' => str_repeat('x', 81)])->assertUnprocessable();
        $this->change(function ($doc) {
            unset($doc->words);
        })->assertOk()->assertJsonMissingPath('document.words');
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

    public function test_two_codes_at_a_time_a_third_is_refused_and_wrong_input_changes_nothing(): void
    {
        $this->add([$this->slot('A', '2027-02-01T11:00:00Z', '2027-02-01T12:00:00Z'), $this->slot('B', '2027-02-01T12:00:00Z', '2027-02-01T13:00:00Z')])->assertOk()->assertJsonCount(2, 'codes');
        // One code never shows beside itself, in any letters.
        $this->add([$this->slot('b', '2027-02-01T12:30:00Z', '2027-02-01T14:00:00Z')])->assertStatus(409);
        // A second code can show beside both of them, and a third one never.
        $this->add([$this->slot('C', '2027-02-01T10:30:00Z', '2027-02-01T14:00:00Z')])->assertOk()->assertJsonCount(3, 'codes');
        $this->assertStringContainsString('D would be the third', $this->add([$this->slot('D', '2027-02-01T12:59:00Z', '2027-02-01T15:00:00Z')])->assertStatus(409)->json('message'));
        // All or nothing: the first of these is free, and the last is a third one.
        $this->add([$this->slot('E', '2027-02-01T14:00:00Z', '2027-02-01T16:00:00Z'), $this->slot('F', '2027-02-01T14:30:00Z', '2027-02-01T16:00:00Z'), $this->slot('G', '2027-02-01T15:00:00Z', '2027-02-01T15:30:00Z')])->assertStatus(409);
        $c = DB::table('promo_codes')->whereCode('C')->first();
        $this->deleteJson($this->url.'/promo/codes/'.$c->id, [], ['If-Match' => '"v1"'])->assertOk();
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
        $this->putJson($edit, ['code' => 'a'] + $body, ['If-Match' => $rows[1]['etag']])->assertStatus(409);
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
        $answers = fn () => implode("\n", array_map(fn ($page) => $this->open($page, ['Origin' => self::SITE])->getContent(), ['widget', 'view', 'state', 'popup', 'own', 'notice/support']));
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
        $this->open('state')->assertJsonPath('code', 'FIRST1')->assertJsonPath('popups', [['id' => $later['FIRST1'], 'once' => false, 'page' => '/popup', 'codes' => [$later['FIRST1']]]]);
        // The pop-up alone can be off. The widget keeps the live code.
        $this->change(fn ($doc) => $doc->settings->popup = 'never')->assertOk();
        $this->open('state')->assertJsonPath('popups', [])->assertJsonPath('code', 'FIRST1');
        $this->open('popup')->assertStatus(410);
        $this->open('widget')->assertOk()->assertSee('FIRST1');
        $this->assertStringNotContainsString('FIRST1', $this->open('own')->assertOk()->getContent());
        $this->change(fn ($doc) => $doc->settings->popup = 'times')->assertOk();
        $this->open('popup')->assertOk()->assertSee('"opens":{"never":false,"times":2,"hours":12}', false);

        $this->travelTo('2027-02-01T11:59:59Z');
        $this->open('view')->assertJsonPath('view.code', 'FIRST1');
        $this->travelTo('2027-02-01T12:00:00Z');
        // The widget still says that the first one is over. No pop-up does.
        $this->open('view')->assertJsonPath('view.code', 'SECOND2')->assertJsonCount(1, 'views')->assertJsonPath('over.0.code', 'FIRST1')->assertJsonPath('over.0.kind', 'over')->assertJsonPath('over.0.taken', null);
        foreach (['state', 'popup', 'own'] as $page) {
            $this->assertStringNotContainsString('FIRST1', $this->open($page)->assertOk()->getContent());
        }
        $this->travelTo('2027-02-01T13:00:00Z');
        $this->open('view')->assertJsonPath('view.kind', 'feature')->assertJsonPath('empty.title', 'አጓጊ ቦነሶች በቅርብ ቀን');
        $this->open('state')->assertJsonPath('popups', []);
    }

    /** One report of a player's phone. */
    private function says(string $step, int $player, string $code, string $result, ?string $ip = null)
    {
        return $this->withServerVariables(['REMOTE_ADDR' => $ip ?? '10.0.'.intdiv($player, 200).'.'.$player % 200])->post("/embed/promo/$this->brand/$step", ['player' => (string) (40000000 + $player), 'code' => $code, 'result' => $result], ['User-Agent' => "Phone $player"]);
    }

    /** A player presses our button, and the website answers. */
    private function tried(string $id, int $player, string $result = 'fail', ?string $ip = null)
    {
        $this->says('tried', $player, $id, 'press', $ip)->assertNoContent();

        return $this->says('redeemed', $player, DB::table('promo_codes')->whereId($id)->value('code'), $result, $ip);
    }

    public function test_a_code_that_is_over_stays_in_the_widget_for_some_hours(): void
    {
        $this->add([$this->slot('DAY1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z'), $this->slot('TEST1', '2027-02-01T09:00:00Z', '2027-02-01T10:30:00Z')])->assertOk();
        // One that was off all the time was never in front of players.
        DB::table('promo_codes')->whereCode('TEST1')->update(['enabled' => false]);
        $id = DB::table('promo_codes')->whereCode('DAY1')->value('id');
        DB::table('promo_codes')->update(['places' => 10000]);
        DB::table('promo_redeemed')->insert(array_map(fn ($i) => ['code' => $id, 'player' => "p0$i", 'result' => $i < 12 ? 'ok' : 'fail'], range(0, 20)));
        $this->open('view')->assertJsonPath('over', []);
        $this->travelTo('2027-02-01T11:00:00Z');
        $this->open('view')->assertJsonCount(1, 'over')->assertJsonPath('over.0.code', 'DAY1')->assertJsonPath('over.0.taken', null)->assertJsonPath('over.0.amount', 100)
            ->assertJsonPath('view.kind', 'feature')->assertJsonPath('changes_at', '2027-02-02T11:00:00Z');
        $this->open('feature')->assertSee('"filled":false', false);
        $this->open('popup')->assertStatus(410);
        foreach ([[6, 1], [0, 0]] as [$hours, $left]) {
            $this->change(fn ($doc) => $doc->settings->finished_hours = $hours)->assertOk();
            $this->open('view')->assertJsonCount($left, 'over');
        }
        $this->change(fn ($doc) => $doc->settings->finished_hours = 7)->assertUnprocessable();
        $this->change(fn ($doc) => $doc->settings->finished_hours = 3)->assertOk();
        $this->travelTo('2027-02-01T14:00:00Z');
        $this->open('view')->assertJsonPath('over', []);
        // What was over before there was this rule never comes back.
        $this->change(fn ($doc) => $doc->settings->finished_hours = 24)->assertOk();
        DB::table('promo_codes')->update(['shows_end' => false]);
        $this->open('view')->assertJsonPath('over', []);
    }

    public function test_a_code_that_is_switched_off_while_it_is_live_is_over(): void
    {
        $this->add([$this->slot('LIVE1', '2027-02-01T09:00:00Z', '2027-02-01T20:00:00Z'), $this->slot('LATER1', '2027-02-05T09:00:00Z', '2027-02-05T20:00:00Z')])->assertOk();
        $flip = function (string $code, bool $on, array $more = []) {
            $row = array_column($this->getJson($this->url.'/promo')->json('codes'), null, 'code')[$code];

            return $this->putJson($this->url.'/promo/codes/'.$row['id'], $more + ['enabled' => $on] + $row, ['If-Match' => $row['etag']])->assertOk();
        };
        $flip('LATER1', false);
        // Cancelled, it is gone at once. Used up, the widget says so.
        $flip('LIVE1', false);
        $this->open('view')->assertJsonPath('views', [])->assertJsonPath('over', []);
        $flip('LIVE1', true);
        $flip('LIVE1', false, ['used_up' => true]);
        $this->open('view')->assertJsonPath('views', [])->assertJsonCount(1, 'over')->assertJsonPath('over.0.code', 'LIVE1')->assertJsonPath('changes_at', '2027-02-02T10:00:00Z');
        $flip('LIVE1', true);
        $this->open('view')->assertJsonPath('over', [])->assertJsonPath('view.code', 'LIVE1');
        // Used up, says the person who ends it. The number shows when the code had worked.
        $flip('LIVE1', false, ['used_up' => true, 'places' => 20000]);
        $this->open('view')->assertJsonPath('over.0.code', 'LIVE1')->assertJsonPath('over.0.taken', null);
        DB::table('promo_redeemed')->insert(['code' => DB::table('promo_codes')->whereCode('LIVE1')->value('id'), 'player' => '40000200', 'result' => 'ok']);
        \App\PromoKept::forget($this->brand);
        $this->open('view')->assertJsonPath('over.0.taken', 20000);
        $flip('LIVE1', true);
        $flip('LIVE1', false);
        $this->open('view')->assertJsonPath('over', []);
    }

    public function test_a_code_ends_when_it_is_refused_for_many_different_players_in_a_row(): void
    {
        $this->add([$this->slot('BAD1', '2027-02-01T09:00:00Z', '2027-02-01T20:00:00Z')])->assertOk();
        $id = DB::table('promo_codes')->value('id');
        $this->change(fn ($doc) => $doc->settings->finish_after = 5)->assertOk();
        $row = fn () => DB::table('promo_refused')->count();
        foreach ([1, 1, 2, 3] as $player) {
            $this->tried($id, $player)->assertNoContent();
        }
        $this->assertSame(3, $row(), 'a player counts once');
        // For one player it works, so the code is good. The count starts again, also when a deposit is asked for.
        foreach (['ok', 'deposit'] as $good) {
            $this->tried($id, 4, $good)->assertNoContent();
            $this->assertSame(0, $row());
            $this->tried($id, 1)->assertNoContent();
        }
        // What somebody types into the website's own form is another report, and never counts here.
        $this->says('redeemed', 20, 'BAD1', 'fail')->assertNoContent();
        $this->assertSame(1, $row());
        // One press is for one answer, and the word of an older frame changes nothing.
        $this->tried($id, 1)->assertNoContent();
        $this->says('redeemed', 1, 'BAD1', 'fail')->assertNoContent();
        $this->says('tried', 21, $id, 'fail')->assertNoContent();
        $this->assertSame(1, $row());
        // An answer long after the press is another one.
        $this->says('tried', 22, $id, 'press')->assertNoContent();
        $this->travel(11)->minutes();
        $this->says('redeemed', 22, 'BAD1', 'fail')->assertNoContent();
        $this->assertSame(1, $row());
        $this->travel(-11)->minutes();
        $this->assertSame(1, DB::table('promo_presses')->count());
        // One address counts for a few players only, and is not kept as it is.
        $this->change(fn ($doc) => $doc->settings->finish_after = 20)->assertOk();
        foreach (range(50, 64) as $player) {
            $this->tried($id, $player, 'fail', '10.9.9.9')->assertNoContent();
        }
        $this->assertSame(11, $row());
        $this->assertSame(0, DB::table('promo_refused')->where('place', 'like', '%10.9%')->count());
        $this->open('view')->assertJsonPath('view.code', 'BAD1');
        foreach (range(70, 78) as $player) {
            $this->tried($id, $player)->assertNoContent();
        }
        // It never worked for anybody, so nothing says that all are taken.
        DB::table('promo_redeemed')->delete();
        DB::table('promo_codes')->update(['places' => 10000]);
        $this->open('view')->assertJsonPath('views', [])->assertJsonPath('over.0.code', 'BAD1')->assertJsonPath('over.0.taken', null);
        DB::table('promo_redeemed')->insert(['code' => $id, 'player' => '40000200', 'result' => 'ok']);
        \App\PromoKept::forget($this->brand);
        $this->open('view')->assertJsonPath('over.0.taken', 10000);
        $this->open('popup')->assertStatus(410);
        $this->assertSame(0, $row(), 'nothing stays of a code that is over');
        $code = $this->getJson($this->url.'/promo')->assertJsonPath('codes.0.enabled', false)->assertJsonPath('codes.0.refused', 20)->json('codes.0');
        $this->getJson($this->url.'/operations?page=1')->assertOk()->assertJsonPath('promo_ended', 1);
        $this->putJson($this->url.'/promo/codes/'.$code['id'], ['enabled' => true] + $code, ['If-Match' => $code['etag']])->assertOk()->assertJsonPath('codes.0.refused', null);
        $this->open('view')->assertJsonPath('view.code', 'BAD1')->assertJsonPath('over', []);
        // 0 never ends one, and nobody else's website can report.
        $this->change(fn ($doc) => $doc->settings->finish_after = 0)->assertOk();
        $this->tried($id, 90)->assertNoContent();
        $this->assertSame(0, $row());
        foreach (['used', 'site', ''] as $other) {
            $this->says('tried', 91, $id, $other)->assertUnprocessable();
        }
        $this->post("/embed/promo/$this->brand/tried", ['player' => '40000092', 'code' => $id, 'result' => 'press'], ['Origin' => self::SITE])->assertForbidden();
    }

    public function test_a_new_code_waits_until_a_person_shows_it_to_everybody(): void
    {
        $slots = [$this->slot('NEW1', '2027-02-01T09:00:00Z', '2027-02-01T20:00:00Z'), $this->slot('NEW2', '2027-02-03T09:00:00Z', '2027-02-03T20:00:00Z'), $this->slot('NEW3', '2027-02-04T09:00:00Z', '2027-02-04T20:00:00Z')];
        // Without a word about it, a code is off: no screen can show one by forgetting something.
        $look = ['codes' => $slots, 'amount' => 100, 'design' => 'ticket'];
        $made = $this->postJson($this->url.'/promo/codes', $look)->assertOk()->assertJsonPath('codes.0.enabled', false)->assertJsonPath('codes.0.waits', true)->json('codes');
        $this->open('view')->assertJsonPath('views', [])->assertJsonPath('view.kind', 'feature');
        $this->open('popup')->assertStatus(410);
        // Any other change leaves it where it is.
        $save = fn (array $row, array $next) => $this->putJson($this->url.'/promo/codes/'.$row['id'], $next + array_diff_key($row, ['enabled' => 1]), ['If-Match' => $row['etag']]);
        $save($made[0], ['amount' => 200])->assertOk()->assertJsonPath('codes.0.enabled', false)->assertJsonPath('codes.0.waits', true);
        $this->open('view')->assertJsonPath('views', []);
        // One press for some of them. One that is not there, or is shown already, is no reason to show another.
        $show = fn (array $ids) => $this->postJson($this->url.'/promo/codes/show', ['ids' => $ids]);
        $show([])->assertUnprocessable();
        $show([(string) \Illuminate\Support\Str::uuid()])->assertStatus(409);
        $show([$made[0]['id'], $made[1]['id']])->assertOk()->assertJsonPath('codes.0.enabled', true)->assertJsonPath('codes.0.waits', false)->assertJsonPath('codes.1.enabled', true)->assertJsonPath('codes.2.enabled', false)->assertJsonPath('codes.2.waits', true);
        $show([$made[0]['id']])->assertStatus(409);
        $this->open('view')->assertJsonPath('view.code', 'NEW1')->assertJsonPath('view.amount', 200);
        // Switched off later, it does not wait as a new one. With another text it is a new one, also while it is live.
        $row = $this->getJson($this->url.'/promo')->json('codes.0');
        $row = $this->putJson($this->url.'/promo/codes/'.$row['id'], ['enabled' => false] + $row, ['If-Match' => $row['etag']])->assertOk()->assertJsonPath('codes.0.waits', false)->json('codes.0');
        $row = $this->putJson($this->url.'/promo/codes/'.$row['id'], ['enabled' => true] + $row, ['If-Match' => $row['etag']])->assertOk()->json('codes.0');
        $this->tried($row['id'], 1, 'ok')->assertNoContent();
        $this->assertNotNull($row = $this->getJson($this->url.'/promo')->json('codes.0'));
        $this->assertNotNull($row['worked_at']);
        $save($row, ['amount' => 300])->assertOk()->assertJsonPath('codes.0.enabled', true)->assertJsonPath('codes.0.worked_at', $row['worked_at']);
        $save($this->getJson($this->url.'/promo')->json('codes.0'), ['code' => 'OTHER1'])->assertOk()->assertJsonPath('codes.0.enabled', false)->assertJsonPath('codes.0.waits', true)->assertJsonPath('codes.0.worked_at', null);
        $this->open('view')->assertJsonPath('views', [])->assertJsonPath('over', []);
    }

    public function test_settings_from_before_open_twice_and_again_after_twelve_hours(): void
    {
        $this->change(fn ($doc) => $doc->settings->popup = 'new_code')->assertOk();
        $this->assertSame('new_code', \App\Promo::of($this->brand)->document->settings->popup, 'a choice of now stays');
        foreach (['new_code' => 'times', 'every_visit' => 'every_visit'] as $was => $is) {
            $old = json_decode(DB::table('promos')->value('document'));
            $old->settings->popup = $was;
            unset($old->settings->popup_times, $old->settings->popup_hours, $old->settings->finish_after, $old->settings->finished_hours, $old->settings->redeemed_hours, $old->settings->places);
            DB::table('promos')->update(['document' => json_encode($old)]);
            $new = \App\Promo::of($this->brand)->document->settings;
            $this->assertSame([$is, 2, 12, 1000, 24, 24, 20000], [$new->popup, $new->popup_times, $new->popup_hours, $new->finish_after, $new->finished_hours, $new->redeemed_hours, $new->places]);
        }
    }

    public function test_without_a_code_both_widgets_get_every_feature_that_is_on(): void
    {
        $on = ['Partial Cash Out', '2 Goals Ahead', 'Edit Your Bet', '10% Sport Cashback', 'Auto Cash Out', 'Single Boost', 'Bet Builder'];
        $data = function (string $frame) {
            $page = $this->open($frame)->assertOk()->assertHeader('X-Robots-Tag', 'noindex');
            $this->assertStringContainsString("frame-ancestors 'self' ".self::SITE, $page->headers->get('Content-Security-Policy'));
            preg_match('~id="data">(.*?)</script>~s', $page->getContent(), $data);

            return json_decode($data[1], true);
        };
        // The browser of each visitor chooses one (tests/promo.mjs), and everybody gets the same answer.
        foreach (['feature', 'widget'] as $frame) {
            $this->assertSame($on, array_column($data($frame)['features'], 'title'), $frame);
        }
        $this->assertSame(['id', 'kind', 'picture', 'title', 'text', 'steps', 'button', 'url', 'only'], array_keys($data('feature')['features'][0]));
        $this->assertTrue($data('feature')['filled'], 'the promo widget explains a feature too, so this one hides beside it');
        // A day later nothing is different, so no open page has to ask at midnight.
        $holiday = $this->open('view')->assertJsonPath('view.kind', 'feature')->assertJsonCount(3, 'view.steps')
            ->assertJsonMissingPath('view.id')->assertJsonMissingPath('view.enabled')->assertJsonMissingPath('features')->json('changes_at');
        $this->assertNotSame('2027-02-01T21:00:00Z', $holiday);
        // It is no reason for a pop-up, and a pop-up has no need of the features.
        $this->open('state')->assertJsonPath('popups', []);
        $this->open('popup')->assertStatus(410);
        // A planned code and a live one come first.
        $this->add([$this->slot('NEXT1', '2027-02-10T09:00:00Z', '2027-02-10T10:00:00Z')])->assertOk();
        $this->open('view')->assertJsonPath('view.kind', 'soon');
        $this->travelTo('2027-02-10T09:30:00Z');
        $this->open('view')->assertJsonPath('view.code', 'NEXT1')->assertJsonPath('idle.kind', 'feature');
        $this->assertArrayNotHasKey('features', $data('popup'));
        $this->assertFalse($data('feature')['filled'], 'its own widget shows beside a live code');
        $this->travelTo('2027-02-10T12:00:00Z');
        // The ones that are off have no turn, and the order is the one of the list.
        $this->change(function ($doc) {
            $doc->features->list[1]->enabled = $doc->features->list[3]->enabled = false;
            $doc->features->list = array_reverse($doc->features->list);
        })->assertOk();
        $this->assertSame(['Bet Builder', 'Single Boost', 'Auto Cash Out', 'Edit Your Bet', 'Partial Cash Out'], array_column($data('widget')['features'], 'title'));
        // Settings from before a feature said where it counts get the ready list once. An emptied list stays empty.
        $kept = json_decode(DB::table('promos')->value('document'));
        foreach ($kept->features->list as $one) {
            unset($one->only);
            $one->enabled = $one->id === 'goals';
        }
        DB::table('promos')->update(['document' => json_encode($kept)]);
        $this->open('view')->assertJsonPath('view.title', '2 Goals Ahead')->assertJsonCount(18, 'view.only')->assertJsonPath('view.only.0', 'Premier League, England');
        $this->change(function ($doc) {
            array_column($doc->features->list, null, 'id')['goals']->only = [];
        })->assertOk();
        $this->open('view')->assertJsonPath('view.title', '2 Goals Ahead')->assertJsonPath('view.only', []);
        $this->change(fn ($doc) => $doc->features->enabled = false)->assertOk();
        $this->open('view')->assertJsonPath('view.kind', 'empty');
        $this->assertArrayNotHasKey('features', $data('widget'));
        $this->assertCount(1, $data('feature')['features'], 'the switch is about the promo widget only');
        $this->change(function ($doc) {
            $doc->features->enabled = true;
            $doc->features->list = [];
        })->assertOk();
        $this->open('view')->assertJsonPath('view.kind', 'empty');
        $this->assertSame([], $data('feature')['features']);
    }

    public function test_the_widget_of_the_winners_is_an_empty_frame_for_our_websites(): void
    {
        $page = $this->open('winners')->assertOk()->assertHeader('X-Robots-Tag', 'noindex');
        $this->assertStringContainsString("frame-ancestors 'self' ".self::SITE, $page->headers->get('Content-Security-Policy'));
        $this->assertStringContainsString('"now":"', $page->getContent());
        $this->get('/embed/promo/'.Str::uuid().'/winners')->assertNotFound();
    }

    public function test_a_feature_is_on_only_with_all_its_words_and_a_full_link(): void
    {
        $this->change(fn ($doc) => $doc->features->list[0]->steps[1] = ' ')->assertUnprocessable();
        $this->change(function ($doc) {
            $doc->features->list[0]->steps[1] = '';
            $doc->features->list[0]->enabled = false;
        })->assertOk();
        foreach ([fn ($doc) => $doc->features->list[1]->url = 'javascript:alert(1)', fn ($doc) => $doc->features->list[1]->url = '//evil.example', fn ($doc) => $doc->features->list[1]->picture = 'other', fn ($doc) => $doc->features->list[1]->id = 'partial',
            fn ($doc) => array_pop($doc->features->list[1]->steps), fn ($doc) => $doc->features->list[1]->text = str_repeat('x', 91)] as $bad) {
            $this->change($bad)->assertUnprocessable();
        }
        $this->change(fn ($doc) => $doc->features->list[1]->url = $doc->features->list[1]->button = '')->assertOk();
    }

    public function test_switches_holidays_and_the_amount_before_a_code_starts(): void
    {
        $this->add([$this->slot('NOW1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z'), $this->slot('NEXT1', '2027-02-01T20:00:00Z', '2027-02-02T11:00:00Z')])->assertOk();
        $this->change(fn ($doc) => $doc->enabled = false)->assertOk();
        $this->open('view')->assertJsonPath('view.kind', 'feature');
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
        $this->add([$this->slot('OTHER', '2027-02-01T10:00:00Z', '2027-02-01T10:30:00Z')])->assertOk();
        $this->add([$this->slot('THIRD', '2027-02-01T10:10:00Z', '2027-02-01T10:20:00Z')])->assertStatus(409);
        $other = DB::table('promo_codes')->whereCode('OTHER')->value('id');
        $this->deleteJson($this->url.'/promo/codes/'.$other, [], ['If-Match' => '"v1"'])->assertOk();
        // A holiday lasts from midnight to midnight in Ethiopia, and a live code comes before it.
        $this->change(function ($doc) {
            $genna = array_column($doc->holidays, null, 'design')['genna'];
            $genna->from = $genna->to = '2027-02-02';
        })->assertOk();
        $this->open('view')->assertJsonPath('changes_at', '2027-02-01T20:00:00Z');
        $this->travelTo('2027-02-01T20:59:59Z');
        $this->open('view')->assertJsonPath('view.code', 'NEXT1');
        $this->travelTo('2027-02-02T11:00:00Z');
        $this->open('view')->assertJsonPath('view.kind', 'holiday')->assertJsonPath('view.title', 'መልካም ገና!')->assertJsonPath('changes_at', '2027-02-02T21:00:00Z');
        $this->travelTo('2027-02-02T21:00:00Z');
        $this->open('view')->assertJsonPath('view.kind', 'feature');
    }

    /** The first announcement of the ready settings, ready to be switched on. */
    private function announce(array $more = []): callable
    {
        return function ($doc) use ($more) {
            foreach ($more + ['enabled' => true, 'url' => 'https://t.me/Test_support1'] as $key => $value) {
                $doc->notices[0]->$key = $value;
            }
        };
    }

    public function test_an_announcement_is_on_only_when_it_is_complete(): void
    {
        $this->change($this->announce(['url' => '']))->assertUnprocessable()->assertJsonPath('message', 'Paste the link of the button first, or turn the button off.');
        $this->change($this->announce(['has_button' => false, 'url' => '', 'note' => []]))->assertUnprocessable();
        foreach (['http://t.me/x', 'javascript:alert(1)', 'https://a b', 't.me/Test_support1'] as $bad) {
            $this->change($this->announce(['url' => $bad]))->assertUnprocessable();
        }
        $run = fn (array $more) => [(object) ['runs' => [(object) ($more + ['t' => 'x'])]]];
        foreach ([$run(['a' => 'http://x.example']), $run(['a' => 'javascript:alert(1)']), $run(['html' => '<b>']), $run(['b' => 'yes']), $run(['t' => str_repeat('x', 1999)] ) + [1 => (object) ['runs' => [(object) ['t' => 'more']]]]] as $i => $note) {
            $this->assertSame(422, $this->change($this->announce(['note' => $note]))->status(), 'note '.$i);
        }
        $this->change($this->announce(['picture' => 'unknown']))->assertUnprocessable();
        $this->open('notice/support')->assertStatus(410);
        $this->assertSame(0, $this->getJson($this->url.'/promo')->json('version'));

        $note = [(object) ['big' => true, 'runs' => [(object) ['t' => 'Hello </script><b>']]], (object) ['runs' => [(object) ['t' => 'bold', 'b' => true], (object) ['t' => 'link', 'a' => 'https://x.example/?a=1&b=2']]]];
        $this->change($this->announce(['note' => $note, 'picture' => 'genna']))->assertOk();
        $this->assertDatabaseHas('audit', ['event' => 'promo.announcement_on']);
        $this->open('notice/support')->assertOk()->assertSee('Test_support1')->assertDontSee('</script><b>', false);
        $first = $this->open('state')->assertJsonCount(1, 'popups')->assertJsonPath('popups.0.page', '/notice/support')->assertJsonPath('popups.0.info', 'support')->assertJsonPath('popups.0.once', false)->json('popups.0.id');
        // It does not depend on the promos.
        $this->change(fn ($doc) => $doc->enabled = false)->assertOk();
        $this->open('state')->assertJsonPath('popups.0.id', $first);
        // Without its button it needs no link, and a changed one shows again.
        $this->change($this->announce(['has_button' => false, 'url' => '', 'popup' => 'once']))->assertOk();
        $this->assertNotSame($first, $this->open('state')->assertJsonPath('popups.0.once', true)->json('popups.0.id'));
        $this->open('notice/support')->assertDontSee('Test_support1');
        // The picture of a design that it uses stays.
        $this->change(fn ($doc) => $doc->designs = array_values(array_filter($doc->designs, fn ($one) => $one->id !== 'genna')))->assertUnprocessable();
        $this->change($this->announce(['enabled' => false]))->assertOk();
        $this->assertDatabaseHas('audit', ['event' => 'promo.announcement_off']);
        $this->open('state')->assertJsonPath('popups', []);
    }

    public function test_announcements_have_days_and_share_one_pop_up_with_the_codes(): void
    {
        $this->add([$this->slot('NOW1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z'), $this->slot('NOW2', '2027-02-01T09:30:00Z', '2027-02-01T11:30:00Z')])->assertOk();
        $this->change(function ($doc) {
            $this->announce()($doc);
            $doc->notices[] = (object) (['id' => 'later', 'name' => 'Later', 'from' => '2027-02-02', 'to' => '2027-02-03', 'has_button' => false] + (array) $doc->notices[0]);
        })->assertOk();
        $this->open('state')->assertJsonCount(2, 'popups')->assertJsonPath('popups.0.info', 'support')->assertJsonPath('popups.1.page', '/popup')->assertJsonCount(2, 'popups.1.codes')
            ->assertJsonPath('code', 'NOW2')->assertJsonPath('codes', ['NOW2', 'NOW1']);
        $data = function (string $page) {
            preg_match('~<script type="application/json" id="data">(.*?)</script>~s', $this->open($page)->assertOk()->getContent(), $found);

            return json_decode($found[1]);
        };
        $both = $data('popup?info=support,later,nothing');
        $this->assertSame(['support'], array_column($both->infos, 'name'));
        $this->assertSame(['NOW2', 'NOW1'], array_column($both->views, 'code'));
        $this->assertSame([], $data('widget?info=support')->infos);
        $this->assertSame([], $data('popup')->infos);
        $this->open('notice?info=later')->assertStatus(410);
        // From midnight in Ethiopia, for two days.
        $this->travelTo('2027-02-01T21:00:00Z');
        $this->assertSame(['later', 'support'], array_column($data('notice?info=later,support')->infos, 'name'));
        $this->assertSame(['support'], array_column($data('popup?info=support')->infos, 'name'));
        $this->travelTo('2027-02-03T21:00:00Z');
        $this->open('notice/later')->assertStatus(410);
    }

    public function test_a_holiday_that_is_near_is_a_warning_until_something_is_planned(): void
    {
        $near = fn () => array_column($this->getJson($this->url.'/promo/holidays')->assertOk()->json('items'), 'days', 'id');
        $this->travelTo('2027-02-06T20:59:00Z');
        $this->assertSame([], $near(), 'eight days before');
        $this->travelTo('2027-02-06T21:00:00Z');
        $this->assertSame(['love' => 7], $near());
        $this->getJson($this->url.'/promo/holidays')->assertJsonPath('items.0.wish', false)->assertJsonPath('items.0.moon', false)->assertJsonPath('items.0.look.art', 'love');
        // Nothing reaches players by itself.
        $this->travelTo('2027-02-14T10:00:00Z');
        $this->assertSame(['love' => 0], $near());
        $this->open('view')->assertJsonPath('view.kind', 'feature');
        $this->travelTo('2027-02-10T10:00:00Z');
        $this->change(fn ($doc) => $doc->settings->warn_days = 3)->assertOk();
        $this->assertSame([], $near());
        $this->change(fn ($doc) => $doc->settings->warn_days = 5)->assertOk();
        // A code on that day, a banner on that day, or a wish that opens as a pop-up.
        $this->add([$this->slot('LOVE', '2027-02-14T10:00:00Z', '2027-02-14T11:00:00Z')])->assertOk();
        $this->assertSame([], $near());
        $row = $this->getJson($this->url.'/promo')->json('codes.0');
        $this->deleteJson($this->url.'/promo/codes/'.$row['id'], [], ['If-Match' => $row['etag']])->assertOk();
        $this->change($this->announce(['from' => '2027-02-14', 'to' => '2027-02-14']))->assertOk();
        $this->assertSame([], $near());
        $this->change($this->announce(['enabled' => false]))->assertOk();
        $love = fn (array $more) => $this->change(function ($doc) use ($more) {
            foreach ($more as $key => $value) {
                array_column($doc->holidays, null, 'id')['love']->$key = $value;
            }
        })->assertOk();
        $love(['popup' => true]);
        $this->assertSame([], $near());
        $this->travelTo('2027-02-14T10:00:00Z');
        $this->open('state')->assertJsonPath('popups.0.info', 'holiday-love')->assertJsonPath('popups.0.once', true);
        $this->open('notice/holiday-love')->assertOk()->assertSee('love');
        $love(['popup' => false, 'wish' => true]);
        $this->open('state')->assertJsonPath('popups', []);
        $this->open('view')->assertJsonPath('view.kind', 'holiday')->assertJsonPath('view.design.art', 'love');
        // Somebody does not want it this time. Next year it is back.
        $this->assertSame(['love' => 0], $near());
        $this->actingAs($this->member('Editor'));
        $this->deleteJson($this->url.'/promo/holidays/love')->assertForbidden();
        $this->actingAs($this->owner);
        $this->deleteJson($this->url.'/promo/holidays/nothing')->assertNotFound();
        $this->deleteJson($this->url.'/promo/holidays/love')->assertOk()->assertJsonPath('items', []);
        $this->travelTo('2028-02-13T10:00:00Z');
        $this->assertSame(['love' => 1], $near());
        // The moon decides some of them.
        $this->travelTo('2027-05-14T10:00:00Z');
        $this->getJson($this->url.'/promo/holidays')->assertJsonPath('items.0.id', 'arafa')->assertJsonPath('items.0.moon', true);
    }

    public function test_settings_from_before_keep_everything_and_get_what_is_new(): void
    {
        // As the live version saved them: one notice with an account, and ten designs.
        $old = Promo::defaults();
        $old->designs = array_values(array_filter($old->designs, fn ($one) => in_array($one->id, ['ticket', 'genna', 'adey'], true)));
        foreach ($old->designs as $one) {
            unset($one->group, $one->kind, $one->wish_title, $one->wish_line);
        }
        $old->designs[0]->title = 'My title';
        $old->designs[0]->button = $old->designs[1]->button = Promo::BUTTON[0];
        $old->designs[2]->button = '{amount} ብር ይውሰዱ';
        $old->holidays = array_values(array_filter($old->holidays, fn ($one) => $one->id === 'genna-2027'));
        unset($old->holidays[0]->key, $old->features, $old->notices, $old->ready, $old->settings->warn_days, $old->redeem->dialog, $old->redeem->answers[1]);
        $old->notice = (object) ['enabled' => true, 'title' => 'Title', 'text' => "One\n\nTwo", 'image' => null, 'footer' => 'Foot', 'account' => 'Test_support1', 'button' => 'Open', 'popup' => 'once'];
        DB::table('promos')->insert(['brand' => $this->brand, 'document' => json_encode($old), 'version' => 4, 'updated_at' => now()]);
        $now = $this->getJson($this->url.'/promo')->assertOk()->assertJsonPath('version', 4);
        $doc = json_decode($now->getContent())->document;
        $this->assertTrue($doc->redeem->dialog);
        $this->assertCount(8, $doc->features->list);
        // The answer that asks for a deposit is new, and comes once.
        $this->assertSame(['fail', 'deposit'], array_column($doc->redeem->answers, 'result'));
        $this->assertObjectNotHasProperty('notice', $doc);
        $this->assertCount(1, $doc->notices);
        $notice = $doc->notices[0];
        $this->assertSame([true, 'https://t.me/Test_support1', 'Open', 'once', true], [$notice->enabled, $notice->url, $notice->button, $notice->popup, $notice->has_button]);
        $this->assertEquals([['big' => true, 'runs' => [['t' => 'Title']]], ['runs' => [['t' => 'One']]], ['runs' => [['t' => 'Two']]], ['runs' => [['t' => 'Foot', 'b' => true]]]], json_decode(json_encode($notice->note), true));
        $this->open('notice/support')->assertOk()->assertSee('Test_support1');
        // New designs are added, removed ones stay away, and changed ones keep their words.
        $designs = array_column($doc->designs, null, 'id');
        $this->assertSame('My title', $designs['ticket']->title);
        $this->assertSame(['other', 'holiday', 'ethiopian'], [$designs['ticket']->group, $designs['genna']->group, $designs['genna']->kind]);
        $this->assertArrayHasKey('arsenal-happy', $designs);
        // The redeem button says its new words, unless somebody wrote other ones.
        $this->assertSame([Promo::BUTTON[1], Promo::BUTTON[1], '{amount} ብር ይውሰዱ', Promo::BUTTON[1]],
            array_map(fn ($id) => $designs[$id]->button, ['ticket', 'genna', 'adey', 'arsenal-happy']));
        $this->assertArrayNotHasKey('meskel', $designs);
        // A holiday that has passed waits at its next date, and new ones wish nothing by themselves.
        $days = array_column($doc->holidays, null, 'id');
        $this->assertSame('2028-01-07', $days['genna-2027']->from);
        $this->assertFalse($days['fitr']->wish);
        $this->change(fn ($doc) => $doc->holidays = [])->assertOk()->assertJsonPath('version', 5)->assertJsonPath('document.holidays', []);
        $this->getJson($this->url.'/promo')->assertJsonPath('document.holidays', [])->assertJsonPath('document.ready', 3);
        // From then on the words are the person's own, also the old ones.
        $this->change(fn ($doc) => $doc->designs[0]->button = Promo::BUTTON[0])->assertOk();
        $this->getJson($this->url.'/promo')->assertJsonPath('document.designs.0.button', Promo::BUTTON[0]);
        $this->change(fn ($doc) => array_pop($doc->redeem->answers))->assertOk();
        $this->getJson($this->url.'/promo')->assertJsonCount(1, 'document.redeem.answers');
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
            fn ($doc) => $doc->designs[0]->art = 'nothing',
            fn ($doc) => $doc->notices[] = clone $doc->notices[0],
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
        $this->open('view')->assertJsonPath('empty.design.image', "/media/$id/0");
        $this->postJson($this->url."/media/$id/archive")->assertStatus(409);
        $this->change(fn ($doc) => $doc->designs[0]->image = null)->assertOk();
        $this->assertSame(404, $anyone());
        $this->postJson($this->url."/media/$id/archive")->assertNoContent();
    }

    public function test_a_page_holds_only_the_place_of_the_widget(): void
    {
        $this->add([$this->slot('NOW1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z')])->assertOk();
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->nodes = [(object) ['id' => 'promo', 'kind' => 'promo_widget'], (object) ['id' => 'feature', 'kind' => 'feature_widget'], (object) ['id' => 'winners', 'kind' => 'winners_widget']];
        $path = $this->make('pages', $page);
        $live = $this->postJson($path.'/publish', ['version' => 1], ['Idempotency-Key' => (string) Str::uuid()]);
        $live->assertOk()->assertJsonPath('status', 'published');
        $html = $this->get('/embed/pages/'.basename($path))->assertOk()->getContent();
        $this->assertStringContainsString('promo_widget', $html);
        $this->assertStringContainsString('feature_widget', $html);
        $this->assertStringContainsString('winners_widget', $html);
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
        $this->assertSame([false], array_column($doc->notices, 'enabled'));
        $this->assertSame([''], array_column($doc->notices, 'url'));
    }

    /** What public/index.php does before the application starts. */
    private function kept(string $page, ?string $origin = null, string $method = 'GET'): ?array
    {
        return PromoKept::answer(['REQUEST_METHOD' => $method, 'REQUEST_URI' => "/embed/promo/$this->brand/$page", 'HTTP_ORIGIN' => $origin], now()->getTimestampMs());
    }

    public function test_many_visitors_get_one_kept_answer(): void
    {
        config(['cms.promo_keep' => 3]);
        $this->add([$this->slot('NOW1', '2027-02-01T09:00:00Z', '2027-02-01T10:00:20Z')])->assertOk();
        $this->assertNull($this->kept('state'));
        $first = $this->open('state', ['Origin' => self::SITE])->assertJsonPath('codes', ['NOW1']);

        // The same text and headers for the next visitor, with the clock of that moment.
        $this->travelTo('2027-02-01T10:00:02.500Z');
        [$headers, $text] = $this->kept('state', self::SITE);
        $this->assertSame(['now' => '2027-02-01T10:00:02.500Z'] + $first->json(), json_decode($text, true));
        $sent = [];
        foreach ($headers as $header) {
            [$name, $value] = explode(': ', $header, 2);
            $sent[strtolower($name)] = $value;
        }
        foreach (['content-type', 'cache-control', 'vary', 'x-robots-tag', 'referrer-policy', 'x-content-type-options', 'access-control-allow-origin'] as $name) {
            $this->assertSame($first->headers->get($name), $sent[$name], $name);
        }
        // The application notes a website that is not in the list, once in ten minutes.
        $this->assertNull($this->kept('state', 'https://other.example'));
        foreach ([null, 'https://other.example'] as $origin) {
            $this->assertStringNotContainsStringIgnoringCase('Allow-Origin', implode(' ', $this->kept('state', $origin)[0]));
        }
        foreach (['view', 'widget', 'popup', 'own'] as $page) {
            $first = $this->open($page)->assertOk();
            [$headers, $text] = $this->kept($page);
            $this->assertSame($first->getContent(), $text);
            $this->assertStringContainsString('NOW1', $text);
            $policy = $first->headers->get('Content-Security-Policy');
            $this->assertSame((bool) $policy, in_array(strtolower("content-security-policy: $policy"), array_map(strtolower(...), $headers), true));
        }

        // Nothing else is kept.
        $this->assertNull($this->kept('state', null, 'POST'));
        $this->assertNull($this->kept('state', null, 'HEAD'));
        $this->assertNull($this->kept('player'));
        $this->assertNull($this->kept('state?x=1'));
        $this->assertNull($this->kept('../../state'));

        // A change that didn't come through this server shows after three seconds.
        DB::table('promo_codes')->whereBrand($this->brand)->update(['code' => 'NOW2']);
        $this->assertStringContainsString('NOW1', $this->kept('state')[1]);
        $this->travelTo('2027-02-01T10:00:03.100Z');
        $this->assertNull($this->kept('state'));
        // One visitor waits for the new answer. The others get the last one meanwhile.
        $this->assertStringContainsString('NOW1', $this->kept('state')[1]);
        $this->open('state')->assertJsonPath('codes', ['NOW2']);
        $this->assertStringContainsString('NOW2', $this->kept('state')[1]);

        // A change in the Studio shows at once.
        $this->change(fn ($doc) => $doc->enabled = false)->assertOk();
        $this->assertNull($this->kept('state'));
        $this->open('state')->assertJsonPath('codes', []);
        $this->change(fn ($doc) => $doc->enabled = true)->assertOk();

        // A code ends on time, also between two answers.
        $this->travelTo('2027-02-01T10:00:19Z');
        $this->open('state')->assertJsonPath('codes', ['NOW2']);
        $this->assertStringContainsString('NOW2', $this->kept('state')[1]);
        $this->travelTo('2027-02-01T10:00:20Z');
        $this->assertNull($this->kept('state'));
        $this->open('state')->assertJsonPath('codes', []);

        // An answer of more than a minute ago is never given.
        $this->travelTo('2027-02-01T10:01:30Z');
        $this->assertNull($this->kept('state'));
        $this->assertNull($this->kept('state'));
        DB::table('brands')->whereId($this->brand)->update(['archived_at' => now()]);
        $this->open('state')->assertNotFound();
        $this->assertNull($this->kept('state'));
        config(['cms.promo_keep' => 0]);
    }

    public function test_only_addresses_that_name_messages_of_now_are_kept(): void
    {
        config(['cms.promo_keep' => 3]);
        $this->change(function ($doc) {
            $one = $doc->notices[0];
            $doc->notices = [];
            foreach (['a1', 'b2'] as $id) {
                $doc->notices[] = (object) (['id' => $id, 'enabled' => true, 'has_button' => false] + (array) $one);
            }
        })->assertOk();
        $names = array_column($this->open('state')->json('popups'), 'info');
        $this->assertCount(2, $names);
        $good = 'notice?info='.implode(',', $names);
        $this->open($good)->assertOk();
        $this->assertNotNull($this->kept($good));
        $this->open('notice/'.$names[0])->assertOk();
        $this->assertNotNull($this->kept('notice/'.$names[0]));
        foreach (['notice?info='.implode(',', array_reverse($names)), $good.',made-up', $good.','.$names[1], $good.',t-1234-a1', str_replace(',', ',,', $good), 'widget?info='.$names[0], 'state?info='.$names[0]] as $other) {
            $this->open($other)->assertOk();
            $this->assertNull($this->kept($other), $other);
        }
    }

    public function test_personal_codes_never_enter_a_kept_answer(): void
    {
        config(['cms.promo_keep' => 3]);
        $this->add([$this->slot('NOW1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z')])->assertOk();
        DB::table('promo_players')->insert(['id' => (string) Str::uuid(), 'brand' => $this->brand, 'player' => 'made-up-1', 'code' => 'ONLYMINE', 'key' => 'onlymine',
            'amount' => 50, 'design' => 'vip', 'ends_at' => '2027-02-08T10:00:00Z']);
        $this->post("/embed/promo/$this->brand/player", ['player' => 'made-up-1'], ['Origin' => self::SITE])->assertOk()->assertSee('ONLYMINE');
        foreach (['state', 'view', 'widget', 'popup', 'own'] as $page) {
            $this->open($page)->assertOk()->assertDontSee('ONLYMINE')->assertDontSee('made-up-1');
        }
        $files = glob(storage_path("framework/cache/promo/$this->brand/*"));
        // The last two are for a player about whom there is nothing to say: that answer, and the marks of the others.
        $this->assertSame(['own', 'player', 'players', 'popup', 'state', 'view', 'widget'], array_values(array_map(basename(...), array_filter($files, fn ($file) => ! str_ends_with($file, '.new')))));
        foreach ($files as $file) {
            $this->assertStringNotContainsString('ONLYMINE', file_get_contents($file));
            $this->assertStringNotContainsString('made-up-1', file_get_contents($file));
        }
    }

    public function test_a_change_in_the_studio_gives_another_mark(): void
    {
        $mark = fn () => $this->open('state')->json('mark');
        $first = $mark();
        $this->assertSame($first, $mark());
        $this->assertSame($first, $this->open('view')->json('mark'));
        $this->add([$this->slot('NOW1', '2027-02-01T09:00:00Z', '2027-02-01T11:00:00Z')])->assertOk();
        $this->assertNotSame($first, $mark());
    }
}
