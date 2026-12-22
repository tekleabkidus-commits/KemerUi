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
    if ($mode === 'built') {
        DB::connection()->beforeExecuting(function ($sql) use ($run) {
            if (str_contains($sql, 'from "brands"') && str_contains($sql, 'for update')) {
                echo "built\n";
                untilCondition(fn () => is_file(sys_get_temp_dir().'/cms-'.$run.'.resume'));
            }
        });
    }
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
$submit = function ($id, $kind = 'pages') use ($brand) {
    $pub = new Publishing;
    $r = Request::create('/', 'POST', $pub->impact($brand, $kind, $id));
    $r->headers->set('Idempotency-Key', (string) Str::uuid());

    return $pub->submit($r, $brand, $kind, $id, 'publications')->getData()->job_id;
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

// Pause after resolving media and writing artifacts, before the brand lock.
$media = new App\Media;
$image = function ($width) use ($brand, $media) {
    $file = Illuminate\Http\UploadedFile::fake()->image('test.png', $width, 320);
    $id = $media->upload(Request::create('/', 'POST', [], [], ['file' => $file]), $brand)['id'];
    (new App\ProcessMedia($id))->handle();

    return $id;
};
$save = function ($kind, $document) use ($brand) {
    $r = Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode(['name' => 'Mixed', 'document' => $document]));

    return (new Documents)->write($r, $brand, $kind)->getData()->id;
};
$old = $image(640);
$new = $image(960);
$hero = json_decode(file_get_contents(base_path('contracts/examples/modules/M01_hero.json')));
unset($hero->content->image->variant_id);
$hero->content->image->asset_id = $old;
$hero->content->headline->am = 'መግቢያ';
$hero->content->image->alt->am = 'ምስል';
$module = $save('modules', $hero);
(new Activate($submit($module, 'modules')))->handle();
$source = $live();
$revision = Resolver::manifest($brand, $source)[$module]->revision;
$ref = fn ($id, $pin = null) => (object) (['id' => $id, 'kind' => 'shared_module', 'shared_module_id' => $module]
    + ($pin ? ['mode' => 'pinned', 'revision_id' => $pin] : ['mode' => 'follow']));
$footer = clone $page;
$footer->nodes = [$ref('legacy', $source)];
$foot = $save('footers', $footer);
(new Activate($submit($foot, 'footers')))->handle();
$page->footer = (object) ['mode' => 'selected', 'footer_id' => $foot];
$page->nodes = [(object) ['id' => 'group1', 'kind' => 'group', 'children' => [$ref('current'), $ref('exact', $revision)]]];
$page->locales = ['am'];
$page->default_locale = $page->settings->locale_fallback->fallback_locale = 'am';
$page->settings->title->am = 'ርዕስ';
unset($page->settings->metadata);
$mixed = $save('pages', $page);
$base = $live();
$missing = $submit($mixed);
(new Activate($missing))->handle();
verifyReleaseCondition(str_contains(DB::table('operations')->find($missing)->reason, 'footer.settings.title · missing am')
    && $live() === $base && Delivery::live($x)[1]->revision === Resolver::manifest($brand, $base)[$x]->revision, 'Missing transitive locale changed live content.');
$footer->settings->title->am = 'ርዕስ';
$r = Request::create('/', 'PUT', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode(['document' => $footer]));
$r->headers->set('If-Match', '"v1"');
(new Documents)->write($r, $brand, 'footers', $foot);
(new Activate($submit($foot, 'footers')))->handle();
echo "Amharic page rejected untranslated footer title, prior release still readable. Corrected footer published separately.\n";
$plan = $media->usage(Request::create('/'), $brand, $old);
verifyReleaseCondition(isset($plan['indirect'][$mixed], $plan['indirect'][$foot]), 'Missing indirect references');
$mixedJob = $submit($mixed);
$worker = $work($mixedJob, 'built');
$worker->start();
untilCondition(fn () => str_contains($worker->getOutput(), "built\n") || ! $worker->isRunning());
verifyReleaseCondition($worker->isRunning(), 'Publication failed before activation. '.DB::table("operations")->find($mixedJob)->reason);
preg_match('/worker (\d+)/', $worker->getOutput(), $match);
try {
    $media->usage(Request::create('/', 'POST', ['token' => $plan['token'], 'replacement' => $new]), $brand, $old);
    $age = DB::selectOne('select extract(epoch from clock_timestamp()-xact_start) as age from pg_stat_activity where pid=?', [$match[1]])->age;
    verifyReleaseCondition($age > 0 && Delivery::live($module)[1]->document->content->image->asset_id === $old, 'Premature replacement.');
} finally {
    touch($signal);
}
verifyReleaseCondition($worker->wait() === 0, 'Activation failed');
unlink($signal);
$check = function ($current) use ($old, $mixed) {
    [, $snapshot] = Delivery::live($mixed);
    [$follow, $pin] = $snapshot->document->nodes[0]->children;
    $legacy = $snapshot->footer->nodes[0];
    verifyReleaseCondition($follow->id === 'current' && $pin->id === 'exact' && $legacy->id === 'legacy'
        && $follow->content->image->asset_id === $current && $pin->content->image->asset_id === $old
        && $legacy->content->image->asset_id === $old && isset($snapshot->media->$old, $snapshot->media->$current)
        && $legacy->content->image->alt->am === 'ምስል', 'Mixed-media resolution changed.');
};
$check($old);
(new Activate($submit($module, 'modules')))->handle();
$check($new);
verifyReleaseCondition(Documents::find($brand, 'pages', $mixed)->version === 1 && Documents::find($brand, 'footers', $foot)->version === 2, 'Indirect drafts rewritten.');
echo "Concurrent draft replacement before brand lock PASS, sampled open operation transaction age $age seconds. Group follower updated only on publication, exact pin and older footer release pin retained media, Amharic alt and identities.\n";

// A reviewed scheduled publication captures v3. Restoring v1 creates
// private v4 while the due job is between artifact I/O and activation.
$pub = new Publishing;
$prepare = function ($kind, $target, $extra = [], $action = 'publications') use ($pub, $brand) {
    $r = Request::create('/', 'POST', $extra + $pub->impact($brand, $kind, $target));
    $r->headers->set('Idempotency-Key', (string) Str::uuid());
    $send = fn () => $pub->submit($r, $brand, $kind, $target, $action)->getData()->job_id;
    $op = $send();
    verifyReleaseCondition($send() === $op && DB::table('operations')->find($op)->actor === auth()->id(), 'Operation identity changed.');

    return $op;
};
$duringBuild = function ($op, $action) use ($work, $signal) {
    $worker = $work($op, 'built');
    $worker->start();
    untilCondition(fn () => str_contains($worker->getOutput(), "built\n") || ! $worker->isRunning());
    verifyReleaseCondition($worker->isRunning(), 'No activation barrier. '.DB::table('operations')->find($op)->reason);
    preg_match('/worker (\d+)/', $worker->getOutput(), $match);
    try {
        $action();
        $sample = DB::selectOne('select extract(epoch from clock_timestamp()-xact_start) age, cardinality(pg_blocking_pids(pid)) blockers from pg_stat_activity where pid=?', [$match[1]]);
        echo "Owned activation sampled at {$sample->age}s with {$sample->blockers} blockers before brand lock.\n";
    } finally {
        touch($signal);
        $worker->wait();
        unlink($signal);
    }
    verifyReleaseCondition($worker->isSuccessful(), 'Activation process failed.');
    $result = DB::table('operations')->find($op);
    (new Activate($op))->handle();
    verifyReleaseCondition(DB::table('operations')->find($op)->release === $result->release, 'Duplicate activation.');

    return $result;
};
$hashes = fn () => array_map(fn ($asset) => hash('sha256', Illuminate\Support\Facades\Storage::get("originals/$asset")), [$old, $new]);
$originals = $hashes();
$sibling = Documents::find($brand, 'pages', $y);
$moduleDraft = Documents::find($brand, 'modules', $module);
$moduleDraft->document->content->headline->am = 'የታቀደ';
$r = Request::create('/', 'PUT', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode(['document' => $moduleDraft->document]));
$r->headers->set('If-Match', $moduleDraft->etag);
(new Documents)->write($r, $brand, 'modules', $module);
$oldVersion = collect($pub->versions($brand, 'modules', $module))->first(fn ($v) => $v['entry']->revision === $revision);
$restore = Request::create('/', 'POST', ['replace_draft' => true] + $oldVersion);
$restore->headers->set('If-Match', '"v3"');
$priorLive = $live();
$due = now()->addSeconds(3)->toAtomString();
$scheduled = $prepare('modules', $module, ['scheduled_at' => $due]);
(new Activate($scheduled))->handle();
verifyReleaseCondition(DB::table('operations')->find($scheduled)->status === 'scheduled', 'Activated before due time.');
untilCondition(fn () => now()->gte($due));
$result = $duringBuild($scheduled, function () use ($pub, $restore, $brand, $module, $live, $priorLive, $old) {
    $private = $pub->restoreDraft($restore, $brand, 'modules', $module)->getData();
    verifyReleaseCondition($private->version === 4 && $private->document->content->image->asset_id === $old && $live() === $priorLive, 'Restore leaked.');
});
verifyReleaseCondition($result->status === 'published' && $result->release === $live() &&
    Delivery::live($module)[1]->document->content->headline->am === 'የታቀደ' &&
    Documents::find($brand, 'modules', $module)->version === 4, 'Scheduled candidate changed.');
$check($new);
echo "Schedule PASS private restore remained v4 and only reviewed v3 activated.\n";

(new Activate($prepare('pages', $mixed, ['release_id' => $priorLive], 'rollbacks')))->handle();
$pinned = $live();
$rejoin = function () use ($pub, $brand, $mixed, $prepare) {
    request()->merge(['rejoin' => true]);
    try {
        $preview = $pub->preview($brand, 'pages', $mixed);
        (new Delivery)->preview($preview['grant_id']);

        return $prepare('pages', $mixed, ['rejoin' => true, 'preview_grant' => $preview['grant_id']]);
    } finally {
        request()->query->remove('rejoin');
    }
};
$op = $rejoin();
$plan = $media->usage(Request::create('/'), $brand, $old);
$result = $duringBuild($op, function () use ($media, $brand, $plan, $old, $new, $live, $pinned) {
    $media->usage(Request::create('/', 'POST', ['token' => $plan['token'], 'replacement' => $new]), $brand, $old);
    verifyReleaseCondition($live() === $pinned, 'Draft replacement moved live pointer.');
});
$entry = Resolver::manifest($brand, $live())[$mixed];
verifyReleaseCondition($result->status === 'published' && ! $entry->pinned &&
    $entry->bindings == json_decode($result->candidate)->rejoinReview->bindings, 'Rejoin bindings changed.');
$check($new);
// Intervening activation invalidates a scheduled base, even for a safe
// unrelated merge that an ordinary immediate publication could accept.
$stale = $prepare('modules', $module, ['scheduled_at' => now()->addSeconds(2)->toAtomString()]);
(new Activate($submit($x)))->handle();
$winner = $live();
untilCondition(fn () => now()->gte(DB::table('operations')->find($stale)->due));
(new Activate($stale))->handle();
verifyReleaseCondition(DB::table('operations')->find($stale)->status === 'conflict' && $live() === $winner &&
    $hashes() === $originals && Documents::find($brand, 'pages', $y) == $sibling, 'Stale schedule changed durable state.');
$check($new);
echo "Rejoin PASS reviewed bindings, exact and containing-release pins, original hashes, public identities and sibling draft preserved. Stale schedule conflicted.\n";
