<?php

namespace App;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use OTPHP\TOTP;

class SecondFactor
{
    public static function required(User $user): bool
    {
        return $user->mfa_secret !== null || DB::table('workspaces')->whereOwner($user->id)->exists() ||
        DB::table('members')->whereStaff($user->id)->whereSuspended(false)->whereIn('role', ['Administrator', 'Publisher'])->exists();
    }

    public static function verified(Request $r): bool
    {
        return $r->session()->get('second_factor') === $r->user()->id;
    }

    public function handle(Request $r, $next)
    {
        if (self::required($r->user()) && ! self::verified($r)) {
            abort(403, 'Complete the authenticator challenge first.');
        }

        return $next($r);
    }

    public function status(Request $r)
    {
        $u = $r->user();

        return ['required' => self::required($u), 'enrolled' => (bool) $u->mfa_secret, 'verified' => self::verified($r)];
    }

    public function begin(Request $r)
    {
        $user = $r->user();
        abort_if($user->mfa_secret, 409, 'Already enrolled.');
        if (! $r->session()->has('password_until') || $r->session()->get('password_until') < now()->timestamp) {
            abort_unless(Hash::check((string) $r->password, $user->password), 403, 'Sign in again to enroll.');
        }
        $totp = TOTP::generate();
        $totp->setIssuer(config('app.name'));
        $totp->setLabel($user->email);
        $r->session()->put('enrollment', [$user->id, $totp->getSecret(), now()->addMinutes(10)->timestamp]);

        return ['secret' => $totp->getSecret(), 'uri' => $totp->getProvisioningUri()];
    }

    public function verify(Request $r)
    {
        $code = trim($r->validate(['code' => 'required|string|max:64'])['code']);
        $actor = auth()->id();
        $codes = DB::transaction(function () use ($r, $code, $actor) {
            $u = User::lockForUpdate()->findOrFail($actor);
            $new = ! $u->mfa_secret;
            if ($new) {
                [$id,$secret,$until] = $r->session()->get('enrollment', [null, null, 0]);
                abort_unless($id === $actor && now()->timestamp < $until, 422, 'Enrollment expired. Begin again.');
            } else {
                $secret = $u->mfa_secret;
            }
            $issued = [];
            if (! $new && strlen($code) > 6) {
                $list = $u->mfa_recovery ?? [];
                $index = array_search(hash('sha256', $code), $list, true);
                abort_if($index === false, 422, 'Invalid or used recovery code.');
                unset($list[$index]);
                $u->mfa_recovery = array_values($list);
            } else {
                $now = now()->timestamp;
                abort_unless(TOTP::createFromSecret($secret)->verify($code, $now) && intdiv($now, 30) > ($u->mfa_step ?? -1), 422, 'Invalid or already used code. Use the next authenticator code.');
                $u->mfa_step = intdiv($now, 30);
                if ($new) {
                    $u->mfa_secret = $secret;
                    for ($i = 0; $i < 8; $i++) {
                        $issued[] = Str::random(24);
                    }
                    $u->mfa_recovery = array_map(fn ($s) => hash('sha256', $s), $issued);
                    DB::table('sessions')->whereUserId($actor)->where('id', '!=', $r->session()->getId())->delete();
                }
            }
            $u->save();
            Scope::audit(null, $new ? 'mfa.enrolled' : (strlen($code) > 6 ? 'mfa.recovery' : 'mfa.verified'), $actor);

            return $issued;
        });
        $r->session()->forget(['enrollment', 'password_until']);
        $r->session()->regenerate(true);
        $r->session()->put('second_factor', $actor);

        return ['verified' => true, 'recovery_codes' => $codes];
    }

    public function profile(Request $r)
    {
        $u = $r->user();
        if ($r->isMethod('patch')) {
            $data = $r->validate(['name' => 'required|string|max:120', 'language' => 'required|in:en,am', 'timezone' => 'required|timezone', 'reduce_motion' => 'required|boolean']);
            $u->name = $data['name'];
            unset($data['name']);
            $u->preferences = $data;
            $u->save();
        }
        $sessions = DB::table('sessions')->whereUserId($u->id)->orderByDesc('last_activity')->get()->map(fn ($row) => ['id' => hash('sha256', $row->id), 'current' => $row->id === $r->session()->getId(), 'last_activity' => date(DATE_ATOM, $row->last_activity)]);

        return ['name' => $u->name, 'preferences' => $u->preferences, 'sessions' => $sessions, 'enrolled' => (bool) $u->mfa_secret, 'remaining' => count($u->mfa_recovery ?? [])];
    }

    public function revoke(Request $r, $id)
    {
        $q = DB::table('sessions')->whereUserId(auth()->id())->where('id', '!=', $r->session()->getId());
        $sid = $q->pluck('id')->first(fn ($s) => hash_equals(hash('sha256', $s), $id));
        abort_unless($sid, 404);
        $q->whereId($sid)->delete();
        Scope::audit(null,'session.revoked',auth()->id());

        return response()->noContent();
    }
}
