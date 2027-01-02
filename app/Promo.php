<?php

namespace App;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * The Promo codes place of the Studio: a schedule of codes, and the designs,
 * rules, messages and settings that the widget and the pop-up share. A change
 * acts at once, so only people who may publish can make one.
 */
final class Promo
{
    /** Codes on the schedule that have not ended yet. */
    private const LIMIT = 3000;

    /** Players one after the other for whom a code fails, before the Studio warns. */
    private const FAILING = 5;

    /** Letters in the note of an announcement. */
    private const NOTE = 2000;

    /** The words of the redeem button in the first ready designs, and in those since round 2. */
    public const BUTTON = ['{amount} ብር ሪደም ያድርጉ', '{amount} ብር ስጠኝ'];

    public static function defaults(): object
    {
        return json_decode(file_get_contents(base_path('contracts/promo_defaults.json')));
    }

    /** The dates of the holidays, year by year. */
    private static function known(): object
    {
        return json_decode(file_get_contents(base_path('contracts/holidays.json')));
    }

    /** The saved settings, or the ones that a brand starts with. */
    public static function of(string $brand): object
    {
        $row = DB::table('promos')->whereBrand($brand)->first(['document', 'version']);

        return (object) ['document' => self::upgraded($row ? json_decode($row->document) : self::defaults()), 'version' => $row->version ?? 0];
    }

    /**
     * Settings that were saved some time ago, with what came later: ready
     * designs and holidays that are new are added once, and a holiday that has
     * passed moves to its next date.
     */
    private static function upgraded(object $doc): object
    {
        $ready = self::defaults();
        $round = $doc->ready ?? 0;
        if ($round < $ready->ready) {
            $added = json_decode(file_get_contents(base_path('contracts/promo_ready.json')));
            foreach (['designs' => 'from', 'holidays' => 'id'] as $list => $origin) {
                $from = array_column($ready->$list, null, 'id');
                foreach ($doc->$list as $one) {
                    foreach (['group', 'kind', 'club', 'mood', 'wish_title', 'wish_line', 'key'] as $field) {
                        if (isset($from[$one->$origin]->$field)) {
                            $one->$field ??= $from[$one->$origin]->$field;
                        }
                    }
                }
                $mine = array_column($doc->$list, null, 'id');
                foreach ($added->$list as $id => $since) {
                    if ($since > $round && ! isset($mine[$id])) {
                        $doc->$list[] = $from[$id];
                    }
                }
            }
            foreach ($round < 2 ? $doc->designs : [] as $design) {
                // Words of the person's own stay as they are.
                $design->button = $design->button === self::BUTTON[0] ? self::BUTTON[1] : $design->button;
            }
            if ($round < 3 && ! in_array('deposit', array_column($doc->redeem->answers, 'result'), true) && count($doc->redeem->answers) < 30) {
                $doc->redeem->answers[] = array_column($ready->redeem->answers, null, 'result')['deposit'];
            }
            $doc->ready = $ready->ready;
        }
        $doc->features ??= $ready->features;
        // Settings from before a feature could say where it counts. An empty list is the person's own word.
        $only = array_column($ready->features->list, 'only', 'id');
        foreach ($doc->features->list as $one) {
            $one->only ??= $only[$one->id] ?? [];
        }
        $doc->notices ??= self::announcements($doc->notice ?? null, $ready->notices);
        unset($doc->notice);
        $doc->redeem->dialog ??= $ready->redeem->dialog;
        $doc->settings->warn_days ??= $ready->settings->warn_days;
        if (! isset($doc->settings->popup_times)) {
            // Once for each code was the rule before there were these. It is now a number of times, and again after some hours.
            $doc->settings->popup = $doc->settings->popup === 'new_code' ? 'times' : $doc->settings->popup;
            foreach (['popup_times', 'popup_hours', 'finish_after', 'finished_hours', 'redeemed_hours'] as $field) {
                $doc->settings->$field = $ready->settings->$field;
            }
        }
        $doc->settings->places ??= $ready->settings->places;
        $today = CarbonImmutable::now('+03:00')->format('Y-m-d');
        $known = self::known()->days;
        foreach ($doc->holidays as $day) {
            $next = $day->to < $today && isset($day->key, $known->{$day->key}) ? current(array_filter($known->{$day->key}, fn ($date) => $date >= $today)) : false;
            if ($next) {
                $years = (int) substr($next, 0, 4) - (int) substr($day->from, 0, 4);
                $length = CarbonImmutable::parse($day->from)->diffInDays($day->to);
                $day->name = preg_replace_callback('/\b2\d{3}$/', fn ($m) => (string) ((int) $m[0] + $years), $day->name);
                $day->from = $next;
                $day->to = CarbonImmutable::parse($next)->addDays((int) $length)->format('Y-m-d');
            }
        }

        return $doc;
    }

    /**
     * The features that are on, in their order, as the widgets draw them. The
     * browser of each visitor chooses among them (`promo/visit.ts`), so that
     * everybody gets the same answer from here.
     */
    public static function features(object $doc): array
    {
        return array_values(array_map(
            fn ($one) => ['id' => $one->id, 'kind' => 'feature', 'picture' => $one->picture, 'title' => $one->title, 'text' => $one->text, 'steps' => $one->steps, 'button' => $one->button, 'url' => $one->url, 'only' => $one->only ?? []],
            array_filter($doc->features->list, fn ($one) => $one->enabled)));
    }

    /** The announcements of a brand that had one notice, about its support account, with fields of its own. */
    private static function announcements(?object $old, array $ready): array
    {
        if ($old) {
            $line = fn (string $text, array $look = [], array $block = []) => trim($text) === '' ? [] : [(object) ($block + ['runs' => [(object) (['t' => trim($text)] + $look)]])];
            $ready[0]->enabled = $old->enabled && $old->account !== '';
            $ready[0]->image = $old->image;
            $ready[0]->note = [...$line($old->title, [], ['big' => true]), ...array_merge(...array_map($line, array_slice(explode("\n", $old->text), 0, 18))), ...$line($old->footer, ['b' => true])];
            $ready[0]->button = $old->button;
            $ready[0]->url = $old->account === '' ? '' : "https://t.me/$old->account";
            $ready[0]->popup = $old->popup;
        }

        return $ready;
    }

    /** Holidays that are near and for which nothing is planned yet. */
    public function holidays(string $brand)
    {
        Scope::check($brand);
        $doc = self::of($brand)->document;
        $today = CarbonImmutable::now('+03:00')->startOfDay();
        $known = self::known();
        $dismissed = PromoPersonal::of($brand)->dismissed;
        $designs = array_column($doc->designs, null, 'id');
        $near = [];
        foreach ($doc->holidays as $day) {
            $from = CarbonImmutable::parse($day->from.'T00:00:00+03:00');
            $end = CarbonImmutable::parse($day->to.'T00:00:00+03:00')->addDay();
            $days = (int) round($today->diffInDays($from));
            if ($end->lte($today) || $days > $doc->settings->warn_days || ! $doc->settings->warn_days || in_array("$day->id:$day->from", $dismissed, true)) {
                continue;
            }
            $design = $designs[$day->design];
            $code = DB::table('promo_codes')->whereBrand($brand)->whereEnabled(true)->where('starts_at', '<', $end)->where('ends_at', '>', $from)->exists();
            $banner = array_filter($doc->notices, fn ($one) => $one->enabled && $one->from && $one->from <= $day->to && ($one->to ?? '9999') >= $day->from);
            if (! $code && ! $banner && ! ($day->popup ?? false)) {
                $near[] = ['id' => $day->id, 'name' => $day->name, 'from' => $day->from, 'to' => $day->to, 'days' => max(0, $days), 'look' => ['art' => $design->art, 'image' => $design->image],
                    'wish' => $day->wish ?? true, 'moon' => in_array($day->key ?? '', $known->moon, true)];
            }
        }
        usort($near, fn ($a, $b) => $a['days'] <=> $b['days']);

        return response()->json(['items' => $near]);
    }

    /** No more warnings about this holiday, until it comes again. */
    public function dismiss(string $brand, string $holiday)
    {
        self::change($brand, function () use ($brand, $holiday) {
            $day = array_column(self::of($brand)->document->holidays, null, 'id')[$holiday] ?? abort(404);
            // Beside the settings, so that somebody who is changing those can still save them.
            $list = array_slice(array_values(array_unique([...PromoPersonal::of($brand)->dismissed, "$day->id:$day->from"])), -100);
            DB::table('promo_personal')->upsert(['brand' => $brand, 'dismissed' => json_encode($list)], ['brand'], ['dismissed']);
            Scope::audit($brand, 'promo.holiday_dismissed', $brand);
        });

        return $this->holidays($brand);
    }

    private static function put(string $brand, object $doc, int $version): void
    {
        DB::table('promos')->upsert(['brand' => $brand, 'document' => json_encode($doc, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'version' => $version, 'updated_at' => now()], ['brand']);
    }

    private static function etag(object $row): string
    {
        return '"v'.$row->version.'"';
    }

    private static function time($value): string
    {
        return Carbon::parse($value)->utc()->format('Y-m-d\TH:i:s\Z');
    }

    /** One row for the Studio. A person who cannot publish does not see a code before it starts. */
    private static function row(object $c, bool $full): array
    {
        return ['id' => $c->id, 'code' => $full || now()->gte($c->starts_at) ? $c->code : null, 'amount' => $c->amount,
            'design' => $c->design, 'rule' => $c->rule, 'own_rule' => $c->own_rule, 'starts_at' => self::time($c->starts_at),
            'ends_at' => self::time($c->ends_at), 'enabled' => $c->enabled, 'places' => $c->places, 'refused' => $c->refused, 'used_up' => $c->used_up, 'finished_at' => $c->finished_at ? self::time($c->finished_at) : null,
            'waits' => ! $c->confirmed_at && ! $c->enabled, 'worked_at' => $c->worked_at ? self::time($c->worked_at) : null, 'version' => $c->version, 'etag' => self::etag($c)];
    }

    private static function may(string $brand): bool
    {
        return in_array(Scope::check($brand)->role, ['Owner', 'Administrator', 'Publisher'], true);
    }

    public function read(string $brand)
    {
        $full = self::may($brand);
        $saved = self::of($brand);
        $codes = DB::table('promo_codes')->whereBrand($brand)->where('ends_at', '>', now()->subDays(7))
            ->orderBy('starts_at')->limit(self::LIMIT + 1000)->get();

        $own = PromoPersonal::of($brand);
        $failing = $saved->document->enabled && ! $own->stopped_at ? self::failing($brand) : [];

        return response()->json(['document' => $saved->document, 'version' => $saved->version, 'etag' => self::etag($saved),
            'testers' => $full ? $own->testers : [], 'stopped_at' => $own->stopped_at ? self::time($own->stopped_at) : null, 'tests' => PromoTests::read($brand),
            'codes' => $codes->map(fn ($c) => self::row($c, $full) + ['failing' => $failing[$c->id] ?? null]), 'now' => now()->utc()->format('Y-m-d\TH:i:s.v\Z')])
            ->header('ETag', self::etag($saved));
    }

    /**
     * Live codes that the website has refused for several players one after the
     * other, and nobody has got the bonus since. The website doesn't say why.
     * A code for which it asks for a deposit is a good one.
     */
    private static function failing(string $brand): array
    {
        $rows = DB::select("select c.id, count(*) as players, max(w.worked) as worked from promo_codes c join promo_redeemed r on r.code = c.id
            left join (select code, max(created_at) as at, max(created_at) filter (where result = 'ok') as worked from promo_redeemed where result in ('ok', 'deposit') group by code) w on w.code = c.id
            where c.brand = ? and c.enabled and c.starts_at <= ? and c.ends_at > ? and r.result not in ('ok', 'deposit') and (w.at is null or r.created_at > w.at)
            group by c.id having count(*) >= ?", [$brand, now(), now(), self::FAILING]);

        return array_column(array_map(fn ($one) => ['id' => $one->id, 'players' => $one->players, 'worked' => $one->worked ? self::time($one->worked) : null], $rows), null, 'id');
    }

    /** The website gave the bonus for these codes, or asked only for a deposit. So they are good ones. */
    public static function worked(array $codes): void
    {
        DB::table('promo_codes')->whereIn(DB::raw('id::text'), $codes)->whereNull('worked_at')->update(['worked_at' => now()]);
    }

    /**
     * What became of each code: how many players saw it, pressed Redeem and got
     * the bonus. These are numbers only. The personal codes are one line.
     */
    public function results(string $brand)
    {
        $full = self::may($brand);
        PromoKept::flush($brand, true);
        $answers = DB::table('promo_redeemed')->selectRaw("code, count(*) filter (where result = 'ok') as won, count(*) filter (where result = 'deposit') as deposit, count(*) filter (where result not in ('ok', 'deposit')) as failed")->groupBy('code');
        $codes = DB::table('promo_codes as c')->leftJoin('promo_counts as n', 'n.code', '=', 'c.id')->leftJoinSub($answers, 'r', 'r.code', '=', 'c.id')
            ->where('c.brand', $brand)->where('c.starts_at', '<=', now())->where('c.ends_at', '>', now()->subDays(PromoPersonal::KEEP))
            ->orderByDesc('c.starts_at')->limit(self::LIMIT)->get(['c.*', 'n.seen', 'n.pressed', 'r.won', 'r.deposit', 'r.failed']);
        $sum = fn (object $c) => ['seen' => $c->seen ?? 0, 'pressed' => $c->pressed ?? 0, 'won' => $c->won ?? 0, 'deposit' => $c->deposit ?? 0, 'failed' => $c->failed ?? 0];

        return response()->json(['codes' => $codes->map(fn ($c) => self::row($c, $full) + $sum($c)),
            'personal' => DB::table('promo_players')->whereBrand($brand)->where(fn ($q) => $q->whereNull('starts_at')->orWhere('starts_at', '<=', now()))
                ->selectRaw("count(*) as codes, count(*) filter (where seen) as seen, count(*) filter (where pressed) as pressed, count(*) filter (where state = 'ok') as won, count(*) filter (where state = 'deposit') as deposit, count(*) filter (where state in ('fail', 'used')) as failed")->first()]);
    }

    /** Run one change while nobody else can change the schedule or the settings of this brand. */
    public static function change(string $brand, callable $change): void
    {
        $scope = Scope::check($brand, 'publish');
        DB::transaction(function () use ($brand, $scope, $change) {
            DB::table('workspaces')->whereId($scope->workspace)->sharedLock()->firstOrFail();
            DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
            Scope::check($brand, 'publish');
            $change();
        });
        PromoKept::forget($brand);
    }

    /** A change that Kemer UI makes in the saved settings. `$edit` says whether it has changed something. */
    public static function revise(string $brand, callable $edit): void
    {
        self::change($brand, function () use ($brand, $edit) {
            $saved = self::of($brand);
            if ($edit($saved->document)) {
                self::check($brand, $saved->document);
                self::put($brand, $saved->document, $saved->version + 1);
                Scope::audit($brand, 'promo.settings', $brand, $saved->version + 1);
            }
        });
    }

    public function save(Request $r, string $brand)
    {
        self::change($brand, function () use ($r, $brand) {
            abort_unless($r->hasHeader('If-Match'), 428, 'Reload Promo codes before saving.');
            $old = self::of($brand);
            abort_unless($r->header('If-Match') === self::etag($old), 412, 'Somebody else changed Promo codes. Reload and try again.');
            abort_if(strlen($r->getContent()) > 500000, 413);
            $doc = json_decode($r->getContent())->document ?? null;
            self::check($brand, $doc);
            $version = $old->version + 1;
            self::put($brand, $doc, $version);
            $was = $old->document;
            Scope::audit($brand, match (true) {
                $was->enabled !== $doc->enabled => $doc->enabled ? 'promo.on' : 'promo.off',
                self::on($was) !== self::on($doc) => count(array_diff(self::on($doc), self::on($was))) ? 'promo.announcement_on' : 'promo.announcement_off',
                default => 'promo.settings',
            }, $brand, $version);
        });

        return $this->read($brand);
    }

    /** The announcements that are switched on. */
    private static function on(object $doc): array
    {
        return array_column(array_filter($doc->notices ?? [], fn ($one) => $one->enabled), 'id');
    }

    /** An announcement that players can see has something in it, and its button leads somewhere. */
    public static function complete(object $one): void
    {
        $words = implode('', array_column(array_merge(...array_column($one->note, 'runs')), 't'));
        abort_if(! $one->image && ! $one->picture && trim($words) === '', 422, 'Add a picture or write a note before you switch '.$one->name.' on.');
        abort_if($one->has_button && ($one->url === '' || trim($one->button) === ''), 422, 'Paste the link of the button first, or turn the button off.');
    }

    private static function check(string $brand, mixed $doc): void
    {
        abort_unless(is_object($doc), 422, 'Supply the settings.');
        Contract::schema('promo', $doc);
        foreach (['designs' => 'design', 'rules' => 'rule', 'holidays' => 'holiday', 'notices' => 'announcement', 'features' => 'feature'] as $list => $one) {
            $ids = array_column($list === 'features' ? $doc->features->list ?? [] : $doc->$list ?? [], 'id');
            abort_if(count($ids) !== count(array_unique($ids)), 422, "Two entries have the same $one ID.");
        }
        $designs = array_column($doc->designs, 'name', 'id');
        abort_unless(isset($designs[$doc->messages->design]), 422, 'The waiting message uses this design. Choose another one there first.');
        foreach ($doc->holidays as $holiday) {
            abort_unless(isset($designs[$holiday->design]), 422, $holiday->name.' uses this design. Choose another one there first.');
            foreach ([$holiday->from, $holiday->to] as $day) {
                abort_unless(checkdate((int) substr($day, 5, 2), (int) substr($day, 8, 2), (int) substr($day, 0, 4)), 422, 'Choose a real date for '.$holiday->name.'.');
            }
            abort_if($holiday->to < $holiday->from, 422, $holiday->name.' ends before it starts.');
        }
        foreach ($doc->notices as $one) {
            foreach (array_filter([$one->from, $one->to]) as $day) {
                abort_unless(checkdate((int) substr($day, 5, 2), (int) substr($day, 8, 2), (int) substr($day, 0, 4)), 422, 'Choose a real date for '.$one->name.'.');
            }
            abort_if($one->from && $one->to && $one->to < $one->from, 422, $one->name.' ends before it starts.');
            abort_unless($one->picture === null || isset($designs[$one->picture]), 422, $one->name.' uses the picture of this design. Choose another one there first.');
            $words = implode('', array_column(array_merge(...array_column($one->note, 'runs')), 't'));
            abort_if(mb_strlen($words) > self::NOTE, 422, $one->name.' is too long for a pop-up. Keep it under '.self::NOTE.' letters.');
            if ($one->enabled) {
                self::complete($one);
            }
        }
        if (isset($doc->features)) {
            foreach (array_filter($doc->features->list, fn ($one) => $one->enabled) as $one) {
                foreach ([$one->title, $one->text, ...$one->steps] as $text) {
                    abort_if(trim($text) === '', 422, 'Fill in every text of '.(trim($one->title) ?: 'the new feature').' before you switch it on.');
                }
            }
        }
        // A code keeps the design and the rule it was planned with until it has ended.
        $ahead = fn () => DB::table('promo_codes')->whereBrand($brand)->where('ends_at', '>', now());
        abort_if($ahead()->whereNotIn('design', array_map(strval(...), array_keys($designs)))->exists(), 422, 'A code still uses this design. Choose another design for that code first.');
        abort_if($ahead()->whereNotNull('rule')->whereNotIn('rule', array_column($doc->rules, 'id'))->exists(), 422, 'A code still uses this rule. Choose another rule for that code first.');
        foreach ([...array_column($doc->designs, 'image'), ...array_column($doc->notices, 'image')] as $image) {
            abort_unless($image === null || DB::table('media')->whereBrand($brand)->whereId($image)->whereState('ready')->where('mime', 'like', 'image/%')->exists(), 422, 'Choose a ready picture.');
        }
        foreach ([...array_column($doc->rules, 'text'), $doc->messages->soon, $doc->messages->empty] as $text) {
            abort_if(trim($text) === '', 422, 'Fill in every text.');
        }
        abort_if($doc->redeem->mode === 'site' && $doc->redeem->url === '', 422, 'Type the address of the redemption page. It opens when the one-tap script does not answer.');
    }

    /** Check what a person typed for one code or for a list of codes with the same look. */
    private static function input(Request $r, string $brand, bool $many): array
    {
        $at = $many ? 'codes.*.' : '';
        $data = $r->validate(($many ? ['codes' => 'required|array|min:1|max:500'] : []) + [
            $at.'code' => ['required', 'string', 'max:24', 'regex:/^\S+$/u'],
            $at.'starts_at' => 'required|date_format:Y-m-d\TH:i:sP,Y-m-d\TH:i:sp,Y-m-d\TH:i:s.v\Z',
            $at.'ends_at' => 'required|date_format:Y-m-d\TH:i:sP,Y-m-d\TH:i:sp,Y-m-d\TH:i:s.v\Z',
            'amount' => 'nullable|integer|min:1|max:9999999', 'places' => 'nullable|integer|min:1|max:9999999', 'design' => 'required|string|max:40',
            'rule' => 'nullable|string|max:40', 'own_rule' => 'nullable|string|max:90', 'enabled' => 'sometimes|boolean',
        ], [$at.'code.required' => 'Type a promo code first.', $at.'code.max' => 'A promo code can have up to 24 characters.', $at.'code.regex' => 'A promo code cannot have a space in it.']);
        $doc = self::of($brand)->document;
        abort_unless(in_array($data['design'], array_column($doc->designs, 'id'), true), 422, 'Choose a design.');
        $rule = $data['rule'] ?? null;
        abort_unless($rule === null || in_array($rule, array_column($doc->rules, 'id'), true), 422, 'Choose a rule from the list.');
        $own = trim($data['own_rule'] ?? '');
        $look = ['amount' => $data['amount'] ?? null, 'places' => $data['places'] ?? null, 'design' => $data['design'], 'rule' => $rule, 'own_rule' => $rule === null && $own !== '' ? $own : null];
        $slots = array_map(fn ($c) => ['code' => $c['code'], 'starts_at' => CarbonImmutable::parse($c['starts_at'])->utc()->startOfSecond(),
            'ends_at' => CarbonImmutable::parse($c['ends_at'])->utc()->startOfSecond()], $many ? $data['codes'] : [$data]);
        foreach ($slots as $slot) {
            abort_unless($slot['ends_at']->gt($slot['starts_at']), 422, 'The end has to be after the start.');
            abort_if($slot['ends_at']->lte(now()), 422, 'That time has already passed. Pick a later one.');
            abort_if($slot['ends_at']->gt(now()->addYears(3)), 422, 'Pick a time within three years.');
        }

        return [$look + ($r->has('enabled') ? ['enabled' => $data['enabled']] : []), $slots];
    }

    /** At most two codes are live at the same moment. One that is switched off keeps its place. */
    private static function free(string $brand, array $slots, ?string $except = null): void
    {
        $taken = DB::table('promo_codes')->whereBrand($brand)->when($except, fn ($q) => $q->where('id', '!=', $except))
            ->where('ends_at', '>', min(array_column($slots, 'starts_at')))->where('starts_at', '<', max(array_column($slots, 'ends_at')))
            ->get(['code', 'starts_at', 'ends_at'])->map(fn ($c) => ['code' => $c->code, 'starts_at' => CarbonImmutable::parse($c->starts_at), 'ends_at' => CarbonImmutable::parse($c->ends_at)])->all();
        $all = [...$taken, ...$slots];
        usort($all, fn ($a, $b) => $a['starts_at'] <=> $b['starts_at']);
        $live = [];
        foreach ($all as $one) {
            $live = array_values(array_filter($live, fn ($other) => $other['ends_at']->gt($one['starts_at'])));
            foreach ($live as $other) {
                abort_if(mb_strtolower($other['code']) === mb_strtolower($one['code']), 409, "{$one['code']} already shows at that time. Pick another time.");
            }
            abort_if(count($live) > 1, 409, "Two codes already show at that time, and that is the most. {$one['code']} would be the third. Pick another time.");
            $live[] = $one;
        }
    }

    public function add(Request $r, string $brand)
    {
        self::change($brand, function () use ($r, $brand) {
            [$look, $slots] = self::input($r, $brand, true);
            self::free($brand, $slots);
            $ahead = DB::table('promo_codes')->whereBrand($brand)->where('ends_at', '>', now())->count();
            abort_if($ahead + count($slots) > self::LIMIT, 422, 'The schedule is full. Remove codes that you do not need.');
            foreach ($slots as $slot) {
                $id = (string) Str::uuid();
                DB::table('promo_codes')->insert(compact('id', 'brand') + $slot + $look + ['enabled' => false, 'confirmed_at' => ($look['enabled'] ?? false) ? now() : null]);
                Scope::audit($brand, 'promo.code_added', $id, 1);
            }
        });

        return $this->read($brand);
    }

    private static function current(Request $r, string $brand, string $id): object
    {
        $row = DB::table('promo_codes')->whereBrand($brand)->whereId($id)->first();
        abort_unless($row, 404);
        abort_unless($r->hasHeader('If-Match'), 428, 'Reload the schedule first.');
        abort_unless($r->header('If-Match') === self::etag($row), 412, 'Somebody else changed this code. Reload and try again.');

        return $row;
    }

    public function edit(Request $r, string $brand, string $id)
    {
        self::change($brand, function () use ($r, $brand, $id) {
            $old = self::current($r, $brand, $id);
            abort_if(now()->gte($old->ends_at), 409, 'This code has ended. Add a new one.');
            [$look, [$slot]] = self::input($r, $brand, false);
            self::free($brand, [$slot], $id);
            // Another text is another code: nobody sees it until a person shows it to all players.
            $new = $slot['code'] !== $old->code;
            $look['enabled'] = $on = $look['enabled'] ?? ($old->enabled && ! $new);
            $was = $old->enabled && now()->gte($old->starts_at);
            // Somebody ends a live code because it is used up: the widget says so for some hours. One that is cancelled, as a test or a mistake, is gone at once. A code that is on again starts anew.
            $end = ($new ? ['worked_at' => null, 'finished_at' => null, 'refused' => null, 'used_up' => false] : []) + ($on ? ['confirmed_at' => $new ? now() : $old->confirmed_at ?? now()] : ($new ? ['confirmed_at' => null] : [])) + match (true) {
                $on => ['finished_at' => null, 'refused' => null, 'used_up' => false, 'shows_end' => true],
                $was && $r->boolean('used_up') => ['finished_at' => now(), 'refused' => null, 'used_up' => true],
                default => [],
            };
            DB::table('promo_codes')->whereId($id)->update($slot + $look + $end + ['version' => $old->version + 1]);
            DB::table('promo_refused')->whereCode($id)->delete();
            if ($on || $new) {
                // Everybody sees it now, so it is no test any more. A test of the old text says nothing about the new one.
                DB::table('promo_tests')->whereBrand($brand)->whereItem($id)->delete();
            }
            if ($new) {
                // What the website said was about another code.
                DB::table('promo_redeemed')->whereCode($id)->delete();
                DB::table('promo_counts')->whereCode($id)->delete();
            }
            Scope::audit($brand, 'promo.code_changed', $id, $old->version + 1);
        });

        return $this->read($brand);
    }

    /** A person shows some waiting codes to all players with one press. */
    public function show(Request $r, string $brand)
    {
        $ids = array_unique($r->validate(['ids' => 'required|array|min:1|max:3000', 'ids.*' => 'uuid'])['ids']);
        self::change($brand, function () use ($brand, $ids) {
            $codes = DB::table('promo_codes')->whereBrand($brand)->whereIn('id', $ids)->whereEnabled(false)->whereNull('confirmed_at')->where('ends_at', '>', now())->pluck('version', 'id');
            abort_if($codes->isEmpty(), 409, 'These codes are not waiting any more. Reload the schedule.');
            DB::table('promo_codes')->whereIn('id', $codes->keys())->update(['enabled' => true, 'confirmed_at' => now(), 'version' => DB::raw('version + 1')]);
            DB::table('promo_tests')->whereBrand($brand)->whereIn('item', $codes->keys())->delete();
            DB::table('promo_refused')->whereIn('code', $codes->keys())->delete();
            foreach ($codes as $id => $version) {
                Scope::audit($brand, 'promo.code_changed', $id, $version + 1);
            }
        });

        return $this->read($brand);
    }

    /** Every code and announcement goes off the websites at once. Nothing else changes, so it can all come back. */
    public function stop(string $brand)
    {
        return $this->halt($brand, true);
    }

    public function resume(string $brand)
    {
        return $this->halt($brand, false);
    }

    private function halt(string $brand, bool $stop)
    {
        self::change($brand, function () use ($brand, $stop) {
            if ((bool) PromoPersonal::of($brand)->stopped_at !== $stop) {
                DB::table('promo_personal')->upsert(['brand' => $brand, 'stopped_at' => $stop ? now() : null], ['brand'], ['stopped_at']);
                Scope::audit($brand, $stop ? 'promo.stopped' : 'promo.started', $brand);
            }
        });

        return $this->read($brand);
    }

    public function remove(Request $r, string $brand, string $id)
    {
        self::change($brand, function () use ($r, $brand, $id) {
            $old = self::current($r, $brand, $id);
            DB::table('promo_codes')->whereId($id)->delete();
            Scope::audit($brand, 'promo.code_removed', $id, $old->version);
        });

        return $this->read($brand);
    }
}
