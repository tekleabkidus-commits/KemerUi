<?php

namespace App;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;

class Invitations
{
    private const INVALID = 'Invitation unavailable. Ask the brand owner for a new link.';

    private function view($i)
    {
        return ['id' => $i->id, 'email' => $i->email, 'status' => ($i->status === 'pending' && now()->gte($i->expires_at)) ? 'expired' : $i->status, 'expires_at' => date(DATE_ATOM, strtotime($i->expires_at))];
    }

    private function policy($brand, $actor, $role, $inbox)
    {
        $b = Scope::check($brand, 'admin', $actor);
        abort_if($b->role !== 'Owner' && ($role === 'Administrator' || $inbox), 403);

        return $b;
    }

    public function index($brand)
    {
        $admin = Scope::check($brand, 'admin');

        $q = DB::table('invitations')->whereBrand($brand)->latest();
        $decode = fn ($i) => $this->view($i) + ['role' => $i->role, 'inbox' => $i->inbox, 'may_manage' => $admin->role === 'Owner' || ($i->role !== 'Administrator' && ! $i->inbox)];

        return request()->has('page') ? StudioList::window($q, 'invitations', $decode) : $q->get()->map($decode);
    }

    public function renew(Request $r, $brand, $id)
    {
        Scope::check($brand, 'admin');
        $prior = DB::table('invitations')->whereBrand($brand)->whereId($id)->firstOrFail();
        // A replacement cannot change either the recipient or their authority.
        $r->replace(['email' => $prior->email, 'role' => $prior->role, 'inbox' => $prior->inbox]);

        return $this->issue($r, $brand, $id);
    }

    public function invite(Request $r, $brand)
    {
        return $this->issue($r, $brand);
    }

    private function issue(Request $r, $brand, $renew = null)
    {
        Scope::check($brand, 'admin');
        $r->validate(['email' => 'required|string|email|max:254', 'role' => 'required|string', 'inbox' => 'sometimes|boolean', 'brand_ids' => 'sometimes|array|size:1']);
        $role = ucfirst(strtolower($r->role));
        $inbox = $r->boolean('inbox');
        abort_unless(in_array($role, ['Administrator', 'Editor', 'Publisher', 'Viewer']), 422, 'Invalid role.');
        abort_if($r->has('brand_ids') && $r->brand_ids !== [$brand], 403);
        $actor = auth()->id();
        $this->policy($brand, $actor, $role, $inbox);
        $email = strtolower($r->email);
        abort_if($r->user()->email === $email, 403);
        $key = $r->header('Idempotency-Key');
        abort_unless($key && strlen($key) <= 128, 400, 'Provide Idempotency-Key.');
        $digest = hash('sha256', ($renew ? $renew.'/' : '').$r->getContent());

        return DB::transaction(function () use ($brand, $email, $role, $actor, $inbox, $key, $digest, $renew) {
            DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
            $b = $this->policy($brand, $actor, $role, $inbox);
            $prior = DB::table('invitations')->whereBrand($brand)->whereActor($actor)->whereRequestKey($key)->first();
            if ($prior) {
                abort_if($prior->digest !== $digest, 409);

                return response()->json($this->view($prior), 201);
            }
            $user = User::whereEmail($email)->first();
            abort_if($user && DB::table('workspaces')->whereId($b->workspace)->whereOwner($user->id)->exists(), 403);
            abort_if($user && DB::table('members')->whereBrand($brand)->whereStaff($user->id)->exists(), 409, 'Already assigned.');
            if ($renew) {
                $changed = DB::table('invitations')->whereBrand($brand)->whereId($renew)->whereIn('status', ['pending', 'expired'])->update(['status' => 'revoked']);
                abort_unless($changed, 409, 'This invitation has already been replaced, revoked or accepted.');
                Scope::audit($brand, 'invitation.replaced', $renew);
            }
            $q = DB::table('invitations')->whereBrand($brand)->whereEmail($email)->whereStatus('pending');
            (clone $q)->where('expires_at', '<=', now())->update(['status' => 'expired']);
            abort_if($q->exists(), 409, 'Revoke the pending invitation before sending another.');
            $token = Str::random(64);
            $id = (string) Str::uuid();
            DB::table('invitations')->insert(compact('id', 'brand', 'actor', 'email', 'role', 'inbox', 'digest') + ['request_key' => $key, 'token_hash' => hash('sha256', $token), 'expires_at' => now()->addHours(48)]);
            Scope::audit($brand, 'invitation.created', $id);
            Notification::route('mail', $email)->notify(new InvitationMail($token));

            return response()->json($this->view(DB::table('invitations')->find($id)), 201);
        });
    }

    public function revoke($brand, $id)
    {
        Scope::check($brand, 'admin');
        DB::transaction(function () use ($brand, $id) {
            DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
            $i = DB::table('invitations')->whereBrand($brand)->whereId($id)->firstOrFail();
            $this->policy($brand, auth()->id(), $i->role, $i->inbox);
            abort_unless(DB::table('invitations')->whereBrand($brand)->whereId($id)->whereStatus('pending')->where('expires_at', '>', now())->update(['status' => 'revoked']), 409);
            Scope::audit($brand, 'invitation.revoked', $id);
        });

        return response()->noContent();
    }

    public function accept(Request $r)
    {
        $r->validate(['email' => 'required|email', 'token' => 'required|string|size:64']);
        DB::transaction(function () use ($r) {
            $i = DB::table('invitations')->whereTokenHash(hash('sha256', $r->token))->whereEmail(strtolower($r->email))->lockForUpdate()->first();
            abort_unless($i && $i->status === 'pending' && now()->lt($i->expires_at), 422, self::INVALID);
            $b = $this->policy($i->brand, $i->actor, $i->role, $i->inbox);
            $user = User::whereEmail($i->email)->first();
            if ($user) {
                abort_unless(auth()->id() === $user->id, 401, 'Sign in with the invited account, then reopen the invitation.');
                abort_if(SecondFactor::required($user) && ! SecondFactor::verified($r), 403, 'Complete MFA first.');
            } else {
                $r->validate(['password' => 'required|string|min:14|confirmed|max:128']);
                $user = User::create(['name' => strstr($i->email, '@', true), 'email' => $i->email, 'password' => $r->password]);
            }
            abort_if(DB::table('workspaces')->whereId($b->workspace)->whereOwner($user->id)->exists(), 403);
            abort_unless(DB::table('members')->insertOrIgnore(['brand' => $i->brand, 'staff' => $user->id, 'role' => $i->role, 'inbox' => $i->inbox]), 409, self::INVALID);
            DB::table('invitations')->whereId($i->id)->update(['status' => 'accepted']);
            Scope::audit($i->brand, 'invitation.accepted '.$i->role, $i->id, null, $user->id);
        });

        return response()->noContent();
    }
}
