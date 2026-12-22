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
if (($argv[1] ?? '') === 'editor-role') {
    abort_unless(Str::isUuid($users->brand) && preg_match('/^[0-9a-f-]{36}@example\.org$/D', $users->email)
        && in_array($users->role, ['Editor', 'Viewer'], true), 400);
    $actor = User::whereEmail($users->email)->whereName('QA Editor')->firstOrFail();
    echo DB::table('members')->whereBrand($users->brand)->whereStaff($actor->id)
        ->whereIn('role', ['Editor', 'Viewer'])->update(['role' => $users->role]);
    exit;
}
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
if (in_array($argv[1] ?? '', ['am', 'paging'], true)) {
    Queue::fake();
    $publish = function ($kind, $id) use ($brand) {
        $pub = new Publishing;
        $r = Request::create('/', 'POST', $pub->impact($brand, $kind, $id));
        $r->headers->set('Idempotency-Key', (string) Str::uuid());
        $job = $pub->submit($r, $brand, $kind, $id, 'publications')->getData()->job_id;
        (new Activate($job))->handle();
        $op = DB::table('operations')->find($job);
        if ($op->status !== 'published') {
            throw new RuntimeException($op->reason);
        }
    };
    $settings = Documents::find($brand, 'settings');
}
if (($argv[1] ?? '') === 'am') {
    foreach (range(1, 27) as $index) {
        $invite = (string) Str::uuid();
        DB::table('invitations')->insert(['id' => $invite, 'brand' => $brand, 'actor' => auth()->id(),
            'email' => "window$index@example.org", 'role' => 'Viewer', 'token_hash' => $invite, 'status' => 'revoked',
            'expires_at' => now()->subHour(), 'created_at' => now()->subMinutes($index),
            'request_key' => $invite, 'digest' => 'synthetic']);
    }
    $settings->document->locales = ['am'];
    $settings->document->default_locale = 'am';
    DB::table('documents')->whereId($settings->id)->update(['document' => json_encode($settings->document)]);
    $publish('settings', $settings->id);
    $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
    unset($page->settings->metadata);
    $page->settings->title->am = 'መግቢያ';
    $page->locales = ['am'];
    $page->default_locale = $page->settings->locale_fallback->fallback_locale = 'am';
    $hero = json_decode(file_get_contents(base_path('contracts/examples/modules/M01_hero.json')));
    unset($hero->content->image);
    $hero->variant = 'text_only';
    $group = (object) ['id' => 'group_1', 'kind' => 'group', 'layout' => (object) [], 'children' => [$hero]];
    $shared = Documents::rekey(json_decode(json_encode($hero)));
    $shared->content->headline->am = 'እንኳን ደህና መጡ';
    $footer = clone $page;
    $footer->nodes = [Documents::rekey(json_decode(json_encode($shared)))];
    $footer->nodes[0]->content->headline->am = 'መረጃ';
    $page->nodes = [$group];
    foreach (['modules' => $shared, 'footers' => $footer, 'pages' => $page] as $kind => $document) {
        foreach (range(1, 27) as $i) {
            $name = sprintf('QA %02d', $i);
            $r = Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode(compact('document', 'name')));
            $id = (new Documents)->write($r, $brand, $kind)->getData()->id;
            DB::table("documents")->whereId($id)->update(["updated_at" => now()->subMinutes(28 - $i)]);
            if ($i === 1 && $kind !== 'pages') {
                $publish($kind, $id);
            }
        }
    }
    echo json_encode(compact('brand', 'id'));
    exit;
}
if (($argv[1] ?? '') === 'paging') {
    $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
    $page->settings->title = (object) ['en' => 'Stored English title'];
    $page->nodes = [];
    foreach (range(1, 27) as $i) {
        $input = ['name' => $i === 1 ? 'QA%_ original' : "QA item $i", 'document' => $page];
        $r = Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode($input));
        (new Documents)->write($r, $brand, 'pages');
        $publish('settings', $settings->id);
    }
}
if (in_array($argv[1] ?? '', ['published', 'core', 'content', 'keyboard'], true)) {
    Queue::fake();
    $load = fn ($file) => json_decode(file_get_contents(base_path("contracts/examples/$file.json")));
    $page = $load('page_shared_bindings');
    $hero = $load('modules/M01_hero');
    $hero->variant = 'text_only';
    unset($hero->content->image);
    $hero->actions = $load('modules/M03_icon_navigation')->actions;
    $hero->content->buttons = [(object) ['id' => 'first', 'action' => $hero->actions[0]->id, 'treatment' => 'primary', 'label' => (object) ['en' => 'Published link']]];
    $page->nodes = [$hero];
    if ($argv[1] === 'keyboard') {
        $page->nodes[] = $load('modules/M09_faq');
        $page->nodes[] = (object) ['kind' => 'group', 'id' => 'group_1', 'layout' => (object) [], 'children' => [$load('modules/M10_rich_text')]];
    }
    if ($argv[1] === 'content') {
        abort_unless(config('filesystems.default') === 'local', 400);
        $copy = fn ($doc) => json_decode(json_encode($doc));
        $reject = function ($doc) use ($brand) {
            try {
                App\Contract::check('modules', $doc, $brand, true);
            } catch (Symfony\Component\HttpKernel\Exception\HttpException $e) {
                if ($e->getStatusCode() === 422) {
                    return;
                }
                throw $e;
            }
            throw new RuntimeException('Invalid video accepted');
        };
        $file = Illuminate\Http\UploadedFile::fake()->image('context.png', 480, 270);
        $asset = (new App\Media)->upload(Request::create('/', 'POST', [], [], ['file' => $file]), $brand)['id'];
        (new App\ProcessMedia($asset))->handle();
        $req = Request::create('/', 'PATCH', ['rights' => 'Synthetic QA artwork']);
        $req->headers->set('If-Match', '"v1"');
        (new App\Media)->metadata($req, $brand, $asset);
        require __DIR__.'/seed-videos.php';
        $gallery = $load('modules/M11_image_gallery');
        $gallery->content->heading = (object) ['en' => 'Trail views'];
        $gallery->content->items[0]->image = (object) ['kind' => 'image', 'asset_id' => $asset, 'alt' => (object) ['en' => 'View', 'am' => 'እይታ']];
        $timer = $load('modules/M14_countdown');
        $timer->content->ends_at = now()->addDays(2)->toISOString();
        $social = $load('modules/M16_social_strip');
        $social->content->heading = (object) ['en' => 'Trail news'];
        $social->content->channels[0]->service = 'website';
        $panels = $load('modules/M17_tabs');
        $panels->content->heading = (object) ['en' => 'Stops'];
        $table = $load('modules/M18_comparison_table');
        $table->content->title = (object) ['en' => 'Distances'];
        $table->content->columns[] = (object) ['id' => 'alt', 'label' => (object) ['en' => 'Alternative'], 'highlight' => true];
        $table->content->rows[0]->cells[] = (object) ['en' => 'Four miles', 'am' => 'አራት ማይል'];
        $legal = $load('modules/M20_legal');
        $legal->content->title = (object) ['en' => 'Safety rules'];
        $page->nodes = [$gallery, $node, $load('modules/M13_announcement'), $timer, $load('modules/M15_support_panel'), $social, $panels, $table, $load('modules/M19_app_download'), $legal];
    }
    if ($argv[1] === 'core') {
        $payment = $load('modules/M07_payment_actions');
        $payment->content->heading = (object) ['en' => 'Payment options'];
        $payment->content->actions_list = [];
        $payment->actions = [];
        foreach (['deposit', 'withdraw', 'alternative'] as $i => $key) {
            $label = (object) ['en' => ucfirst($key)];
            $payment->actions[] = (object) ['id' => $key, 'type' => 'open_url', 'label' => $label, 'target' => 'new_tab', 'payload' => (object) ['url' => "https://demo.example/$key"]];
            if ($i < 2) {
                $payment->content->actions_list[] = (object) ['id' => 'item_'.$key, 'action' => $key, 'label' => $label, 'emphasis' => $i ? 'secondary' : 'primary'];
            }
        }
        $text = $load('modules/M10_rich_text');
        $text->content->heading = (object) ['en' => 'Travel notes'];
        $text->actions = $load('modules/M07_payment_actions')->actions;
        $body = $text->content->body->en;
        $body->children[0]->children[0]->marks = ['strong'];
        $body->children[0]->children[] = (object) ['type' => 'link', 'action_id' => $text->actions[0]->id,
            'children' => [(object) ['type' => 'text', 'text' => 'Learn']]];
        $body->children[] = (object) ['type' => 'heading', 'level' => 4,
            'children' => [(object) ['type' => 'text', 'text' => 'Packing']]];
        $page->nodes = [$payment, $text];
    }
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
