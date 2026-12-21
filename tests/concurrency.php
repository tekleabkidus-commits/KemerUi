<?php

// Dedicated local smoke test. Use an isolated database with no scheduler running.
use App\Activate;
use App\Delivery;
use App\Documents;
use App\Models\User;
use App\Publishing;
use App\Resolver;
use App\Studio;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;

require dirname(__DIR__).'/vendor/autoload.php';
$app = require dirname(__DIR__).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! $app->environment('local') || getenv('KEMER_TEST_LOCAL') !== 'yes' || config('filesystems.default') !== 'local') {
    exit(2);
}
function verifyReleaseCondition($ok, $message)
{
    if (! $ok) {
        throw new RuntimeException($message);
    }
}
function untilCondition($fn)
{
    $end = microtime(true) + 20;
    while (! $fn()) {
        if (microtime(true) > $end) {
            throw new RuntimeException('Timeout waiting for workers.');
        }
        usleep(50000);
    }
}
if (isset($argv[1])) {
    [$script,$op,$mode,$run] = $argv;
    verifyReleaseCondition(Str::isUuid($run) && DB::table('operations as o')->join('brands as b', 'o.brand', 'b.id')->where('o.id', $op)->where('b.name', 'Concurrency '.$run)->exists(), 'Use synthetic jobs only.');
    $pid = DB::selectOne('select pg_backend_pid() as pid')->pid;
    echo "worker $pid\n";
    DB::listen(function ($q) use ($mode, $run) {
        if (! str_starts_with($q->sql, 'update "brands" set "live"')) {
            return;
        }
        if ($mode === 'abort') {
            exit(75);
        }
        if ($mode === 'pause') {
            echo "uncommitted\n";
            untilCondition(fn () => is_file(sys_get_temp_dir().'/cms-'.$run.'.resume'));
        }
    });
    (new Activate($op))->handle();
    exit;
}

Queue::fake();
$run = (string) Str::uuid();
$owner = User::create(['name' => 'Worker QA', 'email' => $run.'@example.org', 'password' => Str::random(64)]);
auth()->setUser($owner);
DB::table('workspaces')->insert(['id' => $run, 'name' => 'Concurrent builds', 'owner' => $owner->id]);
$brand = (new Studio)->create(Request::create('/', 'POST', ['workspace' => $run, 'name' => 'Concurrency '.$run]))['id'];
$page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
$page->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json')))];
$doc = function ($name) use ($page, $brand) {
    $r = Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode(['name' => $name, 'document' => $page]));

    return (new Documents)->write($r, $brand, 'pages')->getData()->id;
};
$submit = function ($id) use ($brand) {
    $pub = new Publishing;
    $r = Request::create('/', 'POST', $pub->impact($brand, 'pages', $id));
    $r->headers->set('Idempotency-Key', (string) Str::uuid());

    return $pub->submit($r, $brand, 'pages', $id, 'publications')->getData()->job_id;
};
$work = fn ($op, $mode) => new Process([PHP_BINARY, __FILE__, $op, $mode, $run], base_path(), ['KEMER_TEST_LOCAL' => 'yes'], null, 40);
$live = fn () => DB::table('brands')->whereId($brand)->value('live');
$count = fn () => DB::table('releases')->whereBrand($brand)->count();
$x = $doc('First');
$y = $doc('Second');
$first = $work($submit($x), 'pause');
$second = $work($submit($y), 'normal');
$first->start();
untilCondition(fn () => str_contains($first->getOutput(), 'uncommitted'));
$second->start();
untilCondition(fn () => preg_match('/worker (\d+)/', $second->getOutput()));
preg_match('/worker (\d+)/', $second->getOutput(), $match);
untilCondition(fn () => DB::selectOne('select cardinality(pg_blocking_pids(?)) as locks', [(int) $match[1]])->locks > 0);
verifyReleaseCondition(! $live() && $count() === 0, 'Uncommitted work became visible.');
$signal = sys_get_temp_dir().'/cms-'.$run.'.resume';
touch($signal);
verifyReleaseCondition($first->wait() === 0 && $second->wait() === 0, 'Worker execution failed');
unlink($signal);
$before = $live();
$entries = Resolver::manifest($brand, $before);
verifyReleaseCondition(isset($entries[$x],$entries[$y]) && $count() === 2, 'Lost publication');
foreach ([$x, $y] as $id) {
    verifyReleaseCondition(Delivery::live($id)[1]->revision === $entries[$id]->revision, 'Snapshot missing.');
}
echo "T-PUB-03 PASS separate PostgreSQL sessions observed real lock contention. Both committed pages resolve.\n";
$crash = $submit($x);
verifyReleaseCondition($work($crash, 'abort')->run() === 75, 'Worker did not exit before commit');
verifyReleaseCondition($live() === $before && $count() === 2 && Delivery::live($x)[1]->revision === $entries[$x]->revision, 'Partial activation after abrupt exit');
verifyReleaseCondition(DB::table('operations')->whereId($crash)->value('status') === 'queued', 'Job was lost');
$work($crash, 'normal')->mustRun();
$after = $live();
$work($crash, 'normal')->mustRun();
verifyReleaseCondition($after !== $before && $after === $live() && $count() === 3, 'Retry activated twice');
verifyReleaseCondition(Delivery::live($x)[1]->revision !== $entries[$x]->revision && Delivery::live($y)[1]->revision === $entries[$y]->revision, 'Unrelated snapshot changed');
echo "T-OPS-01 PASS abrupt worker exit after pointer write before commit. Previous artifact survived, queued operation retried and replayed exactly once.\n";
