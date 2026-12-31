<?php

namespace App;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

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
        $rules = array_column($doc->rules, 'text', 'id');
        $views = array_map(fn ($c) => ['kind' => 'live', 'id' => $c->id, 'code' => $c->code, 'amount' => $c->amount, 'rule' => $c->own_rule ?? $rules[$c->rule ?? ''] ?? null,
            'ends_at' => $iso($time($c->ends_at)), 'design' => self::design($brand, $doc, $c->design)], $live);

        return [['now' => $now->utc()->format('Y-m-d\TH:i:s.v\Z'), 'changes_at' => $changes ? $iso(min($changes)) : null, 'view' => $views[0] ?? $idle, 'views' => $views, 'idle' => $idle, 'empty' => $empty, 'own' => self::waiting($brand),
            'show_end' => $doc->settings->show_end, 'redeem' => ['mode' => $doc->redeem->mode, 'url' => $doc->redeem->url, 'open' => $doc->redeem->open]], $live];
    }

    /** Is there a personal code that somebody could see now? */
    private static function waiting(string $brand): bool
    {
        return PromoPersonal::of($brand)->enabled && self::own($brand)->exists();
    }

    private static function own(string $brand)
    {
        return DB::table('promo_players')->whereBrand($brand)->whereState('wait')->where('ends_at', '>', now())->where(fn ($q) => $q->whereNull('starts_at')->orWhere('starts_at', '<=', now()));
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
        [$state, $live] = self::now($id, Promo::of($id)->document);
        $saved = PromoPersonal::of($id);
        $words = PromoPersonal::words($saved);
        $iso = fn ($value) => CarbonImmutable::parse($value)->utc()->format('Y-m-d\TH:i:s\Z');
        $rows = $saved->enabled ? self::own($id)->wherePlayer($player)->orderBy('ends_at')->orderBy('place')->limit(10)->get() : collect();
        $state['mine'] = $rows->map(fn ($c) => ['kind' => 'own', 'id' => $c->id, 'player' => $c->player, 'code' => $c->code, 'amount' => $c->amount, 'design' => $c->design,
            'words' => $words[$c->design], 'message' => $c->message, 'rule' => $c->rule, 'ends_at' => $iso($c->ends_at)])->all();
        $state['done'] = $live ? DB::table('promo_redeemed')->wherePlayer($player)->whereIn('code', array_column($live, 'id'))->pluck('code')->all() : [];
        $next = $saved->enabled ? DB::table('promo_players')->whereBrand($id)->wherePlayer($player)->whereState('wait')->where('starts_at', '>', now())->min('starts_at') : null;
        $times = array_filter([$state['changes_at'], $next ? $iso($next) : null, ...array_column($state['mine'], 'ends_at')]);
        $state['changes_at'] = $times ? min($times) : null;

        return self::open($r, $brand, response()->json($state));
    }

    /**
     * The website has answered a player's code. The code goes away for that
     * player, on every device. A browser can say anything, so a report counts
     * only for a code that it spells out, and for an answer whose words are
     * filled in under Settings.
     */
    public function redeemed(Request $r, string $id)
    {
        $brand = self::brand($id);
        $player = self::player($r, $brand);
        $code = $r->request->get('code');
        $result = $r->request->get('result');
        abort_unless(is_string($code) && preg_match('/^\S{1,24}$/uD', $code), 422);
        abort_unless(in_array($result, ['ok', 'used', 'expired'], true) && in_array($result, array_column(Promo::of($id)->document->redeem->answers, 'result'), true), 422);
        $wrong = "promo-wrong:$id:".self::phone($r)[0];
        if (RateLimiter::tooManyAttempts($wrong, self::WRONG)) {
            self::stop($id);
        }
        $key = mb_strtolower($code);
        $own = fn () => DB::table('promo_players')->whereBrand($id)->where('key', $key);
        $known = $own()->exists();
        $own()->whereState('wait')->update(['state' => $result === 'expired' ? 'end' : $result]);
        // The answer can come a moment after the end of the code.
        $live = DB::table('promo_codes')->whereBrand($id)->whereRaw('lower(code) = ?', [$key])->where('starts_at', '<=', now())->where('ends_at', '>', now()->subHour())->pluck('id');
        foreach ($live as $one) {
            $known = true;
            DB::table('promo_redeemed')->insertOrIgnore(['code' => $one, 'player' => $player, 'result' => $result]);
        }
        if (! $known) {
            RateLimiter::hit($wrong, 3600);
        }

        // The same answer for every code, so that nobody learns which ones are real.
        return self::open($r, $brand, response()->noContent());
    }

    /** The messages that are on now, by their name in the address: announcements, then the wishes of a holiday. */
    private static function notices(string $brand, object $doc): array
    {
        $today = CarbonImmutable::now(self::ZONE)->format('Y-m-d');
        $on = [];
        foreach ($doc->notices as $one) {
            if ($one->enabled && ($one->from ?? '') <= $today && ($one->to ?? '9999') >= $today) {
                $on[$one->id] = ['kind' => 'notice', 'image' => self::picture($brand, $one->image), 'design' => $one->picture ? self::design($brand, $doc, $one->picture) : null,
                    'note' => $one->note, 'background' => $one->background,
                    'button' => $one->has_button && $one->url !== '' ? ['text' => $one->button, 'url' => $one->url] : null, 'popup' => $one->popup];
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
        if ($live) {
            // One pop-up for both. It opens again when a second code joins the first.
            $newest = array_reduce($live, fn ($a, $b) => $a && $a->starts_at >= $b->starts_at ? $a : $b);
            $popups[] = ['id' => $newest->id, 'once' => $doc->settings->popup === 'new_code', 'page' => '/popup', 'codes' => array_column($live, 'id')];
        }
        $redeem = $doc->redeem;
        $form = ['route' => $redeem->route, 'box' => $redeem->box, 'button' => $redeem->button, 'message' => $redeem->message, 'answers' => $redeem->answers];
        // `code` and `redeem` are for the scripts that were pasted before two codes could be live.
        $response = response()->json(['now' => $state['now'], 'changes_at' => $state['changes_at'], 'popups' => $popups, 'own' => $state['own'],
            'code' => $live[0]->code ?? null, 'codes' => array_column($live, 'code'), 'redeem' => $redeem->mode === 'site' ? $form : null, 'form' => $form]);

        return self::open($r, $brand, $response);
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
        $names = $name !== '' ? [$name] : ($kind === 'widget' ? [] : explode(',', substr((string) $r->query('info'), 0, 2000)));
        $state['infos'] = [];
        foreach (array_intersect(array_unique($names), array_map(strval(...), array_keys($on))) as $one) {
            $state['infos'][] = ['name' => $one] + $on[$one];
        }
        // A pop-up with nothing to show never opens.
        abort_if($kind === 'notice' && ! $state['infos'], 410);
        abort_if($kind === 'popup' && ! $state['views'] && ! $state['infos'], 410);
        // This one waits until the website says which player is there.
        $state['waits'] = $kind === 'own';
        $kind = $kind === 'own' ? 'popup' : $kind;
        $ancestors = implode(' ', ["'self'", ...$brand->origins]);

        return self::guard(response()->view('promo', ['data' => $state + ['frame' => $kind, 'base' => "/embed/promo/$id"]]))->withHeaders([
            'Content-Security-Policy' => "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors $ancestors; base-uri 'none'; object-src 'none'; form-action 'none'",
        ]);
    }

    private static function guard($response)
    {
        return $response->withHeaders(['Cache-Control' => 'private, no-store', 'X-Robots-Tag' => 'noindex', 'Referrer-Policy' => 'no-referrer', 'X-Content-Type-Options' => 'nosniff']);
    }
}
