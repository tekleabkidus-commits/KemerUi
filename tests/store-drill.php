<?php

use App\Activate;
use App\Delivery;
use App\DispatchRecovery;
use App\Documents;
use App\Models\User;
use App\Publishing;
use App\ReleaseAudit;
use App\Studio;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

require dirname(__DIR__).'/vendor/autoload.php';
$app = require dirname(__DIR__).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

function checkDrill($condition): void
{
    if (! $condition) {
        throw new RuntimeException('Unexpected storage or propagation state');
    }
}
checkDrill($app->environment('testing') && getenv('KEMER_TEST_LOCAL') === 'yes'
    && DB::connection()->getDatabaseName() === 'kemer_drill'
    && preg_match('~^http://127\.0\.0\.1:\d+$~D', config('filesystems.disks.s3.endpoint'))
    && config('cms.purge_url') === config('filesystems.disks.s3.endpoint').'/purge');
$manager = Queue::getFacadeRoot();
Queue::fake();
Storage::disk('s3')->getClient()->createBucket(['Bucket' => 'kemer-drill']);
$owner = User::create(['name' => 'QA', 'email' => 'store@example.org', 'password' => Str::random(48)]);
auth()->setUser($owner);
$workspace = (string) Str::uuid();
DB::table('workspaces')->insert(['id' => $workspace, 'name' => 'QA', 'owner' => $owner->id]);
$brand = (new Studio)->create(Request::create('/', 'POST', ['workspace' => $workspace, 'name' => 'QA']))['id'];
$page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
$page->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json')))];
$body = json_encode(['name' => 'QA', 'document' => $page]);
$id = (new Documents)->write(Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], $body), $brand, 'pages')->getData()->id;
$pub = new Publishing;
$publish = function () use ($pub, $brand, $id) {
    $request = Request::create('/', 'POST', $pub->impact($brand, 'pages', $id));
    $request->headers->set('Idempotency-Key', (string) Str::uuid());
    $job = $pub->submit($request, $brand, 'pages', $id, 'publications')->getData()->job_id;
    (new Activate($job))->handle();

    return DB::table('operations')->find($job);
};
$first = $publish();
checkDrill($first->status === 'published');
$revision = Delivery::live($id)[1]->revision;
$failure = $publish();
checkDrill($failure->status === 'failed' && $failure->reason === 'Artifact write failed.');
checkDrill(Delivery::live($id)[1]->revision === $revision && DB::table('outbox')->count() === 1);
echo "S3 emulator PUT 403, failed operation, original published revision still readable, no extra outbox row.\n";
foreach (['pending', 'pending', 'pending'] as $status) {
    $scan = DispatchRecovery::run();
    $report = ReleaseAudit::inspect($brand, null, false);
    checkDrill($report['cache_marker'] === 'acknowledged' && $report['purge'] === $status && ! $report['invalid']);
    checkDrill($scan['failed'] === (int) ($status === 'pending') && Delivery::live($id)[1]->revision === $revision);
}
echo "Local purge receiver 503, 202 and wrong-brand 200 stayed pending after Redis acknowledgement.\n";
$stats = fn () => Illuminate\Support\Facades\Http::timeout(1)->get(config('filesystems.disks.s3.endpoint').'/stats')->throw()->json();
$slow = new Symfony\Component\Process\Process([PHP_BINARY, 'artisan', 'cms:reconcile'], base_path(), timeout: 10);
$slow->start();
$deadline = microtime(true) + 5;
while (! $stats()['waiting']) {
    checkDrill(microtime(true) < $deadline && $slow->isRunning());
    usleep(25000);
}
checkDrill(ReleaseAudit::inspect($brand, null, false)['purge'] === 'pending');
$scan = DispatchRecovery::run();
checkDrill($scan['purged'] === 1 && $slow->isRunning());
checkDrill($slow->wait() === 1 && json_decode($slow->getOutput(), true)['failed'] === 1);
$report = $stats();
checkDrill($report['attempts'][$first->release] === 5 && count($report['receipts']) === 1
    && $report['receipts'][$first->release]['brand'] === $brand);
checkDrill(ReleaseAudit::inspect($brand, null, false)['purge'] === 'acknowledged' && Delivery::live($id)[1]->revision === $revision);
checkDrill(DispatchRecovery::run()['failed'] === 0 && $stats()['attempts'] === $report['attempts']);
echo "Overlapping reconciliation: 3s delayed reply timed out, replay returned the same final receipt while in flight. Five attempts, one receiver key, acknowledgement retained, no further request.\n";
checkDrill($publish()->status === 'published' && Delivery::live($id)[1]->revision !== $revision);
checkDrill(! ReleaseAudit::inspect($brand, $first->release, true)['invalid']);
echo "Reviewed resubmission published. First S3 artifact retained. No external CDN or remote store tested.\n";

// Cross the 100-receipt scan boundary with actual releases. A failed
// prefix must not starve the last release. Keep the first receipt intact.
for ($i = 0; $i < 100; $i++) {
    checkDrill($publish()->status === 'published');
}
$pending = fn () => DB::table('outbox')->whereNull('purged_at');
checkDrill($pending()->count() === 101);
$winner = Delivery::live($id)[1]->revision;
$start = microtime(true);
$scan = DispatchRecovery::run();
$tail = $pending()->whereNull('purge_attempted_at')->sole()->release;
checkDrill($scan['marked'] === 100 && $scan['failed'] === 100);
$slowKey = $pending()->whereNotNull('purge_attempted_at')->value('release');
Illuminate\Support\Facades\Http::timeout(2)->post(config('filesystems.disks.s3.endpoint').'/backlog', ['slow_release' => $slowKey])->throw();
Queue::swap($manager);
$other = (new Studio)->create(Request::create('/', 'POST', ['workspace' => $workspace, 'name' => 'Independent']))['id'];
$uploads = [];
foreach ([320, 640, 960] as $width) {
    $file = Illuminate\Http\UploadedFile::fake()->image('slow.png', $width, 180);
    $asset = (new App\Media)->upload(Request::create('/', 'POST', [], [], ['file' => $file]), $brand)['id'];
    $uploads[$asset] = hash_file('sha256', $file->getRealPath());
}
checkDrill(Queue::size() === 3);
$worker = new Symfony\Component\Process\Process([PHP_BINARY, 'artisan', 'queue:work', 'redis', '--stop-when-empty', '--max-jobs=3', '--timeout=30', '--tries=2'], base_path(), timeout: 120);
$worker->start();
$deadline = microtime(true) + 30;
while (! $stats()['slow_reads']) {
    checkDrill(microtime(true) < $deadline && $worker->isRunning());
    usleep(50000);
}
// Sample only the conversion locks belonging to this drill's asset IDs.
$ages = [];
foreach (array_keys($uploads) as $asset) {
    do {
        $sample = DB::selectOne(<<<'SQL'
            select extract(epoch from clock_timestamp()-xact_start) as age,
                   cardinality(pg_blocking_pids(pid)) as blockers
            from pg_stat_activity join pg_locks using(pid)
            where datname=current_database() and locktype='advisory' and granted
              and (classid::bigint<<32 | objid::bigint)=hashtextextended(?,0)
            SQL, ['convert:'.$asset]);
        checkDrill(microtime(true) < $deadline && $worker->isRunning());
        usleep(40000);
    } while (! $sample || $sample->age < 0.6);
    checkDrill($sample->blockers === 0);
    $ages[] = $sample->age;
    $copy = (new Documents)->write(Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], $body), $other, 'pages');
    checkDrill($copy->isSuccessful() && DB::table('media')->find($asset)->state === 'processing');
}
echo 'Independent-brand writes during three delayed conversions, unblocked transaction ages with advisory lock held (s) '.json_encode($ages)."\n";
$scan = DispatchRecovery::run();
checkDrill($scan['marked'] === 1 && isset($stats()['attempts'][$tail]) && $pending()->count() === 101);
echo "101 pending purges, cache markers 100+1, final release attempted by scan two during slow media reads.\n";
$progress = [];
for ($i = 0; $i < 6 && $pending()->exists(); $i++) {
    $scan = DispatchRecovery::run();
    $progress[] = [Queue::size(), $pending()->count(), $scan['failed']];
    checkDrill(Delivery::live($id)[1]->revision === $winner);
}
checkDrill($worker->wait() === 0 && Queue::size() === 0 && ! $pending()->exists());
$report = $stats();
checkDrill($report['slow_reads'] >= 3 && count($report['receipts']) === 102 && $report['attempts'][$slowKey] === 5);
foreach (DB::table('outbox')->pluck('release') as $key) {
    $receipt = $report['receipts'][$key];
    checkDrill($receipt['brand'] === $brand && $receipt['release'] === $key && $receipt['status'] === 'purged');
}
$age = DB::table('media')->whereIn('id', array_keys($uploads))->selectRaw('extract(epoch from clock_timestamp()-min(created_at)) as age')->first()->age;
echo "Queue size, pending purges, failures per scan ".json_encode($progress).". Oldest asset age {$age}s at drain, elapsed ".round(microtime(true)-$start, 2)."s.\n";
foreach ($uploads as $asset => $hash) {
    checkDrill(DB::table('media')->find($asset)->state === 'ready' && hash('sha256', Storage::get("originals/$asset")) === $hash);
}
checkDrill(DispatchRecovery::run()['failed'] === 0 && $stats()['attempts'] === $report['attempts']);
echo "Three slow originals (1.25s per GET), one Redis worker, one page, 102 exact receipts including prior acknowledgement. No live drift or extra retry.\n";
