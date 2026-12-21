<?php

namespace App;

class LocaleReview
{
    // Shared between draft diagnostics and the immutable page or preview snapshot.
    public static function inspect($value, array $locales, ?string $fallback, string $path, array &$issues, array &$warnings, bool $resolve = false)
    {
        if (! is_object($value) && ! is_array($value)) {
            return;
        }
        if (is_object($value) && (property_exists($value, 'en') || property_exists($value, 'am'))) {
            foreach ($locales as $locale) {
                if (property_exists($value, $locale)) {
                    continue;
                }
                if ($fallback && isset($value->$fallback)) {
                    $warnings[] = "$path · $locale uses $fallback";
                    if ($resolve) {
                        $value->$locale = $value->$fallback;
                    }
                } else {
                    $issues[] = "$path · missing $locale";
                }
            }

            return;
        }
        foreach ($value as $key => $child) {
            self::inspect($child, $locales, $fallback, $path === '' ? $key : "$path.$key", $issues, $warnings, $resolve);
        }
    }

    public static function page($snapshot, bool $preview)
    {
        $page = $snapshot->document;
        $fallback = ($page->settings->locale_fallback->enabled ?? false) ? $page->default_locale : null;
        // Never rewrite the source draft, a shared dependency or the retained manifest.
        if ($fallback) {
            foreach (['document', 'footer', 'actions', 'datasets', 'forms'] as $section) {
                $snapshot->$section = json_decode(json_encode($snapshot->$section, JSON_THROW_ON_ERROR));
            }
        }
        $issues = [];
        $warnings = [];
        foreach (['document', 'footer', 'actions', 'datasets', 'forms'] as $section) {
            self::inspect($snapshot->$section, $page->locales, $fallback, $section, $issues, $warnings, true);
        }
        if (! $preview && $issues) {
            abort(422, 'Missing translation. '.$issues[0]);
        }
        if ($warnings) {
            $snapshot->translation_fallbacks = $warnings;
        }

        return $snapshot;
    }
}
