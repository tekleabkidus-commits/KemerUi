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
if ($argv[1] === 'counted') {
    if (method_exists(App\PromoKept::class, 'flush')) {
        App\PromoKept::flush($argv[2], true);
    }
    echo json_encode(DB::table('promo_counts')->whereCode($argv[3])->first(['seen', 'pressed'])), ' personal ', json_encode(DB::table('promo_players')->selectRaw("count(*) filter (where state <> 'wait') as answered")->first()), ' redeemed ', DB::table('promo_redeemed')->count();
    exit;
}
$owner = User::create(['name' => 'Load', 'email' => 'load@example.org', 'password' => Str::random(40)]);
[$workspace, $brand, $code] = [(string) Str::uuid(), (string) Str::uuid(), (string) Str::uuid()];
DB::table('workspaces')->insert(['id' => $workspace, 'name' => 'Load', 'owner' => $owner->id]);
DB::table('brands')->insert(['id' => $brand, 'workspace' => $workspace, 'name' => 'Load', 'slug' => $brand, 'origins' => json_encode(['https://betting.example'])]);
if ($argv[1] !== 'none') {
    DB::table('promo_codes')->insert(['id' => $code, 'brand' => $brand, 'code' => 'LOADTEST', 'amount' => 10, 'design' => 'ticket', 'starts_at' => now()->subHour(), 'ends_at' => now()->addDay()]);
}
$owners = 5000;
if ($argv[1] === 'signed') {
    foreach (array_chunk(range(1, $owners), 500) as $some) {
        DB::table('promo_players')->insert(array_map(fn ($n) => ['id' => (string) Str::uuid(), 'brand' => $brand, 'player' => "made-up-$n", 'code' => "MADEUP$n", 'key' => "madeup$n",
            'amount' => 50, 'design' => 'vip', 'ends_at' => now()->addDay()], $some));
    }
}
echo json_encode(['brand' => $brand, 'code' => $code, 'text' => 'LOADTEST', 'owners' => $owners]);
