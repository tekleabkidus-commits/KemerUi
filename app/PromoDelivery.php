<?php

namespace App;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * What players see of the Promo codes place. Everything follows the clock of
 * this server. A code that has not started is never part of an answer: only
 * the time, the design and, when the brand wants it, the amount of the next one.
 */
final class PromoDelivery
{
    /** Holidays are days in Ethiopia, which keeps GMT+3 all year. */
    private const ZONE = '+03:00';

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

    /** @return array{0: array, 1: ?object} what shows at this moment, and the live code */
    public static function now(string $brand, object $doc, ?CarbonImmutable $now = null): array
    {
        $now ??= CarbonImmutable::now();
        $codes = fn () => DB::table('promo_codes')->whereBrand($brand)->whereEnabled(true);
        $live = $doc->enabled ? $codes()->where('starts_at', '<=', $now)->where('ends_at', '>', $now)->orderBy('starts_at')->first() : null;
        $next = $doc->enabled && ! $live ? $codes()->where('starts_at', '>', $now)->orderBy('starts_at')->first(['starts_at', 'design', 'amount']) : null;
        $time = fn ($value) => CarbonImmutable::parse($value)->utc();
        $changes = $live ? [$time($live->ends_at)] : ($next ? [$time($next->starts_at)] : []);
        $holiday = null;
        foreach ($live ? [] : $doc->holidays as $day) {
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
        if ($live) {
            $rules = array_column($doc->rules, 'text', 'id');
            $view = ['kind' => 'live', 'id' => $live->id, 'code' => $live->code, 'amount' => $live->amount, 'rule' => $live->own_rule ?? $rules[$live->rule ?? ''] ?? null,
                'ends_at' => $iso($time($live->ends_at)), 'design' => self::design($brand, $doc, $live->design)];
        } elseif ($holiday) {
            $view = ['kind' => 'holiday', 'title' => $holiday->title, 'line' => $holiday->line, 'starts_at' => $next ? $iso($time($next->starts_at)) : null,
                'design' => self::design($brand, $doc, $holiday->design)];
        } elseif ($next) {
            $view = ['kind' => 'soon', 'title' => $doc->messages->soon, 'starts_at' => $iso($time($next->starts_at)),
                'amount' => $doc->settings->show_amount_before ? $next->amount : null, 'design' => self::design($brand, $doc, $next->design)];
        } else {
            $view = $empty;
        }

        return [['now' => $now->utc()->format('Y-m-d\TH:i:s.v\Z'), 'changes_at' => $changes ? $iso(min($changes)) : null, 'view' => $view, 'empty' => $empty,
            'show_end' => $doc->settings->show_end, 'redeem' => ['mode' => $doc->redeem->mode, 'url' => $doc->redeem->url, 'open' => $doc->redeem->open]], $live];
    }

    private static function notice(string $brand, object $doc): ?array
    {
        $n = $doc->notice;
        if (! $n->enabled || $n->account === '') {
            return null;
        }

        return ['kind' => 'notice', 'title' => $n->title, 'text' => $n->text, 'image' => self::picture($brand, $n->image),
            'footer' => $n->footer, 'account' => $n->account, 'button' => $n->button];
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
        if ($notice = self::notice($id, $doc)) {
            // Players see a changed notice again.
            $popups[] = ['id' => 'n'.substr(hash('sha256', json_encode($notice)), 0, 16), 'once' => $doc->notice->popup === 'once', 'page' => '/notice'];
        }
        if ($live) {
            $popups[] = ['id' => $live->id, 'once' => $doc->settings->popup === 'new_code', 'page' => '/popup'];
        }
        $redeem = $doc->redeem;
        $response = response()->json(['now' => $state['now'], 'changes_at' => $state['changes_at'], 'popups' => $popups, 'code' => $live->code ?? null,
            'redeem' => $redeem->mode === 'site' ? ['route' => $redeem->route, 'box' => $redeem->box, 'button' => $redeem->button, 'message' => $redeem->message, 'answers' => $redeem->answers] : null]);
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

    public function frame(string $id, string $kind)
    {
        $brand = self::brand($id);
        $doc = Promo::of($id)->document;
        [$state] = self::now($id, $doc);
        if ($kind === 'notice') {
            $notice = self::notice($id, $doc);
            abort_unless($notice, 410);
            $state['view'] = $notice;
        }
        // A pop-up without a live code has nothing to show, so it never opens.
        abort_if($kind === 'popup' && $state['view']['kind'] !== 'live', 410);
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
