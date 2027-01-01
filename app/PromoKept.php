<?php

namespace App;

use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Http\Request;

/**
 * What every visitor of a promo code gets is the same. It is worked out once in
 * a few seconds and kept in a file on this server, and public/index.php gives it
 * to everybody else before the application starts. Then a busy website asks for
 * a file, and hardly ever for the application and the database.
 *
 * Nothing about one player is ever kept: `player`, `redeemed` and `count` are
 * not among the pages, and nor is a page that names a test.
 */
final class PromoKept
{
    private const PAGE = '~^/embed/promo/([0-9a-f-]{36})/(state|view|widget|popup|own|notice|notice/[A-Za-z0-9_-]{1,60})(?:\?info=([A-Za-z0-9_,-]{1,400}))?$~D';

    /** How long the last answer may still be given while a new one is made, in milliseconds. */
    private const LATE = 60000;

    private const NOW = '~"now":"([^"]{24})","changes_at":(?:null|"([^"]+)")~';

    /** The new answer is being made by this request. Released when the request ends, however it ends. */
    private static mixed $making = null;

    private static function file(string $uri): ?string
    {
        if (! preg_match(self::PAGE, $uri, $part) || preg_match('~(/|,|^)t-~', $part[2].','.($part[3] ?? ''))
            || isset($part[3]) && ! in_array($part[2], ['popup', 'own', 'notice'], true)) {
            return null;
        }

        return dirname(__DIR__)."/storage/framework/cache/promo/$part[1]/".strtr($part[2], '/', '.').(isset($part[3]) ? '.'.md5($part[3]) : '');
    }

    /**
     * Runs before the application, so it uses nothing of it.
     *
     * @return array{0: list<string>, 1: string}|null the headers and the text
     */
    public static function answer(array $server, ?int $now = null): ?array
    {
        if (($server['REQUEST_METHOD'] ?? '') !== 'GET' || ! ($file = self::file($server['REQUEST_URI'] ?? ''))) {
            return null;
        }
        $kept = is_file($file) ? json_decode((string) @file_get_contents($file), true) : null;
        $now ??= (int) (microtime(true) * 1000);
        if (! $kept || $now >= $kept['until'] + self::LATE) {
            return null;
        }
        if ($now >= $kept['until']) {
            // One visitor waits for the new answer. The others get the last one meanwhile.
            $making = @fopen("$file.new", 'c');
            if ($making && flock($making, LOCK_EX | LOCK_NB)) {
                self::$making = $making;

                return null;
            }
        }
        $headers = $kept['headers'];
        if (in_array($origin = $server['HTTP_ORIGIN'] ?? '', $kept['origins'], true)) {
            $headers[] = "Access-Control-Allow-Origin: $origin";
        }

        return [$headers, substr_replace($kept['text'], gmdate('Y-m-d\TH:i:s', intdiv($now, 1000)).sprintf('.%03dZ', $now % 1000), $kept['clock'], 24)];
    }

    /** As middleware of those pages: keep the answer for the visitors after this one. */
    public function handle(Request $r, Closure $next)
    {
        $response = $next($r);
        $keep = config('cms.promo_keep') * 1000;
        $file = self::file($r->getRequestUri());
        if (! $keep || ! $file || ! $r->isMethod('GET')) {
            return $response;
        }
        $text = (string) $response->getContent();
        if ($response->getStatusCode() === 200 && $r->attributes->get('promo_infos', true) && ! $response->headers->getCookies() && preg_match(self::NOW, $text, $found, PREG_OFFSET_CAPTURE)) {
            $headers = [];
            foreach ($response->headers->allPreserveCaseWithoutCookies() as $name => $values) {
                foreach (in_array(strtolower($name), ['date', 'access-control-allow-origin'], true) ? [] : $values as $value) {
                    $headers[] = "$name: $value";
                }
            }
            // A code starts and ends on time.
            $time = fn (string $value) => (int) CarbonImmutable::parse($value)->getTimestampMs();
            $made = $time($found[1][0]);
            $until = min($made + $keep, isset($found[2]) ? $time($found[2][0]) : PHP_INT_MAX);
            $data = json_encode(['until' => $until, 'headers' => $headers, 'origins' => $r->attributes->get('promo_origins', []), 'clock' => $found[1][1], 'text' => $text]);
            @mkdir(dirname($file), 0700, true);
            // All at once, so that nobody reads half an answer.
            if (@file_put_contents($new = $file.'.'.bin2hex(random_bytes(6)), $data) === strlen($data)) {
                @rename($new, $file);
            }
        } elseif ($response->getStatusCode() < 500) {
            @unlink($file);
        }
        self::$making = null;

        return $response;
    }

    /** After a change in the Studio the next visitor gets a new answer. */
    public static function forget(string $brand): void
    {
        array_map(fn ($file) => @unlink($file), glob(dirname(__DIR__)."/storage/framework/cache/promo/$brand/*[!w]") ?: []);
    }
}
