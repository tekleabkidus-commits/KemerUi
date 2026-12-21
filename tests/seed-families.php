<?php

// Persist the catalogue and replay the editor's versioned writes on disposable local data.
use App\Activate;
use App\Contract;
use App\Delivery;
use App\Documents;
use App\Media;
use App\Models\User;
use App\ProcessMedia;
use App\Publishing;
use App\Studio;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;

require dirname(__DIR__).'/vendor/autoload.php';
$app = require dirname(__DIR__).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! $app->environment('local') || getenv('KEMER_TEST_LOCAL') !== 'yes' || config('filesystems.default') !== 'local') {
    exit(2);
}
Queue::fake();
function ensureFixture($valid, $message)
{
    if (! $valid) {
        throw new RuntimeException($message);
    }
}
$workspace = (string) Str::uuid();
$owner = User::create(['name' => 'Catalogue QA', 'email' => $workspace.'@example.org', 'password' => Str::random(45)]);
auth()->setUser($owner);
DB::table('workspaces')->insert(['id' => $workspace, 'name' => 'Family QA', 'owner' => $owner->id]);
$brand = (new Studio)->create(Request::create('/', 'POST', ['workspace' => $workspace, 'name' => 'Family QA']))['id'];
$asset = (new Media)->upload(Request::create('/', 'POST', [], [], ['file' => UploadedFile::fake()->image('step.png', 480, 260)]), $brand)['id'];
(new ProcessMedia($asset))->handle();
$load = fn ($file) => json_decode(file_get_contents(base_path("contracts/examples/$file.json")));
$copy = fn ($doc) => json_decode(json_encode($doc));
$save = function ($kind, $doc, $last = null, $name = 'Family QA') use ($brand) {
    // Materialize schema defaults before comparing the saved representation.
    Contract::check($kind, $doc, $brand);
    $r = Request::create('/', $last ? 'PUT' : 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode(['name' => $name, 'document' => $doc], JSON_THROW_ON_ERROR));
    if ($last) {
        $r->headers->set('If-Match', $last->etag);
    }
    $saved = (new Documents)->write($r, $brand, $kind, $last->id ?? null)->getData();
    $read = Documents::find($brand, $kind, $saved->id);
    ensureFixture($read->document == $doc, 'Draft did not round trip');

    return $read;
};
$release = function ($entry, $expected = 'published') use ($brand) {
    $pub = new Publishing;
    $body = $pub->impact($brand, $entry->kind, $entry->id);
    $r = Request::create('/', 'POST', $body);
    $r->headers->set('Idempotency-Key', (string) Str::uuid());
    $job = $pub->submit($r, $brand, $entry->kind, $entry->id, 'publications')->getData()->job_id;
    (new Activate($job))->handle();
    $result = DB::table('operations')->find($job);
    ensureFixture($result->status === $expected, $result->reason ?? 'Unexpected publication outcome');
};
$reject = function ($n, $strict = true) use ($brand) {
    try {
        Contract::check('modules', $n, $brand, $strict);
    } catch (HttpException $e) {
        ensureFixture($e->getStatusCode() === 422, 'Unexpected validation status');

        return;
    }
    throw new RuntimeException('Invalid '.$n->type_key.' accepted');
};
$out = [];
if (($argv[1] ?? '') === 'locks') {
    require __DIR__.'/lock-probe.php';

    return;
}
if (in_array($argv[1] ?? '', ['images', 'movies', 'notices', 'timers', 'support', 'social', 'panels', 'comparison', 'downloads', 'policy', 'rankings', 'results', 'metrics', 'agents', 'locations', 'contacts', 'sticky', 'popups', 'manual-editor'], true)) {
    require __DIR__.'/seed-content.php';

    return;
}
if (in_array($argv[1] ?? '', ['navigation', 'promotions', 'tournaments', 'games', 'payments', 'editorial'], true)) {
    require __DIR__.'/seed-collections.php';

    return;
}
if (($argv[1] ?? '') === 'videos') {
    require __DIR__.'/seed-videos.php';

    return;
}
if (($argv[1] ?? '') === 'forms') {
    require __DIR__.'/seed-form.php';

    return;
}
if (($argv[1] ?? '') === 'rollback') {
    require __DIR__.'/seed-rollback.php';

    return;
}
if (($argv[1] ?? '') === 'slider') {
    require __DIR__.'/seed-slider.php';

    return;
}
if (($argv[1] ?? '') === 'hero') {
    require __DIR__.'/seed-hero.php';

    return;
}
foreach ([8 => ['vertical', 'cards', 'compact'], 9 => ['single_open', 'multiple_open', 'grouped']] as $family => $variants) {
    $faq = $family === 9;
    $list = $faq ? 'items' : 'steps';
    $heading = $faq ? 'heading' : 'title';
    $label = $faq ? 'question' : 'title';
    $body = $faq ? 'answer' : 'body';
    $template = $load($faq ? 'modules/M09_faq' : 'modules/M08_step_guide');
    Contract::check('modules', $template, $brand, true);
    $empty = $copy($template);
    $empty->content->$list = [];
    $reject($empty);
    $wrong = $copy($template);
    $wrong->content->{$list}[0]->$label->en = str_repeat('a', $faq ? 181 : 101);
    $reject($wrong);
    $bad = $copy($template);
    $bad->content->{$list}[0]->$body->en->children[0]->children[0]->text = ' ';
    $reject($bad);
    $bad->content->{$list}[0]->$body->en->children[0]->children[0]->text = str_repeat('a', 10001);
    $reject($bad);
    $max = $copy($template);
    $item = $max->content->{$list}[0];
    for ($i = 1; $i < ($faq ? 50 : 12); $i++) {
        $child = $copy($item);
        $child->id = 'child_'.$i;
        $max->content->{$list}[] = $child;
    }
    Contract::check('modules', $max, $brand, true);
    $extra = $copy($item);
    $extra->id = 'extra';
    $max->content->{$list}[] = $extra;
    $reject($max);
    $duplicate = $copy($template);
    $duplicate->content->{$list}[] = $copy($item);
    $reject($duplicate);
    if ($faq) {
        $wrong = $copy($template);
        $wrong->content->initially_open_ids = ['removed_id'];
        $reject($wrong, false);
    }
    foreach ($variants as $variant) {
        $node = $copy($template);
        $node->variant = $variant;
        $first = $node->content->{$list}[0];
        $first->id = 'first';
        $first->$label = (object) ['en' => 'First item', 'am' => 'የመጀመሪያ ክፍል'];
        $first->$body->am = $copy($first->$body->en);
        $first->$body->am->children[0]->children[0]->text = 'የመመሪያ ጽሑፍ';
        $node->actions = $load('modules/M03_icon_navigation')->actions;
        $action = $node->actions[0];
        $action->label->am = 'መረጃ';
        $node->content->$heading = (object) ['en' => 'Initial', 'am' => 'መነሻ'];
        if ($faq) {
            $first->group = (object) ['en' => 'Questions', 'am' => 'ጥያቄዎች'];
            foreach ($first->answer as $locale => $answer) {
                $answer->children[0]->children[] = (object) ['type' => 'link', 'action_id' => $action->id, 'children' => [(object) ['type' => 'text', 'text' => $locale === 'en' ? 'Full terms' : 'ደንብ']]];
            }
        } else {
            $node->content->intro = (object) ['en' => 'Introduction', 'am' => 'መግቢያ'];
            $first->action = $action->id;
            $first->image = (object) ['kind' => 'image', 'decorative' => false, 'asset_id' => $asset, 'alt' => (object) ['en' => 'Step illustration', 'am' => 'ምስል']];
            $node->content->buttons = [(object) ['id' => 'more', 'action' => $action->id, 'label' => $action->label, 'treatment' => 'primary']];
        }
        $module = $save('modules', $node);
        $release($module);
        $page = $load('page_shared_bindings');
        $page->nodes = [$page->nodes[0]];
        $page->nodes[0]->shared_module_id = $module->id;
        $linked = $save('pages', $page);
        $release($linked);
        $second = $copy($first);
        $second->id = 'second';
        $second->$label = (object) ['en' => 'Second item', 'am' => 'ሁለተኛ ክፍል'];
        if ($faq) {
            $second->group = (object) ['en' => 'Answers', 'am' => 'መልሶች'];
            $node->content->initially_open_ids = ['second'];
        }
        $node->content->{$list} = [$second, $first];
        $node->content->$heading = (object) ['en' => 'Updated', 'am' => 'አዲስ'];
        $node->style->text_color = '#123456';
        $node->responsive = (object) ['mobile' => (object) ['padding' => 8], 'tablet' => (object) ['padding' => 16], 'desktop' => (object) ['padding' => 24]];
        $module = $save('modules', $node, $module);
        $release($module);
        $snapshot = Delivery::live($linked->id)[1];
        ensureFixture($snapshot->document->nodes[0]->content->$heading->en === 'Updated', 'Follower lost change');
        $local = $copy($page);
        $local->nodes = [$copy($node), Documents::rekey($copy($node))];
        $local->nodes[1]->style = (object) [];
        $independent = $save('pages', $local);
        $release($independent);
        $local->nodes = [$local->nodes[1]];
        $independent = $save('pages', $local, $independent);
        $release($independent);
        $invalid = $copy($node);
        $invalid->actions = [];
        $release($save('modules', $invalid, $module), 'failed');
        $save('modules', $node, Documents::find($brand, 'modules', $module->id));
        $out[] = ['id' => $module->id, 'variant' => $variant, 'type' => $node->type_key, 'linked' => $linked->id, 'reset' => $independent->id];
    }
}
echo json_encode($out, JSON_THROW_ON_ERROR);
