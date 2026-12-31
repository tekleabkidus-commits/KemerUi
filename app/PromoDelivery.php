<?php

namespace App;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use PDOException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * What players see of the Promo codes place. Everything follows the clock of
 * this server. A code that has not started is never part of an answer: only
 * the time, the design and, when the brand wants it, the amount of the next one.
 */
final class PromoDelivery
{
    /** Holidays are days in Ethiopia, which keeps GMT+3 all year. */
    private const ZONE = '+03:00';

    /** Different player IDs in an hour from one kind of browser at one network address, and from that address. */
    private const PHONE = 60;

    private const ADDRESS = 300;

    /** Reports in an hour about codes that are not there. */
    private const WRONG = 20;

    /** Counts from one network address in an hour. Many players can share one. */
    private const COUNTS = 3000;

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
            'title' => $design->title, 'line' => $design->line, 'button' => $design->button];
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
        } else {
            $idle = $empty;
        }
        $views = array_map(fn ($c) => self::code($brand, $doc, $c), $live);

        return [['now' => $now->utc()->format('Y-m-d\TH:i:s.v\Z'), 'changes_at' => $changes ? $iso(min($changes)) : null, 'view' => $views[0] ?? $idle, 'views' => $views, 'idle' => $idle, 'empty' => $empty, 'own' => self::waiting($brand),
            'show_end' => $doc->settings->show_end, 'redeem' => ['mode' => $doc->redeem->mode, 'url' => $doc->redeem->url, 'open' => $doc->redeem->open]], $live];
    }

    /** Is there a personal code or a test that somebody could see now? */
    private static function waiting(string $brand): bool
    {
        return PromoPersonal::of($brand)->enabled && self::own($brand)->exists() || PromoTests::active($brand);
    }

    private static function own(string $brand)
    {
        // The website refused a code once: its player can still try it again in the widget.
        return DB::table('promo_players')->whereBrand($brand)->whereIn('state', ['wait', 'fail'])->where('ends_at', '>', now())->where(fn ($q) => $q->whereNull('starts_at')->orWhere('starts_at', '<=', now()));
    }

    /** Who asks: a kind of browser at a network address, and that address. */
    private static function phone(Request $r): array
    {
        $ip = (string) $r->ip();
        // One home or phone has a whole range of the longer addresses.
        $net = str_contains($ip, ':') ? bin2hex(substr((string) inet_pton($ip), 0, 8)) : $ip;

        return [$net.' '.substr(hash('sha256', (string) $r->userAgent()), 0, 16), $net];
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
        foreach ([[$phone, self::PHONE], [$net, self::ADDRESS]] as [$who, $most]) {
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
        $words = PromoPersonal::words($saved);
        $iso = fn ($value) => CarbonImmutable::parse($value)->utc()->format('Y-m-d\TH:i:s\Z');
        $rows = $saved->enabled ? self::own($id)->wherePlayer($player)->orderBy('ends_at')->orderBy('place')->limit(10)->get() : collect();
        $state['mine'] = $rows->map(fn ($c) => ['kind' => 'own', 'id' => $c->id, 'player' => $c->player, 'code' => $c->code, 'amount' => $c->amount, 'design' => $c->design,
            'words' => $words[$c->design], 'message' => $c->message, 'rule' => $c->rule, 'ends_at' => $iso($c->ends_at)])->all();
        $said = $live ? DB::table('promo_redeemed')->wherePlayer($player)->whereIn('code', array_column($live, 'id'))->get(['code', 'result']) : collect();
        $state['done'] = $said->where('result', '!=', 'fail')->pluck('code')->all();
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

    /**
     * The website has answered a player's code. A code that worked goes away
     * for that player, on every device. The website has one answer for every
     * failure: wrong, over or already taken. So a code that fails stays in the
     * widget until it ends, and the pop-up doesn't open for it again. A browser
     * can say anything, so a report counts only for a code that it spells out,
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
        abort_unless(in_array($result, ['ok', 'fail', 'used', 'expired'], true) && in_array($result, $known, true), 422);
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
        $own()->when($result === 'fail', fn ($q) => $q->wherePlayer($player))->whereIn('state', $result === 'ok' ? ['wait', 'fail'] : ['wait'])->update(['state' => $result === 'expired' ? 'end' : $result]);
        // The answer can come a moment after the end of the code.
        $live = DB::table('promo_codes')->whereBrand($id)->whereRaw('lower(code) = ?', [$key])->where('starts_at', '<=', now())->where('ends_at', '>', now()->subHour())->pluck('id');
        foreach ($live as $one) {
            $known = true;
            DB::table('promo_redeemed')->insertOrIgnore(['code' => $one, 'player' => $player, 'result' => $result, 'created_at' => now()]);
            if ($result !== 'fail') {
                DB::table('promo_redeemed')->whereCode($one)->wherePlayer($player)->whereResult('fail')->update(['result' => $result, 'created_at' => now()]);
            }
        }
        if (! $known) {
            RateLimiter::hit($wrong, 3600);
        }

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
        abort_unless(RateLimiter::attempt("promo-count:$brand->id:".self::phone($r)[1], self::COUNTS, fn () => true, 3600), 429);
        // The ID of a personal code is known only to somebody who has got it.
        if (! DB::table('promo_players')->whereBrand($id)->whereId($code)->update([$step => true])
            && DB::table('promo_codes')->whereBrand($id)->whereId($code)->where('starts_at', '<=', now())->where('ends_at', '>', now()->subHour())->exists()) {
            DB::statement("insert into promo_counts(code, $step) values (?, 1) on conflict (code) do update set $step = promo_counts.$step + 1", [$code]);
        }

        return response()->noContent();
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
     * What every visitor of a brand gets: one answer, made at most once in a few
     * seconds and kept on this server. So a busy website asks this server, and
     * hardly ever the database. Nothing about one player is ever in it.
     */
    private static function shared(string $id): object
    {
        $keep = config('cms.promo_keep') * 1000;
        if (! $keep) {
            return json_decode(self::fresh($id)[0]);
        }
        $store = Cache::store('file');
        $kept = $store->get("promo-shared:$id");
        if ($kept && now()->getTimestampMs() < $kept[1]) {
            return json_decode($kept[0]);
        }
        // One visitor waits for the new answer. The others get the last one meanwhile.
        $lock = $store->lock("promo-shared-new:$id", 10);
        if ($kept && ! $lock->get()) {
            return json_decode($kept[0]);
        }
        try {
            $now = now()->getTimestampMs();
            [$text, $changes] = self::fresh($id);
            // A code starts and ends on time.
            $until = min($now + $keep, $changes ? CarbonImmutable::parse($changes)->getTimestampMs() : PHP_INT_MAX);
            $store->put("promo-shared:$id", [$text, $until], 60);
        } catch (PDOException $e) {
            // The database is away for a moment.
            if (! $kept) {
                throw $e;
            }
            report($e);
            $text = $kept[0];
        } catch (HttpException $e) {
            self::forget($id);
            throw $e;
        } finally {
            $lock->release();
        }

        return json_decode($text);
    }

    /** After a change in the Studio the next visitor gets a new answer. */
    public static function forget(string $id): void
    {
        Cache::store('file')->forget("promo-shared:$id");
    }

    /** @return array{0: string, 1: ?string} */
    private static function fresh(string $id): array
    {
        $brand = self::brand($id);
        $doc = Promo::of($id)->document;
        [$state, $live] = self::now($id, $doc);
        $on = self::notices($id, $doc);
        $popups = [];
        foreach ($on as $name => $notice) {
            // Players see a changed notice again.
            $popups[] = ['id' => 'n'.substr(hash('sha256', json_encode([$name, $notice])), 0, 16), 'once' => $notice['popup'] === 'once', 'page' => "/notice/$name", 'info' => $name];
        }
        if ($live) {
            // One pop-up for both. It opens again when a second code joins the first.
            $newest = array_reduce($live, fn ($a, $b) => $a && $a->starts_at >= $b->starts_at ? $a : $b);
            $popups[] = ['id' => $newest->id, 'once' => $doc->settings->popup === 'new_code', 'page' => '/popup', 'codes' => array_column($live, 'id')];
        }
        $redeem = $doc->redeem;
        $form = ['route' => $redeem->route, 'box' => $redeem->box, 'button' => $redeem->button, 'message' => $redeem->message, 'answers' => $redeem->answers, 'dialog' => $redeem->dialog];
        // `code` and `redeem` are for the scripts that were pasted before two codes could be live.
        $site = ['changes_at' => $state['changes_at'], 'popups' => $popups, 'own' => $state['own'],
            'code' => $live[0]->code ?? null, 'codes' => array_column($live, 'code'), 'redeem' => $redeem->mode === 'site' ? $form : null, 'form' => $form];
        unset($state['now']);

        return [json_encode(['origins' => $brand->origins, 'site' => $site, 'view' => $state, 'on' => (object) $on], JSON_THROW_ON_ERROR), $state['changes_at']];
    }

    private static function clock(): array
    {
        return ['now' => now()->utc()->format('Y-m-d\TH:i:s.v\Z')];
    }

    /**
     * For the code on the betting website: which pop-ups may open now, the most
     * important first, and how the website's own form is filled in.
     */
    public function state(Request $r, string $id)
    {
        $shared = self::shared($id);

        return self::open($r, $shared, response()->json(self::clock() + (array) $shared->site));
    }

    /** Only the websites of this brand may read an answer. */
    private static function open(Request $r, object $brand, $response)
    {
        $origin = $r->header('Origin');
        if ($origin && in_array($origin, $brand->origins, true)) {
            $response->header('Access-Control-Allow-Origin', $origin);
        }

        return self::guard($response)->header('Vary', 'Origin');
    }

    /** The same facts for the frames of Kemer UI itself. */
    public function view(string $id)
    {
        return self::guard(response()->json(self::clock() + (array) self::shared($id)->view));
    }

    /**
     * One pop-up can hold several slides: the announcements that this visitor
     * still has to see, named in `info`, and then the codes. The script on the
     * website knows which ones those are.
     */
    public function frame(Request $r, string $id, string $kind, string $name = '')
    {
        $shared = self::shared($id);
        $state = self::clock() + (array) $shared->view;
        $on = (array) $shared->on;
        $names = $name !== '' ? [$name] : ($kind === 'widget' ? [] : explode(',', substr((string) $r->query('info'), 0, 2000)));
        if (preg_grep('/^t-/', $names)) {
            $doc = Promo::of($id)->document;
            $all = array_column($doc->notices, null, 'id');
            foreach (array_intersect_key(PromoTests::active($id), $all) as $item => $test) {
                $on[PromoTests::name($test)] = self::notice($id, $doc, $all[$item]);
            }
        }
        $state['infos'] = [];
        foreach (array_intersect(array_unique($names), array_map(strval(...), array_keys($on))) as $one) {
            $state['infos'][] = ['name' => $one] + (array) $on[$one];
        }
        // A pop-up with nothing to show never opens.
        abort_if($kind === 'notice' && ! $state['infos'], 410);
        abort_if($kind === 'popup' && ! $state['views'] && ! $state['infos'], 410);
        // This one waits until the website says which player is there.
        $state['waits'] = $kind === 'own';
        $kind = $kind === 'own' ? 'popup' : $kind;
        $ancestors = implode(' ', ["'self'", ...$shared->origins]);

        return self::guard(response()->view('promo', ['data' => $state + ['frame' => $kind, 'base' => "/embed/promo/$id"]]))->withHeaders([
            'Content-Security-Policy' => "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors $ancestors; base-uri 'none'; object-src 'none'; form-action 'none'",
        ]);
    }

    private static function guard($response)
    {
        return $response->withHeaders(['Cache-Control' => 'private, no-store', 'X-Robots-Tag' => 'noindex', 'Referrer-Policy' => 'no-referrer', 'X-Content-Type-Options' => 'nosniff']);
    }
}
