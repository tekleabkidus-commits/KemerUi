<?php

namespace Tests\Feature;

use App\Models\User;

class BrandTest extends BrandCase
{
    public function test_scopes()
    {
        $other = $this->brandFor(User::factory()->create());
        foreach (['Editor', 'Viewer', 'Administrator', 'Publisher'] as $role) {
            $u = User::factory()->create();
            $this->actingAs($this->owner)->postJson($this->url.'/invitations', ['email' => $u->email, 'role' => $role])->assertOk();
            $this->actingAs($u)->getJson('/api/v1/session')->assertJsonCount(1, 'brands')->assertJsonPath('brands.0.role', $role);
            $this->getJson('/api/v1/brands/'.$other.'/members')->assertNotFound();
            $this->getJson($this->url.'/members')->assertStatus($role === 'Administrator' ? 200 : 403);
            $this->postJson($this->url.'/invitations', ['email' => $u->email, 'role' => 'Administrator'])->assertForbidden();
            $this->actingAs($this->owner)->deleteJson($this->url.'/members/'.$u->id)->assertNoContent();
            $this->actingAs($u)->getJson('/api/v1/brands')->assertExactJson([]);
            $this->getJson($this->url.'/pages')->assertNotFound();
            $this->postJson($this->url.'/pages')->assertNotFound();
        }
        $this->actingAs($this->owner)->deleteJson($this->url.'/members/'.$this->owner->id)->assertForbidden();
    }
}
