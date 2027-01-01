<?php

namespace Tests\Feature;

use App\Activate;
use App\DispatchRecovery;
use App\ProcessMedia;
use App\ReleaseAudit;
use App\Resolver;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class RecoveryTest extends BrandCase
{
    private function publication()
    {
        Storage::fake();
        $this->withoutVite();
        $load = fn ($file) => json_decode(file_get_contents(base_path("contracts/examples/$file.json")));
        $doc = $load('page_shared_bindings');
        $doc->nodes = [$load('modules/M10_rich_text')];
        $path = $this->make('pages', $doc);
        $release = $this->release($path)['release'];

        return [$path, $release, Resolver::manifest($this->brand, $release)];
    }

    public function test_legacy_reader_and_damaged_or_unknown_retained_release()
    {
        [$path, $release, $manifest] = $this->publication();
        $id = basename($path);
        $entry = $manifest[$id];
        $bytes = Storage::get($entry->artifact);
        $this->assertSame(hash('sha256', $bytes), $entry->artifact_sha256);
        Storage::put($entry->artifact, $bytes.' ');
        $this->get('/p/'.$id)->assertStatus(503);
        $this->assertSame([$id], ReleaseAudit::inspect($this->brand, $release, false)['invalid']);
        Storage::put($entry->artifact, $bytes);
        unset($entry->bindings, $entry->artifact_sha256);
        DB::table('releases')->whereId($release)->update(['manifest' => json_encode($manifest)]);
        $this->get('/p/'.$id)->assertOk()->assertSee('Synthetic documentation fixture');
        $this->assertSame(1, ReleaseAudit::inspect($this->brand, $release, false)['without_digest']);
        $current = $this->release($path)['release'];
        foreach (['renderer_version' => 'unknown', 'revision' => 'wrong'] as $field => $value) {
            $bad = json_decode($bytes);
            $bad->$field = $value;
            Storage::put($entry->artifact, json_encode($bad));
            $this->assertSame('failed', $this->release($path, ['release_id' => $release], 'rollbacks')['status']);
            $this->assertSame($current, DB::table('brands')->find($this->brand)->live);
        }
        Storage::put($entry->artifact, $bytes);
        $this->assertSame('published', $this->release($path, ['release_id' => $release], 'rollbacks')['status']);
        $this->get('/embed/pages/'.$id)->assertOk()->assertSee('Synthetic documentation fixture');
    }

    public function test_unacknowledged_cache_marker_remains_pending_after_false_return()
    {
        [, $release] = $this->publication();
        Cache::shouldReceive('put')->with('released:'.$release, true, 3600)->twice()->andReturn(false, true);
        $this->assertSame(1, DispatchRecovery::run()['failed']);
        $this->assertNull(DB::table('outbox')->whereRelease($release)->value('delivered_at'));
        $this->assertSame(1, DispatchRecovery::run()['marked']);
        $this->assertSame(0, DispatchRecovery::run()['marked']);
        $this->assertSame('acknowledged', ReleaseAudit::inspect($this->brand, $release, false)['cache_marker']);
    }

    public function test_only_due_work_is_redelivered_after_lease_expiry()
    {
        [$path] = $this->publication();
        Queue::fake();
        $id = $this->postJson($this->url.'/media/uploads', ['file' => UploadedFile::fake()->image('test.png')])->assertOk()->json('id');
        Queue::assertPushed(ProcessMedia::class, 1);
        $job = $this->release($path, ['scheduled_at' => now()->addHour()->toAtomString()]);
        $this->assertSame(0, DispatchRecovery::run()['dispatched']);
        $this->travel(121)->seconds();
        $this->assertSame(1, DispatchRecovery::run()['dispatched']);
        Queue::assertPushed(ProcessMedia::class, 2);
        (new ProcessMedia($id))->handle();
        (new ProcessMedia($id))->handle();
        $this->assertSame('ready', DB::table('media')->find($id)->state);
        $this->assertSame('scheduled', DB::table('operations')->find($job['id'])->status);
        $this->travel(60)->minutes();
        $this->assertSame(1, DispatchRecovery::run()['dispatched']);
        Queue::assertPushed(Activate::class, 1);
    }

    public function test_failed_storage_write_preserves_the_last_release_and_outbox()
    {
        [$path, $previous] = $this->publication();
        $manager = Storage::getFacadeRoot();
        try {
            Storage::shouldReceive('put')->once()->andReturn(false);
            $job = $this->release($path);
        } finally {
            Storage::swap($manager);
        }
        $this->assertSame('failed', $job['status']);
        $this->assertSame('Artifact write failed.', $job['reason']);
        $this->assertSame($previous, DB::table('brands')->whereId($this->brand)->value('live'));
        $this->assertSame(1, DB::table('outbox')->count());
        $this->get('/p/'.basename($path))->assertOk()->assertSee('Synthetic documentation fixture');
    }

    public function test_backlog_progress_despite_failing_prefix_and_continuous_arrivals()
    {
        [$path, $base] = $this->publication();
        Queue::fake();
        $job = $this->release($path);
        $op = DB::table('operations')->find($job['id']);
        $op->next_dispatch_at = now()->subMinute();
        DB::table('operations')->whereId($op->id)->update(['next_dispatch_at' => $op->next_dispatch_at]);
        $rows = $assets = $events = $releases = [];
        $time = now()->subSeconds(30);
        foreach (range(1, 205) as $i) {
            $id = (string) Str::uuid();
            $rows[] = ['id' => $id, 'request_key' => $id, 'created_at' => $time, 'next_dispatch_at' => null] + (array) $op;
            $assets[] = ['id' => $id, 'brand' => $this->brand, 'name' => 'pending.png', 'state' => 'processing', 'created_at' => $time];
            $releases[] = ['id' => $id, 'brand' => $this->brand, 'manifest' => '{}'];
            $events[] = ['release' => $id, 'created_at' => $time];
        }
        DB::table('operations')->insert($rows);
        DB::table('media')->insert($assets);
        DB::table('releases')->insert($releases);
        DB::table('outbox')->insert($events);
        $failed = DB::table('outbox')->orderBy('created_at')->orderBy('release')->limit(100)->pluck('release')->all();
        Cache::shouldReceive('put')->andReturnUsing(fn ($key) => ! in_array(substr($key, 9), $failed, true));
        Queue::fake();
        foreach ([200, 200, 21] as $i => $expected) {
            $scan = DispatchRecovery::run();
            $this->assertSame($expected, $scan['dispatched']);
            if ($i === 0) {
                Queue::assertPushed(Activate::class, fn ($j) => $j->id === $op->id);
            }
            if ($i < 2) {
                $more = [];
                foreach (range(1, 5) as $_) {
                    $more[] = ['id' => (string) Str::uuid(), 'created_at' => now()] + $assets[0];
                }
                DB::table('media')->insert($more);
            }
        }
        $this->assertSame(0, DispatchRecovery::run()['dispatched']);
        $this->assertSame(106, DB::table('outbox')->whereNotNull('delivered_at')->count());
        foreach ([Activate::class => 206, ProcessMedia::class => 215] as $class => $n) {
            $ids = Queue::pushed($class)->pluck('id');
            $this->assertCount($n, $ids);
            $this->assertCount($n, $ids->unique());
        }
        foreach ([$op->id, $op->id, $rows[0]['id']] as $id) {
            (new Activate($id))->handle();
        }
        $this->assertSame($op->id, DB::table('operations')->whereRequestKey($op->request_key)->value('id'));
        $this->assertSame(2, DB::table('operations')->whereStatus('published')->count());
        $this->assertSame('conflict', DB::table('operations')->find($rows[0]['id'])->status);
        $this->assertSame(207, DB::table('outbox')->count());
    }

    public function test_purge_backlog_rotates_past_a_failing_batch_even_when_cache_is_offline()
    {
        config(['cms.purge_url' => 'https://purge.invalid/clear']);
        $ids = [];
        foreach (range(1, 105) as $i) {
            $ids[] = $id = (string) Str::uuid();
            DB::table('releases')->insert(['id' => $id, 'brand' => $this->brand, 'manifest' => '{}']);
            DB::table('outbox')->insert(['release' => $id, 'purge_required' => true, 'created_at' => now()->subSeconds(120 - $i)]);
        }
        Cache::shouldReceive('put')->andReturn(false);
        Http::fake(function ($request) use ($ids) {
            $this->assertTrue($request->hasHeader('Idempotency-Key', $request['release']));

            return in_array($request['release'], array_slice($ids, 0, 100), true)
                ? Http::response([], 503) : Http::response($request->data() + ['status' => 'purged']);
        });
        $this->assertSame(200, DispatchRecovery::run()['failed']);
        $this->assertSame(5, DispatchRecovery::run()['purged']);
        config(['cms.purge_url' => null]);
        $this->assertSame(200, DispatchRecovery::run()['failed']);
        $this->assertSame(100, DB::table('outbox')->whereNull('purged_at')->count());
        $this->assertSame(105, DB::table('outbox')->whereNull('delivered_at')->count());
        Http::assertSentCount(200);
    }

    public function test_purge_requires_matching_final_receipt_independent_of_cache()
    {
        config(['cms.purge_url' => 'https://purge.invalid/clear']);
        [, $id] = $this->publication();
        $receipt = ['brand' => $this->brand, 'release' => $id, 'status' => 'purged'];
        Http::fakeSequence()->push($receipt, 202)
            ->push(['release' => 'wrong'] + $receipt)->pushStatus(503)->push($receipt);
        foreach (range(1, 3) as $_) {
            $this->assertSame(1, DispatchRecovery::run()['failed']);
            $report = ReleaseAudit::inspect($this->brand, null, false);
            $this->assertSame('acknowledged', $report['cache_marker']);
            $this->assertSame('pending', $report['purge']);
            $this->getJson($this->url.'/releases')->assertJsonPath('jobs.0.status', 'published')->assertJsonPath('jobs.0.purge', 'pending retry');
        }
        $this->assertSame(1, DispatchRecovery::run()['purged']);
        $this->assertSame('acknowledged', ReleaseAudit::inspect($this->brand, null, false)['purge']);
        DispatchRecovery::run();
        Http::assertSentCount(4);
    }
}
