<?php

namespace Tests\Feature;

use App\Api\Gateway;
use Opis\JsonSchema\Validator;
use App\Models\User;
use Illuminate\Support\Str;

class ContractCoverageTest extends BrandCase
{
    private function assertError($response)
    {
        $response->assertHeader('X-Request-ID')->assertJsonPath('request_id', $response->headers->get('X-Request-ID'));
        $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));
        $this->assertTrue((new Validator)->validate($response->baseResponse->getData(), Gateway::schema(config('management.schemas.Error')))->isValid());
    }

    private function paths()
    {
        foreach (config('management.operations') as $name => $spec) {
            $path = preg_replace_callback('/\{([^}]+)\}/', fn ($m) => match ($m[1]) {
                'brandId' => $this->brand,
                'userId' => (string) $this->owner->id,
                default => (string) Str::uuid()
            }, $spec['path']);
            yield $name => [strtoupper($spec['method']), $path];
        }
    }

    public function test_all_management_operations_require_an_authenticated_session()
    {
        auth()->logout();
        foreach ($this->paths() as $name => [$method,$path]) {
            $response = $this->json($method, $path);
            $this->assertSame(401, $response->status(), $name);
            $this->assertError($response);
        }
    }

    public function test_brand_routes_check_actor_scope_before_input_or_resource_errors()
    {
        $this->actingAs(User::factory()->create());
        foreach ($this->paths() as $name => [$method,$path]) {
            if (! str_contains($path, $this->brand)) {
                continue;
            }
            $response = $this->json($method, $path);
            $this->assertSame(404, $response->status(), $name);
            $this->assertError($response);
        }
    }
}
