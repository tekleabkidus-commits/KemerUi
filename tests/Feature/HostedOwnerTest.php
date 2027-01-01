<?php

namespace Tests\Feature;

use App\HostedOwnerSessions;
use App\Models\User;
use App\Providers\AppServiceProvider;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use OTPHP\TOTP;
use Tests\TestCase;

class HostedOwnerTest extends TestCase
{
    use RefreshDatabase;

    private function setupOwner(): array
    {
        $email = 'owner@example.org';
        $password = Str::random(32);
        $owner = User::factory()->create(compact('email', 'password'));
        DB::table('workspaces')->insert(['id' => Str::uuid(), 'owner' => $owner->id, 'name' => 'Test']);
        config(['session.driver' => 'database', 'session.lifetime' => 120, 'session.lottery' => [100, 100],
            'session.secure' => true, 'session.http_only' => true, 'session.encrypt' => true, 'session.domain' => null,
            'app.debug' => false, 'cms.hosted_test' => true, 'cms.test_password_only_owner' => $email,
            'cms.mfa_enabled' => true, 'cms.persistent_sign_in' => false]);
        $this->app['env'] = 'staging';
        (new AppServiceProvider($this->app))->boot();
        $this->withCredentials()->withHeader('Sec-Fetch-Site', 'same-origin');
        $this->freezeTime();

        return [$owner, compact('email', 'password')];
    }

    // Make each browser request load a new guard and encrypted store from the actual cookie.
    private function browser(?string $id = null): void
    {
        Auth::forgetGuards();
        $this->app->forgetInstance('auth.driver');
        $this->app->forgetInstance('session.store');
        $this->app['session']->forgetDrivers();
        $this->defaultCookies = $id ? [config('session.cookie') => $id] : [];
    }

    protected function tearDown(): void
    {
        $this->app['env'] = 'testing';
        parent::tearDown();
    }

    public function test_owner_password_session_renews_across_idle_time_and_ends_on_logout()
    {
        [$owner, $login] = $this->setupOwner();
        $secret = TOTP::generate()->getSecret();
        $owner->forceFill(['mfa_secret' => $secret, 'mfa_recovery' => [hash('sha256', 'spare')]])->save();
        $this->browser();
        $this->postJson('/api/v1/session', ['password' => 'wrong'] + $login)->assertUnprocessable();
        $this->getJson('/api/v1/studio/session')->assertUnauthorized();
        $this->browser();
        $cookie = $this->postJson('/api/v1/session', $login)->assertOk()->getCookie(config('session.cookie'));
        $this->assertInstanceOf(HostedOwnerSessions::class, $this->app['session']->driver()->getHandler());
        $this->assertTrue($cookie->isSecure() && $cookie->isHttpOnly());
        $this->assertSame(now()->addDays(365)->timestamp, $cookie->getExpiresTime());
        $id = $cookie->getValue();
        $this->assertDatabaseHas('sessions', ['id' => $id, 'user_id' => $owner->id, 'persistent_test_owner' => true]);
        $this->travel(300)->days();
        $this->browser($id);
        $status = $this->getJson('/api/v1/mfa')->assertOk()
            ->assertJson(['paused' => true, 'required' => false, 'enrolled' => true, 'verified' => false]);
        $this->assertSame(now()->addDays(365)->timestamp, $status->getCookie(config('session.cookie'))->getExpiresTime());
        $this->assertDatabaseCount('sessions', 1);
        $this->browser($id);
        $this->getJson('/api/v1/profile')->assertOk()->assertJson(['paused' => true, 'remaining' => 1]);
        foreach (['enroll', 'verify', 'replacement'] as $path) {
            $this->browser($id);
            $this->postJson('/api/v1/mfa/'.$path)->assertForbidden();
        }
        $this->assertSame($secret, $owner->fresh()->mfa_secret);
        $this->travel(100)->days();
        $this->browser($id);
        $this->getJson('/api/v1/studio/session')->assertOk();
        $this->browser($id);
        $this->deleteJson('/api/v1/session')->assertNoContent();
        $this->assertDatabaseMissing('sessions', ['id' => $id]);
        $this->browser($id);
        $this->getJson('/api/v1/studio/session')->assertUnauthorized();
    }

    public function test_other_accounts_old_sessions_and_production_cannot_use_the_exception()
    {
        [$owner, $login] = $this->setupOwner();
        $other = User::factory()->create(['password' => $login['password']]);
        DB::table('workspaces')->insert(['id' => Str::uuid(), 'owner' => $other->id, 'name' => 'Other']);
        $this->browser();
        $cookie = $this->postJson('/api/v1/session', ['email' => $other->email] + $login)->assertOk()->getCookie(config('session.cookie'));
        $this->assertSame(now()->addHours(2)->timestamp, $cookie->getExpiresTime());
        $this->browser($cookie->getValue());
        $this->getJson('/api/v1/studio/session')->assertForbidden();
        $this->travel(3)->hours();
        $this->browser($cookie->getValue());
        $this->getJson('/api/v1/studio/session')->assertUnauthorized();

        config(['cms.test_password_only_owner' => '']);
        $this->browser();
        $id = $this->postJson('/api/v1/session', $login)->assertOk()->getCookie(config('session.cookie'))->getValue();
        config(['cms.test_password_only_owner' => $owner->email]);
        $this->browser($id);
        $this->getJson('/api/v1/studio/session')->assertForbidden();
        $this->browser();
        $id = $this->postJson('/api/v1/session', $login)->assertOk()->getCookie(config('session.cookie'))->getValue();
        $this->browser($id);
        $this->getJson('/api/v1/studio/session')->assertOk();
        config(['cms.hosted_test' => false]);
        $this->browser($id);
        $this->getJson('/api/v1/studio/session')->assertForbidden();
        config(['cms.hosted_test' => true]);
        $this->app['env'] = 'production';
        $this->browser($id);
        $this->getJson('/api/v1/studio/session')->assertForbidden();
        $this->browser();
        $cookie = $this->postJson('/api/v1/session', $login)->assertOk()->getCookie(config('session.cookie'));
        $this->assertSame(now()->addHours(2)->timestamp, $cookie->getExpiresTime());
        $this->browser($cookie->getValue());
        $this->getJson('/api/v1/mfa')->assertJson(['required' => true, 'verified' => false]);
    }

    public function test_revoking_another_device_ends_only_that_session()
    {
        [, $login] = $this->setupOwner();
        $this->browser();
        $first = $this->postJson('/api/v1/session', $login)->assertOk()->getCookie(config('session.cookie'))->getValue();
        $this->browser();
        $second = $this->postJson('/api/v1/session', $login)->assertOk()->getCookie(config('session.cookie'))->getValue();
        $this->browser($second);
        $this->deleteJson('/api/v1/sessions/'.hash('sha256', $first))->assertNoContent();
        $this->browser($first);
        $this->getJson('/api/v1/studio/session')->assertUnauthorized();
        $this->browser($second);
        $this->getJson('/api/v1/studio/session')->assertOk();
        $this->travel(366)->days();
        $this->browser($second);
        $this->getJson('/api/v1/studio/session')->assertUnauthorized();
    }
}

