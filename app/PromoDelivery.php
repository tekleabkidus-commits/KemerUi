<?php

namespace App;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

/**
 * What players see of the Promo codes place. Everything follows the clock of
 * this server. A code that has not started is never part of an answer: only
 * the time, the design and, when the brand wants it, the amount of the next one.
 */
final class PromoDelivery
{
    /** Holidays are days in Ethiopia, which keeps GMT+3 all year. */
    private const ZONE = '+03:00';

    /** Reports in an hour about codes that are not there, from one kind of browser at one network address. Many players can share both. */
    private const WRONG = 1000;

    /** Minutes in which the website answers a press on our button. */
    private const WAIT = 10;

    /** So many players with one network address count when a code is refused. Players of a mobile network share one. */
    private const PLACE = 10;

    private static function brand(string $id): object
    {
        $brand = DB::table('brands')->whereId($id)->whereNull('archived_at')->first(['id', 'origins']);
        abort_unless($brand, 404);
        $brand->origins = json_decode($brand->origins);

        return $brand;
    }

    private static function picture(string $brand, ?string $id): ?string
    {
        $variants = $id ? DB::table('media')->whereBrand($brand)->whereId($id)->whereState('ready')->value('variants') : null;
        $files = array_values(array_filter(json_decode($variants ?? '[]'), fn ($v) => str_starts_with($v->type ?? '', 'image/')));
        $fit = current(array_filter($files, fn ($v) => ($v->width ?? 0) >= 900)) ?: end($files);

        return $fit ? "/media/$id/$fit->file" : null;
    }

    private static function design(string $brand, object $doc, string $id): array
    {
        $design = array_column($doc->designs, null, 'id')[$id] ?? $doc->designs[0];

        return ['shape' => $design->shape, 'art' => $design->art, 'image' => self::picture($brand, $design->image), 'colors' => $design->colors,
            'title' => $design->title, 'line' => $design->line, 'button' => $design->button, 'backdrop' => $design->backdrop ?? null];
    }

    /** One code for everyone, as the frames draw it. */
    private static function code(string $brand, object $doc, object $c): array
    {
        return ['kind' => 'live', 'id' => $c->id, 'code' => $c->code, 'amount' => $c->amount, 'rule' => $c->own_rule ?? array_column($doc->rules, 'text', 'id')[$c->rule ?? ''] ?? null,
            'ends_at' => CarbonImmutable::parse($c->ends_at)->utc()->format('Y-m-d\TH:i:s\Z'), 'design' => self::design($brand, $doc, $c->design)];
    }

    /**
     * The codes for everyone that were over a short time ago, at most two. The
     * widget keeps them that long, and the pop-up doesn't. A code that was a test only never comes here.
     *
     * @return list<array{0: array, 1: CarbonImmutable}> what the widget shows, and until when
     */
    private static function finished(string $brand, object $doc, CarbonImmutable $now): array
    {
        $hours = $doc->settings->finished_hours;
        if (! $doc->enabled || ! $hours || self::halted($brand)) {
            return [];
        }
        $since = $now->subHours($hours);
        $end = 'case when enabled then ends_at when finished_at is not null then least(finished_at, ends_at) end';
        $codes = DB::table('promo_codes')->whereBrand($brand)->where('shows_end', true)->where('starts_at', '<=', $now)
            ->whereRaw("$end > ? and $end <= ?", [$since, $now])->orderByRaw("$end desc")->orderBy('id')->limit(2)->get(['*', DB::raw("$end as over_at")])->all();
        // Used up, and it had worked: only then is the number of its players said.
        $worked = $codes ? DB::table('promo_redeemed')->whereIn('code', array_column($codes, 'id'))->whereResult('ok')->distinct()->pluck('code')->all() : [];

        return array_map(fn ($c) => [['kind' => 'over', 'taken' => ! $c->enabled && $c->used_up && in_array($c->id, $worked, true) ? $c->places : null] + self::code($brand, $doc, $c), CarbonImmutable::parse($c->over_at)->addHours($hours)], $codes);
    }

    /** @return array{0: array, 1: list<object>} what shows at this moment, and the live codes, at most two */
    public static function now(string $brand, object $doc, ?CarbonImmutable $now = null): array
    {
        $now ??= CarbonImmutable::now();
        $codes = fn () => DB::table('promo_codes')->whereBrand($brand)->whereEnabled(true);
        // Everything is stopped: no code shows, and the widget still says when the next one comes.
        $live = $doc->enabled && ! self::halted($brand) ? $codes()->where('starts_at', '<=', $now)->where('ends_at', '>', $now)->orderByDesc('starts_at')->orderBy('ends_at')->orderBy('id')->limit(2)->get()->all() : [];
        $next = $doc->enabled ? $codes()->where('starts_at', '>', $now)->orderBy('starts_at')->first(['starts_at', 'design', 'amount']) : null;
        $time = fn ($value) => CarbonImmutable::parse($value)->utc();
        $changes = array_map(fn ($c) => $time($c->ends_at), $live);
        if ($next) {
            $changes[] = $time($next->starts_at);
        }
        $holiday = null;
        foreach ($doc->holidays as $day) {
            if (! ($day->wish ?? true)) {
                continue;
            }
            $from = CarbonImmutable::parse($day->from.'T00:00:00'.self::ZONE);
            $to = CarbonImmutable::parse($day->to.'T00:00:00'.self::ZONE)->addDay();
            if ($now->gte($from) && $now->lt($to)) {
                $holiday ??= $day;
                $changes[] = $to;
            } elseif ($now->lt($from)) {
                $changes[] = $from;
            }
        }
        $finished = self::finished($brand, $doc, $now);
        array_push($changes, ...array_column($finished, 1));
        $iso = fn ($value) => $value->utc()->format('Y-m-d\TH:i:s\Z');
        $empty = ['kind' => 'empty', 'title' => $doc->messages->empty, 'line' => $doc->messages->empty_line, 'design' => self::design($brand, $doc, $doc->messages->design)];
        // What shows when no code is live, and to a player who has redeemed every live code.
        if ($holiday) {
            $idle = ['kind' => 'holiday', 'title' => $holiday->title, 'line' => $holiday->line, 'starts_at' => $next ? $iso($time($next->starts_at)) : null,
                'design' => self::design($brand, $doc, $holiday->design)];
        } elseif ($next) {
            $idle = ['kind' => 'soon', 'title' => $doc->messages->soon, 'starts_at' => $iso($time($next->starts_at)),
                'amount' => $doc->settings->show_amount_before ? $next->amount : null, 'design' => self::design($brand, $doc, $next->design)];
        } elseif ($doc->features->enabled && $features = Promo::features($doc)) {
            // Which one it is, the browser decides from the whole list that came with its page.
            $idle = array_diff_key($features[0], ['id' => true]);
        } else {
            $idle = $empty;
        }
        $views = array_map(fn ($c) => self::code($brand, $doc, $c), $live);

        return [['now' => $now->utc()->format('Y-m-d\TH:i:s.v\Z'), 'changes_at' => $changes ? $iso(min($changes)) : null, 'view' => $views[0] ?? $idle, 'views' => $views, 'over' => array_column($finished, 0), 'keeps' => $doc->settings->redeemed_hours > 0, 'idle' => $idle, 'empty' => $empty, 'own' => self::waiting($brand) || self::kept($brand, $doc), 'mark' => self::mark($brand),
            'words' => $doc->words ?? null, 'show_end' => $doc->settings->show_end, 'redeem' => ['mode' => $doc->redeem->mode, 'url' => $doc->redeem->url, 'open' => $doc->redeem->open]], $live];
    }

    /** Has somebody taken everything off the websites? */
    private static function halted(string $brand): bool
    {
        return (bool) PromoPersonal::of($brand)->stopped_at;
    }

    /** The settings of the personal codes and the tests, as players get them. */
    private static function personal(string $brand): object
    {
        $saved = PromoPersonal::of($brand);
        if ($saved->stopped_at) {
            $saved->enabled = false;
            $saved->testers = [];
        }

        return $saved;
    }

    /** Is there a personal code or a test that somebody could see now? */
    private static function waiting(string $brand): bool
    {
        if (self::halted($brand)) {
            return false;
        }

        return PromoPersonal::of($brand)->enabled && self::own($brand)->exists() || PromoTests::active($brand);
    }

    /** Does the widget still show a player a personal code that is redeemed? */
    private static function kept(string $brand, object $doc): bool
    {
        return $doc->settings->redeemed_hours > 0 && self::personal($brand)->enabled && self::redeemedBy($brand, $doc->settings->redeemed_hours)->exists();
    }

    /** Another word after each change in the Studio, so that a browser knows when to ask about its player again. */
    private static function mark(string $brand): string
    {
        $last = DB::table('audit')->whereBrand($brand)->where('event', 'like', 'promo.%')->orderByDesc('id')->value('id');

        return substr(hash('sha256', "$brand $last"), 0, 10);
    }

    private static function own(string $brand)
    {
        // The website refused a code once: its player can still try it again in the widget. One that needs a deposit first is still open.
        return DB::table('promo_players')->whereBrand($brand)->whereIn('state', ['wait', 'fail', 'deposit'])->where('ends_at', '>', now())->where(fn ($q) => $q->whereNull('starts_at')->orWhere('starts_at', '<=', now()));
    }

    /** The personal codes that their players have redeemed in these hours. */
    private static function redeemedBy(string $brand, int $hours)
    {
        return DB::table('promo_players')->whereBrand($brand)->whereIn('state', ['ok', 'used'])->where('redeemed_at', '>', now()->subHours($hours));
    }

    /** Who asks: a kind of browser at a network address, and that address. */
    private static function phone(Request $r): array
    {
        return PromoKept::phone((string) $r->ip(), (string) $r->userAgent());
    }

    /** Requests of today that were stopped, for the Studio. */
    public static function stopped(string $brand): int
    {
        return (int) Cache::get("promo-stopped:$brand:".now()->format('Ymd'), 0);
    }

    private static function stop(string $brand): never
    {
        Cache::add($key = "promo-stopped:$brand:".now()->format('Ymd'), 0, 90000);
        Cache::increment($key);
        abort(429);
    }

    /**
     * The player ID that the website names, after two checks. Only the websites
     * of this brand may ask. And an address names only so many different IDs in
     * an hour. Players of a mobile network share an address, so the numbers
     * leave room for all of them, and only slow down somebody who goes through
     * the IDs of others.
     */
    private static function player(Request $r, object $brand): string
    {
        $origin = $r->header('Origin');
        abort_unless($origin === null || $origin === $r->getSchemeAndHttpHost() || in_array($origin, $brand->origins, true), 403);
        $player = $r->request->get('player');
        abort_unless(is_string($player) && preg_match('/^[A-Za-z0-9_-]{3,32}$/D', $player), 422);
        [$phone, $net] = self::phone($r);
        if (PromoKept::$over) {
            PromoKept::$over = false;
            self::stop($brand->id);
        }
        foreach ([[$phone, PromoKept::$phone], [$net, PromoKept::$address]] as [$who, $most]) {
            $key = "promo-players:$brand->id:$who";
            // Asking again for the same player costs nothing.
            if (Cache::has("$key:$player")) {
                continue;
            }
            if (RateLimiter::tooManyAttempts($key, $most)) {
                self::stop($brand->id);
            }
            RateLimiter::hit($key, 3600);
            Cache::put("$key:$player", 1, 3600);
        }
        abort_unless(RateLimiter::attempt("promo-player:$brand->id:$net:$player", 60, fn () => true), 429);

        return $player;
    }

    /** The same as `view`, for one player: the codes of that player, and the live codes that this player has redeemed. */
    public function mine(Request $r, string $id)
    {
        $brand = self::brand($id);
        $player = self::player($r, $brand);
        $doc = Promo::of($id)->document;
        [$state, $live] = self::now($id, $doc);
        $saved = self::personal($id);
        // Most players have nothing of their own here. They all get this one answer, without the database.
        PromoKept::players($r, $id, $brand->origins, fn () => self::guard(response()->json($state + ['mine' => [], 'done' => [], 'had' => [], 'past' => [], 'refused' => []]))->header('Vary', 'Origin'),
            fn () => self::known($id, $saved, array_column($live, 'id')));
        $words = PromoPersonal::words($saved);
        $iso = fn ($value) => CarbonImmutable::parse($value)->utc()->format('Y-m-d\TH:i:s\Z');
        $rows = $saved->enabled ? self::own($id)->wherePlayer($player)->orderBy('ends_at')->orderBy('place')->limit(10)->get() : collect();
        $card = fn ($c) => ['kind' => 'own', 'id' => $c->id, 'player' => $c->player, 'code' => $c->code, 'amount' => $c->amount, 'design' => $c->design,
            'words' => $words[$c->design], 'message' => $c->message, 'rule' => $c->rule, 'ends_at' => $iso($c->ends_at)];
        $state['mine'] = $rows->map($card)->all();
        $said = $live ? DB::table('promo_redeemed')->wherePlayer($player)->whereIn('code', array_column($live, 'id'))->get(['code', 'result', 'created_at']) : collect();
        $state['done'] = $said->whereNotIn('result', ['fail', 'deposit'])->pluck('code')->all();
        // What this player has redeemed stays in the widget for some hours, behind what can still be redeemed.
        $hours = $doc->settings->redeemed_hours;
        $had = $said->whereIn('result', ['ok', 'used'])->filter(fn ($one) => now()->lt(CarbonImmutable::parse($one->created_at)->addHours($hours)));
        $state['had'] = $had->pluck('code')->all();
        $past = $saved->enabled && $hours ? self::redeemedBy($id, $hours)->wherePlayer($player)->orderByDesc('redeemed_at')->limit(5)->get() : collect();
        $state['past'] = $past->map(fn ($c) => $card($c) + ['result' => $c->state])->all();
        // The website refused these once. The widget still shows them, and the pop-up doesn't open for them again.
        $state['refused'] = [...$rows->where('state', 'fail')->pluck('id'), ...$said->where('result', 'fail')->pluck('code')];
        $next = $saved->enabled ? DB::table('promo_players')->whereBrand($id)->wherePlayer($player)->whereState('wait')->where('starts_at', '>', now())->min('starts_at') : null;
        // What a test player sees and nobody else, before the codes that are live.
        $tests = in_array($player, $saved->testers, true) ? PromoTests::active($id) : [];
        if ($tests) {
            $codes = DB::table('promo_codes')->whereBrand($id)->whereIn(DB::raw('id::text'), array_keys($tests))->where('ends_at', '>', now())->orderBy('starts_at')->get()->all();
            $ids = array_column($codes, 'id');
            $state['views'] = [...array_map(fn ($c) => self::code($id, $doc, $c) + ['test' => true], $codes), ...array_filter($state['views'], fn ($view) => ! in_array($view['id'], $ids, true))];
            $state['done'] = array_values(array_diff($state['done'], $ids));
            $state['tests'] = array_column($codes, 'code');
            $state['test_notices'] = array_map(PromoTests::name(...), array_values(array_intersect_key($tests, array_column($doc->notices, null, 'id'))));
        }
        $times = array_filter([$state['changes_at'], ...$had->pluck('created_at')->merge($past->pluck('redeemed_at'))->map(fn ($at) => $iso(CarbonImmutable::parse($at)->addHours($hours)))->all(), ...array_map(fn ($one) => $iso($one->until), array_values($tests)), $next ? $iso($next) : null, ...array_column($state['mine'], 'ends_at')]);
        $state['changes_at'] = $times ? min($times) : null;

        return self::open($r, $brand, response()->json($state));
    }

    /** Every player who can get another answer than the rest. @return list<string> */
    private static function known(string $brand, object $saved, array $live): array
    {
        $own = fn () => DB::table('promo_players')->whereBrand($brand)->whereIn('state', ['wait', 'fail', 'deposit'])->where('ends_at', '>', now())->distinct()->pluck('player')->all();

        return [...$saved->enabled ? [...$own(), ...self::redeemedBy($brand, 24)->distinct()->pluck('player')->all()] : [], ...$live ? DB::table('promo_redeemed')->whereIn('code', $live)->distinct()->pluck('player')->all() : [], ...$saved->testers];
    }

    /**
     * The website has answered a player's code. A code that worked goes away
     * for that player, on every device. The website has one answer for every
     * failure: wrong, over or already taken. So a code that fails stays in the
     * widget until it ends, and the pop-up doesn't open for it again. A code
     * that needs a deposit first stays everywhere, so that its player can come
     * back. How much it is stays in the browser. A browser can say anything, so a report counts only for a code that it spells out,
     * and for an answer that is switched on or filled in under Settings.
     */
    public function redeemed(Request $r, string $id)
    {
        $brand = self::brand($id);
        $player = self::player($r, $brand);
        $code = $r->request->get('code');
        $result = $r->request->get('result');
        abort_unless(is_string($code) && preg_match('/^\S{1,24}$/uD', $code), 422);
        $redeem = Promo::of($id)->document->redeem;
        $known = [...array_column($redeem->answers, 'result'), ...($redeem->dialog ? ['ok'] : [])];
        abort_unless(in_array($result, ['ok', 'fail', 'used', 'expired', 'deposit'], true) && in_array($result, $known, true), 422);
        $wrong = "promo-wrong:$id:".self::phone($r)[0];
        if (RateLimiter::tooManyAttempts($wrong, self::WRONG)) {
            self::stop($id);
        }
        $key = mb_strtolower($code);
        if (in_array($player, PromoPersonal::of($id)->testers, true) && $tests = PromoTests::active($id)) {
            $test = DB::table('promo_codes')->whereBrand($id)->whereRaw('lower(code) = ?', [$key])->whereIn(DB::raw('id::text'), array_keys($tests))->value('id');
            if ($test) {
                PromoTests::answered($tests[$test], $result);

                return self::open($r, $brand, response()->noContent());
            }
        }
        $own = fn () => DB::table('promo_players')->whereBrand($id)->where('key', $key);
        $known = $own()->exists();
        // A code belongs to whoever redeems it first. That another player's try failed says nothing about its owner.
        $open = in_array($result, ['fail', 'deposit'], true);
        $own()->when($open, fn ($q) => $q->wherePlayer($player))->whereIn('state', in_array($result, ['ok', 'deposit'], true) ? ['wait', 'fail', 'deposit'] : ['wait', 'deposit'])->update(['state' => $result === 'expired' ? 'end' : $result, 'redeemed_at' => in_array($result, ['ok', 'used'], true) ? now() : null]);
        // The answer can come a moment after the end of the code.
        $live = DB::table('promo_codes')->whereBrand($id)->whereRaw('lower(code) = ?', [$key])->where('starts_at', '<=', now())->where('ends_at', '>', now()->subHour())->pluck('id');
        foreach ($live as $one) {
            $known = true;
            DB::table('promo_redeemed')->insertOrIgnore(['code' => $one, 'player' => $player, 'result' => $result, 'created_at' => now()]);
            DB::table('promo_redeemed')->whereCode($one)->wherePlayer($player)->whereIn('result', ['fail', 'deposit'])->where('result', '!=', $result)->update(['result' => $result, 'created_at' => now()]);
        }
        // One press is for one answer, whatever that is.
        $presses = DB::table('promo_presses')->wherePlayer($player)->whereIn('code', $live)->where('at', '>=', now()->subMinutes(self::WAIT));
        $pressed = $presses->pluck('code');
        $presses->delete();
        if (in_array($result, ['ok', 'deposit'], true)) {
            Promo::worked($live->all());
            DB::table('promo_refused')->whereIn('code', $live)->delete();
        } elseif (in_array($result, ['fail', 'expired'], true)) {
            foreach ($pressed as $one) {
                self::refuse($r, $id, $one, $player);
            }
        }
        if (! $known) {
            RateLimiter::hit($wrong, 3600);
        }

        PromoKept::met($id, $player);

        // The same answer for every code, so that nobody learns which ones are real.
        return self::open($r, $brand, response()->noContent());
    }

    /**
     * A player presses our own Redeem button. The frame that holds the button
     * says so at once, because the website often closes that frame before it
     * answers. The answer comes from the website's script, in `redeemed`, and
     * counts as a refusal only together with this press. So a code that
     * somebody types into the website's own form never counts.
     */
    public function tried(Request $r, string $id)
    {
        $brand = self::brand($id);
        abort_unless(in_array($r->header('Origin'), [null, $r->getSchemeAndHttpHost()], true), 403);
        $player = self::player($r, $brand);
        $code = $r->request->get('code');
        $result = $r->request->get('result');
        // The other words are from frames that were opened before the press itself was told.
        abort_unless(is_string($code) && Str::isUuid($code) && in_array($result, ['press', 'ok', 'deposit', 'fail', 'expired'], true), 422);
        if ($result === 'press') {
            DB::table('promo_presses')->where('at', '<', now()->subMinutes(self::WAIT))->delete();
            if (DB::table('promo_codes')->whereBrand($id)->whereId($code)->whereEnabled(true)->exists()) {
                DB::table('promo_presses')->upsert(['code' => $code, 'player' => $player, 'at' => now()], ['code', 'player']);
            }
        }

        return self::guard(response()->noContent());
    }

    /**
     * The website refused this code for one player more, after a press on our
     * own button. When it refuses a code for everyone for so many different
     * players one after the other, the code is over. One player for whom it
     * works, or who has to deposit first, shows that the code is good, and the
     * row starts again. A player counts once, and one network address counts
     * for a few players only, so nobody can end a code alone. The address is
     * kept as a keyed hash until the code is over.
     */
    private static function refuse(Request $r, string $id, string $code, string $player): void
    {
        $most = Promo::of($id)->document->settings->finish_after;
        $live = fn () => DB::table('promo_codes')->whereBrand($id)->whereId($code)->whereEnabled(true)->where('starts_at', '<=', now())->where('ends_at', '>', now());
        if (! $most || in_array($player, PromoPersonal::of($id)->testers, true) || ! $live()->exists()) {
            return;
        }
        $refused = fn () => DB::table('promo_refused')->whereCode($code);
        $place = hash_hmac('sha256', $code.' '.self::phone($r)[1], config('app.key'));
        if ($refused()->where('place', $place)->count() < self::PLACE && $refused()->insertOrIgnore(['code' => $code, 'player' => $player, 'place' => $place, 'created_at' => now()]) && ($count = $refused()->count()) >= $most
            && $live()->update(['enabled' => false, 'finished_at' => now(), 'refused' => $count, 'used_up' => true, 'version' => DB::raw('version + 1')])) {
            Scope::audit($id, 'promo.code_finished', $code);
            PromoKept::forget($id);
        }
        // Nothing about a code that is over has to stay.
        DB::table('promo_refused')->whereIn('code', DB::table('promo_codes')->whereBrand($id)->where(fn ($q) => $q->where('enabled', false)->orWhere('ends_at', '<=', now()))->select('id'))->delete();
    }

    /**
     * One player more has seen a code, or has pressed Redeem. The frame says it
     * once for each browser. Only a number is kept, and nothing about who it was.
     */
    public function count(Request $r, string $id)
    {
        $brand = self::brand($id);
        abort_unless(in_array($r->header('Origin'), [null, $r->getSchemeAndHttpHost()], true), 403);
        $code = $r->request->get('code');
        $step = $r->request->get('step');
        abort_unless(is_string($code) && Str::isUuid($code) && in_array($step, ['seen', 'pressed'], true), 422);
        abort_unless(RateLimiter::attempt("promo-count:$brand->id:".self::phone($r)[1], PromoKept::COUNTS, fn () => true, 3600), 429);
        self::counted($id, [$code => [$step => 1]]);

        return response()->noContent();
    }

    /**
     * @param  array<string, array<string, int>>  $sums  by the ID of the code and the step
     */
    public static function counted(string $brand, array $sums): void
    {
        foreach (array_chunk($sums, 500, true) as $some) {
            DB::transaction(function () use ($brand, $some) {
                $live = DB::table('promo_codes')->whereBrand($brand)->whereIn('id', array_keys($some))->where('starts_at', '<=', now())->where('ends_at', '>', now()->subHour())->pluck('id');
                foreach (['seen', 'pressed'] as $step) {
                    $ids = array_keys(array_filter($some, fn ($steps) => $steps[$step] ?? 0));
                    // The ID of a personal code is known only to somebody who has got it.
                    if ($own = array_diff($ids, $live->all())) {
                        DB::table('promo_players')->whereBrand($brand)->whereIn('id', $own)->update([$step => true]);
                    }
                    foreach ($live->intersect($ids)->sort() as $code) {
                        $more = $some[$code][$step];
                        DB::statement("insert into promo_counts(code, $step) values (?, ?) on conflict (code) do update set $step = promo_counts.$step + excluded.$step", [$code, $more]);
                    }
                }
            });
        }
    }

    private static function notice(string $brand, object $doc, object $one): array
    {
        return ['kind' => 'notice', 'image' => self::picture($brand, $one->image), 'design' => $one->picture ? self::design($brand, $doc, $one->picture) : null,
            'note' => $one->note, 'background' => $one->background,
            'button' => $one->has_button && $one->url !== '' ? ['text' => $one->button, 'url' => $one->url] : null, 'popup' => $one->popup] + ($one->popup === 'times' ? ['times' => $one->times ?? 2, 'hours' => $one->hours ?? 12] : []);
    }

    /** Players see a changed notice again, so its name changes with it. */
    private static function name(string $name, array $notice): string
    {
        return 'n'.substr(hash('sha256', json_encode([$name, $notice])), 0, 16);
    }

    /** The messages that are on now, by their name in the address: announcements, then the wishes of a holiday. */
    private static function notices(string $brand, object $doc): array
    {
        if (self::halted($brand)) {
            return [];
        }
        $today = CarbonImmutable::now(self::ZONE)->format('Y-m-d');
        $on = [];
        foreach ($doc->notices as $one) {
            if ($one->enabled && ($one->from ?? '') <= $today && ($one->to ?? '9999') >= $today) {
                $on[$one->id] = self::notice($brand, $doc, $one);
            }
        }
        foreach ($doc->enabled ? $doc->holidays : [] as $day) {
            if (($day->popup ?? false) && $day->from <= $today && $day->to >= $today) {
                $on['holiday-'.$day->id] = ['kind' => 'message', 'title' => $day->title, 'line' => $day->line, 'design' => self::design($brand, $doc, $day->design), 'popup' => 'once'];
            }
        }

        return $on;
    }

    /**
     * For the code on the betting website: which pop-ups may open now, the most
     * important first, and how the website's own form is filled in.
     */
    public function state(Request $r, string $id)
    {
        $brand = self::brand($id);
        $doc = Promo::of($id)->document;
        [$state, $live] = self::now($id, $doc);
        $popups = [];
        foreach (self::notices($id, $doc) as $name => $notice) {
            $popups[] = ['id' => self::name($name, $notice), 'once' => $notice['popup'] === 'once', 'page' => "/notice/$name", 'info' => $name];
        }
        if ($live && $doc->settings->popup !== 'never') {
            // One pop-up for both. It opens again when a second code joins the first.
            $newest = array_reduce($live, fn ($a, $b) => $a && $a->starts_at >= $b->starts_at ? $a : $b);
            $popups[] = ['id' => $newest->id, 'once' => $doc->settings->popup === 'new_code', 'page' => '/popup', 'codes' => array_column($live, 'id')];
        }
        $redeem = $doc->redeem;
        $form = ['route' => $redeem->route, 'box' => $redeem->box, 'button' => $redeem->button, 'message' => $redeem->message, 'answers' => $redeem->answers, 'dialog' => $redeem->dialog];
        // `code` and `redeem` are for the scripts that were pasted before two codes could be live.
        $response = response()->json(['now' => $state['now'], 'changes_at' => $state['changes_at'], 'popups' => $popups, 'own' => self::waiting($id), 'mark' => $state['mark'],
            'code' => $live[0]->code ?? null, 'codes' => array_column($live, 'code'), 'redeem' => $redeem->mode === 'site' ? $form : null, 'form' => $form]);

        return self::open($r, $brand, $response);
    }

    /** Only the websites of this brand may read an answer. */
    private static function open(Request $r, object $brand, $response)
    {
        $r->attributes->set('promo_origins', $brand->origins);
        $origin = $r->header('Origin');
        Websites::met($r, $brand->id, $brand->origins, $origin);
        if ($origin && in_array($origin, $brand->origins, true)) {
            $response->header('Access-Control-Allow-Origin', $origin);
        }

        return self::guard($response)->header('Vary', 'Origin');
    }

    /** The same facts for the frames of Kemer UI itself. */
    public function view(string $id)
    {
        self::brand($id);

        return self::guard(response()->json(self::now($id, Promo::of($id)->document)[0]));
    }

    /**
     * One pop-up can hold several slides: the announcements that this visitor
     * still has to see, named in `info`, and then the codes. The script on the
     * website knows which ones those are.
     */
    public function frame(Request $r, string $id, string $kind, string $name = '')
    {
        $brand = self::brand($id);
        $doc = Promo::of($id)->document;
        [$state] = self::now($id, $doc);
        $on = self::notices($id, $doc);
        $names = $name !== '' ? [$name] : ($kind === 'widget' ? [] : array_filter(explode(',', substr((string) $r->query('info'), 0, 2000)), strlen(...)));
        if (preg_grep('/^t-/', $names) && ! self::halted($id)) {
            $all = array_column($doc->notices, null, 'id');
            foreach (array_intersect_key(PromoTests::active($id), $all) as $item => $test) {
                $on[PromoTests::name($test)] = self::notice($id, $doc, $all[$item]);
            }
        }
        $state['infos'] = [];
        foreach (array_intersect(array_unique($names), array_map(strval(...), array_keys($on))) as $one) {
            $state['infos'][] = ['name' => $one] + $on[$one] + ['key' => self::name($one, $on[$one])];
        }
        // Only an address that names messages of now, in their order, is worth keeping.
        $r->attributes->set('promo_infos', $names === array_values(array_intersect(array_map(strval(...), array_keys($on)), $names))
            && ($name !== '' || implode(',', $names) === (string) $r->query('info')));
        // A pop-up with nothing to show never opens.
        abort_if($kind === 'notice' && ! $state['infos'], 410);
        $never = $doc->settings->popup === 'never';
        abort_if($kind === 'popup' && ($never || ! $state['views']) && ! $state['infos'], 410);
        if ($kind !== 'widget') {
            // A pop-up never shows a code that is over. How often it opens for one player, the frame knows: the website's script can be an old one.
            $state['over'] = [];
            if ($never) {
                $state = ['view' => $state['idle'], 'views' => []] + $state;
            }
            $state['opens'] = ['never' => $never] + match ($doc->settings->popup) {
                'times' => ['times' => $doc->settings->popup_times, 'hours' => $doc->settings->popup_hours],
                'new_code' => ['times' => 1, 'hours' => null],
                default => [],
            };
        }
        // This one waits until the website says which player is there.
        $state['waits'] = $kind === 'own';
        // Short links open on the one of these that the player is on.
        $state['websites'] = $brand->origins;
        $kind = $kind === 'own' ? 'popup' : $kind;
        if ($kind === 'widget' && $doc->features->enabled) {
            $state['features'] = Promo::features($doc);
        }

        return self::page($brand, 'promo', $state + ['frame' => $kind, 'base' => "/embed/promo/$id"]);
    }

    /**
     * The widget of the features. It gets all that are on, and shows one of
     * them at each visit. `filled`: the promo widget explains a feature too at
     * this moment. When both are on one page, this one then hides.
     */
    public function features(string $id)
    {
        $brand = self::brand($id);
        $doc = Promo::of($id)->document;
        [$state] = self::now($id, $doc);

        // A page that is kept for everybody needs the time of its next change, also when that is the one of the promo widget.
        return self::page($brand, 'feature', ['now' => $state['now'], 'changes_at' => $state['changes_at'],
            'features' => Promo::features($doc), 'words' => $doc->words ?? null, 'websites' => $brand->origins,
            'base' => "/embed/promo/$id", 'filled' => $state['view']['kind'] === 'feature' && ! $state['over']]);
    }

    /**
     * The widget of the winners. The list belongs to the website, which shows it
     * to everybody, and only the website's own page can read it. So it never
     * comes through here: the Website script hands it to this frame.
     */
    public function winners(string $id)
    {
        return self::page(self::brand($id), 'winners', ['now' => CarbonImmutable::now()->utc()->format('Y-m-d\TH:i:s.v\Z'), 'changes_at' => null]);
    }

    private static function page(object $brand, string $view, array $data)
    {
        $ancestors = implode(' ', ["'self'", ...$brand->origins]);
        Websites::met(request(), $brand->id, $brand->origins, Websites::around(request()));
        request()->attributes->set('promo_origins', $brand->origins);

        return self::guard(response()->view($view, ['data' => $data]))->withHeaders([
            'Content-Security-Policy' => "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors $ancestors; base-uri 'none'; object-src 'none'; form-action 'none'",
        ]);
    }

    private static function guard($response)
    {
        return $response->withHeaders(['Cache-Control' => 'private, no-store', 'X-Robots-Tag' => 'noindex', 'Referrer-Policy' => 'no-referrer', 'X-Content-Type-Options' => 'nosniff']);
    }
}
