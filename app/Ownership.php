<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class Ownership
{
    public function change(Request $r, $brand)
    {
        $b = Scope::check($brand, $r->isMethod('put') || $r->isMethod('delete') ? 'owner' : 'admin');
        $actor = auth()->id();

        return DB::transaction(function () use ($r, $brand, $actor, $b) {
            $workspace = DB::table('workspaces')->whereId($b->workspace)->lockForUpdate()->firstOrFail();
            Scope::check($brand, 'admin');
            $q = DB::table('ownership_offers')->whereWorkspace($workspace->id);
            $offer = (clone $q)->whereBrand($brand)->whereActor($workspace->owner)->where('expires', '>', now())->first();
            if ($r->isMethod('get')) {
                if (! $offer || ! in_array($actor, [$offer->actor, $offer->recipient], true)) {
                    return [];
                }

                return ['recipient' => $offer->recipient, 'expires' => $offer->expires, 'workspace' => $workspace->name];
            }
            if ($r->isMethod('delete')) {
                abort_if($workspace->owner !== $actor, 403);
                $q->delete();
                Scope::audit($brand, 'ownership.cancelled', $workspace->id);

                return response()->noContent();
            }
            $r->validate(['password' => 'required|string']);
            abort_unless(Hash::check($r->password, $r->user()->password), 403, 'Confirm your password.');
            $propose = $r->isMethod('put');
            if ($propose) {
                abort_unless($workspace->owner === $actor, 403);
                $recipient = (int) $r->validate(['recipient' => 'required|integer'])['recipient'];
            } else {
                abort_unless($offer && $offer->recipient === $actor, 403, 'No active offer for this administrator.');
                $recipient = $actor;
            }
            abort_unless(DB::table('members')->whereBrand($brand)->whereStaff($recipient)->whereSuspended(false)->whereRole('Administrator')->lockForUpdate()->first(), 403);
            if (config('cms.mfa_enabled') === true) {
                abort_unless(DB::table('users')->whereId($recipient)->whereNotNull('mfa_secret')->exists(), 409, 'The administrator must enroll in MFA first.');
            }
            if ($propose) {
                DB::table('ownership_offers')->updateOrInsert(['workspace' => $b->workspace], compact('brand', 'actor', 'recipient') + ['expires' => now()->addDay()]);
                Scope::audit($brand, 'ownership.offered', $recipient);

                return response()->noContent();
            }
            $brands = DB::table('brands')->whereWorkspace($workspace->id)->pluck('id');
            DB::table('workspaces')->whereId($workspace->id)->update(['owner' => $recipient]);
            DB::table('members')->whereIn('brand', $brands)->whereStaff($recipient)->delete();
            DB::table('invitations')->whereIn('brand', $brands)->whereActor($workspace->owner)->whereStatus('pending')->update(['status' => 'revoked']);
            $q->delete();
            foreach ($brands as $id) {
                Scope::audit($id, 'ownership.transferred from '.$workspace->owner, $recipient);
            }
            DB::table('sessions')->whereIn('user_id', [$workspace->owner, $recipient])->delete();
            $r->session()->regenerate(true);

            return response()->noContent();
        });
    }
}
