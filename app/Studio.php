<?php

namespace App;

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
        $r->session()->regenerate(true);
        $r->session()->forget(['second_factor', 'enrollment', 'replacement', 'test_owner']);
        if (HostedOwner::eligible($r->user())) {
            $r->session()->put('test_owner', $r->user()->id);
        }
        $r->session()->put('password_authenticated', $r->user()->id);
        $r->session()->put('password_hash_'.Auth::getDefaultDriver(), Auth::guard()->hashPasswordForCookie($r->user()->getAuthPassword()));
        $r->session()->put('password_until', now()->addMinutes(5)->timestamp);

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

        return ['user' => auth()->user(), 'account_context' => request()->attributes->get('account_context'), 'archived' => BrandLifecycle::archived(), 'workspaces' => DB::table('workspaces')->whereOwner($actor)->get(), 'brands' => Scope::brands($actor)->orderBy('b.name')->get()];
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

        if ($r->clone && ($r->has('review_token') || $r->has('include'))) {
            return (new BrandCopies)->create($r);
        }

        return DB::transaction(function () use ($r) {
            abort_unless(DB::table('workspaces')->whereId($r->workspace)->whereOwner(auth()->id())->lockForUpdate()->first(), 403);
            $brand = (string) Str::uuid();
            DB::table('brands')->insert(['id' => $brand, 'name' => $r->name, 'workspace' => $r->workspace, 'slug' => $r->slug ?? $brand]);
            $settings = self::defaults();
            if ($r->clone) {
                $src = Scope::check($r->clone, 'owner');
                abort_if($src->workspace !== $r->workspace, 403);
                $settings = English::only(json_decode(DB::table('documents')->whereBrand($src->id)->whereKind('settings')->value('document')));
                // Brand media must be copied and remapped through the reviewed
                // resource-copy flow; never retain a foreign brand asset ID.
                unset($settings->theme->logo);
            }
            $settings->default_footer_id = null;
            $settings->theme->name = $r->name;
            if ($r->routeIs('api.createBrand')) {
                $input = json_decode($r->getContent());
                foreach (['default_locale', 'locales', 'theme', 'default_footer_id'] as $key) {
                    if (isset($input->$key)) {
                        $settings->$key = $input->$key;
                    }
                }
                Contract::check('settings', $settings, $brand);
            }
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
        $q = DB::table('members')->whereBrand($brand);
        if ($staff) {
            $q->whereStaff($staff);
        }
        $read = fn () => (clone $q)->join('users', 'users.id', 'staff')->orderBy('staff')->select(['email', 'staff', 'role', 'inbox', 'name', 'suspended', 'also_editor', 'integration_access', 'version']);
        if ($r->isMethod('get')) {
            if ($staff) {
                return $read()->firstOrFail();
            }

            return $r->has('page') ? StudioList::window($read(), 'members') : $read()->get();
        }
        abort_if($staff == auth()->id(), 403);

        return DB::transaction(function () use ($r, $q, $read, $brand, $staff) {
            DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
            $b = Scope::check($brand, 'admin');
            $m = (clone $q)->lockForUpdate()->firstOrFail();
            $data = $r->validate(['role' => 'sometimes|string', 'status' => 'sometimes|in:active,suspended', 'brand_ids' => 'sometimes|array|size:1', 'inbox' => 'sometimes|boolean', 'also_editor' => 'sometimes|boolean', 'integration_access' => 'sometimes|boolean']);
            if (isset($data['brand_ids'])) {
                abort_if($data['brand_ids'] !== [$brand], 403);
            }
            $role = ucfirst(strtolower($data['role'] ?? $m->role));
            $inbox = $data['inbox'] ?? $m->inbox;
            $also_editor = $role === 'Publisher' && ($data['also_editor'] ?? $m->also_editor);
            $integration_access = $role === 'Administrator' && ($data['integration_access'] ?? $m->integration_access);
            abort_if($b->role !== 'Owner' && ($integration_access || $m->role === 'Administrator' || $role === 'Administrator' || $m->inbox || $inbox), 403);
            abort_unless(in_array($role, ['Administrator', 'Publisher', 'Editor', 'Viewer']), 422, 'Invalid role.');
            if ($r->isMethod('patch') || $r->hasHeader('If-Match')) {
                abort_unless($r->hasHeader('If-Match'), 428);
                if ($r->header('If-Match') !== '"v'.$m->version.'"') {
                    return response()->json(['current_version' => $m->version, 'current_etag' => '"v'.$m->version.'"', 'message' => 'Staff access changed. Reload and review.'], 412);
                }
            }
            if ($r->isMethod('delete') || $role !== 'Administrator' || ($data['status'] ?? null) === 'suspended') {
                DB::table('ownership_offers')->whereBrand($brand)->whereRecipient($staff)->delete();
            }
            if ($r->isMethod('delete')) {
                $q->delete();
                Scope::audit($brand, 'revoke', $staff);
                DB::table('invitations')->whereBrand($brand)->whereActor($staff)->whereStatus('pending')->update(['status' => 'revoked']);

                return response()->noContent();
            }
            $suspended = isset($data['status']) ? $data['status'] === 'suspended' : $m->suspended;
            if ($suspended || $role !== 'Administrator') {
                DB::table('invitations')->whereBrand($brand)->whereActor($staff)->whereStatus('pending')->update(['status' => 'revoked']);
            }
            $q->update(compact('role', 'inbox', 'suspended', 'also_editor', 'integration_access') + ['version' => $m->version + 1]);
            Scope::audit($brand, $suspended ? 'suspend' : 'assign '.$role, $staff, $m->version + 1);

            return $read()->first();
        });
    }

    public function audit(Request $r, $brand)
    {
        $b = Scope::check($brand);
        $q = DB::table('audit')->whereBrand($brand);
        if (! in_array($b->role, ['Owner', 'Administrator'])) {
            if ($b->role === 'Publisher') {
                $q->where(fn ($q) => $q->where('event', 'like', '% base=%')->orWhere('event', 'cancel')->orWhere('actor', auth()->id()));
            } elseif ($b->role === 'Editor') {
                $q->whereActor(auth()->id());
            } else {
                abort(403);
            }
        }
        $r->validate(['event' => 'sometimes|string|max:80', 'before' => 'sometimes|integer|min:1']);
        if ($r->filled('event')) {
            $q->where('event', $r->input('event'));
        }
        if ($r->filled('before')) {
            $q->where('id', '<', $r->integer('before'));
        }
        if ($r->has('page') && ! $r->is('*/export')) {
            return StudioList::window($q, 'audit-events', fn ($row) => $row);
        }
        $events = $q->latest('id')->limit(100)->get();
        if ($r->is('*/export')) {
            Scope::check($brand, 'admin');
            Scope::audit($brand, 'audit.export', $brand);

            return response()->json($events)->header('Content-Disposition', 'attachment; filename="audit.json"');
        }

        return $events;
    }

    public function origins(Request $r, $brand)
    {
        Scope::check($brand, 'integration');
        $r->validate(['origins' => 'present|array|max:20', 'origins.*' => ['string', 'regex:~^(https://[a-z0-9.-]+|http://(localhost|127\.0\.0\.1))(:[0-9]+)?$~D']],
            ['origins.*' => 'Type a website address, like https://example.com']);
        DB::transaction(function () use ($r, $brand) {
            DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
            Scope::check($brand, 'integration');
            DB::table('brands')->whereId($brand)->update(['origins' => json_encode($r->origins)]);
            Scope::audit($brand, 'origins', $brand);
        });
        // A new website works at once, also for what this server keeps.
        PromoKept::forget($brand);
        PageKept::forget();

        return response()->noContent();
    }
}
