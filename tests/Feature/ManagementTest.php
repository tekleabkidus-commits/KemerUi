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
        $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));
        if (getenv('KEMER_TRACE_CONTRACTS') === 'yes') {
            fwrite(STDOUT, "\nVerified response status for ".$name."\n");
        }
        if ($op['status'] === 204) {
            $response->assertNoContent();
            return [];
        }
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

    public function test_reviewed_shared_publications_reject_stale_input_and_replay_exact_receipts()
    {
        foreach (['modules' => 'Module', 'footers' => 'Footer'] as $kind => $resource) {
            $base = $this->base.'/'.$kind;
            $doc = $this->doc();
            $faq = $doc->nodes[0]->content->items[0];
            $faq->question->am = 'ጥያቄ';
            $faq->answer->am = json_decode(json_encode($faq->answer->en));
            $faq->answer->am->children[0]->children[0]->text = 'መልስ';
            $created = $this->check($this->postJson($base, ['name' => $resource, 'document' => $doc], $this->key()), 'create'.$resource);
            $this->check($this->getJson($base), 'list'.$resource.'s');
            $path = $base.'/'.$created['id'];
            $this->check($this->getJson($path.'/draft'), 'get'.$resource.'Draft');
            $prior = $this->check($this->getJson($path.'/impact'), 'get'.$resource.'Impact');
            $updated = $this->check($this->putJson($path.'/draft', (array) $doc, ['If-Match' => $created['etag']]), 'put'.$resource.'Draft');
            $impact = $this->check($this->getJson($path.'/impact'), 'get'.$resource.'Impact');
            $body = ['draft_version' => $updated['version'], 'base_release_id' => $impact['base_release_id']];
            $headers = ['If-Match' => $updated['etag']] + $this->key();
            $publish = $path.'/publications';
            $this->postJson($publish, $body, $headers)->assertUnprocessable();
            $this->postJson($publish, $body + ['impact_token' => $prior['impact_token']], $headers)->assertConflict();
            $body['impact_token'] = $impact['impact_token'];
            $op = 'publish'.$resource;
            $receipt = $this->check($this->postJson($publish, $body, $headers), $op);
            (new Activate($receipt['job_id']))->handle();
            $this->check($this->getJson($receipt['status_url'])->assertJsonPath('state', 'succeeded'), 'getJob');
            $replay = $this->check($this->postJson($publish, $body, $headers), $op);
            // JSONB preserves types and values but canonicalizes object keys.
            ksort($receipt);
            ksort($replay);
            $this->assertSame($receipt, $replay);
            $this->postJson($publish, $body + ['reason' => 'Edited'], $headers)->assertConflict();
            $this->check($this->getJson($path.'/revisions')->assertJsonCount(1, 'data'), 'list'.$resource.'Revisions');
        }
        $this->assertDatabaseCount('operations', 2);
        $this->assertDatabaseCount('releases', 2);
    }

    public function test_form_settings_and_inbox_contracts()
    {
        $settings = $this->base.'/settings/draft';
        $old = $this->getJson($settings)->assertOk()->baseResponse->getData();
        $this->check($this->putJson($settings, (array) $old->settings, ['If-Match' => $old->etag]), 'replaceBrandSettingsDraft');
        $forms = $this->base.'/form-definitions';
        $doc = json_decode(file_get_contents(base_path('contracts/examples/forms/definition_draft.json')))->document;
        $created = $this->check($this->postJson($forms, ['document' => $doc, 'name' => 'Contact'], $this->key()), 'createFormDefinition');
        $path = $forms.'/'.$created['id'];
        $this->check($this->getJson($forms), 'listFormDefinitions');
        $this->check($this->getJson($path), 'getFormDefinition');
        $form = $this->check($this->patchJson($path, ['name' => 'Feedback'], ['If-Match' => $created['etag']]), 'updateFormDefinition');
        $this->check($this->getJson($path.'/draft'), 'getFormDefinitionDraft');
        $draft = $this->check($this->putJson($path.'/draft', (array) $doc, ['If-Match' => $form['etag']]), 'replaceFormDefinitionDraft');
        $impact = $this->check($this->getJson($path.'/impact'), 'getFormDefinitionImpact');
        $job = $this->check($this->postJson($path.'/publications', ['draft_version' => $draft['version'], 'base_release_id' => null, 'impact_token' => $impact['impact_token']], $this->key() + ['If-Match' => $draft['etag']]), 'publishFormDefinition');
        (new Activate($job['job_id']))->handle();
        $revisions = $this->check($this->getJson($path.'/revisions')->assertJsonCount(1, 'data'), 'listFormDefinitionRevisions');
        config(['cms.forms' => true]);
        $body = json_decode(file_get_contents(base_path('contracts/examples/forms/submission.json')), true);
        $body['submission_id'] = (string) Str::uuid();
        $body['form_revision_id'] = $revisions['data'][0]['id'];
        $this->postJson('/public/v1/forms/'.$created['id'].'/submissions', $body, ['Idempotency-Key' => $body['submission_id']])->assertSuccessful();
        $list = $this->check($this->getJson($this->base.'/submissions'), 'listSubmissions');
        $this->check($this->getJson($this->base.'/submissions/'.$list['data'][0]['id']), 'getSubmission');
    }

    public function test_page_job_cancellation_withdrawal_and_rollback_responses()
    {
        $page = $this->check($this->postJson($this->base.'/pages', ['title' => 'One', 'slug' => 'one', 'document' => $this->doc()], $this->key()), 'createPage');
        $path = $this->base.'/pages/'.$page['id'];
        $p = $this->check($this->patchJson($path, ['title' => 'Two'], ['If-Match' => $page['etag']]), 'updatePage');
        $header = ['If-Match' => $p['etag']];
        $grant = $this->check($this->postJson($path.'/previews', ['draft_version' => 2], $this->key()), 'createPagePreview');
        $this->check($this->deleteJson($this->base.'/previews/'.$grant['grant_id']), 'revokePreview');
        $this->get($grant['preview_url'])->assertNotFound();
        $publish = fn () => $this->check($this->postJson($path.'/publications', ['draft_version' => 2, 'base_release_id' => null], $header + $this->key()), 'publishPage');
        $pending = $publish();
        $this->check($this->postJson($pending['status_url'].'/cancel', [], $this->key())->assertJsonPath('state', 'cancelled'), 'cancelJob');
        $run = function ($job) {
            (new Activate($job['job_id']))->handle();

            return $this->check($this->getJson($job['status_url'])->assertJsonPath('state', 'succeeded'), 'getJob')['release_id'];
        };
        $first = $run($publish());
        $rev = $this->getJson($path.'/revisions')->assertOk()->json('data.0.id');
        $second = $run($this->check($this->postJson($path.'/rollbacks', ['base_release_id' => $first, 'revision_id' => $rev, 'acknowledge_pinned_dependencies' => true, 'reason' => 'Exercise pinning'], $this->key()), 'rollbackPage'));
        $third = $run($this->check($this->postJson($this->base.'/releases/rollbacks', ['release_id' => $first, 'base_release_id' => $second, 'reason' => 'Restore original'], $this->key()), 'rollbackRelease'));
        $run($this->check($this->postJson($path.'/archive', ['base_release_id' => $third, 'fallback' => 'unavailable'], $header + $this->key()), 'archivePage'));
        $this->get('/p/'.$page['id'])->assertNotFound();
    }

    public function test_destination_contract_and_privacy_of_denied_attempts()
    {
        $path = $this->base.'/destinations';
        $action = ['id' => 'help', 'type' => 'telegram', 'label' => ['en' => 'Help'], 'payload' => ['username' => 'example_bot']];
        $body = ['actions' => [$action]];
        $headers = ['If-Match' => '"v1"'];
        $this->put($path, $body, ['Accept' => 'application/json'])->assertStatus(415);
        $this->putJson($path, $body)->assertStatus(428);
        $this->putJson($path, ['actions' => [$action, $action]], $headers)->assertUnprocessable();
        $bad = $action;
        $bad['payload']['url'] = 'https://example.org';
        $this->putJson($path, ['actions' => [$bad]], $headers)->assertUnprocessable()->assertJsonPath('errors.0.code', 'invalid');
        $saved = $this->check($this->putJson($path, $body, $headers)->assertHeader('ETag', '"v2"'), 'putDestinations');
        $this->assertEquals($body['actions'], $saved['actions']);
        $this->putJson($path, ['actions' => []], $headers)->assertStatus(412)->assertJsonPath('current_etag', '"v2"');
        $this->assertEquals($saved, $this->getJson($path)->assertOk()->json());

        $viewer = User::factory()->create();
        $this->assign($viewer, 'Viewer');
        $this->actingAs($viewer)->putJson($path, $body, $headers)->assertForbidden();
        $this->assertDatabaseHas('audit', ['actor' => $viewer->id, 'brand' => $this->brand, 'result' => 'denied', 'event' => 'access PUT api.putDestinations', 'target' => $this->brand]);
        $outsider = User::factory()->create();
        $this->actingAs($outsider)->putJson($path, $body, $headers)->assertNotFound();
        $this->assertDatabaseHas('audit', ['actor' => $outsider->id, 'brand' => null, 'result' => 'unavailable', 'target' => 'unavailable']);
        $this->assertDatabaseMissing('audit', ['actor' => $outsider->id, 'brand' => $this->brand]);
    }

    public function test_pagination_and_staff_authorization()
    {
        $this->check($this->getJson('/api/v1/session'), 'getSession');
        $this->check($this->getJson($this->base), 'getBrand');
        \Illuminate\Support\Facades\Notification::fake();
        $this->check($this->postJson($this->base.'/invitations', ['email' => 'example@example.org', 'role' => 'editor', 'brand_ids' => [$this->brand]], $this->key()), 'createInvitation');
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
        $this->getJson('/api/v1/brands?cursor=0')->assertStatus(400);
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
        $this->check($this->deleteJson('/api/v1/session'), 'logout');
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
        $complete = "$url/uploads/$id/complete";
        $key = $this->key();
        $body = ['uploaded_size_bytes' => $size];
        Storage::move("originals/$id", "offline/$id");
        $this->postJson($complete, $body, $key)->assertStatus(503);
        $this->assertDatabaseMissing('media', ['id' => $id]);
        Storage::move("offline/$id", "originals/$id");
        $job = $this->check($this->postJson($complete, $body, $key), 'completeMediaUpload');
        $this->postJson($complete, $body, $key)->assertAccepted()->assertJsonPath('job_id', $id);
        $this->postJson($complete, ['uploaded_size_bytes' => $size + 1], $key)->assertConflict();
        (new ProcessMedia($id))->handle();
        $this->getJson($job['status_url'])->assertJsonPath('state', 'succeeded');
        $this->check($this->getJson($url), 'listMedia');
        $m = $this->check($this->getJson("$url/$id"), 'getMedia');
        $this->assertCount(3, $m['variants']);
        $this->check($this->patchJson("$url/$id", ['focal_point' => ['x' => 0.2, 'y' => 0.3]], ['If-Match' => $m['etag']]), 'updateMedia');
        $this->check($this->getJson("$url/$id/usage"), 'getMediaUsage');
        $this->actingAs($other)->getJson("$url/$id")->assertNotFound();
        $this->actingAs($this->owner);
        $headers = $this->key() + ['If-Match' => '"v2"'];
        $this->postJson("$url/$id/archive", [], ['If-Match' => '"v1"'] + $headers)->assertStatus(412);
        $this->check($this->postJson("$url/$id/archive", [], $headers), 'archiveMedia');
        $this->check($this->postJson("$url/$id/archive", [], $headers), 'archiveMedia');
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
        $this->check($this->getJson($url), 'listPlacements');
        $this->check($this->getJson("$url/$pid"), 'getPlacement');
        $placement = $this->check($this->patchJson("$url/$pid", ['name' => 'Updated'], ['If-Match' => $placement['etag']]), 'updatePlacement');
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
        $studio = $this->url.'/pages/'.$id;
        $review = $this->getJson($studio.'/impact')->assertJsonPath('disabled', true)->json();
        $this->postJson($studio.'/publications', $review, $this->key())->assertConflict();
        $stale = $this->release($studio, ['restore_delivery' => true]);
        $this->putJson($studio.'/draft', ['document' => $this->doc()], ['If-Match' => '"v2"'])->assertOk();
        (new Activate($stale['id']))->handle();
        $this->getJson($this->url.'/jobs/'.$stale['id'])->assertJsonPath('status', 'conflict');
        $this->get("/p/$id")->assertStatus(410);
        $restore = $this->release($studio, ['restore_delivery' => true]);
        $this->get("/p/$id")->assertStatus(410);
        (new Activate($restore['id']))->handle();
        $this->get("/p/$id")->assertOk();
        $this->get("/embed/pages/$id")->assertOk();
        $this->get("/embed/pages/$id?placement_id=$pid")->assertStatus(410);
        $this->getJson($manifest)->assertJsonPath('pages.0.public_id', $id);
        $this->assertDatabaseHas('audit', ['brand' => $this->brand, 'target' => $id, 'event' => 'page.delivery_restored']);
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
        $this->check($this->getJson($url), 'listConnectors');
        $this->check($this->getJson($url.'/'.$c['id']), 'getConnector');
        $this->check($this->patchJson($url.'/'.$c['id'], ['name' => 'Updated'], ['If-Match' => $c['etag']]), 'updateConnector');
        $this->postJson($url.'/'.$c['id'].'/refresh', [], $this->key())->assertConflict();
        $this->check($this->patchJson($url.'/'.$c['id'], ['enabled' => true], ['If-Match' => '"v2"']), 'updateConnector');
        $this->postJson($url.'/'.$c['id'].'/refresh', [], $this->key())->assertStatus(503)->assertJsonPath('code', 'http_503');
    }

    public function test_scheduling_time_zone_precondition_and_cancelled_job()
    {
        $p = $this->postJson($this->base.'/pages', ['title' => 'Schedule', 'slug' => 'schedule', 'document' => $this->doc()], $this->key())->assertCreated()->json();
        $url = $this->base.'/schedules';
        $run = now()->addHour()->startOfMinute();
        $data = ['target_kind' => 'page', 'target_id' => $p['id'], 'draft_version' => 1, 'expected_live_revision_id' => null, 'run_at' => $run->toIso8601String(), 'timezone' => 'Africa/Addis_Ababa', 'local_time' => $run->copy()->setTimezone('Africa/Addis_Ababa')->format('Y-m-d H:i:s')];
        $this->postJson($url, ['local_time' => '2034-02-01 00:00:00'] + $data, $this->key())->assertUnprocessable();
        $this->postJson($url, ['expected_live_revision_id' => (string) Str::uuid()] + $data, $this->key())->assertConflict();
        $key = $this->key();
        $s = $this->check($this->postJson($url, $data, $key), 'createSchedule');
        $this->postJson($url, $data, $key)->assertJsonPath('id', $s['id']);
        $this->check($this->getJson($url), 'listSchedules');
        $cancel = $url.'/'.$s['id'].'/cancel';
        $this->postJson($cancel, [], $this->key())->assertStatus(428);
        $this->postJson($cancel, [], $this->key() + ['If-Match' => '"v5"'])->assertStatus(412);
        $this->check($this->postJson($cancel, [], $this->key() + ['If-Match' => $s['etag']])->assertJsonPath('state', 'cancelled'), 'cancelSchedule');
        $this->travel(61)->minutes();
        (new Activate($s['id']))->handle();
        $this->getJson($this->base.'/jobs/'.$s['id'])->assertJsonPath('state', 'cancelled');
        $this->assertDatabaseCount('releases', 0);
    }

    public function test_template_and_dataset_document_contracts()
    {
        $templates = $this->base.'/templates';
        $template = $this->check($this->postJson($templates, ['name' => 'Example', 'kind' => 'page', 'document' => $this->doc()], $this->key()), 'createTemplate');
        $path = $templates.'/'.$template['id'];
        $this->check($this->getJson($templates), 'listTemplates');
        $this->check($this->getJson($path), 'getTemplate');
        $template = $this->check($this->patchJson($path, ['name' => 'New'], ['If-Match' => $template['etag']]), 'updateTemplate');
        $template = $this->check($this->putJson($path.'/draft', ['document' => $this->doc()], ['If-Match' => $template['etag']]), 'replaceTemplateDraft');
        $this->check($this->getJson($path.'/draft'), 'getTemplateDraft');
        $version = $this->check($this->postJson($path.'/versions', ['draft_version' => $template['version']], $this->key() + ['If-Match' => $template['etag']]), 'createTemplateVersion');
        $this->check($this->getJson($path.'/versions'), 'listTemplateVersions');
        $p = $this->check($this->postJson($this->base.'/pages', ['slug' => 'first', 'title' => 'Copy', 'template_id' => basename($path), 'template_version_id' => $version['id']], $this->key()), 'createPage');
        $this->get('/p/'.$p['id'])->assertNotFound();
        $draft = $this->getJson($this->base.'/pages/'.$p['id'].'/draft')->assertOk()->json('document');
        $this->assertNotSame($version['document']['nodes'][0]['id'], $draft['nodes'][0]['id']);
        $this->getJson($path.'/draft')->assertJsonPath('document.nodes.0.id', $version['document']['nodes'][0]['id']);
        $dataset = $this->check($this->postJson($this->base.'/datasets', ['name' => 'Rank', 'kind' => 'leaderboard'], $this->key()), 'createDataset');
        $path = $this->base.'/datasets/'.$dataset['id'];
        $this->check($this->getJson($this->base.'/datasets'), 'listDatasets');
        $this->check($this->getJson($path), 'getDataset');
        $dataset = $this->check($this->patchJson($path, ['name' => 'New'], ['If-Match' => $dataset['etag']]), 'updateDataset');
        $this->check($this->getJson($path.'/draft'), 'getDatasetDraft');
        $data = json_decode(file_get_contents(base_path('contracts/examples/datasets/leaderboard_draft.json')), true)['content'];
        $d = $this->check($this->putJson($path.'/draft', $data, ['If-Match' => $dataset['etag']]), 'replaceDatasetDraft');
        $impact = $this->check($this->getJson($path.'/impact'), 'getDatasetImpact');
        $job = $this->check($this->postJson($path.'/publications', ['draft_version' => $d['version'], 'base_release_id' => $impact['base_release_id'], 'impact_token' => $impact['impact_token']], $this->key() + ['If-Match' => $d['etag']]), 'publishDataset');
        (new Activate($job['job_id']))->handle();
        $this->check($this->getJson($path.'/snapshots')->assertJsonCount(1,'data'),'listDatasetSnapshots');
    }
}
