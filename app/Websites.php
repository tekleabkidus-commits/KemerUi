<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * The websites of a brand, and what has to be right when its domain changes.
 * Nothing shows on a website that is not in the list. So a new domain that was
 * forgotten there is noted, and full links that hold an old one can be made
 * short in one go.
 */
final class Websites
{
    public const ORIGIN = '~^(https://[a-z0-9-]+(\.[a-z0-9-]+)+|http://(localhost|127\.0\.0\.1))(:[0-9]{1,5})?$~D';

    /** Websites outside the list that are remembered, and for how many days. */
    private const MOST = 10;

    private const DAYS = 7;

    /** A website is noted once in this many seconds. */
    private const AGAIN = 600;

    /** In this order, so that a page is published with the parts it uses. */
    private const KINDS = ['destinations', 'modules', 'footers', 'templates', 'pages'];

    /** The website around a frame: the loader names it, or the browser does. */
    public static function around(Request $r): ?string
    {
        if ($r->header('Sec-Fetch-Dest') !== 'iframe') {
            return null;
        }
        $parent = $r->query('parent');

        return is_string($parent) ? $parent : (preg_match('~^https?://[^/?#]+~', (string) $r->header('Referer'), $found) ? $found[0] : null);
    }

    /** A website asked for something of this brand. When it is not in the list, the Studio says so. */
    public static function met(Request $r, string $brand, array $allowed, ?string $site): void
    {
        $ours = [$r->getHttpHost(), preg_replace('~^https?://~', '', rtrim(config('app.url'), '/'))];
        if ($site === null || in_array($site, $allowed, true) || in_array(preg_replace('~^https?://~', '', $site), $ours, true) || strlen($site) > 200
            // A page that somebody reads through Google Translate.
            || str_ends_with($site, '.translate.goog')
            || ! preg_match(self::ORIGIN, $site) || ! Cache::add("unlisted:$brand:".md5($site), 1, self::AGAIN)) {
            return;
        }
        $list = Cache::get("unlisted:$brand", []);
        $mine = [$site => ['last' => now()->toIso8601ZuluString(), 'times' => ($list[$site]['times'] ?? 0) + 1]];
        unset($list[$site]);
        // Anybody can claim to be a website. The ones that come back stay longest.
        uasort($list, fn ($a, $b) => $b['times'] <=> $a['times']);
        Cache::put("unlisted:$brand", $mine + array_slice($list, 0, self::MOST - 1), now()->addDays(self::DAYS));
    }

    /** @return list<array{origin: string, last: string}> */
    public static function unlisted(string $brand, array $allowed): array
    {
        $list = array_diff_key(Cache::get("unlisted:$brand", []), array_flip($allowed), Cache::get("unlisted-ignored:$brand", []));
        uasort($list, fn ($a, $b) => $b['last'] <=> $a['last']);

        return array_map(fn ($site, $one) => ['origin' => $site, 'last' => $one['last']], array_keys($list), $list);
    }

    /** Not a website of this brand: no more warnings about it. */
    public function ignore(Request $r, string $brand)
    {
        Scope::check($brand, 'integration');
        $site = $r->validate(['origin' => ['required', 'string', 'max:200', 'regex:'.self::ORIGIN]])['origin'];
        $ignored = array_slice(Cache::get("unlisted-ignored:$brand", []) + [$site => 1], -100, null, true);
        Cache::put("unlisted-ignored:$brand", $ignored, now()->addDays(365));

        return response()->noContent();
    }

    /** The short form of a full link to one of these websites. */
    public static function shorter(string $url, array $websites): ?string
    {
        foreach ($websites as $website) {
            $rest = str_starts_with($url, $website) ? substr($url, strlen($website)) : 'x';
            $rest = $rest === '' || in_array($rest[0], ['?', '#'], true) ? "/$rest" : $rest;
            if (SiteLink::short($rest)) {
                return $rest;
            }
        }

        return null;
    }

    /** Hand every place for a link in a page, section, footer, template or list of links to this. */
    private static function links(object $doc, callable $each): void
    {
        Contract::visit($doc, function ($o) use ($each) {
            if (($o->type ?? null) === 'open_url' && is_string($o->payload->url ?? null)) {
                $each($o->payload->url, $o->label->en ?? $o->id, fn ($url) => $o->payload->url = $url);
            }
        });
    }

    private static function promoLinks(object $doc, callable $each): void
    {
        $each($doc->redeem->url, 'Redemption page', fn ($url) => $doc->redeem->url = $url);
        foreach ($doc->features->list as $feature) {
            $each($feature->url, "$feature->title, button", fn ($url) => $feature->url = $url);
        }
        foreach ($doc->notices as $notice) {
            $each($notice->url, "$notice->name, button", fn ($url) => $notice->url = $url);
            foreach ($notice->note as $line) {
                foreach ($line->runs as $run) {
                    if (isset($run->a)) {
                        $each($run->a, "$notice->name, note", fn ($url) => $run->a = $url);
                    }
                }
            }
        }
    }

    /** What holds full links to the websites of this brand. With `$change` they become short in the document at hand. */
    private static function found(object $doc, array $websites, bool $promo = false, bool $change = false): array
    {
        $found = [];
        self::{$promo ? 'promoLinks' : 'links'}($doc, function ($url, $label, $set) use (&$found, $websites, $change) {
            $short = self::shorter($url, $websites);
            if ($short !== null) {
                $found[] = ['label' => $label, 'url' => $url, 'short' => $short];
                if ($change) {
                    $set($short);
                }
            }
        });

        return $found;
    }

    private static function drafts(string $brand)
    {
        $order = array_flip(self::KINDS);

        return DB::table('documents')->whereBrand($brand)->whereIn('kind', self::KINDS)->whereArchived(false)->orderBy('name')->orderBy('id')
            ->get()->sortBy(fn ($row) => $order[$row->kind])->map(Documents::decode(...));
    }

    /** Full links to the brand's own websites. They keep opening that domain after a move. */
    public function full(string $brand)
    {
        $scope = Scope::check($brand, 'admin');
        $websites = json_decode($scope->origins);
        $live = Resolver::manifest($brand, $scope->live);
        $items = [];
        foreach (self::drafts($brand) as $row) {
            if ($links = self::found($row->document, $websites)) {
                $items[] = ['id' => $row->id, 'kind' => $row->kind, 'name' => $row->kind === 'destinations' ? 'Shared links' : $row->name, 'links' => $links,
                    // Live, and nothing else in its draft waits to be published.
                    'live' => isset($live[$row->id]), 'clean' => ($live[$row->id]->version ?? null) === $row->version && ! $row->disabled];
            }
        }
        if ($links = self::found(Promo::of($brand)->document, $websites, true)) {
            $items[] = ['id' => 'promo', 'kind' => 'promo', 'name' => 'Promo codes', 'links' => $links, 'live' => true, 'clean' => true];
        }

        return ['items' => $items];
    }

    /** Make the full links in these items short. Pages and sections change in their draft, and promo codes at once. */
    public function shorten(Request $r, string $brand)
    {
        $wanted = $r->validate(['items' => 'required|array|max:1000', 'items.*' => 'string|max:40'])['items'];
        $changed = [];
        $scope = Scope::check($brand, 'admin');
        DB::transaction(function () use ($brand, $scope, $wanted, &$changed) {
            DB::table('workspaces')->whereId($scope->workspace)->sharedLock()->firstOrFail();
            $websites = json_decode(DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail()->origins);
            $live = Resolver::manifest($brand, Scope::check($brand, 'admin')->live);
            foreach (self::drafts($brand) as $row) {
                if (! in_array($row->id, $wanted, true) || ! self::found($row->document, $websites, false, true)) {
                    continue;
                }
                Contract::check($row->kind, $row->document, $brand);
                $done = DB::table('documents')->whereId($row->id)->whereVersion($row->version)
                    ->update(['document' => json_encode($row->document, JSON_THROW_ON_ERROR), 'version' => $row->version + 1, 'updated_at' => now()]);
                abort_unless($done, 409, $row->name.' has just been changed by somebody else. Try again.');
                Scope::audit($brand, 'save '.$row->kind, $row->id, $row->version + 1);
                $changed[] = ['id' => $row->id, 'kind' => $row->kind, 'name' => $row->kind === 'destinations' ? 'Shared links' : $row->name, 'version' => $row->version + 1,
                    'live' => isset($live[$row->id]), 'clean' => ($live[$row->id]->version ?? null) === $row->version && ! $row->disabled];
            }
        });
        if (in_array('promo', $wanted, true)) {
            $websites = json_decode($scope->origins);
            Promo::revise($brand, fn ($doc) => (bool) self::found($doc, $websites, true, true));
        }

        return ['changed' => $changed];
    }
}
