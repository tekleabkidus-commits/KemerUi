<?php

// Invented records for tests/load.sh, in a database that is thrown away.
require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

if (getenv('KEMER_TEST_LOCAL') !== 'yes' || config('database.connections.pgsql.host') !== '127.0.0.1' || config('database.connections.pgsql.database') !== 'kemer_test') {
    throw new RuntimeException('Only for the disposable kemer_test on this computer.');
}
$owner = User::create(['name' => 'Load', 'email' => 'load@example.org', 'password' => Str::random(40)]);
[$workspace, $brand] = [(string) Str::uuid(), (string) Str::uuid()];
DB::table('workspaces')->insert(['id' => $workspace, 'name' => 'Load', 'owner' => $owner->id]);
DB::table('brands')->insert(['id' => $brand, 'workspace' => $workspace, 'name' => 'Load', 'slug' => $brand, 'origins' => json_encode(['https://betting.example'])]);
DB::table('promo_codes')->insert(['id' => (string) Str::uuid(), 'brand' => $brand, 'code' => 'LOADTEST', 'amount' => 10, 'design' => 'ticket', 'starts_at' => now()->subHour(), 'ends_at' => now()->addDay()]);
// 5,000 players with a code of their own.
foreach (array_chunk(range(1, 5000), 500) as $some) {
    DB::table('promo_players')->insert(array_map(fn ($n) => ['id' => (string) Str::uuid(), 'brand' => $brand, 'player' => "made-up-$n", 'code' => "MADEUP$n", 'key' => "madeup$n",
        'amount' => 50, 'design' => 'vip', 'ends_at' => now()->addDay()], $some));
}
echo $brand;
