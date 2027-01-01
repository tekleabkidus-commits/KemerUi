<?php

namespace App;

/**
 * A short link is the part of an address after the domain, such as
 * /en/promotions. It opens on the website that the player is on, so a new domain
 * needs no new link. resources/js/site-links.ts opens it.
 */
final class SiteLink
{
    /**
     * One slash, and then only plain characters of an address. Two slashes, a
     * backslash or a control character could lead a browser to another website.
     * The contracts and site-links.ts hold the same pattern.
     */
    public const PATTERN = '^/(?!/)[!#-&(-;=?-\[\]-~]*$';

    public static function short(mixed $url): bool
    {
        return is_string($url) && preg_match('@'.self::PATTERN.'@D', $url) === 1;
    }

    /** An address that a link may have: a short one, or a full one with https and without a password. */
    public static function valid(mixed $url): bool
    {
        return self::short($url) || is_string($url) && filter_var($url, FILTER_VALIDATE_URL)
            && str_starts_with($url, 'https://') && parse_url($url, PHP_URL_USER) === null;
    }

    /** The full address on one website, for places where no browser can fill it in. */
    public static function on(string $url, string $website): string
    {
        return self::short($url) ? $website.$url : $url;
    }

    /**
     * The website for a player whose own one is not known: the first of the
     * allowed websites. Studio, Allowed websites, has a button to choose it.
     *
     * @param  list<string>  $websites
     */
    public static function main(array $websites): ?string
    {
        return $websites[0] ?? null;
    }
}
