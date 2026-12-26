<?php

namespace Tests\Feature;

use Dotenv\Dotenv;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class CloudTest extends TestCase
{
    use RefreshDatabase;

    public function test_cloud_settings_reject_queue_substitution_and_live_collection()
    {
        $env = Dotenv::parse(file_get_contents(base_path('deploy/cloud.env.example')));
        $framework = base_path('vendor/laravel/framework');
        $sources = [...glob(config_path('*.php')), ...glob($framework.'/config/*.php'),
            $framework.'/src/Illuminate/Foundation/CloudBootstrapper.php'];
        $config = implode('', array_map('file_get_contents', $sources));
        foreach (array_keys($env) as $name) {
            $this->assertStringContainsString("'".$name."'", $config);
        }
        $this->assertSame('redis', $env['QUEUE_CONNECTION']);
        $this->assertSame('false', $env['CMS_FORMS_ENABLED']);
        $this->assertArrayNotHasKey('APP_KEY', $env);
        config(['queue.default' => 'cloud', 'cms.forms' => true]);
        $this->artisan('cms:cloud-test', ['--wiring' => true])
            ->expectsOutput('FAIL Redis default queue and shared cache')
            ->expectsOutput('FAIL Collection, outbound mail, purge and providers off')
            ->assertFailed();
    }

    public function test_first_owner_is_scoped_single_use_and_requires_mfa()
    {
        $origin = 'https://studio.example.org';
        $email = 'test@example.org';
        $password = Str::random(32);
        $args = compact('origin', 'email') + ['workspace' => 'Synthetic'];
        config(['cms.hosted_test' => true, 'app.url' => $origin, 'session.secure' => true,
            'app.debug' => false, 'hashing.bcrypt.rounds' => 12, 'cms.mfa_enabled' => true]);
        $prior = $_SERVER['CMS_OWNER_VERIFIER'] ?? null;
        try {
            $_SERVER['CMS_OWNER_VERIFIER'] = base64_encode(password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]));
            $this->artisan('cms:first-owner', $args)->assertFailed();
            $this->app['env'] = 'staging';
            $this->artisan('cms:first-owner', ['origin' => 'https://another.example.org'] + $args)->assertFailed();
            $this->assertDatabaseCount('users', 0);
            $this->artisan('cms:first-owner', $args)->assertSuccessful();
            $this->artisan('cms:first-owner', ['email' => 'second@example.org'] + $args)->assertFailed();
        } finally {
            $this->app['env'] = 'testing';
            unset($_SERVER['CMS_OWNER_VERIFIER']);
            if ($prior !== null) {
                $_SERVER['CMS_OWNER_VERIFIER'] = $prior;
            }
        }
        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseCount('workspaces', 1);
        $this->postJson('/api/v1/session', compact('email', 'password'))->assertOk();
        $this->getJson('/api/v1/mfa')->assertJson(['required' => true, 'verified' => false, 'enrolled' => false]);
        $this->getJson('/api/v1/studio/session')->assertForbidden();
    }
}

