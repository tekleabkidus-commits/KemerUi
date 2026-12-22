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
