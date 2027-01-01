<?php

namespace App;

use Illuminate\Session\DatabaseSessionHandler;

// Use the existing revocable session. A second remember-me token could restore
// a session after the owner revoked that device in Profile.
final class HostedOwnerSessions extends DatabaseSessionHandler
{
    protected function getDefaultPayload($data)
    {
        $payload = parent::getDefaultPayload($data);
        $user = request()->user();
        $payload['persistent_test_owner'] = $user && HostedOwner::active($user);
        $payload['persistent_login'] = StudioSignIn::persistent(request());
        request()->attributes->set('persistent_test_owner', $payload['persistent_test_owner']);
        request()->attributes->set('persistent_login', $payload['persistent_login']);

        return $payload;
    }

    protected function expired($session)
    {
        if (! parent::expired($session)) {
            return false;
        }
        if (! empty($session->persistent_login) && config('cms.persistent_sign_in') === true) {
            return ! Models\User::whereKey($session->user_id)->exists();
        }
        if (empty($session->persistent_test_owner) || $session->last_activity <= now()->subDays(HostedOwner::DAYS)->timestamp) {
            return true;
        }

        // Recheck scope before restoring an idle session after a setting or ownership change.
        $owner = Models\User::find($session->user_id);

        return ! $owner || ! HostedOwner::eligible($owner);
    }

    public function gc($lifetime): int
    {
        return $this->getQuery()
            ->where('last_activity', '<=', $this->currentTime() - $lifetime)
            ->when(config('cms.persistent_sign_in') === true, fn ($query) => $query->where('persistent_login', false))
            ->where(fn ($query) => $query->where('persistent_test_owner', false)
                ->orWhere('last_activity', '<=', now()->subDays(HostedOwner::DAYS)->timestamp))
            ->delete();
    }
}
