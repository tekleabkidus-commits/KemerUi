<?php

namespace Tests\Feature;

use App\Activate;
use App\Api\Gateway;
use App\Models\User;
use App\ProcessMedia;
use App\Provider;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Opis\JsonSchema\Errors\ErrorFormatter;
use Opis\JsonSchema\Validator;
use Symfony\Component\HttpKernel\Exception\HttpException;

class ManagementTest extends BrandCase
{
    private $base;

    private function key()
    {
        return ['Idempotency-Key' => (string) Str::uuid()];
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->base = '/api/v1/brands/'.$this->brand;
        Storage::fake();
        Queue::fake();
    }

    private function check($response, $name)
    {
        $op = config("management.operations.$name");
        $response->assertStatus($op['status'])->assertHeader('X-Request-ID');
        $error = (new Validator)->validate($response->baseResponse->getData(), Gateway::schema($op['output']))->error();
        if ($error) {
            $this->fail(json_encode((new ErrorFormatter)->format($error)).substr($response->getContent(), 0, 350));
        }

        return $response->json();
    }

    private function doc()
    {
        $doc = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $doc->footer = (object) ['mode' => 'none'];
        $doc->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json')))];

        return $doc;
    }

    public function test_pagination_and_staff_authorization()
    {
        $this->check($this->getJson('/api/v1/session'), 'getSession');
        $key = $this->key();
        $brand = ['name' => 'Second', 'slug' => 'second', 'default_locale' => 'am', 'locales' => ['en', 'am']];
        $b = $this->check($this->postJson('/api/v1/brands', $brand, $key), 'createBrand');
        $this->postJson('/api/v1/brands', $brand, $key)->assertJsonPath('id', $b['id']);
        $this->postJson('/api/v1/brands', ['slug' => 'third'] + $brand, $key)->assertConflict();
        $list = $this->check($this->getJson('/api/v1/brands?limit=1'), 'listBrands');
        $cursor = urlencode($list['page']['next_cursor']);
        $second = $this->check($this->getJson('/api/v1/brands?limit=1&cursor='.$cursor), 'listBrands');
        $this->assertNotEquals($list['data'][0]['id'], $second['data'][0]['id']);
        $this->getJson($this->base.'/pages?cursor='.$cursor)->assertStatus(400);
        $this->getJson('/api/v1/brands?limit=101')->assertUnprocessable();
        $this->getJson('/api/v1/brands?sort=id')->assertStatus(400);
        $this->check($this->patchJson($this->base, ['name' => 'Renamed'], ['If-Match' => '"v1"']), 'updateBrand');
        $u = User::factory()->create();
        $this->assign($u, 'Editor');
        $path = $this->base.'/members/'.$u->id;
        $this->check($this->getJson($this->base.'/members'), 'listMembers');
        $this->check($this->getJson($path), 'getMember');
        $this->check($this->patchJson($path, ['role' => 'viewer'], ['If-Match' => '"v1"']), 'updateMember');
        $this->actingAs($u)->getJson($path)->assertForbidden();
        $this->getJson('/api/v1/brands/'.$b['id'].'/pages')->assertNotFound();
        $this->postJson($this->base.'/pages', [])->assertForbidden();
    }

    public function test_draft_publication_preconditions_and_replay()
    {
        $url = $this->base.'/pages';
        $doc = $this->doc();
        $body = ['title' => 'Example', 'slug' => 'example', 'document' => $doc];
        $this->postJson($url, $body)->assertStatus(400);
        $this->postJson($url, ['title' => ''], $this->key())->assertUnprocessable()->assertJsonStructure(['request_id', 'errors' => [['path', 'message', 'code']]]);
        $p = $this->check($this->postJson($url, $body, $this->key()), 'createPage');
        $path = $url.'/'.$p['id'];
        $this->check($this->getJson($url), 'listPages');
        $this->check($this->getJson($path), 'getPage');
        $this->check($this->getJson($path.'/draft'), 'getPageDraft');
        $this->putJson($path.'/draft', (array) $doc)->assertStatus(428);
        $this->putJson($path.'/draft', (array) $doc, ['If-Match' => '"v0"'])->assertStatus(412)->assertJsonPath('current_etag', '"v1"');
        $p = $this->check($this->putJson($path.'/draft', (array) $doc, ['If-Match' => $p['etag']]), 'putPageDraft');
        $this->assertSame('example', $this->getJson($path)->json('slug'));
        $grant = $this->check($this->postJson($path.'/previews', ['draft_version' => 2, 'expires_in_minutes' => 5], $this->key()), 'createPagePreview');
        $this->travel(6)->minutes();
        $this->get($grant['preview_url'])->assertNotFound();
        $key = $this->key() + ['If-Match' => $p['etag']];
        $input = ['draft_version' => 2, 'base_release_id' => null];
        $job = $this->check($this->postJson($path.'/publications', $input, $key), 'publishPage');
        (new Activate($job['job_id']))->handle();
        $this->postJson($path.'/publications', $input, $key)->assertJsonPath('job_id', $job['job_id']);
        $this->postJson($path.'/publications', ['reason' => 'conflict'] + $input, $key)->assertConflict();
        $this->assertDatabaseCount('operations', 1);
        $j = $this->check($this->getJson($job['status_url']), 'getJob');
        $this->assertEquals('succeeded', $j['state']);
        $this->check($this->getJson($path.'/revisions'), 'listPageRevisions');
        $this->check($this->getJson($this->base.'/releases'), 'listReleases');
    }

    public function test_shared_settings_and_content()
    {
        $s = $this->base.'/settings';
        $draft = $this->check($this->getJson($s.'/draft'), 'getBrandSettingsDraft');
        $this->check($this->getJson($this->base.'/destinations'), 'getDestinations');
        $impact = $this->check($this->getJson($s.'/impact'), 'getBrandSettingsImpact');
        $body = ['draft_version' => 1, 'destination_version' => 1, 'impact_token' => $impact['impact_token'], 'base_release_id' => null];
        $j = $this->check($this->postJson($s.'/publications', $body, $this->key() + ['If-Match' => $draft['etag']]), 'publishBrandSettings');
        (new Activate($j['job_id']))->handle();
        $this->getJson($j['status_url'])->assertJsonPath('state', 'succeeded');
        $p = $this->base.'/modules';
        $m = $this->check($this->postJson($p, ['name' => 'FAQ', 'document' => $this->doc()], $this->key()), 'createModule');
        $this->check($this->getJson($p.'/'.$m['id'].'/draft'), 'getModuleDraft');
        $this->check($this->getJson($p.'/'.$m['id'].'/impact'), 'getModuleImpact');
        $this->check($this->getJson($this->base.'/audit-events'), 'listAuditEvents');
    }

    public function test_grant_size_processing_and_brand_boundaries()
    {
        $url = $this->base.'/media';
        $file = UploadedFile::fake()->image('img.png', 800, 500);
        $bytes = file_get_contents($file->path());
        $size = strlen($bytes);
        $g = $this->check($this->postJson($url.'/uploads', ['filename' => 'img.png', 'size_bytes' => $size, 'usage' => 'image', 'content_type' => 'image/png'], $this->key()), 'createMediaUpload');
        $id = $g['upload_id'];
        $put = fn ($data) => $this->call('PUT', $g['upload_url'], [], [], [], ['CONTENT_TYPE' => 'application/octet-stream', 'HTTP_ACCEPT' => 'application/json'], $data);
        $other = User::factory()->create();
        $this->actingAs($other);
        $put($bytes)->assertNotFound();
        $this->actingAs($this->owner);
        $put('bad')->assertUnprocessable();
        $put($bytes)->assertNoContent();
        $put($bytes)->assertConflict();
        $job = $this->check($this->postJson("$url/uploads/$id/complete", ['uploaded_size_bytes' => $size], $this->key()), 'completeMediaUpload');
        (new ProcessMedia($id))->handle();
        $this->getJson($job['status_url'])->assertJsonPath('state', 'succeeded');
        $this->check($this->getJson($url), 'listMedia');
        $m = $this->check($this->getJson("$url/$id"), 'getMedia');
        $this->assertCount(3, $m['variants']);
        $this->check($this->patchJson("$url/$id", ['focal_point' => ['x' => 0.2, 'y' => 0.3]], ['If-Match' => $m['etag']]), 'updateMedia');
        $this->check($this->getJson("$url/$id/usage"), 'getMediaUsage');
        $this->actingAs($other)->getJson("$url/$id")->assertNotFound();
        $this->actingAs($this->owner)->postJson("$url/$id/archive", [], $this->key() + ['If-Match' => '"v2"'])->assertNoContent();
    }

    public function test_public_manifest_placement_and_tombstone()
    {
        $this->withoutVite();
        $page = $this->check($this->postJson($this->base.'/pages', ['title' => 'One', 'slug' => 'one', 'document' => $this->doc()], $this->key()), 'createPage');
        $id = $page['id'];
        $path = $this->base.'/pages/'.$id;
        $headers = ['If-Match' => $page['etag']];
        $job = $this->postJson($path.'/publications', ['draft_version' => 1, 'base_release_id' => null], $headers + $this->key())->assertAccepted()->json('job_id');
        (new Activate($job))->handle();
        $manifest = '/public/v1/brands/'.$this->brand.'/manifest';
        $release = $this->getJson($manifest)->assertOk()->assertJsonPath('pages.0.public_id', $id)->json('release_id');
        $origin = 'https://host.example';
        $input = ['target_kind' => 'page', 'target_public_id' => $id, 'name' => 'Local QA', 'exact_origin' => $origin, 'placement_key' => 'one', 'capabilities' => ['resize']];
        $url = $this->base.'/placements';
        $this->postJson($url, $input, $this->key())->assertUnprocessable();
        $this->putJson($this->url.'/origins', ['origins' => [$origin]])->assertNoContent();
        $placement = $this->check($this->postJson($url, $input, $this->key()), 'createPlacement');
        $pid = $placement['id'];
        $actions = "/public/v1/placements/$pid/actions?release_id=$release";
        $this->getJson($actions, ['Origin' => 'https://wrong.example'])->assertForbidden();
        $this->getJson($actions, ['Origin' => $origin])->assertOk()->assertJsonPath('exact_origin', $origin);
        $this->get("/embed/pages/$id?placement_id=$pid")->assertOk();
        $disable = ['reason' => 'Test withdrawal', 'fallback' => 'unavailable'];
        $this->check($this->postJson("$url/$pid/disable", $disable, $this->key() + ['If-Match' => $placement['etag']]), 'disablePlacement');
        $this->get("/embed/pages/$id?placement_id=$pid")->assertStatus(410);
        $this->get("/p/$id")->assertOk();
        $this->check($this->postJson("$path/disable", $disable, $headers + $this->key()), 'disablePage');
        $this->getJson($manifest)->assertJsonCount(0, 'pages');
        $this->getJson("/public/v1/status/$id")->assertJsonPath('state', 'disabled');
        $this->get("/p/$id")->assertStatus(410);
    }

    public function test_provider_boundary_rejects_unsafe_input()
    {
        $data = json_decode(file_get_contents(base_path('contracts/examples/datasets/leaderboard_draft.json')))->content;
        $data->records[0]->observed_at = now()->subHour()->toIso8601String();
        $data->records[0]->private_id = 'not public';
        $cases = ['{' => 422, str_repeat('x', 1048577) => 413, json_encode($data) => 422, '{"kind":"agents","records":[]}' => 422];
        unset($data->records[0]->private_id);
        $data->records[] = $data->records[0];
        $cases[json_encode($data)] = 422;
        foreach ($cases as $body => $code) {
            try {
                Provider::projection($body, 'leaderboard');
                $this->fail('Unexpected source accepted');
            } catch (HttpException $e) {
                $this->assertSame($code, $e->getStatusCode());
            }
        }
        $url = $this->base.'/connectors';
        $input = ['name' => 'Boundary', 'adapter' => 'unconfigured', 'approved_endpoint' => 'https://provider.example/fixture', 'enabled' => false, 'refresh_seconds' => 60, 'max_stale_seconds' => 300, 'allowed_module_types' => ['leaderboard']];
        $this->postJson($url, $input, $this->key())->assertUnprocessable();
        config(['cms.provider_endpoints' => [$input['approved_endpoint']]]);
        $c = $this->check($this->postJson($url, $input, $this->key()), 'createConnector');
        $this->postJson($url.'/'.$c['id'].'/refresh',[],$this->key())->assertConflict();
    }
}
