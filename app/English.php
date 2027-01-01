<?php

namespace App;

/**
 * The Studio publishes English only. Drafts and immutable releases saved while
 * Amharic was offered still hold both languages, so their content is reduced
 * to English as it is read. Stored rows and release files are never rewritten.
 */
final class English
{
    public static function only(mixed $value): mixed
    {
        if (is_array($value)) {
            return array_map(self::only(...), $value);
        }
        if (! is_object($value)) {
            return $value;
        }
        if (property_exists($value, 'am') && ! array_diff(array_keys(get_object_vars($value)), ['en', 'am'])) {
            // Text that was only written in Amharic stays visible until someone replaces it.
            $text = $value->en ?? null;

            return (object) ['en' => self::only($text === null || $text === '' ? $value->am : $text)];
        }
        $result = clone $value;
        foreach (get_object_vars($value) as $key => $child) {
            $result->$key = match (true) {
                $key === 'locales' && is_array($child) => ['en'],
                in_array($key, ['default_locale', 'fallback_locale', 'locale'], true) && $child === 'am' => 'en',
                $key === 'font_family' && $child === 'ethiopic' => 'system-ui',
                default => self::only($child),
            };
        }

        return $result;
    }
}
