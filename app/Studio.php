<?php

namespace App;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

class Studio
{
    public function login(Request $r)
    {
        $data = $r->validate(['email' => 'required|email', 'password' => 'required|string']);
        $data['email'] = strtolower($data['email']);
        abort_unless(Auth::attempt($data), 422, 'Check your email and password.');
        $r->session()->regenerate();

        return ['ok' => true];
    }

    public function logout(Request $r)
    {
        Auth::logout();
        $r->session()->invalidate();
        $r->session()->regenerateToken();

        return response()->noContent();
    }

    public function reset(Request $r)
    {
        $r->validate(['email' => 'required|email', 'token' => 'nullable|string', 'password' => 'required_with:token|string|min:14|confirmed']);
        if (! $r->token) {
            Password::sendResetLink(['email' => strtolower($r->email)]);

            return ['message' => 'If eligible, check your inbox.'];
        }
        $result = Password::reset($r->only('email', 'password', 'password_confirmation', 'token'), function ($user, $password) {
            $user->forceFill(['password' => $password, 'remember_token' => Str::random(60)])->save();
            DB::table('sessions')->where('user_id', $user->id)->delete();
        });
        abort_if($result !== Password::PasswordReset, 422, 'Request a new recovery link.');

        return ['message' => 'Sign in with your new password.'];
    }

    public function session()
    {
        $actor = auth()->id();

        return ['user' => auth()->user(), 'workspaces' => DB::table('workspaces')->whereOwner($actor)->get(), 'brands' => Scope::brands($actor)->orderBy('b.name')->get()];
    }

    public static function defaults()
    {
        $settings = json_decode(file_get_contents(base_path('contracts/examples/brand_settings_draft.json')))->settings;
        $settings->theme->colors = (object) ['background' => '#F6F8FB', 'surface' => '#FFFFFF', 'surface_alt' => '#EEF2FF', 'text' => '#17243C', 'muted' => '#4A5C76', 'border' => '#CED8EA', 'primary' => '#284AB8', 'on_primary' => '#FFFFFF', 'accent' => '#23439A', 'on_accent' => '#FFFFFF', 'danger' => '#B02030', 'focus' => '#2446AA'];
        $settings->default_footer_id = null;
        $settings->theme->name = 'Neutral';

        return $settings;
    }

    public function create(Request $r)
    {
        $r->validate(['workspace' => 'required|uuid', 'name' => 'required|string|max:80', 'clone' => 'nullable|uuid']);
        abort_unless(DB::table('workspaces')->whereId($r->workspace)->whereOwner(auth()->id())->exists(), 403);

        return DB::transaction(function () use ($r) {
            $brand = (string) Str::uuid();
            DB::table('brands')->insert(['id' => $brand, 'name' => $r->name, 'workspace' => $r->workspace]);
            $settings = self::defaults();
            if ($r->clone) {
                $src = Scope::check($r->clone, 'owner');
                abort_if($src->workspace !== $r->workspace, 403);
                $settings = json_decode(DB::table('documents')->whereBrand($src->id)->whereKind('settings')->value('document'));
            }
            $settings->default_footer_id = null;
            $settings->theme->name = $r->name;
            foreach (['settings' => $settings, 'destinations' => (object) ['actions' => []]] as $kind => $doc) {
                DB::table('documents')->insert(['id' => Str::uuid(), 'brand' => $brand, 'kind' => $kind, 'name' => ucfirst($kind), 'document' => json_encode($doc)]);
            }
            Scope::audit($brand, 'create', $brand);

            return ['id' => $brand];
        });
    }

    public function staff(Request $r, $brand, $staff = null)
    {
        $b = Scope::check($brand, 'admin');
        $q = DB::table('members')->where('brand', $brand);
        if ($r->isMethod('get')) {
            return $q->join('users', 'users.id', 'staff')->get(['email', 'staff', 'role', 'inbox']);
        }
        if ($staff) {
            abort_if($staff == auth()->id(), 403);
            if ($b->role !== 'Owner') {
                $q->where('role', '!=', 'Administrator')->where('inbox', false);
            }
            abort_unless($q->whereStaff($staff)->delete(), 403);
            Scope::audit($brand, 'revoke', $staff);

            return response()->noContent();
        }
        $r->validate(['email' => 'required|email|max:200', 'role' => 'required|in:Administrator,Editor,Publisher,Viewer', 'inbox' => 'boolean']);
        $email = strtolower($r->email);
        $owner = DB::table('workspaces')->whereId($b->workspace)->value('owner');
        abort_if($b->role !== 'Owner' && ($r->role === 'Administrator' || $r->inbox), 403);
        $user = User::firstOrCreate(['email' => $email], ['password' => Str::random(64), 'name' => strstr($email, '@', true)]);
        abort_if(in_array($user->id, [$owner, auth()->id()]), 403);
        abort_unless(DB::table('members')->insertOrIgnore(['staff' => $user->id, 'brand' => $brand, 'role' => $r->role, 'inbox' => $r->boolean('inbox')]), 409, 'Already assigned. Revoke to reassign.');
        Scope::audit($brand, 'assign '.$r->role, $user->id);
        if ($user->wasRecentlyCreated) {
            Password::sendResetLink(['email' => $email]);
        }

        return ['staff' => $user->id];
    }

    public function origins(Request $r, $brand)
    {
        Scope::check($brand, 'admin');
        $r->validate(['origins' => 'present|array|max:20', 'origins.*' => ['string', 'regex:~^https://[a-z0-9.-]+(:[0-9]+)?$~D']]);
        DB::table('brands')->whereId($brand)->update(['origins' => json_encode($r->origins)]);
        Scope::audit($brand, 'origins', $brand);

        return response()->noContent();
    }
}
