<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class Delivery
{
    public static function live($id)
    {
        $d = DB::table('documents as d')->join('brands as b', 'b.id', 'd.brand')->where('d.id', $id)->first(['b.*', 'd.kind', 'd.disabled']);
        abort_unless($d && $d->live, 404);
        abort_if($d->disabled, 410);
        $entry = Resolver::manifest($d->id, $d->live)[$id] ?? null;
        abort_unless($entry && in_array($entry->kind, ['pages', 'modules']), 404);
        $s = ReleaseAudit::read($entry);
        $vis = $s->document->settings->visibility ?? null;
        abort_if(($vis->enabled ?? true) === false || isset($vis->ends_at) && now()->gte($vis->ends_at) || isset($vis->starts_at) && now()->lt($vis->starts_at), 410);

        return [$d, $s];
    }

    public function show(Request $r, $id)
    {
        [$b,$snapshot] = self::live($id);
        $frame = $r->is('embed/*');
        abort_unless($b->kind === ($r->is('embed/modules/*') ? 'modules' : 'pages'), 404);
        $flag = $frame ? 'embed' : 'standalone';
        abort_unless($snapshot->document->settings->delivery->$flag ?? true, 404);
        $snapshot->release = $b->live;
        $snapshot->public_id = $id;
        $snapshot->origins = $frame ? array_merge([rtrim(config('app.url'), '/')], json_decode($b->origins)) : [];

        if ($frame && $r->query('placement_id')) {
            $placement = PublicApi::placement($r->query('placement_id'), $id);
            $snapshot->origins = [$placement->exact_origin];
            $snapshot->events_enabled = (bool) config('cms.events');
            $snapshot->placement_id = $r->query('placement_id');

            return $this->view($snapshot, $placement->exact_origin);
        }

        return $this->view($snapshot, $frame ? "'self' ".implode(' ', json_decode($b->origins)) : "'none'", ! $frame);
    }

    public function preview($grant)
    {
        $p = DB::table('previews')->whereId($grant)->where('expires', '>', now())->first();
        abort_unless($p, 404);
        Scope::check($p->brand);
        Scope::check($p->brand, 'read', $p->actor);

        $response = $this->view(json_decode($p->snapshot), "'none'");
        if ($p->review && $p->actor === auth()->id() && request()->isMethod('get')) {
            DB::table('previews')->whereId($grant)->update(['opened_at' => now()]);
        }

        return $response;
    }

    private function view($snapshot, $ancestors, bool $publicStandalone = false)
    {
        $requested = request()->query('locale');
        $supported = $snapshot->document->locales ?? $snapshot->settings->locales ?? ['en', 'am'];
        $language = in_array($requested, $supported, true) ? $requested
            : ($snapshot->document->default_locale ?? $snapshot->settings->default_locale ?? 'en');
        $settings = $snapshot->document->settings ?? (object) [];
        // Match the visitor renderer: missing localized fields only fall back
        // to the document's default language when that policy is enabled.
        $fallback = ($settings->locale_fallback->enabled ?? false) === true
            ? ($snapshot->document->default_locale ?? $snapshot->settings->default_locale ?? 'en') : null;
        $localized = static function ($values) use ($language, $fallback): ?string {
            if (! is_object($values)) return null;
            foreach (array_unique([$language, $fallback]) as $locale) {
                $value = $locale === null ? null : ($values->{$locale} ?? null);
                if (is_string($value) && trim($value) !== '') return $value;
            }

            return null;
        };
        $title = $localized($settings->metadata->title ?? null) ?? $localized($settings->title ?? null) ?? 'Kemer';
        $description = $localized($settings->metadata->description ?? null);
        // The caller, rather than snapshot data or query parameters, identifies
        // public standalone delivery. Preview and embed calls retain noindex.
        $robots = $publicStandalone && ($settings->delivery->robots_index ?? false) === true ? 'index, follow' : 'noindex';

        return response()->view('page', compact('snapshot', 'language', 'title', 'description', 'robots'))->withHeaders(['Content-Security-Policy' => "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors $ancestors; base-uri 'none'; object-src 'none'; form-action 'self'", 'Cache-Control' => 'private, no-store', 'Referrer-Policy' => 'no-referrer', 'X-Content-Type-Options' => 'nosniff']);
    }
}
