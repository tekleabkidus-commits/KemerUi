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
    public static function paused(User $user): bool
    {
        return config('cms.mfa_enabled') !== true || HostedOwner::active($user);
    }

    public static function required(User $user): bool
    {
        if (self::paused($user)) {
            return false;
        }

        return $user->mfa_secret !== null || DB::table('workspaces')->whereOwner($user->id)->exists() ||
        DB::table('members')->whereStaff($user->id)->whereSuspended(false)->whereIn('role', ['Administrator', 'Publisher'])->exists();
    }

    public static function verified(Request $r): bool
    {
        return ! self::paused($r->user()) && $r->session()->get('second_factor') === $r->user()->id;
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

        return ['required' => self::required($u), 'enrolled' => (bool) $u->mfa_secret, 'verified' => self::verified($r), 'paused' => self::paused($u)];
    }

    public function begin(Request $r)
    {
        abort_if(self::paused($r->user()), 403, 'Authenticator verification is currently paused.');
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

    private function challenge(User $user, string $code)
    {
        if (strlen($code) > 6) {
            $codes = $user->mfa_recovery ?? [];
            $index = array_search(hash('sha256', $code), $codes, true);
            abort_if($index === false, 422, 'Invalid or used recovery code.');
            unset($codes[$index]);
            $user->mfa_recovery = array_values($codes);
        } else {
            $now = now()->timestamp;
            abort_unless(TOTP::createFromSecret($user->mfa_secret)->verify($code, $now) && intdiv($now, 30) > ($user->mfa_step ?? -1), 422, 'Invalid or already used code. Use the next authenticator code.');
            $user->mfa_step = intdiv($now, 30);
        }
    }

    private function activate(User $user, string $secret, string $code)
    {
        abort_unless(preg_match('/^[0-9]{6}$/D', $code), 422, 'Enter the six digits from your authenticator.');
        $user->mfa_secret = $secret;
        $user->mfa_step = null;
        $this->challenge($user, $code);
        $codes = [];
        for ($i = 0; $i < 8; $i++) {
            $codes[] = Str::random(24);
        }
        $user->mfa_recovery = array_map(fn ($s) => hash('sha256', $s), $codes);
        DB::table('sessions')->whereUserId($user->id)->delete();

        return $codes;
    }

    public function replace(Request $r)
    {
        abort_if(self::paused($r->user()), 403, 'Authenticator verification is currently paused.');
        $code = trim($r->validate(['code' => 'required|string|max:64'])['code']);
        $actor = $r->user()->id;
        $result = DB::transaction(function () use ($r, $code, $actor) {
            $user = User::lockForUpdate()->findOrFail($actor);
            abort_unless($user->mfa_secret, 409, 'Set up an authenticator first.');
            $identity = hash('sha256', $user->password.$user->mfa_secret);
            if ($r->isMethod('post')) {
                $password = $r->validate(['password' => 'required|string|max:512'])['password'];
                abort_unless(Hash::check($password, $user->password), 403, 'Confirm your password.');
                $this->challenge($user, $code);
                $user->save();
                $totp = TOTP::generate();
                $totp->setIssuer(config('app.name'));
                $totp->setLabel($user->email);
                $r->session()->put('replacement', [$actor, $identity, $totp->getSecret(), now()->addMinutes(10)->timestamp]);
                Scope::audit(null, 'mfa.replacement_started', $actor);

                return ['secret' => $totp->getSecret(), 'uri' => $totp->getProvisioningUri()];
            }
            [$id, $proof, $secret, $expires] = $r->session()->get('replacement', [null, null, null, 0]);
            abort_unless($id === $actor && now()->timestamp < $expires && hash_equals($identity, $proof), 422, 'Replacement expired. Start again.');
            $codes = $this->activate($user, $secret, $code);
            $user->save();
            Scope::audit(null, 'mfa.replaced', $actor);

            return ['recovery_codes' => $codes];
        });
        if ($r->isMethod('put')) {
            $r->session()->forget(['replacement', 'enrollment', 'password_until']);
            $r->session()->regenerate(true);
            $r->session()->put('second_factor', $actor);
        }

        return $result;
    }

    public function verify(Request $r)
    {
        abort_if(self::paused($r->user()), 403, 'Authenticator verification is currently paused.');
        $code = trim($r->validate(['code' => 'required|string|max:64'])['code']);
        $actor = auth()->id();
        $codes = DB::transaction(function () use ($r, $code, $actor) {
            $u = User::lockForUpdate()->findOrFail($actor);
            $new = ! $u->mfa_secret;
            if ($new) {
                [$id,$secret,$until] = $r->session()->get('enrollment', [null, null, 0]);
                abort_unless($id === $actor && now()->timestamp < $until, 422, 'Enrollment expired. Begin again.');
                $issued = $this->activate($u, $secret, $code);
            } else {
                $this->challenge($u, $code);
                $issued = [];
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
            $data = $r->validate(['name' => 'required|string|max:120', 'language' => 'required|in:en,am', 'timezone' => 'required|timezone', 'reduce_motion' => 'required|boolean', 'compact' => 'sometimes|boolean',
                'notifications' => 'sometimes|array:publication,review,failure,inbox', 'notifications.*' => 'boolean']);
            $u->name = $data['name'];
            unset($data['name']);
            if (isset($data['notifications'])) {
                $data['notifications'] += (array) ($u->preferences['notifications'] ?? []);
            }
            $u->preferences = $data + (array) ($u->preferences ?? []);
            $u->save();
        }
        $sessions = DB::table('sessions')->whereUserId($u->id)->orderByDesc('last_activity')->get()->map(fn ($row) => ['id' => hash('sha256', $row->id), 'current' => $row->id === $r->session()->getId(), 'last_activity' => date(DATE_ATOM, $row->last_activity)]);

        return ['name' => $u->name, 'preferences' => $u->preferences, 'sessions' => $sessions, 'enrolled' => (bool) $u->mfa_secret, 'remaining' => count($u->mfa_recovery ?? []), 'paused' => self::paused($u)];
    }

    public function revoke(Request $r, $id)
    {
        $q = DB::table('sessions')->whereUserId(auth()->id())->where('id', '!=', $r->session()->getId());
        $sid = $q->pluck('id')->first(fn ($s) => hash_equals(hash('sha256', $s), $id));
        abort_unless($sid, 404);
        $q->whereId($sid)->delete();
        Scope::audit(null, 'session.revoked', auth()->id());

        return response()->noContent();
    }
}
