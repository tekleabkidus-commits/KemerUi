<?php

namespace App;

use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Http\Request;
use Throwable;

/**
 * What every visitor of a promo code gets is the same. It is worked out once in
 * a few seconds and kept in a file on this server, and public/index.php gives it
 * to everybody else before the application starts. Then a busy website asks for
 * a file, and hardly ever for the application and the database.
 *
 * A player with no personal code and no redeemed code gets the same as every
 * other one, so that answer is kept as well. Beside it stands a list of marks, by
 * which the server knows for whom it has to ask the database: no player ID, no
 * personal code and no page that names a test is ever kept.
 *
 * "One more has seen a code" is a line in a file, and the numbers go to the
 * database together, a few seconds later.
 */
final class PromoKept
{
    private const PAGE = '~^/embed/promo/([0-9a-f-]{36})/(state|view|widget|feature|winners|popup|own|notice|notice/[A-Za-z0-9_-]{1,60})(?:\?info=([A-Za-z0-9_,-]{1,400}))?$~D';

    /** How long the last answer may still be given while a new one is made, in milliseconds. */
    private const LATE = 60000;

    private const POST = '~^/embed/promo/([0-9a-f-]{36})/(player|count)$~D';

    /**
     * Different player IDs in an hour from one kind of browser at one network
     * address, and from that address. Most phones name their browser in the same
     * way, and very many players of a mobile network share an address, so the
     * first is no smaller than the second. No number here can be over 65535.
     */
    public static int $phone = 10000;

    public static int $address = 10000;

    /** Counts from one network address in an hour. */
    public const COUNTS = 60000;

    /** How long the list of marks is used, in seconds. What happens on this server changes it at once. */
    private const MARKS = 20;

    /** How often the numbers go to the database, in seconds. */
    private const FLUSH = 10;

    private const NOW = '~"now":"([^"]{24})","changes_at":(?:null|"([^"]+)")~';

    /** The new answer is being made by this request. Released when the request ends, however it ends. */
    private static mixed $making = null;

    /** This request names too many players, as counted before the application started. */
    public static bool $over = false;

    private static function folder(string $name): string
    {
        return dirname(__DIR__)."/storage/framework/cache/$name";
    }

    private static function file(string $uri): ?string
    {
        if (! preg_match(self::PAGE, $uri, $part) || preg_match('~(/|,|^)t-~', $part[2].','.($part[3] ?? ''))
            || isset($part[3]) && ! in_array($part[2], ['popup', 'own', 'notice'], true)) {
            return null;
        }

        return self::folder("promo/$part[1]/").strtr($part[2], '/', '.').(isset($part[3]) ? '.'.md5($part[3]) : '');
    }

    /**
     * Runs before the application, so it uses nothing of it.
     *
     * @return array{0: list<string>, 1: string, 2?: int}|null the headers, the text and the status
     */
    public static function answer(array $server, ?int $now = null, array $post = []): ?array
    {
        $now ??= (int) (microtime(true) * 1000);
        self::$over = false;
        if (($server['REQUEST_METHOD'] ?? '') === 'POST') {
            return preg_match(self::POST, $server['REQUEST_URI'] ?? '', $part) ? self::{$part[2]}($part[1], $server, $post, $now) : null;
        }
        if (($server['REQUEST_METHOD'] ?? '') !== 'GET' || ! ($file = self::file($server['REQUEST_URI'] ?? ''))) {
            return null;
        }

        return self::give($file, $server, $now);
    }

    private static function give(string $file, array $server, int $now): ?array
    {
        $kept = is_file($file) ? json_decode((string) @file_get_contents($file), true) : null;
        if (! $kept || $now >= $kept['until'] + self::LATE) {
            return null;
        }
        if ($now >= $kept['until']) {
            if (self::makes($file)) {
                return null;
            }
        }
        $site = $server['HTTP_ORIGIN'] ?? (($server['HTTP_SEC_FETCH_DEST'] ?? '') === 'iframe' && preg_match('~^https?://[^/?#]+~', $server['HTTP_REFERER'] ?? '', $found) ? $found[0] : '');
        if (self::stranger(basename(dirname($file)), $site, $server, $kept['origins'], $now)) {
            return null;
        }
        $headers = $kept['headers'];
        if (in_array($origin = $server['HTTP_ORIGIN'] ?? '', $kept['origins'], true)) {
            $headers[] = "Access-Control-Allow-Origin: $origin";
        }

        return [$headers, substr_replace($kept['text'], gmdate('Y-m-d\TH:i:s', intdiv($now, 1000)).sprintf('.%03dZ', $now % 1000), $kept['clock'], 24)];
    }

    /**
     * A website that is not in the list of the brand, such as a new domain that
     * somebody forgot to add. The application notes it, so it gets one of these
     * requests in ten minutes. A file without anything in it says when that was.
     */
    public static function stranger(string $brand, string $site, array $server, array $websites, int $now): bool
    {
        if (! str_starts_with($site, 'http') || in_array($site, $websites, true) || self::ours(['HTTP_ORIGIN' => $site] + $server)) {
            return false;
        }
        $mark = self::folder("promo-asks/$brand.sites/").md5($site);
        if ((int) @filemtime($mark) > intdiv($now, 1000) - 600) {
            return false;
        }
        @mkdir(dirname($mark), 0700, true);
        // Anybody can claim to be a website. More than these in a day are not looked at.
        $marks = glob(dirname($mark).'/*') ?: [];
        foreach (count($marks) < 50 ? [] : $marks as $i => $old) {
            if ((int) @filemtime($old) < intdiv($now, 1000) - 86400) {
                @unlink($old);
                unset($marks[$i]);
            }
        }

        return count($marks) < 50 && @touch($mark, intdiv($now, 1000));
    }

    /** One visitor waits for the new answer. The others get the last one meanwhile. */
    private static function makes(string $file): bool
    {
        $making = @fopen("$file.new", 'c');
        if (! $making || ! flock($making, LOCK_EX | LOCK_NB)) {
            return false;
        }
        self::$making = $making;

        return true;
    }

    /** The first line of the list of marks. */
    private static function line(string $file): ?array
    {
        $text = is_file($file) ? @file_get_contents($file, false, null, 0, 8192) : '';

        return json_decode((string) strstr((string) $text, "\n", true), true);
    }

    /** The frames of Kemer UI itself. */
    private static function ours(array $server): bool
    {
        $origin = $server['HTTP_ORIGIN'] ?? null;

        return $origin === null || preg_replace('~^https?://~', '', $origin) === ($server['HTTP_HOST'] ?? '');
    }

    /** @return array{0: string, 1: string}|null the same as `phone` of the application. Null: it has to say first how this server learns an address. */
    private static function asker(string $brand, array $server): ?array
    {
        $way = @file_get_contents(self::folder("promo-asks/$brand.way"));
        if ($way === false || $way === '') {
            return null;
        }
        $list = explode(',', $server['HTTP_X_FORWARDED_FOR'] ?? '');

        return self::phone($way === 'proxy' && trim(end($list)) !== '' ? trim(end($list)) : $server['REMOTE_ADDR'] ?? '', $server['HTTP_USER_AGENT'] ?? '');
    }

    /** The answer for a player about whom there is nothing to say. Null: the application looks the player up. */
    private static function player(string $brand, array $server, array $post, int $now): ?array
    {
        $who = $post['player'] ?? null;
        $file = self::folder("promo/$brand/players");
        $list = self::line($file);
        if (! is_string($who) || ! preg_match('/^[A-Za-z0-9_-]{3,32}$/D', $who) || ! $list || $now >= $list['until'] + self::LATE
            || ! self::ours($server) && ! in_array($server['HTTP_ORIGIN'], $list['origins'], true) || ! $asker = self::asker($brand, $server)) {
            return null;
        }
        $free = self::once($brand, [[0, $asker[0], self::$phone], [1, $asker[1], self::$address]], $who, $now);
        self::$over = $free === false;
        if (! $free || $now >= $list['until'] && self::makes($file) || self::marked($brand, $who)) {
            return null;
        }

        return self::give(self::folder("promo/$brand/player"), $server, $now);
    }

    /** One line in a file, for a frame that says "seen" or "pressed". */
    private static function count(string $brand, array $server, array $post, int $now): ?array
    {
        [$code, $step] = [$post['code'] ?? null, $post['step'] ?? null];
        if (! self::ours($server) || ! is_string($code) || ! preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/D', $code) || ! in_array($step, ['seen', 'pressed'], true)
            || ! ($asker = self::asker($brand, $server)) || ! self::once($brand, [[2, $asker[1], self::COUNTS]], null, $now)
            || ! @file_put_contents(self::folder("promo-asks/$brand.counts"), "$code $step\n", FILE_APPEND | LOCK_EX)) {
            return null;
        }

        return [['Cache-Control: no-store'], '', 204];
    }

    /** Who asks: a kind of browser at a network address, and that address. */
    public static function phone(string $ip, string $browser): array
    {
        // One home or phone has a whole range of the longer addresses.
        $net = str_contains($ip, ':') ? bin2hex(substr((string) @inet_pton($ip), 0, 8)) : $ip;

        return [$net.' '.substr(hash('sha256', $browser), 0, 16), $net];
    }

    /**
     * Counts in one file for each hour, without the cache server. Three tables of
     * a million small numbers: phones, addresses, and addresses that say "seen".
     * After them 32 million single bits remember who has asked about whom. No
     * address and no ID is in the file. Two that share a number are stopped a
     * little sooner. Null: this server can't count, so the application does.
     *
     * @param  list<array{0: int, 1: string, 2: int}>  $limits  the table, who, and how many
     */
    private static function once(string $brand, array $limits, ?string $what, int $now): ?bool
    {
        $name = self::folder("promo-asks/$brand.".intdiv($now, 3600000));
        $file = @fopen($name, 'r+');
        if (! $file) {
            @mkdir(dirname($name), 0700, true);
            foreach (glob(self::folder("promo-asks/$brand.[0-9]*")) ?: [] as $old) {
                @unlink($old);
            }
            $file = @fopen($name, 'c+');
        }
        if (! $file || ! flock($file, LOCK_EX)) {
            return null;
        }
        stream_set_read_buffer($file, 0);
        $read = function (int $at, int $size) use ($file) {
            fseek($file, $at);

            return str_pad((string) fread($file, $size), $size, "\0");
        };
        $write = function (int $at, string $value) use ($file) {
            fseek($file, $at);
            fwrite($file, $value);
        };
        $free = true;
        foreach ($limits as [$table, $who, $most]) {
            if ($what !== null) {
                $bit = unpack('N', hash('xxh3', "$who $what", true))[1] & 0x1FFFFFF;
                $byte = ord($read($at = 6291456 + ($bit >> 3), 1));
                // Asking again for the same player costs nothing.
                if ($byte >> ($bit & 7) & 1) {
                    continue;
                }
            }
            $slot = 2097152 * $table + 2 * (unpack('N', hash('xxh3', $who, true))[1] & 0xFFFFF);
            $count = unpack('n', $read($slot, 2))[1];
            if ($count >= $most) {
                $free = false;
                break;
            }
            $write($slot, pack('n', $count + 1));
            if ($what !== null) {
                $write($at, chr($byte | 1 << ($bit & 7)));
            }
        }
        fclose($file);

        return $free;
    }

    private static function mark(string $player): string
    {
        return hash('xxh3', $player, true);
    }

    /** Is there something to say about this player? A mark can also say yes for somebody else: then the application looks. */
    private static function marked(string $brand, string $player): bool
    {
        $mark = self::mark($player);
        if (is_file(self::folder("promo-asks/$brand.p/").bin2hex($mark))) {
            return true;
        }
        if (! $file = @fopen(self::folder("promo/$brand/players"), 'r')) {
            return true;
        }
        $from = strlen((string) fgets($file));
        stream_set_read_buffer($file, 0);
        [$low, $high] = [0, intdiv(fstat($file)['size'] - $from, 8) - 1];
        while ($low <= $high) {
            $middle = ($low + $high) >> 1;
            fseek($file, $from + 8 * $middle);
            $order = strcmp((string) fread($file, 8), $mark);
            if ($order === 0) {
                return true;
            }
            $order < 0 ? $low = $middle + 1 : $high = $middle - 1;
        }

        return false;
    }

    /** This server has just heard something about a player. The list follows within its own time. */
    public static function met(string $brand, string $player): void
    {
        @mkdir($folder = self::folder("promo-asks/$brand.p"), 0700, true);
        @touch("$folder/".bin2hex(self::mark($player)));
    }

    /**
     * Keep the answer for everybody about whom there is nothing to say.
     *
     * @param  Closure(): list<string>  $players  the others
     */
    public static function players(Request $r, string $brand, array $origins, Closure $nothing, Closure $players): void
    {
        if (! config('cms.promo_keep')) {
            return;
        }
        $now = (int) CarbonImmutable::now()->getTimestampMs();
        $file = self::folder("promo/$brand/players");
        if ($now >= (self::line($file)['until'] ?? 0)) {
            foreach (glob(self::folder("promo-asks/$brand.p/*")) ?: [] as $old) {
                // The list knows by now what this server heard then. Another visitor may take it away in the same moment.
                if ((@filemtime($old) ?: PHP_INT_MAX) < time() - 10 * self::MARKS) {
                    @unlink($old);
                }
            }
            $marks = array_map(self::mark(...), array_unique($players()));
            sort($marks, SORT_STRING);
            self::write($file, json_encode(['until' => $now + self::MARKS * 1000, 'origins' => $origins])."\n".implode('', $marks));
        }
        $file = self::folder("promo/$brand/player");
        $kept = is_file($file) ? json_decode((string) @file_get_contents($file), true) : null;
        if ($now >= ($kept['until'] ?? 0)) {
            self::keep($file, $nothing(), $origins);
        }
        self::$making = null;
    }

    /** How this server learns the address of a visitor: from the proxy before it, or directly. */
    private static function way(Request $r, string $brand): void
    {
        $proxy = in_array($direct = (string) $r->server->get('REMOTE_ADDR'), Request::getTrustedProxies(), true);
        $list = explode(',', (string) $r->server->get('HTTP_X_FORWARDED_FOR'));
        $learned = $proxy && trim(end($list)) !== '' ? trim(end($list)) : $direct;
        // An address that is learned in another way is for the application alone.
        $way = $learned === $r->ip() ? ($proxy ? 'proxy' : 'direct') : '';
        $file = self::folder("promo-asks/$brand.way");
        if (@file_get_contents($file) !== $way) {
            self::write($file, $way);
        }
    }

    private static function write(string $file, string $data): void
    {
        @mkdir(dirname($file), 0700, true);
        // All at once, so that nobody reads half an answer.
        if (@file_put_contents($new = $file.'.'.bin2hex(random_bytes(6)), $data) === strlen($data)) {
            @rename($new, $file);
        }
    }

    private static function keep(string $file, mixed $response, array $origins): bool
    {
        $text = (string) $response->getContent();
        if ($response->getStatusCode() !== 200 || $response->headers->getCookies() || ! preg_match(self::NOW, $text, $found, PREG_OFFSET_CAPTURE)) {
            return false;
        }
        $headers = [];
        foreach ($response->headers->allPreserveCaseWithoutCookies() as $name => $values) {
            foreach (in_array(strtolower($name), ['date', 'access-control-allow-origin'], true) ? [] : $values as $value) {
                $headers[] = "$name: $value";
            }
        }
        // A code starts and ends on time.
        $time = fn (string $value) => (int) CarbonImmutable::parse($value)->getTimestampMs();
        $until = min($time($found[1][0]) + config('cms.promo_keep') * 1000, isset($found[2]) ? $time($found[2][0]) : PHP_INT_MAX);
        self::write($file, json_encode(['until' => $until, 'headers' => $headers, 'origins' => $origins, 'clock' => $found[1][1], 'text' => $text]));

        return true;
    }

    /** What the frames have counted goes to the database: one line for each code. */
    public static function flush(string $brand, bool $now = false): void
    {
        $file = self::folder("promo-asks/$brand.counts");
        $last = self::folder("promo-asks/$brand.flushed");
        if (! is_file($file) || ! $now && (int) @filemtime($last) > time() - self::FLUSH) {
            return;
        }
        @touch($last);
        if (! @rename($file, $mine = $file.'.'.bin2hex(random_bytes(6)))) {
            return;
        }
        // A visitor who has opened the file before it was renamed is still writing a line.
        $open = fopen($mine, 'r');
        flock($open, LOCK_EX);
        $sums = [];
        while (($line = fgets($open)) !== false) {
            [$code, $step] = explode(' ', trim($line)) + [1 => ''];
            $sums[$code][$step] = ($sums[$code][$step] ?? 0) + 1;
        }
        fclose($open);
        @unlink($mine);
        try {
            PromoDelivery::counted($brand, $sums);
        } catch (Throwable $e) {
            report($e);
        }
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
        if ($r->attributes->get('promo_infos', true) && self::keep($file, $response, $r->attributes->get('promo_origins', []))) {
            self::way($r, (string) $r->route('id'));
            app()->terminating(fn () => self::flush((string) $r->route('id')));
        } elseif ($response->getStatusCode() < 500) {
            @unlink($file);
        }
        self::$making = null;

        return $response;
    }

    /** After a change in the Studio the next visitor gets a new answer. */
    public static function forget(string $brand): void
    {
        array_map(fn ($file) => @unlink($file), glob(self::folder("promo/$brand/*[!w]")) ?: []);
    }
}
