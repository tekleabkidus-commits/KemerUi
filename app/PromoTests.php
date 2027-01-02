<?php

namespace App;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * A try of one code or one announcement on the real website, before everybody
 * sees it. For an hour it shows only to the players whose IDs are saved here,
 * whatever its schedule says. A test is never needed, and it doesn't count in
 * the results. A code is either a test or on for everybody, never both: a test
 * takes it off for everybody, and switching it on ends the test.
 */
final class PromoTests
{
    private const HOUR = 60;

    /** @return array<string, object> the tests that run now, by the ID of the code or the announcement */
    public static function active(string $brand): array
    {
        return DB::table('promo_tests')->whereBrand($brand)->where('until', '>', now())->get()->keyBy('item')->all();
    }

    /** What an announcement in a test is called in the address of its frame, so that nobody can guess it. */
    public static function name(object $test): string
    {
        return 't-'.substr(hash_hmac('sha256', "$test->brand $test->item $test->until", (string) config('app.key')), 0, 20).'-'.$test->item;
    }

    /** The website has answered a test. One that worked is over. */
    public static function answered(object $test, string $result): void
    {
        DB::table('promo_tests')->whereBrand($test->brand)->whereItem($test->item)
            ->update(['result' => in_array($result, ['ok', 'deposit'], true) ? $result : 'fail', 'answered_at' => now()] + ($result === 'ok' ? ['until' => now()] : []));
        if (in_array($result, ['ok', 'deposit'], true)) {
            Promo::worked([$test->item]);
        }
    }

    /** For the Studio: the tests of the last day. */
    public static function read(string $brand): object
    {
        $iso = fn ($value) => $value ? CarbonImmutable::parse($value)->utc()->format('Y-m-d\TH:i:s\Z') : null;

        return (object) DB::table('promo_tests')->whereBrand($brand)->where('until', '>', now()->subDay())->get()
            ->mapWithKeys(fn ($one) => [$one->item => ['until' => $iso($one->until), 'result' => $one->result, 'answered_at' => $iso($one->answered_at)]])->all();
    }

    public function start(string $brand, string $item)
    {
        Promo::change($brand, function () use ($brand, $item) {
            $saved = PromoPersonal::of($brand);
            abort_if($saved->stopped_at, 409, 'Everything is stopped. Press Start again first.');
            abort_unless($saved->testers, 422, 'Add your own player ID first.');
            if (Str::isUuid($item)) {
                $code = DB::table('promo_codes')->whereBrand($brand)->whereId($item)->first() ?? abort(404);
                abort_if(now()->gte($code->ends_at), 409, 'This code has ended. Add a new one.');
                if ($code->enabled) {
                    DB::table('promo_codes')->whereId($item)->update(['enabled' => false, 'finished_at' => null, 'refused' => null, 'used_up' => false, 'version' => $code->version + 1]);
                    DB::table('promo_refused')->whereCode($item)->delete();
                    Scope::audit($brand, 'promo.code_changed', $item, $code->version + 1);
                }
            } else {
                $notice = array_column(Promo::of($brand)->document->notices, null, 'id')[$item] ?? abort(404, 'Save the announcement first.');
                Promo::complete($notice);
            }
            DB::table('promo_tests')->upsert(['brand' => $brand, 'item' => $item, 'until' => now()->addMinutes(self::HOUR)->startOfSecond(), 'result' => null, 'answered_at' => null], ['brand', 'item']);
            Scope::audit($brand, 'promo.test_started', $brand);
        });

        return (new Promo)->read($brand);
    }

    public function stop(string $brand, string $item)
    {
        Promo::change($brand, function () use ($brand, $item) {
            DB::table('promo_tests')->whereBrand($brand)->whereItem($item)->delete();
            Scope::audit($brand, 'promo.test_stopped', $brand);
        });

        return (new Promo)->read($brand);
    }

    /** The player IDs that see a test. */
    public function testers(Request $r, string $brand)
    {
        Scope::check($brand, 'publish');
        $data = $r->validate(['players' => 'present|array|max:20', 'players.*' => ['string', 'regex:/^[A-Za-z0-9_-]{3,32}$/D']],
            ['players.max' => 'Up to 20 players can see a test.', 'players.*' => 'A player ID has 3 to 32 letters or numbers.']);
        Promo::change($brand, function () use ($brand, $data) {
            DB::table('promo_personal')->upsert(['brand' => $brand, 'testers' => json_encode(array_values(array_unique($data['players'])))], ['brand'], ['testers']);
            Scope::audit($brand, 'promo.testers', $brand);
        });

        return (new Promo)->read($brand);
    }
}
