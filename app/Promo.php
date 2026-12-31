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

    public static function defaults(): object
    {
        return json_decode(file_get_contents(base_path('contracts/promo_defaults.json')));
    }

    /** The saved settings, or the ones that a brand starts with. */
    public static function of(string $brand): object
    {
        $row = DB::table('promos')->whereBrand($brand)->first(['document', 'version']);

        return (object) ['document' => $row ? json_decode($row->document) : self::defaults(), 'version' => $row->version ?? 0];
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
            'ends_at' => self::time($c->ends_at), 'enabled' => $c->enabled, 'version' => $c->version, 'etag' => self::etag($c)];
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

        return response()->json(['document' => $saved->document, 'version' => $saved->version, 'etag' => self::etag($saved),
            'codes' => $codes->map(fn ($c) => self::row($c, $full)), 'now' => now()->utc()->format('Y-m-d\TH:i:s.v\Z')])
            ->header('ETag', self::etag($saved));
    }

    /** Run one change while nobody else can change the schedule or the settings of this brand. */
    private function change(string $brand, callable $change): void
    {
        $scope = Scope::check($brand, 'publish');
        DB::transaction(function () use ($brand, $scope, $change) {
            DB::table('workspaces')->whereId($scope->workspace)->sharedLock()->firstOrFail();
            DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
            Scope::check($brand, 'publish');
            $change();
        });
    }

    public function save(Request $r, string $brand)
    {
        $this->change($brand, function () use ($r, $brand) {
            abort_unless($r->hasHeader('If-Match'), 428, 'Reload Promo codes before saving.');
            $old = self::of($brand);
            abort_unless($r->header('If-Match') === self::etag($old), 412, 'Somebody else changed Promo codes. Reload and try again.');
            abort_if(strlen($r->getContent()) > 500000, 413);
            $doc = json_decode($r->getContent())->document ?? null;
            self::check($brand, $doc);
            $version = $old->version + 1;
            DB::table('promos')->upsert(['brand' => $brand, 'document' => json_encode($doc, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                'version' => $version, 'updated_at' => now()], ['brand']);
            $was = $old->document;
            Scope::audit($brand, match (true) {
                $was->enabled !== $doc->enabled => $doc->enabled ? 'promo.on' : 'promo.off',
                $was->notice->enabled !== $doc->notice->enabled => $doc->notice->enabled ? 'promo.notice_on' : 'promo.notice_off',
                default => 'promo.settings',
            }, $brand, $version);
        });

        return $this->read($brand);
    }

    private static function check(string $brand, mixed $doc): void
    {
        abort_unless(is_object($doc), 422, 'Supply the settings.');
        Contract::schema('promo', $doc);
        foreach (['designs' => 'design', 'rules' => 'rule', 'holidays' => 'holiday'] as $list => $one) {
            $ids = array_column($doc->$list, 'id');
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
        // A code keeps the design and the rule it was planned with until it has ended.
        $ahead = fn () => DB::table('promo_codes')->whereBrand($brand)->where('ends_at', '>', now());
        abort_if($ahead()->whereNotIn('design', array_map(strval(...), array_keys($designs)))->exists(), 422, 'A code still uses this design. Choose another design for that code first.');
        abort_if($ahead()->whereNotNull('rule')->whereNotIn('rule', array_column($doc->rules, 'id'))->exists(), 422, 'A code still uses this rule. Choose another rule for that code first.');
        foreach ([...array_column($doc->designs, 'image'), $doc->notice->image] as $image) {
            abort_unless($image === null || DB::table('media')->whereBrand($brand)->whereId($image)->whereState('ready')->where('mime', 'like', 'image/%')->exists(), 422, 'Choose a ready picture.');
        }
        foreach ([...array_column($doc->rules, 'text'), $doc->messages->soon, $doc->messages->empty, $doc->notice->title, $doc->notice->text, $doc->notice->button] as $text) {
            abort_if(trim($text) === '', 422, 'Fill in every text.');
        }
        abort_if($doc->notice->enabled && $doc->notice->account === '', 422, 'Type the new Telegram account before you switch the notice on.');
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
            'amount' => 'nullable|integer|min:1|max:9999999', 'design' => 'required|string|max:40',
            'rule' => 'nullable|string|max:40', 'own_rule' => 'nullable|string|max:90', 'enabled' => 'sometimes|boolean',
        ], [$at.'code.required' => 'Type a promo code first.', $at.'code.max' => 'A promo code can have up to 24 characters.', $at.'code.regex' => 'A promo code cannot have a space in it.']);
        $doc = self::of($brand)->document;
        abort_unless(in_array($data['design'], array_column($doc->designs, 'id'), true), 422, 'Choose a design.');
        $rule = $data['rule'] ?? null;
        abort_unless($rule === null || in_array($rule, array_column($doc->rules, 'id'), true), 422, 'Choose a rule from the list.');
        $own = trim($data['own_rule'] ?? '');
        $look = ['amount' => $data['amount'] ?? null, 'design' => $data['design'], 'rule' => $rule, 'own_rule' => $rule === null && $own !== '' ? $own : null];
        $slots = array_map(fn ($c) => ['code' => $c['code'], 'starts_at' => CarbonImmutable::parse($c['starts_at'])->utc()->startOfSecond(),
            'ends_at' => CarbonImmutable::parse($c['ends_at'])->utc()->startOfSecond()], $many ? $data['codes'] : [$data]);
        foreach ($slots as $slot) {
            abort_unless($slot['ends_at']->gt($slot['starts_at']), 422, 'The end has to be after the start.');
            abort_if($slot['ends_at']->lte(now()), 422, 'That time has already passed. Pick a later one.');
            abort_if($slot['ends_at']->gt(now()->addYears(3)), 422, 'Pick a time within three years.');
        }

        return [$look + ($r->has('enabled') ? ['enabled' => $data['enabled']] : []), $slots];
    }

    /** Two codes can never be live at the same moment, also when one of them is switched off now. */
    private static function free(string $brand, array $slots, ?string $except = null): void
    {
        $taken = DB::table('promo_codes')->whereBrand($brand)->when($except, fn ($q) => $q->where('id', '!=', $except))
            ->where('ends_at', '>', min(array_column($slots, 'starts_at')))->where('starts_at', '<', max(array_column($slots, 'ends_at')))
            ->get(['code', 'starts_at', 'ends_at'])->map(fn ($c) => ['code' => $c->code, 'starts_at' => CarbonImmutable::parse($c->starts_at), 'ends_at' => CarbonImmutable::parse($c->ends_at)])->all();
        $all = [...$taken, ...$slots];
        usort($all, fn ($a, $b) => $a['starts_at'] <=> $b['starts_at']);
        for ($i = 1; $i < count($all); $i++) {
            $before = $all[$i - 1];
            abort_if($all[$i]['starts_at']->lt($before['ends_at']), 409, "{$before['code']} and {$all[$i]['code']} would show at the same time. Pick another time.");
        }
    }

    public function add(Request $r, string $brand)
    {
        $this->change($brand, function () use ($r, $brand) {
            [$look, $slots] = self::input($r, $brand, true);
            self::free($brand, $slots);
            $ahead = DB::table('promo_codes')->whereBrand($brand)->where('ends_at', '>', now())->count();
            abort_if($ahead + count($slots) > self::LIMIT, 422, 'The schedule is full. Remove codes that you do not need.');
            foreach ($slots as $slot) {
                $id = (string) Str::uuid();
                DB::table('promo_codes')->insert(compact('id', 'brand') + $slot + $look);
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
        $this->change($brand, function () use ($r, $brand, $id) {
            $old = self::current($r, $brand, $id);
            abort_if(now()->gte($old->ends_at), 409, 'This code has ended. Add a new one.');
            [$look, [$slot]] = self::input($r, $brand, false);
            self::free($brand, [$slot], $id);
            DB::table('promo_codes')->whereId($id)->update($slot + $look + ['version' => $old->version + 1]);
            Scope::audit($brand, 'promo.code_changed', $id, $old->version + 1);
        });

        return $this->read($brand);
    }

    public function remove(Request $r, string $brand, string $id)
    {
        $this->change($brand, function () use ($r, $brand, $id) {
            $old = self::current($r, $brand, $id);
            DB::table('promo_codes')->whereId($id)->delete();
            Scope::audit($brand, 'promo.code_removed', $id, $old->version);
        });

        return $this->read($brand);
    }
}
