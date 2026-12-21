<?php

namespace Tests\Feature;

use App\DispatchRecovery;
use App\ProcessMedia;
use App\ReleaseAudit;
use App\Resolver;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;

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
        Queue::assertPushed(\App\Activate::class, 1);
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
}
