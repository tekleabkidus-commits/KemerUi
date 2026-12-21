<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

class BrandSetup
{
    public function overview(Request $request, $brand)
    {
        $b = Scope::check($brand);
        $request->validate(['after' => 'nullable|uuid', 'limit' => 'sometimes|integer|min:1|max:30']);
        $size = $request->integer('limit', 12);
        $manifest = Resolver::manifest($brand, $b->live);
        $settings = Documents::find($brand, 'settings');
        $destinations = Documents::find($brand, 'destinations');
        $standard = $settings->document->default_footer_id;
        $footer = $manifest[$standard] ?? null;
        $hosts = json_decode($b->origins);
        $docs = DB::table('documents')->whereBrand($brand)->whereArchived(false)->whereIn('kind', ['pages', 'modules', 'footers', 'templates']);
        $pages = (clone $docs)->whereKind('pages')->count();
        $drafts = $docs->when($request->after, fn ($q, $cursor) => $q->where('id', '>', $cursor))->orderBy('id')->limit($size + 1)->get();
        $items = [];
        foreach ($drafts->take($size) as $draft) {
            $entry = Resolver::entry(Documents::decode($draft));
            $issues = [];
            $warnings = [];
            try {
                // Evaluate the requested draft against immutable live dependencies.
                // No operations are created and nothing is written to the object store.
                (new Resolver($brand, $manifest))->build($entry);
            } catch (HttpException $e) {
                if (! in_array($e->getStatusCode(), [409, 422])) {
                    throw $e;
                }
                $issues[] = $e->getMessage();
            }
            $doc = $entry->document;
            $locales = $doc->locales ?? $settings->document->locales;
            $fallback = ($doc->settings->locale_fallback->enabled ?? false) ? $doc->default_locale : null;
            $missing = array_diff($locales, $settings->document->locales);
            if ($missing) {
                $issues[] = 'Enable '.implode(', ', $missing).' on the brand or remove it from the draft.';
            }
            $this->inspect($doc, $locales, $fallback, '', $issues, $warnings);
            $live = $manifest[$draft->id] ?? null;
            $items[] = ['id' => $draft->id, 'name' => $draft->name, 'kind' => $draft->kind, 'version' => $draft->version, 'live_version' => $live->version ?? null, 'pinned' => $live->pinned ?? false, 'issues' => array_values(array_unique($issues)), 'warnings' => array_values(array_unique($warnings))];
        }

        return [
            'brand' => $brand, 'release' => $b->live, 'locales' => $settings->document->locales,
            'default_locale' => $settings->document->default_locale,
            'settings_current' => ($manifest[$settings->id]->version ?? null) === $settings->version,
            'hosts' => $hosts, 'pages' => $pages,
            'default_footer' => $standard ? ['id' => $standard, 'published' => isset($footer), 'name' => $footer->name ?? null] : null,
            'destinations' => count($destinations->document->actions),
            'destinations_current' => ($manifest[$destinations->id]->version ?? null) === $destinations->version,
            'items' => $items, 'next' => $drafts->count() > $size ? $items[$size - 1]['id'] : null,
        ];
    }

    private function inspect($value, $locales, $fallback, $path, &$issues, &$warnings)
    {
        if (! is_object($value) && ! is_array($value)) {
            return;
        }
        if (is_object($value)) {
            if (isset($value->en) || isset($value->am)) {
                foreach ($locales as $locale) {
                    if (isset($value->$locale)) {
                        continue;
                    }
                    if ($fallback && isset($value->$fallback)) {
                        $warnings[] = "$path · $locale uses $fallback";
                    } else {
                        $issues[] = "$path · missing $locale";
                    }
                }

                return;
            }
            if (($value->data_source->mode ?? '') === 'connector' || ($value->scope ?? '') === 'host' || ($value->source_kind ?? '') === 'provider' || isset($value->map_provider_id) || ($value->type ?? '') === 'host_action') {
                $issues[] = 'External integration is not configured.';
            }
        }
        foreach ($value as $key => $child) {
            $this->inspect($child, $locales, $fallback, $path === '' ? $key : "$path.$key", $issues, $warnings);
        }
    }
}
