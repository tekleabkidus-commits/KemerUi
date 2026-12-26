<?php

namespace Tests\Feature;

use App\InvitationMail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Tests\TestCase;

abstract class BrandCase extends TestCase
{
    use RefreshDatabase;

    protected $owner;

    protected $brand;

    protected $url;

    public function actingAs($user, $guard = null)
    {
        return parent::actingAs($user, $guard)->withSession(['second_factor' => $user->id, 'password_authenticated' => null]);
    }

    protected function assign(User $u, string $role)
    {
        Notification::fake();
        $this->actingAs($this->owner)->postJson($this->url.'/invitations', ['email' => $u->email, 'role' => $role, 'brand_ids' => [$this->brand]], ['Idempotency-Key' => Str::uuid()->toString()])->assertCreated();
        Notification::assertSentOnDemand(InvitationMail::class, function ($mail) use (&$token) {
            $token = $mail->token;

            return true;
        });
        $this->actingAs($u)->postJson('/api/v1/invitations/accept', ['email' => $u->email, 'token' => $token])->assertNoContent();
        $this->actingAs($this->owner);
    }

    protected function make($kind, $doc)
    {
        return $this->url.'/'.$kind.'/'.$this->postJson($this->url.'/'.$kind, ['document' => $doc, 'name' => 'Test'])->assertOk()->json('id');
    }

    protected function release($path, $extra = [], $action = 'publications')
    {
        $review = $this->getJson($path.'/impact')->assertOk()->json();
        $key = ['Idempotency-Key' => (string) Str::uuid()];
        $url = $path.'/'.$action;
        $id = $this->postJson($url, $extra + $review, $key)->assertStatus(202)->json('job_id');
        $this->postJson($url, $extra + $review, $key)->assertJsonPath('job_id', $id);
        $this->postJson($url, ['different' => 1], $key)->assertConflict();

        return $this->getJson($this->url.'/jobs/'.$id)->assertOk()->json();
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = User::factory()->create();
        $this->brand = $this->brandFor($this->owner);
        $this->url = '/api/v1/studio/brands/'.$this->brand;
    }

    protected function brandFor($u)
    {
        $w = Str::uuid()->toString();
        DB::table('workspaces')->insert(['id' => $w, 'owner' => $u->id, 'name' => 'Test']);

        return $this->actingAs($u)->postJson('/api/v1/studio/brands', ['name' => 'Test', 'workspace' => $w])->assertOk()->json('id');
    }
}
