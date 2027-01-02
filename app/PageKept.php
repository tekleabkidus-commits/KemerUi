<?php

namespace App;

use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * A published page is the same for every visitor, and so are its pictures. This
 * server keeps them in files, and public/index.php gives them before the
 * application starts, like the answers of the promo codes (PromoKept). One
 * visitor in a few seconds asks the application whether all is still as it was.
 *
 * Only what Delivery and Media mark as public is kept. Previews, drafts, pages
 * of one placement and pictures that are not published never get that mark.
 * Without a kept file, or with a broken one, the application answers as before.
 */
final class PageKept
{
    private const PAGE = '~^/(embed/pages|embed/modules|p|public/v1/status)/([0-9a-f-]{36})(?:\?.*)?$~D';

    private const PICTURE = '~^/media/([0-9a-f-]{36})/([0-9]{1,5})$~D';

    /** How long the last page may still be given while one visitor gets the new one, in milliseconds. */
    private const LATE = 3000;

    /** A picture never changes. Whether it is still public is asked again after so many milliseconds. */
    private const PICTURES = 10000;

    /** How long a visitor waits for the one who is getting the first copy, in milliseconds. */
    private const WAIT = 2000;

    /** The largest picture that is kept, and all of them together, in bytes. */
    public const LARGEST = 2097152;

    public static int $room = 209715200;

    /** The most addresses of pages that are kept. */
    public static int $pages = 500;

    /** What this request gets ready for the others. Released when the request ends, however it ends. */
    private static ?array $making = null;

    private static function folder(string $name): string
    {
        return dirname(__DIR__)."/storage/framework/cache/kept/$name";
    }

    /** The file for what is asked here. Null: this is never kept. */
    private static function file(array $server, array $query): ?string
    {
        $uri = $server['REQUEST_URI'] ?? '';
        if (($server['REQUEST_METHOD'] ?? '') !== 'GET') {
            return null;
        }
        if (preg_match(self::PICTURE, $uri, $part)) {
            return self::folder("pictures/$part[1].$part[2]");
        }
        if (! preg_match(self::PAGE, $uri, $part) || array_key_exists('placement_id', $query)) {
            return null;
        }
        // A page names the address that it was asked at, and that can be any domain of this server.
        $asked = array_map(fn ($name) => (string) ($server[$name] ?? ''), ['HTTP_HOST', 'HTTP_X_FORWARDED_HOST', 'HTTP_X_FORWARDED_PROTO', 'HTTP_X_FORWARDED_PORT', 'HTTP_X_FORWARDED_PREFIX', 'HTTPS', 'SERVER_PORT']);

        return self::folder('pages/'.md5(serialize([$part[1], $part[2], $asked])));
    }

    /**
     * Runs before the application, so it uses nothing of it.
     *
     * @return array{0: list<string>, 1: string}|null the headers and the text
     */
    public static function answer(array $server, array $query = [], ?int $now = null): ?array
    {
        self::$making = null;
        if (! $file = self::file($server, $query)) {
            return null;
        }
        $clock = fn () => $now ?? (int) (microtime(true) * 1000);
        $end = hrtime(true) + self::WAIT * 1000000;
        while (true) {
            $kept = self::read($file, $clock());
            if ($kept && $clock() < $kept['until']) {
                break;
            }
            if (! $kept && self::refused($file, $clock())) {
                return null;
            }
            $making = self::claim($file);
            if ($making === false) {
                return null;
            }
            if ($making) {
                // Another visitor may have finished in this moment.
                $kept = self::read($file, $clock());
                if (! $kept || $clock() >= $kept['until']) {
                    self::$making = $making;

                    return null;
                }
                break;
            }
            // One visitor asks the application. The others get the last copy meanwhile, or wait a moment for the first.
            if ($kept) {
                break;
            }
            if (hrtime(true) >= $end) {
                // The ones after this visitor don't wait as well.
                self::refuse($file, $clock());

                return null;
            }
            usleep(20000);
        }
        $headers = $kept['headers'];
        if (isset($kept['brand']) && str_starts_with($server['REQUEST_URI'], '/embed/')
            && ($site = self::around($server, $query)) !== null && PromoKept::stranger($kept['brand'], $site, $server, $kept['websites'], $clock())) {
            return null;
        }
        if (str_starts_with($server['REQUEST_URI'], '/public/')) {
            // As ApiHeaders does.
            $id = bin2hex(random_bytes(16));
            array_push($headers, 'Cache-Control: no-store, private', 'X-Request-ID: '.preg_replace('~^(.{8})(.{4}).(.{3}).(.{3})(.{12})$~', '$1-$2-4$3-a$4-$5', $id));
        }

        return [$headers, $kept['text']];
    }

    /** The same as Websites::around. */
    private static function around(array $server, array $query): ?string
    {
        if (($server['HTTP_SEC_FETCH_DEST'] ?? '') !== 'iframe') {
            return null;
        }
        $parent = $query['parent'] ?? null;

        return is_string($parent) ? $parent : (preg_match('~^https?://[^/?#]+~', $server['HTTP_REFERER'] ?? '', $found) ? $found[0] : null);
    }

    /** What is in the file. Null when it is missing, broken or too old to be given. */
    private static function read(string $file, int $now): ?array
    {
        clearstatcache(true, $file);
        $data = is_file($file) ? (string) @file_get_contents($file) : '';
        $kept = json_decode((string) strstr($data, "\n", true), true);
        $text = substr((string) strstr($data, "\n"), 1);
        if (! is_array($kept) || strlen($text) !== ($kept['size'] ?? null)) {
            return null;
        }
        if (! isset($kept['until'])) {
            // The time of the file says when a picture was last seen to be public.
            $kept['until'] = (int) @filemtime($file) * 1000 + self::PICTURES;
            $kept['last'] = $kept['until'] + self::PICTURES;
        }

        return $now < $kept['last'] ? $kept + ['text' => $text] : null;
    }

    /** One of 256 small files, which are never removed, so a flood of addresses leaves nothing behind. */
    private static function turn(string $file): string
    {
        return self::folder('turns/'.substr(md5($file), 0, 2));
    }

    /** Only one visitor at a time gets a thing ready. Null: somebody else does. False: nothing can be kept here. */
    private static function claim(string $file): array|false|null
    {
        $turn = @fopen($path = self::turn($file), 'c+');
        if (! $turn) {
            @mkdir(dirname($path), 0700, true);
            $turn = @fopen($path, 'c+');
        }

        return ! $turn ? false : (flock($turn, LOCK_EX | LOCK_NB) ? ['file' => $file, 'turn' => $turn, 'mark' => self::mark()] : null);
    }

    private static function refuse(string $file, int $now): void
    {
        @file_put_contents(self::turn($file), md5($file).' '.($now + self::LATE));
    }

    /** Was this address not for everybody a moment ago? Then nobody waits for a copy that will not come. */
    private static function refused(string $file, int $now): bool
    {
        $last = explode(' ', (string) @file_get_contents(self::turn($file)));

        return $last[0] === md5($file) && $now < (int) ($last[1] ?? 0);
    }

    /** Another one after each change in the Studio. */
    private static function mark(): string
    {
        return (string) @file_get_contents(self::folder('mark'));
    }

    private static function write(string $file, string $data): bool
    {
        @mkdir(dirname($file), 0700, true);
        // All at once, so that nobody reads half a page. A full disk leaves nothing behind.
        $new = $file.'.'.bin2hex(random_bytes(6)).'~';
        if (@file_put_contents($new, $data) === strlen($data) && @rename($new, $file)) {
            return true;
        }
        @unlink($new);

        return false;
    }

    /** Delivery: this page is for everybody who asks at this address. */
    public static function page(Request $r, string $brand, array $websites, ?string $ends = null): void
    {
        $r->attributes->set('kept', ['brand' => $brand, 'websites' => $websites] + ($ends ? ['ends' => CarbonImmutable::parse($ends)->getTimestampMs()] : []));
    }

    /** Media: this picture is public. Its bytes, from this server when it has them. Null: too large to keep, or not there. */
    public static function picture(Request $r, string $id, string $name, object $variant): ?string
    {
        $path = "variants/$id/$name";
        if (! config('cms.page_keep') || ! str_starts_with($variant->type, 'image/') || ($size = $variant->size_bytes ?? Storage::size($path)) > self::LARGEST) {
            return null;
        }
        $file = self::folder("pictures/$id.$name");
        $data = is_file($file) ? (string) @file_get_contents($file) : '';
        $bytes = substr((string) strstr($data, "\n"), 1);
        if (strlen($bytes) !== $size) {
            $bytes = Storage::get($path);
            if (! is_string($bytes) || strlen($bytes) !== $size) {
                return null;
            }
        }
        $r->attributes->set('kept', []);

        return $bytes;
    }

    /** As middleware of pages and pictures: keep the answer for the visitors after this one. */
    public function handle(Request $r, Closure $next)
    {
        $file = config('cms.page_keep') ? self::file($r->server->all(), $r->query->all()) : null;
        $making = $file && (self::$making['file'] ?? null) === $file ? self::$making : ($file ? self::claim($file) : null);
        self::$making = null;
        $now = (int) CarbonImmutable::now()->getTimestampMs();
        $response = $next($r);
        if (! $making) {
            return $response;
        }
        $kept = $r->attributes->get('kept');
        if ($response->getStatusCode() !== 200 || $response->headers->getCookies() || ! is_array($kept) || ! self::known($r, $kept)) {
            if ($response->getStatusCode() < 500) {
                @unlink($file);
            }
            $done = false;
        } elseif (isset($kept['brand'])) {
            $until = $now + config('cms.page_keep') * 1000;
            $ends = $kept['ends'] ?? PHP_INT_MAX;
            $done = self::keep($making, $response, ['until' => min($until, $ends), 'last' => min($until + self::LATE, $ends)] + array_intersect_key($kept, ['brand' => 1, 'websites' => 1]));
        } else {
            $done = self::keep($making, $response, [], intdiv($now, 1000));
        }
        if (! $done) {
            self::refuse($file, $now);
        }
        fclose($making['turn']);

        return $response;
    }

    /** A page names the address that the proxy says. Somebody who comes around the proxy can't say it for others. */
    private static function known(Request $r, array $kept): bool
    {
        return ! isset($kept['brand']) || $r->isFromTrustedProxy()
            || ! array_filter(array_keys($r->headers->all()), fn ($name) => str_starts_with($name, 'x-forwarded-'));
    }

    private static function keep(array $making, mixed $response, array $more, ?int $seen = null): bool
    {
        [$file, $text, $headers] = [$making['file'], (string) $response->getContent(), []];
        if (strlen($text) > self::LARGEST) {
            return false;
        }
        foreach ($response->headers->allPreserveCaseWithoutCookies() as $name => $values) {
            foreach (strtolower($name) === 'date' ? [] : $values as $value) {
                $headers[] = "$name: $value";
            }
        }
        $line = json_encode(['headers' => $headers, 'size' => strlen($text)] + $more)."\n";
        clearstatcache(true, $file);
        $same = $seen !== null && is_file($file) && filesize($file) === strlen($line.$text) && file_get_contents($file, false, null, 0, strlen($line)) === $line;
        if (! $same && ! ((is_file($file) || self::place(dirname($file), strlen($line.$text))) && self::write($file, $line.$text))) {
            return false;
        }
        if ($seen !== null) {
            @touch($file, $seen);
        }
        // Somebody changed something meanwhile, so this may be the old one.
        if (self::mark() !== $making['mark']) {
            $seen === null ? @unlink($file) : @touch($file, 0);
        }

        return true;
    }

    /** Is there room for one more? What was not asked for the longest goes first. */
    private static function place(string $folder, int $size): bool
    {
        $pictures = basename($folder) === 'pictures';
        [$all, $sum] = [[], $size];
        foreach (glob("$folder/*") ?: [] as $file) {
            $time = (int) @filemtime($file);
            if (str_ends_with($file, '~') ? $time < time() - 60 : ! $pictures && $time < time() - 60) {
                @unlink($file);

                continue;
            }
            $all[$file] = [$time, $bytes = (int) @filesize($file)];
            $sum += $bytes;
        }
        if (! $pictures) {
            return count($all) < self::$pages && $sum <= self::$room / 4;
        }
        if ($sum > self::$room) {
            asort($all);
            foreach ($all as $file => [, $bytes]) {
                if ($sum <= self::$room * 3 / 4) {
                    break;
                }
                @unlink($file);
                $sum -= $bytes;
            }
        }

        return $sum <= self::$room;
    }

    /** After a change in the Studio the next visitor asks the application. */
    public static function forget(): void
    {
        DB::afterCommit(function () {
            self::write(self::folder('mark'), bin2hex(random_bytes(8)));
            array_map(fn ($file) => @unlink($file), glob(self::folder('pages/*')) ?: []);
            array_map(fn ($file) => @touch($file, 0), glob(self::folder('pictures/*')) ?: []);
        });
    }
}
