<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BootstrapTest extends TestCase
{
    use RefreshDatabase;

    public function test_bootstrap()
    {
        $this->assertEquals('pgsql', config('database.default'));
        $this->artisan('cms:owner owner@example.org Kemer')->expectsQuestion('Password (minimum 14 characters)', bin2hex(random_bytes(16)))->assertSuccessful();
        $this->assertDatabaseCount('workspaces', 1);
        $this->withoutVite()->get('/')->assertOk()->assertSee('Kemer');
    }
}
