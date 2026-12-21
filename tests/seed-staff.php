<?php

// Synthetic actors for the browser-only concurrency test, in a disposable local DB.
use App\Models\User;
use App\Studio;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

require dirname(__DIR__).'/vendor/autoload.php';
$app = require dirname(__DIR__).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! $app->environment('local') || getenv('KEMER_TEST_LOCAL') !== 'yes') {
    exit(2);
}
$users = json_decode(stream_get_contents(STDIN));
echo DB::transaction(function () use ($users) {
    $account = array_pop($users);
    $owner = User::create(['name' => 'Browser QA', 'email' => $account->email, 'password' => $account->password]);
    $workspace = (string) Str::uuid();
    DB::table('workspaces')->insert(['id' => $workspace, 'name' => 'Browser tests', 'owner' => $owner->id]);
    auth()->setUser($owner);
    $brand = (new Studio)->create(Request::create('/', 'POST', ['workspace' => $workspace, 'name' => 'Staff QA']))['id'];
    foreach ($users as $i => $staff) {
        $user = User::create(['email' => $staff->email, 'name' => 'QA Editor', 'password' => $staff->password]);
        DB::table('members')->insert(['brand' => $brand, 'staff' => $user->id, 'role' => $i === 2 ? 'Publisher' : 'Editor']);
    }

    return $brand;
});
