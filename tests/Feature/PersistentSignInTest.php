<?php

namespace Tests\Feature;

use App\HostedOwnerSessions;
use App\Models\User;
use App\Providers\AppServiceProvider;
use App\StudioAccounts;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use OTPHP\TOTP;
use Tests\TestCase;

class PersistentSignInTest extends TestCase
{
    use RefreshDatabase;

    private string $baseCookie;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cms.mfa_enabled' => false, 'cms.persistent_sign_in' => true,
            'cms.hosted_test' => false, 'cms.test_password_only_owner' => null,
            'session.driver' => 'database', 'session.lifetime' => 120, 'session.lottery' => [100, 100],
            'session.secure' => true, 'session.http_only' => true, 'session.encrypt' => true,
            'session.domain' => null, 'app.debug' => false]);
        $this->baseCookie = config('session.cookie');
        (new AppServiceProvider($this->app))->boot();
        $this->app['env'] = 'production';
        $this->withCredentials()->withoutVite();
        $this->freezeTime();
    }

    protected function tearDown(): void
    {
        $this->app['env'] = 'testing';
        parent::tearDown();
    }

    private function owner(): array
    {
        $password = Str::random(32);
        $user = User::factory()->create(compact('password'));
        $workspace = (string) Str::uuid();
        $brand = (string) Str::uuid();
        DB::table('workspaces')->insert(['id' => $workspace, 'name' => 'Session test', 'owner' => $user->id]);
        DB::table('brands')->insert(['id' => $brand, 'workspace' => $workspace, 'name' => 'Session brand', 'slug' => $brand]);

        return [$user, ['email' => $user->email, 'password' => $password], $brand];
    }

    // Carry real encrypted response cookies, not an actingAs guard, between
    // independent HTTP requests. The jar may contain several account slots.
    private function send(array &$jar, string $method, string $path, array $data = [], ?string $context = null, array $headers = []): TestResponse
    {
        Auth::forgetGuards();
        $this->app->forgetInstance('auth.driver');
        $this->app->forgetInstance('session.store');
        $this->app['session']->forgetDrivers();
        $this->defaultCookies = [];
        $this->unencryptedCookies = $jar;
        $this->defaultHeaders = ['Sec-Fetch-Site' => 'same-origin'];
        if ($context !== null) {
            $path .= (str_contains($path, '?') ? '&' : '?').'_account='.rawurlencode($context);
        }
        $response = $this->json($method, $path, $data, $headers);
        foreach ($response->headers->getCookies() as $cookie) {
            if ($cookie->getExpiresTime() > 0 && $cookie->getExpiresTime() < now()->timestamp) {
                unset($jar[$cookie->getName()]);
            } else {
                $jar[$cookie->getName()] = $cookie->getValue();
            }
        }
        $this->assertSame($this->baseCookie, config('session.cookie'), 'The default cookie configuration must be restored after each request.');

        return $response;
    }

    private function sessionId(TestResponse $response, ?string $context = null): string
    {
        return $response->getCookie(StudioAccounts::cookieName($this->baseCookie, $context))->getValue();
    }

    public function test_password_login_pauses_authenticator_without_erasing_credentials_and_can_resume_mfa(): void
    {
        [$owner, $login] = $this->owner();
        $secret = TOTP::generate()->getSecret();
        $recovery = [hash('sha256', Str::random(24))];
        $owner->forceFill(['mfa_secret' => $secret, 'mfa_recovery' => $recovery])->save();
        $jar = [];
        $slot = (string) Str::uuid();
        $response = $this->send($jar, 'POST', '/api/v1/session', $login, $slot)->assertOk();
        $this->assertDatabaseHas('sessions', ['id' => $this->sessionId($response, $slot), 'persistent_login' => true]);
        $this->send($jar, 'GET', '/api/v1/mfa', [], $slot)->assertOk()
            ->assertJson(['paused' => true, 'required' => false, 'enrolled' => true, 'verified' => false]);
        $this->send($jar, 'GET', '/api/v1/session', [], $slot)->assertOk()->assertJsonPath('mfa_verified', false);
        $this->send($jar, 'GET', '/api/v1/profile', [], $slot)->assertOk()->assertJson(['paused' => true, 'remaining' => 1]);
        foreach (['enroll', 'verify', 'replacement'] as $path) {
            $this->send($jar, 'POST', '/api/v1/mfa/'.$path, [], $slot)->assertForbidden();
        }
        $this->send($jar, 'PUT', '/api/v1/mfa/replacement', [], $slot)->assertForbidden();
        $this->assertSame($secret, $owner->fresh()->mfa_secret);
        $this->assertSame($recovery, $owner->fresh()->mfa_recovery);

        config(['cms.mfa_enabled' => true]);
        $this->send($jar, 'GET', '/api/v1/mfa', [], $slot)->assertOk()
            ->assertJson(['paused' => false, 'required' => true, 'enrolled' => true, 'verified' => false]);
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $slot)->assertForbidden();
        $this->send($jar, 'POST', '/api/v1/mfa/verify', ['code' => TOTP::createFromSecret($secret)->at(now()->timestamp)], $slot)->assertOk();
        $this->send($jar, 'GET', '/api/v1/session', [], $slot)->assertOk()->assertJsonPath('mfa_verified', true);
    }

    public function test_default_and_two_account_slots_coexist_and_logout_does_not_end_other_accounts(): void
    {
        [$first, $firstLogin] = $this->owner();
        [$second, $secondLogin] = $this->owner();
        $a = (string) Str::uuid();
        $b = (string) Str::uuid();
        $jar = [];
        $default = $this->sessionId($this->send($jar, 'POST', '/api/v1/session', $firstLogin)->assertOk());
        $firstId = $this->sessionId($this->send($jar, 'POST', '/api/v1/session', $firstLogin, $a)->assertOk(), $a);
        $secondId = $this->sessionId($this->send($jar, 'POST', '/api/v1/session', $secondLogin, $b)->assertOk(), $b);
        $this->assertCount(3, array_unique([$default, $firstId, $secondId]));
        $this->assertDatabaseCount('sessions', 3);
        foreach ([[null, $first->id], [$a, $first->id], [$b, $second->id]] as [$slot, $id]) {
            $this->send($jar, 'GET', '/api/v1/studio/session', [], $slot)->assertOk()->assertJsonPath('user.id', $id)
                ->assertJsonPath('account_context', $slot);
        }
        $this->send($jar, 'POST', '/api/v1/session', ['password' => 'wrong'] + $firstLogin, (string) Str::uuid())->assertUnprocessable();
        $this->send($jar, 'POST', '/api/v1/session', ['password' => 'wrong'] + $firstLogin, $b)->assertUnprocessable();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $b)->assertOk()->assertJsonPath('user.id', $second->id);
        $this->send($jar, 'DELETE', '/api/v1/session', [], $b)->assertNoContent();
        $this->assertDatabaseMissing('sessions', ['id' => $secondId]);
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $b)->assertUnauthorized();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $a)->assertOk()->assertJsonPath('user.id', $first->id);
        $this->send($jar, 'GET', '/api/v1/studio/session')->assertOk()->assertJsonPath('user.id', $first->id);
        $this->assertSame([], array_values(array_filter(array_keys($jar), fn ($name) => str_starts_with($name, 'remember_'))));
    }

    public function test_slot_selectors_do_not_grant_access_or_accept_a_cookie_from_another_namespace(): void
    {
        [$owner, $login] = $this->owner();
        $a = (string) Str::uuid();
        $b = (string) Str::uuid();
        $jar = [];
        $this->send($jar, 'POST', '/api/v1/session', $login, $a)->assertOk();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $b)->assertUnauthorized();
        $this->send($jar, 'GET', '/api/v1/studio/session')->assertUnauthorized();
        $forged = [StudioAccounts::cookieName($this->baseCookie, $b) => $jar[StudioAccounts::cookieName($this->baseCookie, $a)]];
        $this->send($forged, 'GET', '/api/v1/studio/session', [], $b)->assertUnauthorized();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], null, ['X-Studio-Account' => $a])->assertOk()->assertJsonPath('user.id', $owner->id);
        $this->send($jar, 'GET', '/api/v1/studio/session', [], strtoupper($a), ['X-Studio-Account' => $a])->assertOk()->assertJsonPath('account_context', $a);
        foreach (['_account=bad', '_account=', '_account%5B%5D='.$a] as $query) {
            $this->send($jar, 'GET', '/api/v1/studio/session?'.$query)->assertBadRequest();
        }
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $a, ['X-Studio-Account' => $b])->assertBadRequest();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], 'default', ['X-Studio-Account' => $a])->assertBadRequest();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], null, ['X-Studio-Account' => 'not-a-slot'])->assertBadRequest();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $a)->assertOk()->assertJsonPath('user.id', $owner->id);
    }

    public function test_persistent_cookie_renews_and_server_gc_preserves_marked_sessions_without_an_idle_timeout(): void
    {
        [$owner, $login] = $this->owner();
        $jar = [];
        $response = $this->send($jar, 'POST', '/api/v1/session', $login)->assertOk();
        $id = $this->sessionId($response);
        $cookie = $response->getCookie($this->baseCookie);
        $this->assertTrue($cookie->isSecure() && $cookie->isHttpOnly());
        $this->assertSame('lax', $cookie->getSameSite());
        $this->assertSame(now()->addDays(365)->timestamp, $cookie->getExpiresTime());
        $this->travel(300)->days();
        $response = $this->send($jar, 'GET', '/api/v1/studio/session')->assertOk();
        $this->assertSame(now()->addDays(365)->timestamp, $response->getCookie($this->baseCookie)->getExpiresTime());
        $this->travel(100)->days();
        $this->send($jar, 'GET', '/api/v1/studio/session')->assertOk()->assertJsonPath('user.id', $owner->id);
        // The still-current browser cookie remains valid even when server idle
        // bookkeeping is old. This deliberately does not simulate retaining an
        // expired browser cookie for years.
        DB::table('sessions')->whereId($id)->update(['last_activity' => now()->subYears(3)->timestamp]);
        DB::table('sessions')->insert(['id' => Str::random(40), 'payload' => 'anonymous', 'last_activity' => now()->subDay()->timestamp]);
        $handler = new HostedOwnerSessions(DB::connection(), 'sessions', 120, $this->app);
        $this->assertSame(1, $handler->gc(7200));
        $this->assertDatabaseHas('sessions', ['id' => $id, 'persistent_login' => true]);
        $this->send($jar, 'GET', '/api/v1/studio/session')->assertOk();
        $this->send($jar, 'DELETE', '/api/v1/session')->assertNoContent();
        $this->assertDatabaseMissing('sessions', ['id' => $id]);
        $this->send($jar, 'GET', '/api/v1/studio/session')->assertUnauthorized();
    }

    public function test_anonymous_failed_password_and_unfinished_mfa_sessions_keep_normal_expiry(): void
    {
        [$owner, $login] = $this->owner();
        $jar = [];
        $failed = $this->send($jar, 'POST', '/api/v1/session', ['password' => 'wrong'] + $login)->assertUnprocessable();
        $failedId = $this->sessionId($failed);
        $this->assertSame(now()->addHours(2)->timestamp, $failed->getCookie($this->baseCookie)->getExpiresTime());
        $this->assertDatabaseHas('sessions', ['id' => $failedId, 'persistent_login' => false]);
        config(['cms.mfa_enabled' => true]);
        $pending = $this->send($jar, 'POST', '/api/v1/session', $login)->assertOk();
        $id = $this->sessionId($pending);
        $this->assertDatabaseHas('sessions', ['id' => $id, 'user_id' => $owner->id, 'persistent_login' => false]);
        $this->assertSame(now()->addHours(2)->timestamp, $pending->getCookie($this->baseCookie)->getExpiresTime());
        $this->send($jar, 'GET', '/api/v1/studio/session')->assertForbidden();
        $this->travel(3)->hours();
        $this->send($jar, 'GET', '/api/v1/studio/session')->assertUnauthorized();
    }

    public function test_revoking_a_device_preserves_other_devices_and_other_accounts(): void
    {
        [$owner, $login] = $this->owner();
        [$other, $otherLogin] = $this->owner();
        $a = (string) Str::uuid();
        $b = (string) Str::uuid();
        $c = (string) Str::uuid();
        $jar = [];
        $first = $this->sessionId($this->send($jar, 'POST', '/api/v1/session', $login, $a)->assertOk(), $a);
        $second = $this->sessionId($this->send($jar, 'POST', '/api/v1/session', $login, $b)->assertOk(), $b);
        $third = $this->sessionId($this->send($jar, 'POST', '/api/v1/session', $otherLogin, $c)->assertOk(), $c);
        $this->send($jar, 'DELETE', '/api/v1/sessions/'.hash('sha256', $third), [], $b)->assertNotFound();
        $this->send($jar, 'DELETE', '/api/v1/sessions/'.hash('sha256', $second), [], $b)->assertNotFound();
        $this->send($jar, 'DELETE', '/api/v1/sessions/'.hash('sha256', $first), [], $b)->assertNoContent();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $a)->assertUnauthorized();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $b)->assertOk()->assertJsonPath('user.id', $owner->id);
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $c)->assertOk()->assertJsonPath('user.id', $other->id);
    }

    public function test_password_reset_revokes_every_session_of_that_account_only(): void
    {
        [$owner, $login] = $this->owner();
        [$other, $otherLogin] = $this->owner();
        $a = (string) Str::uuid();
        $b = (string) Str::uuid();
        $c = (string) Str::uuid();
        $jar = [];
        $this->send($jar, 'POST', '/api/v1/session', $login, $a)->assertOk();
        $this->send($jar, 'POST', '/api/v1/session', $login, $b)->assertOk();
        $this->send($jar, 'POST', '/api/v1/session', $otherLogin, $c)->assertOk();
        $password = Str::random(32);
        $this->send($jar, 'POST', '/api/v1/recovery', ['email' => $owner->email, 'token' => Password::createToken($owner),
            'password' => $password, 'password_confirmation' => $password], $a)->assertOk();
        $this->assertSame(0, DB::table('sessions')->whereUserId($owner->id)->count());
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $a)->assertUnauthorized();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $b)->assertUnauthorized();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $c)->assertOk()->assertJsonPath('user.id', $other->id);
    }

    public function test_direct_password_change_invalidates_the_retained_session_proof(): void
    {
        [$owner, $login] = $this->owner();
        $jar = [];
        $slot = (string) Str::uuid();
        $this->send($jar, 'POST', '/api/v1/session', $login, $slot)->assertOk();
        $owner->forceFill(['password' => Str::random(32)])->save();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $slot)->assertUnauthorized();
        $this->send($jar, 'GET', '/api/v1/studio/session', [], $slot)->assertUnauthorized();
    }

    public function test_account_context_keeps_csrf_proofs_separate(): void
    {
        [$owner, $login] = $this->owner();
        [$other, $otherLogin] = $this->owner();
        $a = (string) Str::uuid();
        $b = (string) Str::uuid();
        $jar = [];
        $this->send($jar, 'POST', '/api/v1/session', $login, $a)->assertOk();
        $this->send($jar, 'POST', '/api/v1/session', $otherLogin, $b)->assertOk();
        $htmlA = $this->send($jar, 'GET', '/admin', [], $a)->assertOk()->getContent();
        $htmlB = $this->send($jar, 'GET', '/admin', [], $b)->assertOk()->getContent();
        preg_match('/name="csrf-token" content="([^"]+)"/', $htmlA, $matchesA);
        preg_match('/name="csrf-token" content="([^"]+)"/', $htmlB, $matchesB);
        $this->assertNotEmpty($matchesA[1]);
        $this->assertNotEmpty($matchesB[1]);
        $this->assertNotSame($matchesA[1], $matchesB[1]);
        $fields = ['name' => 'Changed by own tab', 'language' => 'en', 'timezone' => 'Africa/Addis_Ababa', 'reduce_motion' => false];
        $this->send($jar, 'PATCH', '/api/v1/profile', $fields, $b,
            ['Sec-Fetch-Site' => 'cross-site', 'X-CSRF-TOKEN' => $matchesA[1]])->assertStatus(419);
        $this->send($jar, 'PATCH', '/api/v1/profile', $fields, $b,
            ['Sec-Fetch-Site' => 'cross-site', 'X-CSRF-TOKEN' => $matchesB[1]])->assertOk();
        $this->assertSame('Changed by own tab', $other->fresh()->name);
        $this->assertNotSame('Changed by own tab', $owner->fresh()->name);
        $this->send($jar, 'PATCH', '/api/v1/profile', ['name' => 'First tab'] + $fields, $a,
            ['Sec-Fetch-Site' => 'cross-site', 'X-CSRF-TOKEN' => $matchesA[1]])->assertOk();
    }

    public function test_private_media_and_preview_urls_use_the_selected_account(): void
    {
        [$owner, $login, $brand] = $this->owner();
        [, $otherLogin] = $this->owner();
        $a = (string) Str::uuid();
        $b = (string) Str::uuid();
        $jar = [];
        $this->send($jar, 'POST', '/api/v1/session', $login, $a)->assertOk();
        $this->send($jar, 'POST', '/api/v1/session', $otherLogin, $b)->assertOk();
        Storage::fake();
        $media = (string) Str::uuid();
        DB::table('media')->insert(['id' => $media, 'brand' => $brand, 'name' => 'Private sample', 'state' => 'ready',
            'variants' => json_encode([['file' => 1, 'type' => 'image/png']])]);
        Storage::put("variants/$media/1", 'private synthetic bytes');
        $this->send($jar, 'GET', "/media/$media/1", [], $a)->assertOk();
        $this->send($jar, 'GET', "/media/$media/1", [], $b)->assertNotFound();
        $this->send($jar, 'GET', "/media/$media/1")->assertNotFound();
        $grant = (string) Str::uuid();
        $snapshot = (object) ['document' => (object) ['nodes' => [], 'locales' => ['en'], 'default_locale' => 'en', 'settings' => (object) []]];
        DB::table('previews')->insert(['id' => $grant, 'brand' => $brand, 'actor' => $owner->id,
            'snapshot' => json_encode($snapshot), 'expires' => now()->addHour()]);
        $this->send($jar, 'GET', '/preview/'.$grant, [], $a)->assertOk();
        $this->send($jar, 'GET', '/preview/'.$grant, [], $b)->assertNotFound();
        $this->send($jar, 'GET', '/preview/'.$grant)->assertUnauthorized();
    }
}
