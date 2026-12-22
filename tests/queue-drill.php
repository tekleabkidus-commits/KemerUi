<?php

// Run only through queue-drill.sh. The HTTP kernel sees a synthetic verified
// session as in Feature tests. Each request and worker uses a new PHP process.
use App\Activate;
use App\Api\Gateway;
use App\DispatchRecovery;
use App\ReleaseAudit;
use App\Resolver;
use Illuminate\Queue\Events\JobQueueing;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Event;
use App\Delivery;
use App\Models\User;
use App\Studio;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Opis\JsonSchema\Validator;
use Symfony\Component\Process\Process;

require dirname(__DIR__).'/vendor/autoload.php';
$app = require dirname(__DIR__).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

function verify($condition, $message)
{
    if (! $condition) {
        throw new RuntimeException($message);
    }
}
function awaitDrill($callback)
{
    $deadline = microtime(true) + 20;
    while (! $callback()) {
        clearstatcache();
        verify(microtime(true) < $deadline, 'Drill timed out at line '.debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS, 1)[0]['line']);
        usleep(50000);
    }
}
$dir = getenv('KEMER_DRILL');
verify($app->environment('testing') && getenv('KEMER_TEST_LOCAL') === 'yes' && is_dir($dir)
    && config('database.connections.pgsql.database') === 'kemer_drill'
    && config('queue.default') === 'redis' && config('queue.connections.redis.queue') === 'drill'
    && config('database.redis.default.port') != 6379 && config('database.connections.pgsql.port') != 5432, 'Run queue-drill.sh only.');
$volume = getenv('KEMER_VOLUME');
verify(is_dir($volume) && str_starts_with($volume, '/dev/shm/kemer-'), 'Missing private test volume.');
config(['filesystems.disks.local.root' => $volume.'/private']);

if (($argv[1] ?? '') === 'request') {
    [$method, $path, $data, $headers, $actor] = json_decode(stream_get_contents(STDIN), false, flags: JSON_THROW_ON_ERROR);
    if (($argv[2] ?? '') === 'interrupt') {
        Event::listen(JobQueueing::class, function () {
            verify(DB::transactionLevel() === 0, 'Redis push preceded receipt commit.');
            exit(76); // durable receipt and dispatch lease, no Redis push
        });
    }
    auth()->setUser(User::findOrFail($actor));
    session()->put('second_factor', $actor);
    $binary = str_ends_with($path, '/bytes');
    $req = Request::create($path, $method, [], [], [], [
        'CONTENT_TYPE' => $binary ? 'application/octet-stream' : 'application/json',
        'HTTP_ACCEPT' => 'application/json',
    ], $binary ? base64_decode($data) : json_encode($data));
    $req->headers->add((array) $headers);
    echo DB::selectOne('select pg_backend_pid() as pid')->pid."\n";
    $kernel = $app->make(HttpKernel::class);
    $response = $kernel->handle($req);
    $kernel->terminate($req, $response);
    $status = $response->getStatusCode();
    $body = json_decode($response->getContent());
    if ($binary) {
        verify($status === 204 && $response->getContent() === '', 'Unexpected upload response.');
    } else {
        $operation = substr($req->route()->getName(), 4);
        $spec = config("management.operations.$operation");
        verify($response->headers->get('Content-Type') === 'application/json' && $response->headers->has('X-Request-ID')
            && $response->headers->hasCacheControlDirective('no-store'), "Wrong wire headers on $operation.");
        verify(in_array($status, $spec['responses'], true), "Undocumented $operation response $status.");
        if ($status >= 400) {
            $schema = config('management.schemas.Error');
            verify(isset($body->request_id) && $body->request_id === $response->headers->get('X-Request-ID')
                && $response->headers->hasCacheControlDirective('no-store'), "Missing error metadata on $operation.");
        } else {
            verify($status === $spec['status'], "Unexpected status on $operation.");
            $schema = $spec['output'];
        }
        verify((new Validator)->validate($body, Gateway::schema($schema))->isValid(), "Invalid response on $operation ($status).");
    }
    echo json_encode([$status, $body]);
    exit;
}
if (($argv[1] ?? '') === 'marker') {
    DB::connection()->beforeExecuting(function ($sql) {
        if (str_starts_with($sql, 'update "outbox" set "delivered_at"')) {
            exit(77); // cache write completed, database acknowledgement lost
        }
    });
    DispatchRecovery::run();
    exit(1);
}
if (($argv[1] ?? '') === 'worker') {
    if (($argv[2] ?? '') === 'loss') {
        echo DB::selectOne('select pg_backend_pid() as pid')->pid."\n";
    }
    if (($argv[2] ?? '') === 'processor') {
        config(['cms.test_processor_limits' => [1, 32, file_get_contents("$dir/mode") === 'timeout' ? 1 : 3]]);
    }
    if (($argv[2] ?? '') === 'brands') {
        DB::listen(function ($sql) {
            if (str_starts_with($sql->sql, 'update "brands" set "live"')) {
                exit(75); // pointer changed inside an uncommitted transaction
            }
        });
    } elseif (($argv[2] ?? '') === 'media') {
        DB::connection()->beforeExecuting(function ($sql, $bindings) {
            if (str_starts_with($sql, 'update "media"') && $bindings[0] === 'ready') {
                exit(75); // variant files written, readiness not committed
            }
        });
    }
    exit($app->make(Kernel::class)->call('queue:work', ['connection' => 'redis', '--once' => true, '--tries' => 3, '--timeout' => 5]));
}

$owner = User::factory()->create();
auth()->setUser($owner);
$workspace = (string) Str::uuid();
DB::table('workspaces')->insert(['id' => $workspace, 'owner' => $owner->id, 'name' => 'Drill']);
$brand = (new Studio)->create(Request::create('/', 'POST', compact('workspace') + ['name' => 'Recovery']))['id'];
$root = "/api/v1/brands/$brand";
$process = fn (...$parts) => new Process([PHP_BINARY, __FILE__, ...$parts], base_path(), timeout: 30);
$start = function ($method, $url, $body, $headers, $actor = null) use ($process, $owner) {
    $p = $process('request');
    $p->setInput(json_encode([$method, $url, $body, $headers, $actor ?? $owner->id]));
    $p->start();

    return $p;
};
$finish = function ($p) {
    verify($p->wait() === 0, $p->getErrorOutput().$p->getOutput());
    return json_decode(explode("\n", $p->getOutput(), 2)[1], true, flags: JSON_THROW_ON_ERROR);
};
$single = function ($code, ...$args) use ($start, $finish) {
    [$status, $data] = $finish($start(...$args));
    verify($code === $status, "Expected $code, received $status ".($data['message'] ?? ''));

    return $data;
};
$race = function ($table, $id, $first, $other) use ($start, $finish) {
    $requests = DB::transaction(function () use ($table, $id, $first, $other, $start) {
        if ($id === null) {
            // Both sessions pass the availability check before either insert.
            DB::statement('LOCK TABLE documents IN SHARE MODE');
        } else {
            DB::table($table)->whereId($id)->lockForUpdate()->firstOrFail();
        }
        $workers = [$start(...$first), $start(...$other)];
        foreach ($workers as $p) {
            awaitDrill(function () use ($p) {
                verify($p->isRunning(), 'Request did not contend. '.$p->getOutput().$p->getErrorOutput());
                $pid = (int) $p->getOutput();
                return $pid && DB::selectOne('select cardinality(pg_blocking_pids(?)) as locks', [$pid])->locks > 0;
            });
        }

        return $workers;
    });
    $results = array_map($finish, $requests);
    usort($results, fn ($a, $b) => $a[0] <=> $b[0]);

    return $results;
};
$key = fn () => ['Idempotency-Key' => (string) Str::uuid()];
$load = fn ($fixture) => json_decode(file_get_contents(base_path("contracts/examples/$fixture.json")));
$page = $load('page_shared_bindings');
$page->nodes = [$load('modules/M09_faq')];
$create = ['POST', "$root/pages", ['title' => 'Race', 'slug' => 'race', 'document' => $page], $key()];
$restart = function () use ($process) {
    sleep(7);
    $process('worker')->mustRun();
    verify(Queue::size() === 0, 'Queue was not drained by the replacement worker.');
};
mkdir("$dir/bin", 0700);
copy(__DIR__.'/processor-fixture.py', "$dir/bin/node");
chmod("$dir/bin/node", 0700);
if (($argv[1] ?? '') === '--loss-only') {
    $id = $single(201, ...$create)['id'];
    $single(202, 'POST', "$root/pages/$id/publications", ['draft_version' => 1, 'base_release_id' => null], $key() + ['If-Match' => '"v1"']);
    $process('worker')->mustRun();
    for ($round = 0; $round < 3; $round++) {
        workerLoss($id, $dir, $brand, $process, $restart);
    }
    exit;
}
[$first, $second] = $race('users', $owner->id, $create, $create);
verify($first[0] === 201 && $second[0] === 201 && $first[1] == $second[1] && DB::table('documents')->whereKind('pages')->count() === 1, 'Duplicate creation. '.json_encode([$first, $second]));
$id = $first[1]['id'];
echo "Concurrent identical creation PASS two PostgreSQL lock waiters, one page and matching 201 receipts.\n";
$left = $create;
$left[2]['slug'] = 'left';
$left[3] = $key();
$right = $left;
$right[2]['slug'] = 'right';
$results = $race('users', $owner->id, $left, $right);
verify(array_column($results, 0) === [201, 409], 'Conflicting receipts.');
echo "Conflicting request bodies PASS one 201 and one 409.\n";
$editor = User::factory()->create();
DB::table('members')->insert(['brand' => $brand, 'staff' => $editor->id, 'role' => 'Editor']);
$slug = $create;
$slug[2]['slug'] = 'contested';
$slug[3] = $key();
$results = $race('documents', null, $slug, [...$slug, $editor->id]);
verify(array_column($results, 0) === [201, 409] && $results[1][1]['code'] === 'http_409'
    && DB::table('documents')->whereSlug('contested')->count() === 1, 'Concurrent slug collision returned '.json_encode(array_column($results, 0)));
echo "Two editors claiming one slug PASS one 201, one 409 and one persisted page.\n";
$update = ['PUT', "$root/pages/$id/draft", $page, ['If-Match' => '"v1"']];
// The request passes its initial edit check while demotion holds the brand.
$pending = DB::transaction(function () use ($brand, $editor, $start, $update) {
    DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
    $pending = $start(...[...$update, $editor->id]);
    awaitDrill(function () use ($pending) {
        verify($pending->isRunning(), 'Save escaped authority barrier.');
        $pid = (int) $pending->getOutput();
        return $pid && DB::selectOne('select cardinality(pg_blocking_pids(?)) as locks', [$pid])->locks > 0;
    });
    DB::table('members')->whereBrand($brand)->whereStaff($editor->id)->update(['role' => 'Viewer']);
    return $pending;
});
verify($finish($pending)[0] === 403 && DB::table('documents')->find($id)->version === 1, 'Demoted save committed.');
DB::table('members')->whereBrand($brand)->whereStaff($editor->id)->update(['role' => 'Editor']);
echo "In-flight save denied after demotion, version unchanged.\n";
$other = $update;
$other[2] = json_decode(json_encode($page));
$other[2]->settings->title->en = 'Second contender';
$results = $race('documents', $id, $update, $other);
verify(array_column($results, 0) === [200, 412] && $results[1][1]['current_etag'] === '"v2"', 'Draft conflict. '.json_encode($results));
echo "Simultaneous draft writes PASS one 200 and one 412 with current ETag.\n";
$publish = ['POST', "$root/pages/$id/publications", ['draft_version' => 2, 'base_release_id' => null], $key() + ['If-Match' => '"v2"']];
[$first, $second] = $race('users', $owner->id, $publish, $publish);
verify($first[0] === 202 && $second[0] === 202 && $first[1] == $second[1] && Queue::size() === 1, 'Duplicate publication receipt.');
$job = $first[1]['job_id'];
verify($process('worker', 'brands')->run() === 75, 'Publication worker never reached pointer write.');
verify(DB::table('releases')->count() === 0 && ! DB::table('brands')->whereId($brand)->value('live') && DB::table('operations')->whereId($job)->value('status') === 'queued', 'Partial release.');
verify($single(202, ...$publish)['job_id'] === $job && Queue::size() === 1, 'Duplicate job after crash.');
$restart();
$release = DB::table('brands')->whereId($brand)->value('live');
verify($release && Delivery::live($id)[1]->document->nodes[0]->type_key === 'faq', 'Missing published artifact.');
Activate::dispatch($job);
$process('worker')->mustRun();
verify(DB::table('releases')->count() === 1 && DB::table('outbox')->count() === 1 && $single(202, ...$publish)['job_id'] === $job, 'Duplicate release on replay.');
echo "Publication recovery PASS same job, aborted pointer transaction, Redis reservation expiry, replacement worker, one release and one outbox record after redelivery.\n";
// An unrelated editor's draft must stay private through a later release.
$private = $create;
$private[2]['slug'] = 'unrelated';
$private[3] = $key();
$private[] = $editor->id;
$unrelated = $single(201, ...$private)['id'];
$membership = DB::table('members')->whereBrand($brand)->whereStaff($editor->id);
$membership->update(['role' => 'Viewer']);
$single(403, ...$private);
$membership->update(['role' => 'Editor']);
verify($single(201, ...$private)['id'] === $unrelated, 'Restored editor lost the receipt.');
echo "Authorization replay PASS demotion denied the receipt, restoration returned the same page.\n";
$page->nodes = [$load('modules/M10_rich_text')];
$single(200, 'PUT', "$root/pages/$id/draft", $page, ['If-Match' => '"v2"']);
$replacement = ['POST', "$root/pages/$id/publications", ['draft_version' => 3, 'base_release_id' => $release], $key() + ['If-Match' => '"v3"']];
$next = $single(202, ...$replacement)['job_id'];
verify($process('worker', 'brands')->run() === 75, 'Replacement worker did not reach the pointer.');
[$brandRow, $before] = Delivery::live($id);
verify($brandRow->live === $release && $before->document->nodes[0]->type_key === 'faq'
    && ! isset(Resolver::manifest($brand, $release)[$unrelated]) && DB::table('releases')->count() === 1, 'Failed replacement changed the live release.');
verify($single(202, ...$replacement)['job_id'] === $next, 'Replacement replay started another job.');
$restart();
[$brandRow, $after] = Delivery::live($id);
verify($brandRow->live !== $release && $after->document->nodes[0]->type_key === 'rich_text'
    && ! isset(Resolver::manifest($brand, $brandRow->live)[$unrelated]) && DB::table('releases')->count() === 2
    && DB::table('outbox')->count() === 2, 'Unsafe replacement.');
echo "Replacement PASS prior live FAQ survived interruption, approved text replaced it after redelivery and the unrelated draft stayed private.\n";
$file = UploadedFile::fake()->image('lake.png', 840, 440);
$bytes = file_get_contents($file->path());
$url = "$root/media/uploads";
$grant = $single(201, 'POST', $url, ['filename' => 'lake.png', 'size_bytes' => strlen($bytes), 'usage' => 'image', 'content_type' => 'image/png'], $key());
$asset = $grant['upload_id'];
$single(204, 'PUT', "$url/$asset/bytes", base64_encode($bytes), []);
$complete = ['POST', "$url/$asset/complete", ['uploaded_size_bytes' => strlen($bytes)], $key()];
[$first, $second] = $race('users', $owner->id, $complete, $complete);
verify($first[0] === 202 && $second[0] === 202 && $first[1] == $second[1] && Queue::size() === 1, 'Duplicate completion.');
verify($process('worker', 'media')->run() === 75, 'Media worker did not write variants.');
$media = fn () => DB::table('media')->whereId($asset)->firstOrFail();
verify($media()->state === 'processing' && Storage::files("variants/$asset"), 'Interrupted variants were exposed or missing.');
verify($single(202, ...$complete)['job_id'] === $asset && Queue::size() === 1, 'Unexpected completion replay.');
$restart();
verify($media()->state === 'ready' && DB::table('media')->count() === 1 && Storage::get("originals/$asset") === $bytes, 'Media recovery failed.');
$variants = json_decode($media()->variants);
verify(count($variants) && count($variants) === count(Storage::files("variants/$asset")), 'Missing renditions.');
foreach ($variants as $variant) {
    verify(Storage::size("variants/$asset/$variant->file") === $variant->size_bytes, 'Incorrect variant size.');
}
echo "Media recovery PASS simultaneous completion, interruption before ready, receipt replay, Redis redelivery, original and variant bytes verified.\n";
// Two independent after-commit interruptions. Replaying a receipt must
// never allocate another operation, media row or original object.
$interrupt = function ($request) use ($process, $owner) {
    $p = $process('request', 'interrupt');
    $p->setInput(json_encode([...$request, $owner->id]));
    verify($p->run() === 76, 'Request did not reach Redis dispatch. '.$p->getErrorOutput());
};
$fresh = ['POST', "$root/pages/$unrelated/publications", ['draft_version' => 1, 'base_release_id' => $brandRow->live], $key() + ['If-Match' => '"v1"']];
$interrupt($fresh);
$pending = $single(202, ...$fresh)['job_id'];
$otherAsset = $single(201, 'POST', $url, ['filename' => 'new.png', 'size_bytes' => strlen($bytes), 'usage' => 'image', 'content_type' => 'image/png'], $key())['upload_id'];
$single(204, 'PUT', "$url/$otherAsset/bytes", base64_encode($bytes), []);
$newUpload = ['POST', "$url/$otherAsset/complete", ['uploaded_size_bytes' => strlen($bytes)], $key()];
$interrupt($newUpload);
verify($single(202, ...$newUpload)['job_id'] === $otherAsset && Queue::size() === 0, 'Unexpected queue work before recovery.');
verify(DB::table('operations')->find($pending)->status === 'queued' && DB::table('media')->find($otherAsset)->state === 'processing', 'Lost pending work.');
verify($process('marker')->run() === 77 && DB::table('outbox')->whereNull('delivered_at')->count() === 2, 'Notification was acknowledged too early.');
// Make both leases due and route just the reconciler to a bound,
// non-listening loopback port. The real Redis client gets connection
// refused without draining or interrupting any other worker or service.
$expireLeases = function () use ($pending, $otherAsset) {
    DB::table('operations')->whereId($pending)->update(['next_dispatch_at' => now()->subSecond()]);
    DB::table('media')->whereId($otherAsset)->update(['next_dispatch_at' => now()->subSecond()]);
};
$expireLeases();
$port = stream_socket_server('tcp://127.0.0.1:0', $errno, $error, STREAM_SERVER_BIND);
verify((bool) $port, 'Cannot reserve the offline Redis endpoint.');
try {
    $offline = new Process([PHP_BINARY, 'artisan', 'cms:reconcile'], base_path(), [
        'REDIS_PORT' => explode(':', stream_socket_get_name($port, false))[1],
        'LOG_CHANNEL' => 'stderr',
    ], timeout: 20);
    verify($offline->run() === 1 && str_contains($offline->getErrorOutput(), 'Connection refused'), 'Redis outage not reported.');
    verify(json_decode($offline->getOutput(), true) === ['dispatched' => 0, 'skipped' => 0, 'marked' => 0, 'failed' => 4], 'Partial success on offline broker.');
} finally {
    fclose($port);
}
verify(Queue::size() === 0 && DB::table('outbox')->whereNull('delivered_at')->count() === 2
    && Delivery::live($id)[0]->live === $brandRow->live, 'Broker failure changed the live release or acknowledged an event.');
echo "Redis refusal PASS two dispatches and two cache markers failed visibly, no queue entries or acknowledgements, live pointer preserved.\n";
$firstRun = DispatchRecovery::run();
verify($firstRun['marked'] === 2 && $firstRun['dispatched'] === 0 && Cache::get('released:'.$release), 'Notification retry or lease failed.');
// The failed pushes consumed leases. Simulate the next eligible scan.
$expireLeases();
verify($app->make(Kernel::class)->call('cms:reconcile') === 0 && Queue::size() === 2, 'Missing publication or media dispatch.');
verify(DispatchRecovery::run()['dispatched'] === 0 && Queue::size() === 2, 'Redundant scheduler dispatch.');
$process('worker')->mustRun();
$process('worker')->mustRun();
verify($single(202, ...$fresh)['job_id'] === $pending && DB::table('operations')->find($pending)->status === 'published', 'Job identity lost.');
verify(DB::table('media')->find($otherAsset)->state === 'ready' && Storage::get("originals/$otherAsset") === $bytes && Storage::files("variants/$otherAsset"), 'Restored conversion failed.');
$report = ReleaseAudit::inspect($brand, null, true);
verify($report['job'] === $pending && $report['cache_marker'] === 'pending' && $report['unreferenced_files'] === 2 && ! $report['invalid'], 'Unexpected artifact inventory '.json_encode($report));
verify(DispatchRecovery::run()['marked'] === 1 && DispatchRecovery::run()['marked'] === 0, 'Outbox retry was not idempotent.');
verify($app->make(Kernel::class)->call('cms:inspect-release', ['brand' => $brand, '--inventory' => true]) === 0, 'Release inspection failed.');
verify(DB::table('releases')->count() === 3 && DB::table('outbox')->whereNotNull('delivered_at')->count() === 3 && Queue::size() === 0, 'Reconciliation totals incorrect.');
echo "Pre-dispatch recovery PASS two committed receipts before Redis push, zero queue entries, two jobs after lease expiry, original IDs and bytes, no duplicate dispatch.\n";
echo "Reconciliation PASS three releases, three local cache acknowledgements after interrupted marker, two unreferenced files reported without deletion, no invalid live artifacts.\n";
echo "Contracts PASS management successes and errors validated against OpenAPI, error request IDs and no-store headers checked.\n";

$revision = Delivery::live($id)[1]->revision;
foreach (['cpu' => 'CPU limit', 'memory' => 'memory limit', 'timeout' => 'timeout'] as $mode => $reason) {
    file_put_contents("$dir/mode", $mode);
    $media = new App\Media;
    $file = UploadedFile::fake()->image('processor.png', 320, 180);
    $upload = $media->upload(Request::create('/', 'POST', [], [], ['file' => $file]), $brand)['id'];
    $original = Storage::get("originals/$upload");
    $worker = $process('worker', 'processor');
    $worker->setEnv(['PATH' => "$dir/bin:".getenv('PATH')]);
    $worker->start();
    awaitDrill(fn () => is_file("$dir/pids"));
    verify(Delivery::live($id)[1]->revision === $revision, 'Conversion blocked serving.');
    verify($worker->wait() === 0, "Worker failed.");
    $failed = DB::table('media')->find($upload);
    verify($failed->state === 'failed' && $failed->failed_step === "processor $reason", "Failure classification: $failed->failed_step");
    foreach (explode(' ', file_get_contents("$dir/pids")) as $pid) {
        verify(! is_dir("/proc/$pid"), 'Orphaned processor.');
    }
    unlink("$dir/pids");
    verify(! glob("$dir/media*") && ! Storage::files("variants/$upload") && Storage::get("originals/$upload") === $original, 'Temporary or partial output left.');
    $process('worker')->mustRun(); // stale retry cannot transition a failed asset
    verify(DB::table('media')->find($upload)->state === 'failed', 'Unexpected implicit conversion.');
    $media->change(Request::create("/media/$upload/retry", 'POST'), $brand, $upload);
    $process('worker')->mustRun();
    verify(DB::table('media')->find($upload)->state === 'ready' && Queue::size() === 0 && Storage::get("originals/$upload") === $original, 'Explicit retry failed.');
    echo "Processor $reason PASS, child reaped, temporary files cleared, original retained, serving continued and explicit retry succeeded.\n";
}

workerLoss($id, $dir, $brand, $process, $restart);

function workerLoss($id, $dir, $brand, $process, $restart)
{
    $revision = Delivery::live($id)[1]->revision;
    $releases = DB::table('releases')->count();
    $media = new App\Media;
    // Lose PHP itself while a converter owns an incomplete rendition. The
    // supervisor must reap the processor even when no PHP finally block runs.
    if (is_file("$dir/pids")) { unlink("$dir/pids"); }
    file_put_contents("$dir/mode", 'loss');
    $upload = $media->upload(Request::create('/', 'POST', [], [], ['file' => UploadedFile::fake()->image('loss.png', 800, 400)]), $brand)['id'];
    $hash = hash('sha256', Storage::get("originals/$upload"));
    $worker = $process('worker', 'loss');
    $worker->setEnv(['PATH' => "$dir/bin:".getenv('PATH')]);
    $worker->start();
    awaitDrill(fn () => is_file("$dir/pids") && is_file("$dir/media-$upload/source.320"));
    $pids = explode(' ', file_get_contents("$dir/pids"));
    $pid = (int) $worker->getOutput();
    verify($pid && $worker->isRunning() && Queue::size() === 1, 'No reserved worker.');
    $sample = DB::selectOne('select extract(epoch from clock_timestamp()-xact_start) age, cardinality(pg_blocking_pids(pid)) blockers from pg_stat_activity where pid=?', [$pid]);
    verify($sample->age > 0 && $sample->blockers === 0, 'Conversion transaction missing or blocked.');
    $worker->signal(9);
    $worker->wait();
    verify($worker->getTermSignal() === 9, 'Expected hard worker loss.');
    foreach ($pids as $child) {
        awaitDrill(fn () => ! is_dir("/proc/$child"));
    }
    awaitDrill(fn () => ! DB::selectOne('select pid from pg_stat_activity where pid=?', [$pid]));
    verify(DB::table('media')->find($upload)->state === 'processing' && ! Storage::files("variants/$upload")
        && Delivery::live($id)[1]->revision === $revision, 'Partial output became visible.');
    $restart();
    $age = DB::selectOne('select extract(epoch from clock_timestamp()-created_at) age from media where id=?', [$upload])->age;
    verify($age >= 6 && DB::table('media')->find($upload)->state === 'ready' && ! glob("$dir/media*")
        && hash('sha256', Storage::get("originals/$upload")) === $hash && Storage::files("variants/$upload")
        && Delivery::live($id)[1]->revision === $revision && DB::table('releases')->count() === $releases, 'Loss recovery failed.');
    echo "SIGKILL during conversion PASS open transaction {$sample->age}s, zero blockers, backend gone, children reaped, original SHA-256 matched, scratch reclaimed, asset age at recovery {$age}s, queue drained and public revision unchanged.\n";
}
