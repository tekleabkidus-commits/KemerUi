<?php

// Synthetic actors for the browser-only concurrency test, in a disposable local DB.
use App\Activate;
use App\Documents;
use App\Models\User;
use App\Publishing;
use App\Studio;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;

require dirname(__DIR__).'/vendor/autoload.php';
$app = require dirname(__DIR__).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! $app->environment('local') || getenv('KEMER_TEST_LOCAL') !== 'yes') {
    exit(2);
}
$users = json_decode(stream_get_contents(STDIN));
$matrix = ($argv[1] ?? '') === 'matrix';
if ($matrix && config('mail.default') !== 'array') {
    throw new RuntimeException('Use the local array mailer only.');
}
if (($argv[1] ?? '') === 'expire-invite') {
    abort_unless(Str::isUuid($users->brand) && preg_match('/^[0-9a-f-]{36}@example\.org$/D', $users->email), 400);
    echo DB::table('invitations')->whereBrand($users->brand)->whereEmail($users->email)->whereStatus('pending')->update(['expires_at' => now()->subMinute()]);
    exit;
}
$scopes = ($argv[1] ?? '') === 'scopes';
$brand = DB::transaction(function () use ($users, $scopes, $matrix) {
    $account = array_pop($users);
    $owner = User::create(['name' => 'Browser QA', 'email' => $account->email, 'password' => $account->password]);
    $workspace = (string) Str::uuid();
    DB::table('workspaces')->insert(['id' => $workspace, 'name' => 'Browser tests', 'owner' => $owner->id]);
    auth()->setUser($owner);
    $brand = (new Studio)->create(Request::create('/', 'POST', ['workspace' => $workspace, 'name' => 'Staff QA']))['id'];
    foreach ($users as $i => $staff) {
        $user = User::create(['email' => $staff->email, 'name' => 'QA Editor', 'password' => $staff->password]);
        DB::table('members')->insert(['brand' => $brand, 'staff' => $user->id, 'role' => $matrix
            ? ['Viewer', 'Editor', 'Publisher', 'Administrator'][$i]
            : ($scopes ? ($i === 1 ? 'Administrator' : 'Viewer') : ($i === 2 ? 'Publisher' : 'Editor'))]);
    }

    return $brand;
});
if (($argv[1] ?? '') === 'published') {
    Queue::fake();
    $load = fn ($file) => json_decode(file_get_contents(base_path("contracts/examples/$file.json")));
    $page = $load('page_shared_bindings');
    $hero = $load('modules/M01_hero');
    $hero->variant = 'text_only';
    unset($hero->content->image);
    $hero->actions = $load('modules/M03_icon_navigation')->actions;
    $hero->content->buttons = [(object) ['id' => 'first', 'action' => $hero->actions[0]->id, 'treatment' => 'primary', 'label' => (object) ['en' => 'Published link']]];
    $page->nodes = [$hero];
    $r = Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode(['name' => 'Keyboard QA', 'document' => $page]));
    $id = (new Documents)->write($r, $brand, 'pages')->getData()->id;
    $pub = new Publishing;
    $r = Request::create('/', 'POST', $pub->impact($brand, 'pages', $id));
    $r->headers->set('Idempotency-Key', (string) Str::uuid());
    $job = $pub->submit($r, $brand, 'pages', $id, 'publications')->getData()->job_id;
    (new Activate($job))->handle();
    if (DB::table('operations')->find($job)->status !== 'published') {
        throw new RuntimeException('Publication failed');
    }
    echo json_encode(compact('id', 'brand'));
} else {
    echo $brand;
}
