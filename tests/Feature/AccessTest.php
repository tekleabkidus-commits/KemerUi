<?php

namespace Tests\Feature;

use App\InvitationMail;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use OTPHP\TOTP;

class AccessTest extends BrandCase
{
    public function test_authenticated_password_is_insufficient_and_recovery_is_single_use()
    {
        $password = Str::random(32);
        $this->owner->forceFill(['password' => $password])->save();
        $login = ['email' => $this->owner->email, 'password' => $password];
        $this->postJson('/api/v1/session', $login)->assertOk();
        $this->getJson('/api/v1/session')->assertForbidden();
        $this->getJson($this->url.'/pages')->assertForbidden();
        $this->getJson('/preview/'.Str::uuid())->assertForbidden();
        $this->getJson('/api/v1/mfa')->assertJson(['required' => true, 'verified' => false, 'enrolled' => false]);
        $secret = $this->postJson('/api/v1/mfa/enroll')->assertOk()->json('secret');
        $this->postJson('/api/v1/mfa/verify', ['code' => 'wrong'])->assertUnprocessable();
        $code = TOTP::createFromSecret($secret)->at(now()->timestamp);
        $codes = $this->postJson('/api/v1/mfa/verify', compact('code'))->assertOk()->assertJsonCount(8, 'recovery_codes')->json('recovery_codes');
        $this->assertNotEquals($secret, DB::table('users')->whereId($this->owner->id)->value('mfa_secret'));
        $this->getJson('/api/v1/session')->assertOk()->assertDontSee($secret)->assertDontSee($codes[0]);
        $this->postJson('/api/v1/session', $login)->assertOk();
        $this->getJson('/api/v1/session')->assertForbidden();
        $this->postJson('/api/v1/mfa/enroll')->assertConflict();
        $this->postJson('/api/v1/mfa/verify', compact('code'))->assertUnprocessable();
        $this->postJson('/api/v1/mfa/verify', ['code' => $codes[0]])->assertOk();
        $this->getJson('/api/v1/session')->assertOk();
        $this->postJson('/api/v1/session', $login)->assertOk();
        $this->postJson('/api/v1/mfa/verify', ['code' => $codes[0]])->assertUnprocessable();
        $this->travel(31)->seconds();
        $this->postJson('/api/v1/mfa/verify', ['code' => TOTP::createFromSecret($secret)->at(now()->timestamp)])->assertOk();
        $this->getJson('/api/v1/profile')->assertOk()->assertJsonPath('remaining', 7);
    }

    private function invite($email)
    {
        Notification::fake();
        $path = $this->url.'/invitations';
        $key = ['Idempotency-Key' => (string) Str::uuid()];
        $data = ['email' => $email, 'role' => 'editor', 'brand_ids' => [$this->brand]];
        $id = $this->postJson($path, $data, $key)->assertCreated()->assertJsonPath('status', 'pending')->json('id');
        $this->postJson($path, $data, $key)->assertJsonPath('id', $id);
        $this->postJson($path, ['role' => 'viewer'] + $data, $key)->assertConflict();
        Notification::assertSentOnDemand(InvitationMail::class, function ($m) use (&$token) {
            $token = $m->token;

            return true;
        });
        Notification::assertCount(1);

        return [$id, $token];
    }

    public function test_link_lifecycle_and_email_binding()
    {
        $route = '/api/v1/invitations/accept';
        $email = 'new@example.org';
        [$id,$token] = $this->invite($email);
        $this->assertDatabaseMissing('users', compact('email'));
        $this->assertDatabaseMissing('members', ['brand' => $this->brand]);
        $this->postJson($route, ['email' => 'wrong@example.org', 'token' => $token])->assertUnprocessable();
        $this->deleteJson($this->url.'/invitations/'.$id)->assertNoContent();
        $this->postJson($route, compact('email', 'token'))->assertUnprocessable();
        [$id,$token] = $this->invite($email);
        $this->travel(49)->hours();
        $this->postJson($route, compact('email', 'token'))->assertUnprocessable();
        [$id,$token] = $this->invite($email);
        $this->postJson($route, compact('email', 'token'))->assertUnprocessable();
        $this->deleteJson('/api/v1/session')->assertNoContent();
        $password = Str::random(24);
        $this->postJson($route, compact('email', 'token', 'password') + ['password_confirmation' => $password])->assertNoContent();
        $this->postJson($route, compact('email', 'token'))->assertUnprocessable();
        $this->postJson('/api/v1/session', compact('email', 'password'))->assertOk();
        $this->getJson($this->url.'/pages')->assertOk();
        $this->getJson($this->url.'/members')->assertForbidden();
    }

    public function test_preconditions_scope_and_admin_authority()
    {
        $admin = User::factory()->create();
        $member = User::factory()->create();
        $this->assign($admin, 'Administrator');
        $this->assign($member, 'Viewer');
        $url = $this->url.'/members/'.$member->id;
        $etag = ['If-Match' => '"v1"'];
        $this->actingAs($admin)->patchJson($url, ['inbox' => true], $etag)->assertForbidden();
        $this->patchJson($url, ['role' => 'administrator'], $etag)->assertForbidden();
        $this->patchJson($url, ['brand_ids' => [(string) Str::uuid()]], $etag)->assertForbidden();
        $this->patchJson($url, ['status' => 'suspended'])->assertStatus(428);
        $this->patchJson($url, ['status' => 'suspended'], $etag)->assertOk();
        $this->patchJson($url, ['status' => 'active'], $etag)->assertStatus(412)->assertJsonPath('current_version', 2);
        $this->actingAs($member)->getJson($this->url.'/pages')->assertNotFound();
        $this->actingAs($this->owner)->patchJson($url, ['status' => 'active', 'role' => 'publisher'], ['If-Match' => '"v2"'])->assertOk();
        $this->actingAs($member)->withSession(['second_factor' => null])->getJson($this->url.'/pages')->assertForbidden();
        $this->actingAs($member)->getJson($this->url.'/pages')->assertOk();
        $this->postJson($this->url.'/invitations')->assertForbidden();
    }
}
