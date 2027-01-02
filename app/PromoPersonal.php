<?php

namespace App;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * The Personal codes place of the Studio: a list from Excel in which a player
 * ID has a code and an amount of its own. The list stays in the back office.
 * The website gets the codes of one player ID at a time (see PromoDelivery).
 */
final class PromoPersonal
{
    /** Rows in one file, and codes of one brand that still wait. */
    private const FILE = 5000;

    private const LIMIT = 20000;

    /** Rows that the Studio shows at once. */
    private const PAGE = 100;

    /** Days after its end that a code and its player ID are kept. */
    public const KEEP = 90;

    private const TIME = 'date_format:Y-m-d\TH:i:sP,Y-m-d\TH:i:sp,Y-m-d\TH:i:s.v\Z';

    private const WORDS = ['chip' => 24, 'title' => 30, 'line' => 60, 'button' => 34];

    /** Colors of the brand's own for one design. */
    private const COLORS = ['background', 'text', 'heading', 'code_box', 'code', 'button_color', 'button_text'];

    private static function ready(): object
    {
        return json_decode(file_get_contents(base_path('contracts/promo_personal.json')));
    }

    /** The saved settings, or the ones that a brand starts with. */
    public static function of(string $brand): object
    {
        $row = DB::table('promo_personal')->whereBrand($brand)->first();

        return (object) ['enabled' => $row->enabled ?? true, 'days' => $row->days ?? self::ready()->days, 'words' => json_decode($row->words ?? '{}'), 'testers' => json_decode($row->testers ?? '[]'), 'dismissed' => json_decode($row->dismissed ?? '[]'),
            'stopped_at' => $row->stopped_at ?? null, 'file' => $row->file ?? null, 'uploaded_at' => $row->uploaded_at ?? null, 'version' => $row->version ?? 0];
    }

    /** The moving backgrounds, as the contract of the designs lists them. */
    private static function backdrops(): array
    {
        $contract = json_decode(file_get_contents(base_path('contracts/promo.schema.json')));

        return array_values(array_filter($contract->{'$defs'}->Design->properties->backdrop->enum));
    }

    /** The words of the three designs, with the changes of this brand. */
    public static function words(object $saved): array
    {
        $all = [];
        foreach (self::ready()->designs as $design) {
            $all[$design->id] = array_merge((array) $design->words, (array) ($saved->words->{$design->id} ?? []));
            if ($all[$design->id]['button'] === Promo::BUTTON[0]) {
                $all[$design->id]['button'] = Promo::BUTTON[1];
            }
        }

        return $all;
    }

    private static function etag(object $row): string
    {
        return '"v'.$row->version.'"';
    }

    private static function time($value): ?string
    {
        return $value ? CarbonImmutable::parse($value)->utc()->format('Y-m-d\TH:i:s\Z') : null;
    }

    public function read(Request $r, string $brand)
    {
        $may = in_array(Scope::check($brand)->role, ['Owner', 'Administrator', 'Publisher'], true);
        $saved = self::of($brand);
        PromoKept::flush($brand, true);
        $list = fn () => DB::table('promo_players')->whereBrand($brand);
        $status = "case when state not in ('wait', 'deposit') then state when ends_at <= ? then 'end' when starts_at > ? then 'soon' else state end";
        $counts = $list()->selectRaw("$status as status, count(*) as n", [now(), now()])->groupBy('status')->pluck('n', 'status');
        $find = trim((string) $r->query('q', ''));
        $found = $list()->when($find !== '', fn ($q) => $q->where(fn ($q) => $q->whereRaw('strpos(lower(player), ?) > 0', [mb_strtolower($find)])
            ->orWhereRaw('strpos(key, ?) > 0', [mb_strtolower($find)])));
        $rows = $may ? (clone $found)->selectRaw("*, $status as status", [now(), now()])->orderByDesc('uploaded_at')->orderBy('place')->orderBy('id')->limit(self::PAGE)->get() : collect();

        return response()->json([
            'enabled' => $saved->enabled, 'days' => $saved->days, 'words' => self::words($saved), 'file' => $may ? $saved->file : null,
            'uploaded_at' => self::time($saved->uploaded_at), 'version' => $saved->version, 'etag' => self::etag($saved),
            'counts' => (object) $counts->all(), 'seen' => $list()->whereSeen(true)->count(), 'pressed' => $list()->wherePressed(true)->count(), 'players' => $list()->distinct()->count('player'), 'found' => $may ? $found->count() : 0, 'stopped' => PromoDelivery::stopped($brand),
            'rows' => $rows->map(fn ($c) => ['id' => $c->id, 'player' => $c->player, 'code' => $c->code, 'amount' => $c->amount, 'design' => $c->design,
                'message' => $c->message, 'rule' => $c->rule, 'starts_at' => self::time($c->starts_at), 'ends_at' => self::time($c->ends_at), 'status' => $c->status]),
            'now' => now()->utc()->format('Y-m-d\TH:i:s.v\Z'),
        ]);
    }

    public function save(Request $r, string $brand)
    {
        Promo::change($brand, function () use ($r, $brand) {
            abort_unless($r->hasHeader('If-Match'), 428, 'Reload Personal codes before saving.');
            $old = self::of($brand);
            abort_unless($r->header('If-Match') === self::etag($old), 412, 'Somebody else changed Personal codes. Reload and try again.');
            $rules = ['enabled' => 'required|boolean', 'days' => 'required|integer|min:1|max:60', 'words' => 'required|array:vip,gift,gem'];
            foreach (['vip', 'gift', 'gem'] as $design) {
                $rules["words.$design"] = 'required|array:'.implode(',', [...array_keys(self::WORDS), ...self::COLORS, 'backdrop']);
                foreach (self::WORDS as $word => $max) {
                    $rules["words.$design.$word"] = 'required|string|max:'.$max;
                }
                foreach (self::COLORS as $color) {
                    $rules["words.$design.$color"] = ['sometimes', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/D'];
                }
                $rules["words.$design.backdrop"] = ['sometimes', 'string', Rule::in(self::backdrops())];
            }
            $data = $r->validate($rules, ['words.*' => 'Fill in every text, and keep it short.', 'days' => 'Choose between 1 and 60 days.']);
            DB::table('promo_personal')->upsert(['brand' => $brand, 'enabled' => $data['enabled'], 'days' => $data['days'],
                'words' => json_encode($data['words'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), 'version' => $old->version + 1], ['brand'], ['enabled', 'days', 'words', 'version']);
            Scope::audit($brand, match (true) {
                $old->enabled !== (bool) $data['enabled'] => $data['enabled'] ? 'promo.personal_on' : 'promo.personal_off',
                default => 'promo.personal_settings',
            }, $brand, $old->version + 1);
        });

        return $this->read($r, $brand);
    }

    /** Add the rows of one file. A code that is already there is changed, and what became of it stays. */
    public function upload(Request $r, string $brand)
    {
        Scope::check($brand, 'publish');
        $data = $r->validate([
            'file' => 'required|string|max:80', 'rows' => 'required|array|min:1|max:'.self::FILE,
            'rows.*.player' => ['required', 'string', 'regex:/^[A-Za-z0-9_-]{3,32}$/D'], 'rows.*.code' => ['required', 'string', 'max:24', 'regex:/^\S+$/u'],
            'rows.*.amount' => 'required|integer|min:1|max:9999999', 'rows.*.design' => 'required|in:vip,gift,gem',
            'rows.*.starts_at' => 'nullable|'.self::TIME, 'rows.*.ends_at' => 'nullable|'.self::TIME,
            'rows.*.message' => 'nullable|string|max:60', 'rows.*.rule' => 'nullable|string|max:90',
        ], ['rows.max' => 'One file can have up to '.self::FILE.' players. Split it into two files.', 'rows.*' => 'Row :position has a mistake. Check the file again.']);
        $now = CarbonImmutable::now()->startOfSecond();
        $days = null;
        $rows = [];
        $keys = [];
        foreach ($data['rows'] as $i => $row) {
            $n = $i + 1;
            $key = mb_strtolower($row['code']);
            abort_if(isset($keys[$key]), 422, "{$row['code']} is in the file twice. Every code must be different.");
            $keys[$key] = true;
            $start = empty($row['starts_at']) ? null : CarbonImmutable::parse($row['starts_at'])->utc()->startOfSecond();
            $end = empty($row['ends_at']) ? null : CarbonImmutable::parse($row['ends_at'])->utc()->startOfSecond();
            $end ??= ($start && $start->gt($now) ? $start : $now)->addDays($days ??= self::of($brand)->days);
            abort_if($start && $end->lte($start), 422, "Row $n ends before it starts.");
            abort_if($end->lte($now), 422, "The end of row $n has already passed.");
            abort_if($end->gt($now->addYears(3)), 422, "Row $n ends later than three years from now.");
            $rows[] = ['id' => (string) Str::uuid(), 'brand' => $brand, 'player' => $row['player'], 'code' => $row['code'], 'key' => $key, 'amount' => $row['amount'], 'design' => $row['design'],
                'message' => trim($row['message'] ?? '') ?: null, 'rule' => trim($row['rule'] ?? '') ?: null, 'starts_at' => $start, 'ends_at' => $end, 'uploaded_at' => $now, 'place' => $n];
        }
        Promo::change($brand, function () use ($brand, $rows, $now, $data) {
            // Player IDs are not kept longer than they are of use.
            DB::table('promo_players')->whereBrand($brand)->where('ends_at', '<', $now->subDays(self::KEEP))->delete();
            DB::table('promo_redeemed')->whereIn('code', DB::table('promo_codes')->whereBrand($brand)->where('ends_at', '<', $now->subDays(self::KEEP))->select('id'))->delete();
            foreach (array_chunk($rows, 500) as $some) {
                DB::table('promo_players')->upsert($some, ['brand', 'key'], ['player', 'code', 'amount', 'design', 'message', 'rule', 'starts_at', 'ends_at', 'uploaded_at', 'place']);
            }
            abort_if(DB::table('promo_players')->whereBrand($brand)->where('ends_at', '>', $now)->whereIn('state', ['wait', 'deposit'])->count() > self::LIMIT, 422, 'The list is full. Remove codes that you do not need.');
            DB::table('promo_personal')->upsert(['brand' => $brand, 'file' => $data['file'], 'uploaded_at' => $now], ['brand'], ['file', 'uploaded_at']);
            Scope::audit($brand, 'promo.personal_uploaded', $brand, count($rows));
        });

        return $this->read($r, $brand);
    }

    /** Take a code off the list, or show it to its player again. */
    public function one(Request $r, string $brand, string $id)
    {
        Promo::change($brand, function () use ($r, $brand, $id) {
            $row = DB::table('promo_players')->whereBrand($brand)->whereId($id);
            abort_unless($row->exists(), 404);
            if ($r->isMethod('delete')) {
                $row->delete();
            } else {
                $row->update(['state' => 'wait', 'redeemed_at' => null]);
            }
            Scope::audit($brand, $r->isMethod('delete') ? 'promo.personal_removed' : 'promo.personal_again', $id);
        });

        return $this->read($r, $brand);
    }
}
