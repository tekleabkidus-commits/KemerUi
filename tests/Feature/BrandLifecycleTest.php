<?php

namespace Tests\Feature;

use App\Activate;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class BrandLifecycleTest extends BrandCase
{
    private function plan()
    {
        return $this->getJson($this->url.'/archive-review')->assertOk()->json() + [
            'password' => 'password', 'withdrawal' => 'unavailable', 'cancel_pending' => true,
        ];
    }

    public function test_only_owner_with_explicit_current_plan_can_archive()
    {
        $other = User::factory()->create();
        $this->assign($other, 'Administrator');
        $plan = $this->plan();
        $archive = $this->url.'/archive';
        $this->actingAs($other)->getJson($archive.'-review')->assertForbidden();
        $this->postJson($archive, $plan)->assertForbidden();
        $this->actingAs($this->owner)->postJson($archive, ['password' => 'wrong'] + $plan)->assertForbidden();
        $this->postJson($archive, ['cancel_pending' => false] + $plan)->assertUnprocessable();
        $this->postJson($archive, ['withdrawal' => 'other'] + $plan)->assertUnprocessable();
        $second = $this->brandFor($this->owner);
        $this->postJson('/api/v1/studio/brands/'.$second.'/archive', $plan)->assertConflict();
        $this->postJson($archive, $plan)->assertNoContent();
        $this->getJson('/api/v1/studio/session')->assertJsonCount(1, 'brands')->assertJsonPath('brands.0.id', $second)->assertJsonPath('archived.0.id', $this->brand);
        $this->actingAs($other)->getJson('/api/v1/studio/session')->assertJsonCount(0, 'archived');
        $this->postJson($this->url.'/restore', ['version' => 2, 'password' => 'password'])->assertNotFound();
        $this->actingAs($this->owner)->postJson($this->url.'/restore', ['version' => 1, 'password' => 'password'])->assertConflict();
    }

    public function test_review_race_cancelled_jobs_withdrawal_and_private_restoration()
    {
        Storage::fake();
        $this->withoutVite();
        $viewer = User::factory()->create();
        $this->assign($viewer, 'Viewer');
        Notification::fake();
        $this->postJson($this->url.'/invitations', ['email' => 'pending@example.org', 'role' => 'Viewer'], ['Idempotency-Key' => (string) Str::uuid()])->assertCreated();
        $this->putJson($this->url.'/origins', ['origins' => ['https://host.example']])->assertNoContent();
        $asset = $this->postJson($this->url.'/media/uploads', ['file' => UploadedFile::fake()->image('banner.png', 480, 270)])->assertOk()->json('id');
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $page = $load('page_shared_bindings');
        $hero = $load('modules/M01_hero');
        $hero->content->image->asset_id = $asset;
        unset($hero->content->image->variant_id);
        $module = $this->make('modules', $hero);
        $settings = $this->getJson($this->url.'/settings/draft')->json();
        $settings['document']['locales'] = ['en'];
        $this->putJson($this->url.'/settings/draft', $settings, ['If-Match' => '"v1"'])->assertOk();
        $this->assertSame('published', $this->release($this->url.'/settings/'.$settings['id'])['status']);
        $this->assertSame('published', $this->release($module)['status']);
        $page->nodes = [$hero];
        $path = $this->make('pages', $page);
        $id = basename($path);
        $stale = $this->plan();
        $release = $this->release($path)['release'];
        $archive = $this->url.'/archive';
        $this->postJson($archive, $stale)->assertConflict();
        $preview = $this->postJson($path.'/previews')->assertOk()->json('url');
        $manifest = '/public/v1/brands/'.$this->brand.'/manifest';
        $placement = (string) Str::uuid();
        DB::table('integrations')->insert(['id' => $placement, 'brand' => $this->brand, 'kind' => 'placements', 'settings' => json_encode(['target_kind' => 'page', 'placement_key' => 'header', 'exact_origin' => 'https://host.example', 'target_public_id' => $id, 'capabilities' => ['resize']]), 'state' => 'active']);
        $routes = ["/p/$id", "/embed/pages/$id", '/embed/modules/'.basename($module), $manifest, $preview];
        $actions = "/public/v1/placements/$placement/actions?release_id=$release";
        $media = "/media/$asset/320";
        $previous = $this->plan();
        Queue::fake();
        $scheduled = $this->release($path, ['scheduled_at' => now()->addDay()->toIso8601String()]);
        $queued = $this->release($module);
        $this->postJson($archive, $previous)->assertConflict();
        foreach ([...$routes, $actions, $media] as $route) {
            $this->assertSame(200, $this->get($route)->getStatusCode(), $route);
        }
        $plan = $this->plan();
        $this->assertCount(2, $plan['jobs']);
        $this->assertCount(3, $plan['resources']);
        $this->assertSame('header', $plan['placements'][0]['key']);
        $this->postJson($archive, $plan)->assertNoContent();
        foreach ([$queued, $scheduled] as $job) {
            (new Activate($job['id']))->handle();
            $this->assertDatabaseHas('operations', ['id' => $job['id'], 'status' => 'cancelled']);
        }
        $this->assertDatabaseHas('invitations', ['email' => 'pending@example.org', 'status' => 'revoked']);
        $this->assertDatabaseHas('members', ['staff' => $viewer->id, 'suspended' => true]);
        $this->assertDatabaseHas('integrations', ['id' => $placement, 'state' => 'disabled']);
        $this->assertDatabaseHas('brands', ['id' => $this->brand, 'live' => null, 'origins' => '[]']);
        $this->assertDatabaseCount('releases', 3);
        $this->getJson($this->url.'/workspace')->assertNotFound();
        $this->getJson('/api/v1/brands/'.$this->brand)->assertNotFound();
        $this->getJson("/public/v1/status/$id")->assertJsonPath('state', 'unavailable');
        $this->getJson($actions)->assertGone();
        foreach ([...$routes, $media] as $route) {
            $this->get($route)->assertNotFound();
        }
        $this->postJson($this->url.'/restore', ['version' => 2, 'password' => 'password'])->assertNoContent();
        $this->getJson($path.'/draft')->assertOk();
        $this->getJson($this->url.'/releases')->assertJsonCount(3, 'releases')->assertJsonPath('live', null);
        $this->get($media)->assertOk()->assertHeader('Cache-Control', 'no-store, private');
        foreach ($routes as $route) {
            $this->get($route)->assertNotFound();
        }
        $this->actingAs($viewer)->getJson($this->url.'/workspace')->assertNotFound();
        $this->actingAs(User::factory()->create())->get($media)->assertNotFound();
        $this->actingAs($this->owner);
        $republish = $this->release($path);
        (new Activate($republish['id']))->handle();
        $this->get("/p/$id")->assertOk();
        $this->actingAs($viewer)->get($media)->assertOk();
        $this->assertDatabaseHas('audit', ['brand' => $this->brand, 'event' => 'brand.restore.draft']);
    }

    public function test_placement_and_event_writes_enforce_brand_and_resource_kind()
    {
        $other = $this->brandFor($this->owner);
        $id = DB::table('documents')->whereBrand($this->brand)->whereKind('settings')->value('id');
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json')))];
        $path = $this->make('pages', $page);
        $release = $this->release($path)['release'];
        $insert = function ($brand, $resource, $kind) {
            $placement = (string) Str::uuid();
            DB::table('integrations')->insert(['id' => $placement, 'brand' => $brand, 'kind' => 'placements',
                'settings' => json_encode(['target_kind' => $kind, 'target_public_id' => $resource]), 'state' => 'active']);

            return $placement;
        };
        $reject = function ($write) {
            try {
                DB::transaction($write);
                $this->fail('Cross-resource write succeeded.');
            } catch (\Illuminate\Database\QueryException $e) {
                $this->assertSame('23514', $e->errorInfo[0]);
            }
        };
        $reject(fn () => $insert($other, basename($path), 'page'));
        $reject(fn () => $insert($this->brand, basename($path), 'module'));
        $reject(fn () => $insert($this->brand, $id, 'setting'));
        $pid = $insert($this->brand, basename($path), 'page');
        $reject(fn () => DB::table('integrations')->whereId($pid)->update(['brand' => $other]));
        $event = ['id' => 'demo', 'placement' => $pid, 'kind' => 'view', 'occurred_at' => now()];
        $wrong = (string) Str::uuid();
        DB::table('releases')->insert(['id' => $wrong, 'brand' => $other, 'manifest' => '{}']);
        $reject(fn () => DB::table('public_events')->insert($event + ['release' => $wrong]));
        DB::table('public_events')->insert($event + ['release' => $release]);
        $this->assertDatabaseCount('public_events', 1);
        $this->artisan("cms:audit-placements")->assertSuccessful();
        // Simulate legacy rows by changing the fixture target kind.
        DB::table("documents")->whereId(basename($path))->update(["kind" => "modules"]);
        $this->artisan("cms:audit-placements")->expectsOutputToContain($pid)->assertFailed();
    }
}
