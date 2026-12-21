<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

abstract class BrandCase extends TestCase
{
    use RefreshDatabase;

    protected $owner;

    protected $brand;

    protected $url;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = User::factory()->create();
        $this->brand = $this->brandFor($this->owner);
        $this->url = '/api/v1/brands/'.$this->brand;
    }

    protected function brandFor($u)
    {
        $w = Str::uuid()->toString();
        DB::table('workspaces')->insert(['id' => $w, 'owner' => $u->id, 'name' => 'Test']);

        return $this->actingAs($u)->postJson('/api/v1/brands', ['name' => 'Test', 'workspace' => $w])->assertOk()->json('id');
    }
}
