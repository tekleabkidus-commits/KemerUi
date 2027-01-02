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

    /** Reports in an hour about codes that are not there. */
    private const WRONG = 20;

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

    /** @return array{0: array, 1: list<object>} what shows at this moment, and the live codes, at most two */
    public static function now(string $brand, object $doc, ?CarbonImmutable $now = null): array
    {
        $now ??= CarbonImmutable::now();
        $codes = fn () => DB::table('promo_codes')->whereBrand($brand)->whereEnabled(true);
        $live = $doc->enabled ? $codes()->where('starts_at', '<=', $now)->where('ends_at', '>', $now)->orderBy('ends_at')->orderBy('id')->limit(2)->get()->all() : [];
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

        return [['now' => $now->utc()->format('Y-m-d\TH:i:s.v\Z'), 'changes_at' => $changes ? $iso(min($changes)) : null, 'view' => $views[0] ?? $idle, 'views' => $views, 'idle' => $idle, 'empty' => $empty, 'own' => self::waiting($brand), 'mark' => self::mark($brand),
            'words' => $doc->words ?? null, 'show_end' => $doc->settings->show_end, 'redeem' => ['mode' => $doc->redeem->mode, 'url' => $doc->redeem->url, 'open' => $doc->redeem->open]], $live];
    }

    /** Is there a personal code or a test that somebody could see now? */
    private static function waiting(string $brand): bool
    {
        return PromoPersonal::of($brand)->enabled && self::own($brand)->exists() || PromoTests::active($brand);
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
     * of this brand may ask. And nobody can go through the numbers of other
     * players: a phone names only so many different IDs in an hour. Players of a
     * mobile network share an address, so the numbers leave room for them.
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
        foreach ([[$phone, PromoKept::PHONE], [$net, PromoKept::ADDRESS]] as [$who, $most]) {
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
        $saved = PromoPersonal::of($id);
        // Most players have nothing of their own here. They all get this one answer, without the database.
        PromoKept::players($r, $id, $brand->origins, fn () => self::guard(response()->json($state + ['mine' => [], 'done' => [], 'refused' => []]))->header('Vary', 'Origin'),
            fn () => self::known($id, $saved, array_column($live, 'id')));
        $words = PromoPersonal::words($saved);
        $iso = fn ($value) => CarbonImmutable::parse($value)->utc()->format('Y-m-d\TH:i:s\Z');
        $rows = $saved->enabled ? self::own($id)->wherePlayer($player)->orderBy('ends_at')->orderBy('place')->limit(10)->get() : collect();
        $state['mine'] = $rows->map(fn ($c) => ['kind' => 'own', 'id' => $c->id, 'player' => $c->player, 'code' => $c->code, 'amount' => $c->amount, 'design' => $c->design,
            'words' => $words[$c->design], 'message' => $c->message, 'rule' => $c->rule, 'ends_at' => $iso($c->ends_at)])->all();
        $said = $live ? DB::table('promo_redeemed')->wherePlayer($player)->whereIn('code', array_column($live, 'id'))->get(['code', 'result']) : collect();
        $state['done'] = $said->whereNotIn('result', ['fail', 'deposit'])->pluck('code')->all();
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
        $times = array_filter([$state['changes_at'], ...array_map(fn ($one) => $iso($one->until), array_values($tests)), $next ? $iso($next) : null, ...array_column($state['mine'], 'ends_at')]);
        $state['changes_at'] = $times ? min($times) : null;

        return self::open($r, $brand, response()->json($state));
    }

    /** Every player who can get another answer than the rest. @return list<string> */
    private static function known(string $brand, object $saved, array $live): array
    {
        $own = fn () => DB::table('promo_players')->whereBrand($brand)->whereIn('state', ['wait', 'fail', 'deposit'])->where('ends_at', '>', now())->distinct()->pluck('player')->all();

        return [...$saved->enabled ? $own() : [], ...$live ? DB::table('promo_redeemed')->whereIn('code', $live)->distinct()->pluck('player')->all() : [], ...$saved->testers];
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
        $own()->when($open, fn ($q) => $q->wherePlayer($player))->whereIn('state', in_array($result, ['ok', 'deposit'], true) ? ['wait', 'fail', 'deposit'] : ['wait', 'deposit'])->update(['state' => $result === 'expired' ? 'end' : $result]);
        // The answer can come a moment after the end of the code.
        $live = DB::table('promo_codes')->whereBrand($id)->whereRaw('lower(code) = ?', [$key])->where('starts_at', '<=', now())->where('ends_at', '>', now()->subHour())->pluck('id');
        foreach ($live as $one) {
            $known = true;
            DB::table('promo_redeemed')->insertOrIgnore(['code' => $one, 'player' => $player, 'result' => $result, 'created_at' => now()]);
            DB::table('promo_redeemed')->whereCode($one)->wherePlayer($player)->whereIn('result', ['fail', 'deposit'])->where('result', '!=', $result)->update(['result' => $result, 'created_at' => now()]);
        }
        if (! $known) {
            RateLimiter::hit($wrong, 3600);
        }

        PromoKept::met($id, $player);

        // The same answer for every code, so that nobody learns which ones are real.
        return self::open($r, $brand, response()->noContent());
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
            'button' => $one->has_button && $one->url !== '' ? ['text' => $one->button, 'url' => $one->url] : null, 'popup' => $one->popup];
    }

    /** The messages that are on now, by their name in the address: announcements, then the wishes of a holiday. */
    private static function notices(string $brand, object $doc): array
    {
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
            // Players see a changed notice again.
            $popups[] = ['id' => 'n'.substr(hash('sha256', json_encode([$name, $notice])), 0, 16), 'once' => $notice['popup'] === 'once', 'page' => "/notice/$name", 'info' => $name];
        }
        // The owner can turn off the pop-up of the codes alone. The widget then still shows them.
        $quiet = $doc->settings->popup === 'never';
        if ($live && ! $quiet) {
            // One pop-up for both. It opens again when a second code joins the first.
            $newest = array_reduce($live, fn ($a, $b) => $a && $a->starts_at >= $b->starts_at ? $a : $b);
            // Three times a day: once in each eight hours. It has another name in each, which also the scripts that were pasted long ago understand.
            $local = CarbonImmutable::now(self::ZONE);
            $part = $doc->settings->popup === 'three_a_day' ? $local->format('-ymd').intdiv($local->hour, 8) : '';
            $popups[] = ['id' => $newest->id.$part, 'once' => $doc->settings->popup !== 'every_visit', 'page' => '/popup', 'codes' => array_column($live, 'id')];
        }
        $redeem = $doc->redeem;
        $form = ['route' => $redeem->route, 'box' => $redeem->box, 'button' => $redeem->button, 'message' => $redeem->message, 'answers' => $redeem->answers, 'dialog' => $redeem->dialog];
        // `code` and `redeem` are for the scripts that were pasted before two codes could be live.
        $response = response()->json(['now' => $state['now'], 'changes_at' => $state['changes_at'], 'popups' => $popups, 'own' => $state['own'], 'mark' => $state['mark'],
            'code' => $live[0]->code ?? null, 'codes' => array_column($live, 'code'), 'redeem' => $redeem->mode === 'site' ? $form : null, 'form' => $form] + ($quiet ? ['quiet' => true] : []));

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
        if (preg_grep('/^t-/', $names)) {
            $all = array_column($doc->notices, null, 'id');
            foreach (array_intersect_key(PromoTests::active($id), $all) as $item => $test) {
                $on[PromoTests::name($test)] = self::notice($id, $doc, $all[$item]);
            }
        }
        $state['infos'] = [];
        foreach (array_intersect(array_unique($names), array_map(strval(...), array_keys($on))) as $one) {
            $state['infos'][] = ['name' => $one] + $on[$one];
        }
        // Only an address that names messages of now, in their order, is worth keeping.
        $r->attributes->set('promo_infos', $names === array_values(array_intersect(array_map(strval(...), array_keys($on)), $names))
            && ($name !== '' || implode(',', $names) === (string) $r->query('info')));
        // A pop-up with nothing to show never opens.
        abort_if($kind === 'notice' && ! $state['infos'], 410);
        abort_if($kind === 'popup' && ($doc->settings->popup === 'never' || ! $state['views'] && ! $state['infos']), 410);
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
            'base' => "/embed/promo/$id", 'filled' => $state['view']['kind'] === 'feature']);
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
