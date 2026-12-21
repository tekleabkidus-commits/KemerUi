<?php

namespace Tests\Feature;

use App\Api\Gateway;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Opis\JsonSchema\Validator;

class ContractCoverageTest extends BrandCase
{
    private function assertError($response)
    {
        $response->assertHeader('X-Request-ID')->assertJsonPath('request_id', $response->headers->get('X-Request-ID'));
        $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));
        $this->assertTrue((new Validator)->validate($response->baseResponse->getData(), Gateway::schema(config('management.schemas.Error')))->isValid());
    }

    public function test_public_api_errors_keep_json_and_request_id_even_with_a_browser_accept_header()
    {
        $id = (string) Str::uuid();
        foreach (["/public/v1/brands/$id/manifest", "/public/v1/placements/$id/actions", '/public/v1/status/bad-id'] as $url) {
            $response = $this->get($url, ['Accept' => 'text/html']);
            $response->assertNotFound()->assertHeader('Content-Type', 'application/json');
            $this->assertError($response);
        }
        $this->get('/p/'.$id, ['Accept' => 'text/html'])->assertNotFound()->assertHeader('Content-Type', 'text/html; charset=utf-8');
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

    public function test_malformed_data_is_rejected_before_any_management_write()
    {
        foreach ($this->paths() as $name => [$method, $path]) {
            if (! config("management.operations.$name.input")) {
                continue;
            }
            $request = $this->call($method, $path, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], '{"truncated":');
            $this->assertSame(400, $request->status(), $name);
            $this->assertError($request);
        }
        $this->assertDatabaseCount('api_requests', 0);
        $this->assertDatabaseCount('operations', 0);
    }

    public function test_receipts_check_current_authority_and_errors_follow_the_contract()
    {
        $actor = User::factory()->create();
        $this->assign($actor, 'Editor');
        $this->actingAs($actor);
        $path = '/api/v1/brands/'.$this->brand.'/pages';
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json')))];
        $body = ['title' => 'New page', 'slug' => 'new-page', 'document' => $page];
        $headers = ['Idempotency-Key' => (string) Str::uuid()];
        $this->assertError($this->postJson($path, $body)->assertStatus(400));
        $this->assertError($this->post($path, ['title' => 'Page'], ['Accept' => 'application/json'])->assertStatus(415));
        $this->assertError($this->postJson($path, ['title' => ''], $headers)->assertStatus(422));
        $saved = $this->postJson($path, $body, $headers)->assertCreated()->json();
        $this->assertError($this->postJson($path, ['title' => 'Other'] + $body, $headers)->assertStatus(409));
        $draft = $path.'/'.$saved['id'].'/draft';
        $this->assertError($this->putJson($draft, (array) $page)->assertStatus(428));
        $this->assertError($this->putJson($draft, (array) $page, ['If-Match' => '"v0"'])->assertStatus(412)->assertJsonPath('current_etag', '"v1"'));
        $membership = DB::table('members')->whereBrand($this->brand)->whereStaff($actor->id);
        $membership->update(['role' => 'Viewer']);
        $this->assertError($this->postJson($path, $body, $headers)->assertForbidden());
        $this->assertDatabaseHas('audit', ['actor' => $actor->id, 'brand' => $this->brand, 'event' => 'access POST api.createPage', 'result' => 'denied']);
        $membership->update(['suspended' => true]);
        $this->assertError($this->postJson($path, $body, $headers)->assertNotFound());
        $this->assertDatabaseHas('audit', ['actor' => $actor->id, 'brand' => null, 'result' => 'unavailable', 'target' => 'unavailable']);
        $membership->update(['suspended' => false, 'role' => 'Editor']);
        $this->postJson($path, $body, $headers)->assertCreated()->assertJsonPath('id', $saved['id']);
        $this->assertSame(1, DB::table('documents')->whereBrand($this->brand)->whereKind('pages')->count());
    }
}
