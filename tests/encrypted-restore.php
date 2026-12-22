<?php

use App\Activate;
use App\Delivery;
use App\Documents;
use App\Models\User;
use App\Publishing;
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
$dir = getenv('KEMER_DRILL');
$seed = ($argv[1] ?? null) === 'seed';
$sample = getenv('DRILL_SAMPLE');
function verifyCopy($ok)
{
    if (! $ok) {
        throw new RuntimeException('Synthetic recovery mismatch.');
    }
}
verifyCopy($app->environment('testing') && getenv('KEMER_TEST_LOCAL') === 'yes' && is_dir($dir)
    && strlen($sample) === 48 && config('database.connections.pgsql.port') != 5432
    && DB::connection()->getDatabaseName() === ($seed ? 'kemer_drill' : 'kemer_copy')
    && config('filesystems.default') === 'local');
config(['filesystems.disks.local.root' => $dir.($seed ? '/source' : '/copy')]);
Queue::fake();
if ($seed) {
    $owner = User::factory()->create();
    $owner->mfa_secret = $sample;
    $owner->save();
    auth()->setUser($owner);
    $workspace = (string) Str::uuid();
    DB::table('workspaces')->insert(['id' => $workspace, 'owner' => $owner->id, 'name' => 'Recovery']);
    $brand = (new Studio)->create(Request::create('/', 'POST', compact('workspace') + ['name' => 'Drill']))['id'];
    $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
    $page->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json')))];
    $body = json_encode(['name' => 'Synthetic', 'document' => $page]);
    $id = (new Documents)->write(Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], $body), $brand, 'pages')->getData()->id;
    $pub = new Publishing;
    $request = Request::create('/', 'POST', $pub->impact($brand, 'pages', $id));
    $request->headers->set('Idempotency-Key', (string) Str::uuid());
    $job = $pub->submit($request, $brand, 'pages', $id, 'publications')->getData()->job_id;
    (new Activate($job))->handle();
}
$user = User::sole();
verifyCopy($user->getRawOriginal('mfa_secret') !== $sample && hash_equals($sample, $user->mfa_secret));
$page = DB::table('documents')->whereKind('pages')->sole();
[$brand, $snapshot] = Delivery::live($page->id);
verifyCopy(DB::table('workspaces')->sole()->owner === $user->id && $brand->live === DB::table('releases')->sole()->id);
$inventory = [$page->id, $brand->id, $brand->live, $user->id, $snapshot->revision];
foreach (Storage::allFiles() as $path) {
    $inventory[$path] = hash('sha256', Storage::get($path));
}
verifyCopy(count($inventory) > 5);
if ($seed) {
    file_put_contents("$dir/inventory", json_encode($inventory));
    exit;
}
verifyCopy(file_get_contents("$dir/inventory") === json_encode($inventory));
foreach (['/p/', '/embed/pages/'] as $path) {
    $response = (new Delivery)->show(Request::create($path.$page->id), $page->id);
    verifyCopy($response->getStatusCode() === 200 && str_contains($response->getContent(), 'Example question'));
}
echo "Isolated PostgreSQL copy and independent object root matched source owner, live pointer, revision, object hashes, encrypted MFA sample and standalone/embed responses. No restored jobs dispatched.\n";
