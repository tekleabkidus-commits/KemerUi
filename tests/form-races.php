<?php

use App\Activate;
use App\Api\Gateway;
use App\Delivery;
use App\Documents;
use App\Models\User;
use App\Publishing;
use App\Studio;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Contracts\Http\Kernel as Http;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Opis\JsonSchema\Validator;
use Symfony\Component\Process\Process;
use Symfony\Component\Yaml\Parser;

require dirname(__DIR__).'/vendor/autoload.php';
$app = require dirname(__DIR__).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
function ensureForm($ok, $message)
{
    if (! $ok) {
        throw new RuntimeException($message);
    }
}
ensureForm($app->environment('testing') && getenv('KEMER_TEST_LOCAL') === 'yes' && is_dir(getenv('KEMER_DRILL'))
    && DB::connection()->getDatabaseName() === 'kemer_drill' && config('database.connections.pgsql.port') != 5432
    && config('cache.default') === 'array', 'Use form-races.sh only.');
config(['filesystems.disks.local.root' => getenv('KEMER_DRILL').'/private', 'cms.forms' => true]);
if (isset($argv[1])) {
    [$form, $data, $expiry] = json_decode(stream_get_contents(STDIN));
    echo DB::selectOne('select pg_backend_pid() as pid')->pid."\n";
    if ($expiry) {
        // Cross the immutable visibility boundary while awaiting the final
        // shared lock. No manifest or lease timestamps are modified.
        DB::listen(function ($q) use ($expiry) {
            if (str_contains($q->sql, 'from "brands"') && str_contains($q->sql, 'for share')) {
                Carbon::setTestNow(Carbon::parse($expiry));
            }
        });
    }
    $r = Request::create("/public/v1/forms/$form/submissions", 'POST', [], [], [], [
        'CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'text/html',
        'HTTP_IDEMPOTENCY_KEY' => $data->submission_id,
    ], json_encode($data));
    $response = $app->make(Http::class)->handle($r);
    $status = $response->getStatusCode();
    $body = json_decode($response->getContent());
    $spec = (new Parser(maxAliasesForCollections: 512))->parseFile(base_path('contracts/openapi.yaml'));
    $entry = $spec['paths']['/public/v1/forms/{formPublicId}/submissions']['post']['responses'][$status] ?? null;
    if (isset($entry['$ref'])) {
        $entry = $spec['components']['responses'][basename($entry['$ref'])];
    }
    $schema = $entry['content'][$response->headers->get('Content-Type')]['schema'] ?? null;
    ensureForm($schema && (new Validator)->validate($body, Gateway::schema($schema))->isValid()
        && $response->headers->hasCacheControlDirective('no-store') && $response->headers->has('X-Request-ID')
        && ($status === 202 || $body->request_id === $response->headers->get('X-Request-ID')), "Invalid submission response $status.");
    echo json_encode([$status, $body->receipt_id ?? null]);
    exit;
}
Queue::fake();
$owner = User::factory()->create();
auth()->setUser($owner);
$workspace = (string) Str::uuid();
DB::table('workspaces')->insert(['id' => $workspace, 'owner' => $owner->id, 'name' => 'Forms']);
$brand = (new Studio)->create(Request::create('/', 'POST', compact('workspace') + ['name' => 'Form race']))['id'];
$load = fn ($name) => json_decode(file_get_contents(base_path("contracts/examples/$name.json")));
$save = function ($kind, $document, $id = null) use ($brand) {
    $r = Request::create('/', $id ? 'PUT' : 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode(['name' => 'Race', 'document' => $document]));
    if ($id) {
        $r->headers->set('If-Match', Documents::find($brand, $kind, $id)->etag);
    }

    return (new Documents)->write($r, $brand, $kind, $id)->getData()->id;
};
$publish = function ($kind, $id, $source = null) use ($brand) {
    $pub = new Publishing;
    $r = Request::create('/', 'POST', ['release_id' => $source] + $pub->impact($brand, $kind, $id));
    $r->headers->set('Idempotency-Key', (string) Str::uuid());
    $job = $pub->submit($r, $brand, $kind, $id, $source ? 'rollbacks' : 'publications')->getData()->job_id;
    (new Activate($job))->handle();
    $op = DB::table('operations')->find($job);
    ensureForm($op->status === 'published', $op->reason);

    return $op->release;
};
$definition = $load('forms/definition_draft')->document;
$form = $save('form-definitions', $definition);
$publish('form-definitions', $form);
$node = $load('modules/M26_form_bound_to_definition');
$node->content->form_definition_id = $form;
$node->actions = $load('modules/M26_form')->actions;
$node->actions[0]->id = $node->content->privacy_action;
$page = $load('page_shared_bindings');
$page->nodes = [$node];
$page->locales = ['en', 'am'];
$page->settings->locale_fallback->enabled = true;
$expiry = now()->addHour()->toAtomString();
$page->settings->visibility = (object) ['enabled' => true, 'ends_at' => $expiry];
$id = $save('pages', $page);
$original = $publish('pages', $id);
$data = $load('forms/submission');
$data->form_revision_id = Delivery::live($id)[1]->forms->$form->revision;
$data->fields->example_message = '01';
$definition->retention_days = 30;
$save('form-definitions', $definition, $form);
$publish('form-definitions', $form);
$publish('pages', $id, $original);
$race = function ($label, $expected, $change = null, $clock = null) use ($form, $data, $brand) {
    $workers = DB::transaction(function () use ($form, $data, $brand, $change, $clock) {
        DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
        foreach ([0, 1] as $i) {
            $p = new Process([PHP_BINARY, __FILE__, 'retry'], base_path(), timeout: 60);
            $p->setInput(json_encode([$form, $data, $clock]));
            $p->start();
            $workers[] = $p;
        }
        $deadline = microtime(true) + 40;
        foreach ($workers as $p) {
            while (! ($pid = (int) $p->getOutput()) || ! DB::selectOne('select cardinality(pg_blocking_pids(?)) n', [$pid])->n) {
                ensureForm($p->isRunning() && microtime(true) < $deadline, 'No shared lock contention. '.$p->getErrorOutput());
                usleep(50000);
            }
        }
        if ($change) {
            $change();
        }

        return $workers;
    });
    foreach ($workers as $worker) {
        ensureForm($worker->wait() === 0, 'HTTP child failed. '.$worker->getErrorOutput());
        [$code, $receipt] = json_decode(explode("\n", $worker->getOutput())[1]);
        $row = DB::table('submissions')->whereForm($form)->sole();
        ensureForm($code === $expected && $receipt === ($expected === 202 ? $row->id : null)
            && $row->revision === $data->form_revision_id && strtotime($row->expires) <= now()->addDays(30)->timestamp, "$label returned $code.");
    }
    echo "$label PASS two blocked requests, HTTP $expected, one retained receipt.\n";
};
$race('Identical submission', 202);
$data->fields->example_message = '1';
$race('Changed numeric text', 409);
$data->fields->example_message = '01';
$race('Expiry at final lock', 409, null, $expiry);
foreach ([$id => 409, $form => 410] as $target => $status) {
    $scope = DB::table('documents')->whereBrand($brand)->whereId($target);
    $race($status === 410 ? 'Form withdrawal' : 'Page withdrawal', $status, fn () => $scope->update(['disabled' => true]));
    $scope->update(['disabled' => false]);
}
$definition->consent->label->en = 'Revised synthetic policy';
$save('form-definitions', $definition, $form);
$race('Policy switch', 409, fn () => $publish('form-definitions', $form));
ensureForm(Delivery::live($id)[1]->forms->$form->revision === $data->form_revision_id, 'Pinned page changed.');
