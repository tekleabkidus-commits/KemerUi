<?php

// An invented page with pictures for tests/load-home.sh, in a database that is thrown away.
// load-home.php seed            makes them, and says what there is
// load-home.php publish <brand> <page> <number>   puts the next version live, as the worker on another server does
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

if (getenv('KEMER_TEST_LOCAL') !== 'yes' || config('database.connections.pgsql.host') !== '127.0.0.1' || config('database.connections.pgsql.database') !== 'kemer_test') {
    throw new RuntimeException('Only for the disposable kemer_test on this computer.');
}
function publish(string $brand, string $page, int $number, array $pictures): void
{
    $document = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
    $document->settings->metadata->title->en = "Version $number.";
    $document->nodes = array_fill(0, 12, json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json'))));
    [$release, $revision] = [(string) Str::uuid(), (string) Str::uuid()];
    $bytes = json_encode(['document' => $document, 'settings' => App\Studio::defaults(), 'footer' => null, 'actions' => [], 'media' => [], 'datasets' => [], 'forms' => [], 'revision' => $revision, 'deps' => [], 'renderer_version' => 'kemer-1']);
    Storage::put($path = "artifacts/$brand/$release/$page.json", $bytes);
    DB::table('releases')->insert(['id' => $release, 'brand' => $brand, 'actor' => User::value('id'), 'target' => $page, 'manifest' => json_encode([$page => ['id' => $page, 'kind' => 'pages', 'name' => 'Home', 'version' => $number, 'revision' => $revision, 'pinned' => false,
        'document' => $document, 'deps' => (object) [], 'media_ids' => $pictures, 'artifact' => $path, 'artifact_sha256' => hash('sha256', $bytes)]])]);
    DB::table('brands')->whereId($brand)->update(['live' => $release]);
}
if ($argv[1] === 'publish') {
    publish($argv[2], $argv[3], (int) $argv[4], DB::table('media')->whereBrand($argv[2])->pluck('id')->all());
    echo (int) (microtime(true) * 1000);
    exit;
}
$owner = User::create(['name' => 'Load', 'email' => 'load@example.org', 'password' => Str::random(40)]);
[$workspace, $brand, $page] = [(string) Str::uuid(), (string) Str::uuid(), (string) Str::uuid()];
DB::table('workspaces')->insert(['id' => $workspace, 'name' => 'Load', 'owner' => $owner->id]);
DB::table('brands')->insert(['id' => $brand, 'workspace' => $workspace, 'name' => 'Load', 'slug' => $brand, 'origins' => json_encode(['https://betting.example'])]);
DB::table('documents')->insert(['id' => $page, 'brand' => $brand, 'kind' => 'pages', 'name' => 'Home', 'slug' => 'home', 'document' => '{}']);
$pictures = [];
for ($i = 0; $i < 30; $i++) {
    $bytes = random_bytes(random_int(12000, 45000));
    DB::table('media')->insert(['id' => $id = (string) Str::uuid(), 'brand' => $brand, 'name' => 'a.png', 'uploader' => $owner->id, 'mime' => 'image/png', 'bytes' => 1, 'state' => 'ready',
        'variants' => json_encode([['file' => 640, 'type' => 'image/webp', 'width' => 640, 'size_bytes' => strlen($bytes)]])]);
    Storage::put("variants/$id/640", $bytes);
    $pictures[] = ['id' => $id, 'hash' => md5($bytes)];
}
for ($i = 1; $i <= 20; $i++) {
    publish($brand, $page, $i, array_column($pictures, 'id'));
}
echo json_encode(compact('brand', 'page', 'pictures'));
