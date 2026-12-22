<?php

// CLI-only companion to cloud-drill.sh. No URLs, credentials or identifiers in output.
use App\Delivery;
use App\Documents;
use App\Media;
use App\Models\User;
use App\Publishing;
use App\Studio;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

require dirname(__DIR__).'/vendor/autoload.php';
$app = require dirname(__DIR__).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

function requireCycle($ok, $message)
{
    if (! $ok) {
        throw new RuntimeException($message);
    }
}
requireCycle(getenv('KEMER_TEST_LOCAL') === 'yes' && $app->environment('staging')
    && DB::connection()->getDatabaseName() === 'kemer_drill'
    && config('database.connections.pgsql.host') === '127.0.0.1'
    && config('database.redis.default.host') === '127.0.0.1'
    && config('database.redis.default.port') != 6379
    && config('filesystems.default') === 's3'
    && preg_match('~^https://127\.0\.0\.1:\d+$~D', config('filesystems.disks.s3.endpoint'))
    && is_dir(getenv('KEMER_DRILL')), 'Use the isolated Cloud drill.');
$record = getenv('KEMER_DRILL').'/cycle';
$await = function ($table, $id, $field, $expected) {
    for ($i = 0; $i < 100; $i++) {
        if (DB::table($table)->find($id)->$field === $expected) {
            return;
        }
        usleep(200000);
    }
    throw new RuntimeException("Worker did not complete $table");
};
if (! file_exists($record)) {
    auth()->setUser(User::sole());
    $workspace = DB::table('workspaces')->sole()->id;
    $brand = (new Studio)->create(Request::create('/', 'POST', compact('workspace') + ['name' => 'Synthetic']))['id'];
    $file = UploadedFile::fake()->image('test.png', 480, 280);
    $asset = (new Media)->upload(Request::create('/', 'POST', [], [], ['file' => $file]), $brand)['id'];
    $await('media', $asset, 'state', 'ready');
    $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
    $page->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json')))];
    $body = json_encode(['name' => 'Synthetic', 'document' => $page]);
    $req = Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], $body);
    $id = (new Documents)->write($req, $brand, 'pages')->getData()->id;
    $pub = new Publishing;
    $request = Request::create('/', 'POST', $pub->impact($brand, 'pages', $id));
    $request->headers->set('Idempotency-Key', (string) Str::uuid());
    $job = $pub->submit($request, $brand, 'pages', $id, 'publications')->getData()->job_id;
    $await('operations', $job, 'status', 'published');
    $revision = Delivery::live($id)[1]->revision;
    $original = hash_file('sha256', $file->getRealPath());
    $derivative = hash('sha256', Storage::get("variants/$asset/320") ?: throw new RuntimeException('Missing WebP'));
    file_put_contents($record, encrypt(compact('id', 'revision', 'asset', 'original', 'derivative')));
    echo "Queued PNG conversion and FAQ publication completed. Encrypted comparison saved.\n";
} else {
    $expected = decrypt(file_get_contents($record));
    $asset = $expected['asset'];
    requireCycle($expected['revision'] === Delivery::live($expected['id'])[1]->revision
        && $expected['original'] === hash('sha256', Storage::get("originals/$asset"))
        && $expected['derivative'] === hash('sha256', Storage::get("variants/$asset/320")), 'Restart lost state');
    echo "Same key decrypted the record. Published revision, original and WebP digests survived worker replacement.\n";
}
