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
    protected function setUp(): void
    {
        parent::setUp();
        config(['cms.mfa_enabled' => true]);
    }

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

    public function test_factor_replacement_is_bound_to_existing_credentials_and_requires_a_working_new_factor()
    {
        $password = Str::random(25);
        $old = TOTP::generate();
        $spare = Str::random(24);
        $backup = Str::random(24);
        $this->owner->forceFill(['password' => $password, 'mfa_secret' => $old->getSecret(), 'mfa_recovery' => [hash('sha256', $spare), hash('sha256', $backup)]])->save();
        $path = '/api/v1/mfa/replacement';
        $login = ['email' => $this->owner->email, 'password' => $password];
        $this->postJson('/api/v1/session', $login)->assertOk();
        $request = ['password' => $password, 'code' => $spare];
        $this->postJson($path, $request)->assertForbidden();
        $this->postJson('/api/v1/mfa/verify', ['code' => $old->at(now()->timestamp)])->assertOk();
        $this->postJson($path, ['password' => 'wrong'] + $request)->assertForbidden();
        $this->postJson($path, ['code' => 'invalid'] + $request)->assertUnprocessable();
        $secret = $this->postJson($path, $request)->assertOk()->json('secret');
        $this->assertNotSame($secret, $old->getSecret());
        $this->postJson($path, $request)->assertUnprocessable();
        $this->putJson($path, ['code' => 'wrong'])->assertUnprocessable();
        $this->assertSame($old->getSecret(), $this->owner->fresh()->mfa_secret);
        $this->travel(11)->minutes();
        $this->putJson($path, ['code' => TOTP::createFromSecret($secret)->at(now()->timestamp)])->assertUnprocessable();
        $secret = $this->postJson($path, ['password' => $password, 'code' => $old->at(now()->timestamp)])->assertOk()->json('secret');
        $new = TOTP::createFromSecret($secret);
        $confirm = ['code' => $new->at(now()->timestamp)];
        DB::table('sessions')->insert(['id' => Str::random(40), 'payload' => 'other', 'last_activity' => now()->timestamp, 'user_id' => $this->owner->id]);
        $codes = $this->putJson($path, $confirm)->assertOk()->assertJsonCount(8, 'recovery_codes')->json('recovery_codes');
        $this->assertDatabaseMissing('sessions', ['payload' => 'other']);
        $this->assertSame($secret, $this->owner->fresh()->mfa_secret);
        $this->assertDatabaseHas('audit', ['event' => 'mfa.replaced', 'actor' => $this->owner->id]);
        $this->putJson($path, $confirm)->assertUnprocessable();
        $this->postJson('/api/v1/session', $login)->assertOk();
        $this->postJson('/api/v1/mfa/verify', ['code' => $backup])->assertUnprocessable();
        $this->postJson('/api/v1/mfa/verify', $confirm)->assertUnprocessable();
        $this->travel(31)->seconds();
        $this->postJson('/api/v1/mfa/verify', ['code' => $new->at(now()->timestamp)])->assertOk();
        $this->postJson('/api/v1/mfa/verify', ['code' => $codes[0]])->assertOk();
    }

    public function test_renewal_rotates_the_link_without_changing_scope_and_invalidates_old_links()
    {
        $admin = User::factory()->create();
        $this->assign($admin, 'Administrator');
        $email = 'invited@example.org';
        $path = $this->url.'/invitations';
        $key = fn () => ['Idempotency-Key' => (string) Str::uuid()];
        $headers = $key();
        Notification::fake();
        $id = $this->postJson($path, ['email' => $email, 'role' => 'Administrator', 'inbox' => true], $key())->assertCreated()->json('id');
        Notification::assertSentOnDemand(InvitationMail::class, function ($m) use (&$old) {
            $old = $m->token;

            return true;
        });
        $renew = $path.'/'.$id.'/renew';
        $this->actingAs($admin)->postJson($renew, [], $headers)->assertForbidden();
        $this->actingAs($this->owner)->postJson($renew)->assertStatus(400);
        $other = $this->brandFor($this->owner);
        $this->postJson("/api/v1/studio/brands/$other/invitations/$id/renew", [], $headers)->assertNotFound();
        $tamper = ['email' => 'other@example.org', 'role' => 'viewer', 'inbox' => false];
        Notification::fake();
        $next = $this->postJson($renew, $tamper, $headers)->assertCreated()->assertJsonPath('email', $email)->json('id');
        $this->postJson($renew, $tamper, $headers)->assertCreated()->assertJsonPath('id', $next);
        $this->postJson($renew, [], $key())->assertConflict();
        $this->postJson($renew, [], $headers)->assertConflict();
        Notification::assertCount(1);
        $this->assertDatabaseHas('invitations', ['id' => $next, 'role' => 'Administrator', 'email' => $email, 'inbox' => true, 'status' => 'pending']);
        $this->assertDatabaseHas('invitations', ['id' => $id, 'status' => 'revoked']);
        $this->postJson('/api/v1/invitations/accept', ['email' => $email, 'token' => $old])->assertUnprocessable();
        $this->travel(49)->hours();
        $this->getJson($path)->assertJsonFragment(['status' => 'expired']);
        $third = $this->postJson("$path/$next/renew", [], $key())->assertCreated()->assertJsonPath('status', 'pending')->json('id');
        $this->deleteJson("$path/$third")->assertNoContent();
        $this->postJson("$path/$third/renew", [], $key())->assertConflict();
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

    public function test_transfer_needs_mfa_password_active_membership_and_acceptance()
    {
        $admin = User::factory()->create();
        $this->assign($admin, 'Administrator');
        $path = $this->url.'/ownership';
        $password = Str::random(40);
        $this->owner->forceFill(compact('password'))->save();
        $admin->forceFill(compact('password'))->save();
        $body = ['password' => $password, 'recipient' => $admin->id];
        $this->actingAs($admin)->putJson($path, $body)->assertForbidden();
        $this->actingAs($this->owner)->putJson($path, $body)->assertConflict();
        $admin->mfa_secret = TOTP::generate()->getSecret();
        $admin->save();
        $this->putJson($path, ['password' => 'incorrect'] + $body)->assertForbidden();
        $this->putJson($path, $body)->assertNoContent();
        $this->actingAs($admin)->getJson($path)->assertJsonPath('recipient', $admin->id);
        $this->assertDatabaseHas('workspaces', ['owner' => $this->owner->id]);
        $this->travel(25)->hours();
        $this->postJson($path, compact('password'))->assertForbidden();
        $this->actingAs($this->owner)->putJson($path, $body)->assertNoContent();
        $this->deleteJson($path)->assertNoContent();
        $this->actingAs($admin)->postJson($path, compact('password'))->assertForbidden();
        $this->actingAs($this->owner)->putJson($path, $body)->assertNoContent();
        $this->actingAs($admin)->postJson($path, compact('password'))->assertNoContent();
        $this->getJson('/api/v1/session')->assertJsonPath('role', 'owner');
        $this->actingAs($this->owner)->getJson($this->url.'/members')->assertNotFound();
        $this->assertDatabaseHas('workspaces', ['owner' => $admin->id]);
    }

    public function test_paused_mfa_does_not_block_a_password_confirmed_reviewed_ownership_transfer()
    {
        config(['cms.mfa_enabled' => false]);
        $admin = User::factory()->create();
        $this->assign($admin, 'Administrator');
        $password = Str::random(32);
        $this->owner->forceFill(compact('password'))->save();
        $admin->forceFill(compact('password'))->save();
        $path = $this->url.'/ownership';
        $body = ['password' => $password, 'recipient' => $admin->id];
        $this->actingAs($this->owner)->putJson($path, ['password' => 'wrong'] + $body)->assertForbidden();
        $this->putJson($path, $body)->assertNoContent();
        $this->assertNull($admin->fresh()->mfa_secret);
        $this->actingAs($admin)->postJson($path, compact('password'))->assertNoContent();
        $this->assertDatabaseHas('workspaces', ['owner' => $admin->id]);
        $this->actingAs($this->owner)->getJson($this->url.'/members')->assertNotFound();
    }

    public function test_combined_permission_and_integration_opt_in()
    {
        $publisher = User::factory()->create();
        $admin = User::factory()->create();
        $this->assign($publisher, 'Publisher');
        $this->assign($admin, 'Administrator');
        $this->actingAs($publisher)->postJson($this->url.'/pages', [])->assertForbidden();
        $this->actingAs($admin)->putJson($this->url.'/origins', ['origins' => []])->assertForbidden();
        $this->getJson('/api/v1/brands/'.$this->brand.'/connectors')->assertForbidden();
        $match = ['If-Match' => '"v1"'];
        $this->actingAs($this->owner)->patchJson($this->url.'/members/'.$publisher->id, ['also_editor' => true], $match)->assertOk();
        $this->patchJson($this->url.'/members/'.$admin->id, ['integration_access' => true], $match)->assertOk();
        $this->actingAs($admin)->getJson('/api/v1/brands/'.$this->brand.'/connectors')->assertOk();
        $this->actingAs($publisher)->getJson('/api/v1/session')->assertJsonFragment(['permissions' => ['release.publish', 'draft.edit']]);
        $doc = json_decode(file_get_contents(base_path('contracts/examples/page_incomplete_draft.json')));
        $this->postJson($this->url.'/pages', ['document' => $doc, 'name' => 'Both'])->assertOk();
        $this->putJson($this->url.'/origins', ['origins' => []])->assertForbidden();
    }
}

