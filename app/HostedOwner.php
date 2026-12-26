<?php

namespace App;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class HostedOwner
{
    public const DAYS = 365;

    public static function enabled(): bool
    {
        return app()->environment('staging') && config('cms.hosted_test') === true
            && ! config('app.debug') && config('session.driver') === 'database'
            && config('session.secure') && config('session.encrypt') && config('session.http_only')
            && ! config('session.domain') && is_string(config('cms.test_password_only_owner'))
            && filter_var(trim(config('cms.test_password_only_owner')), FILTER_VALIDATE_EMAIL);
    }

    public static function eligible(User $user): bool
    {
        return self::enabled() && $user->email === strtolower(trim(config('cms.test_password_only_owner')))
            && DB::table('workspaces')->whereOwner($user->id)->exists();
    }

    // Only a successful password login under the opt-in can start this mode.
    public static function active(User $user): bool
    {
        return self::enabled() && request()->hasSession()
            && request()->session()->get('test_owner') === $user->id && self::eligible($user);
    }

    public function handle(Request $request, $next)
    {
        $response = $next($request);
        if ($request->attributes->get('persistent_test_owner') === true || $request->attributes->get('persistent_login') === true) {
            foreach ($response->headers->getCookies() as $cookie) {
                if (in_array($cookie->getName(), [$request->session()->getName(), 'XSRF-TOKEN'], true)) {
                    $days = $request->attributes->get('persistent_login') === true ? StudioSignIn::COOKIE_DAYS : self::DAYS;
                    $cookie = $cookie->withExpires(now()->addDays($days));
                    if ($cookie->getName() === $request->session()->getName()) {
                        $cookie = $cookie->withHttpOnly(true);
                    }
                    $response->headers->setCookie($cookie);
                }
            }
        }

        return $response;
    }
}
