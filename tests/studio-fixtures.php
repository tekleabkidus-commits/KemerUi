<?php

// This fixture is deliberately unavailable to a deployed or retained installation.
// It only appends synthetic records to the disposable, loopback CI database.
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\User;
use App\ProcessMedia;
use App\Studio;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

if (getenv('KEMER_TEST_LOCAL') !== 'yes' || ! app()->environment('testing') || config('database.default') !== 'pgsql'
    || config('database.connections.pgsql.database') !== 'kemer_test'
    || ! in_array(config('database.connections.pgsql.host'), ['127.0.0.1', 'localhost'], true)
    || config('mail.default') !== 'array' || config('cms.forms') || config('cms.events') || config('cms.provider_endpoints') || config('cms.purge_url')) {
    throw new RuntimeException('Studio fixture requires isolated kemer_test on loopback, testing mode and disabled external delivery.');
}

$fixture = DB::transaction(function () {
    $suffix = (string) Str::uuid();
    $credentials = [];
    foreach (['owner', 'viewer', 'foreign'] as $role) {
        $password = Str::random(40);
        $user = User::factory()->create(['name' => 'Studio CI '.ucfirst($role),
            'email' => $role.'-'.$suffix.'@example.org', 'password' => $password]);
        if ($role === 'owner') {
            // A retained enrollment must not cause a challenge while the requested hold is active.
            $user->forceFill(['mfa_secret' => OTPHP\TOTP::generate()->getSecret()])->save();
        }
        $credentials[$role] = ['id' => $user->id, 'email' => $user->email, 'password' => $password];
    }
    $brandFor = function (int $owner, string $name): array {
        $workspace = (string) Str::uuid();
        $brand = (string) Str::uuid();
        DB::table('workspaces')->insert(['id' => $workspace, 'name' => $name.' workspace', 'owner' => $owner]);
        DB::table('brands')->insert(['id' => $brand, 'workspace' => $workspace, 'name' => $name, 'slug' => $brand,
            // The website that tests/studio-publish.mjs serves.
            'origins' => json_encode(['http://localhost:8599'])]);
        foreach (['settings' => Studio::defaults(), 'destinations' => ['actions' => []]] as $kind => $document) {
            DB::table('documents')->insert(['id' => (string) Str::uuid(), 'brand' => $brand, 'kind' => $kind,
                'name' => ucfirst($kind), 'document' => json_encode($document, JSON_THROW_ON_ERROR)]);
        }

        return compact('brand', 'workspace');
    };
    $own = $brandFor($credentials['owner']['id'], 'Studio CI');
    $foreign = $brandFor($credentials['foreign']['id'], 'Foreign private workspace');
    DB::table('members')->insert(['brand' => $own['brand'], 'staff' => $credentials['viewer']['id'], 'role' => 'Viewer']);

    $archived = (string) Str::uuid();
    $module = json_decode(file_get_contents(base_path('contracts/examples/modules/M10_rich_text.json')));
    $module->id = (string) Str::uuid();
    $module->content->body->en->children[0]->children[0]->text = 'Archived Studio example';
    DB::table('documents')->insert(['id' => $archived, 'brand' => $own['brand'], 'kind' => 'modules',
        'name' => 'Archived Studio sample', 'document' => json_encode($module), 'archived' => true, 'disabled' => true]);

    $form = (string) Str::uuid();
    $definition = json_decode(file_get_contents(base_path('contracts/examples/forms/definition_draft.json')))->document;
    DB::table('documents')->insert(['id' => $form, 'brand' => $own['brand'], 'kind' => 'form-definitions',
        'name' => 'Studio contact sample', 'document' => json_encode($definition)]);
    $submission = (string) Str::uuid();
    DB::table('submissions')->insert(['id' => $submission, 'brand' => $own['brand'], 'form' => $form,
        'revision' => (string) Str::uuid(), 'request_key' => $submission,
        'body' => encrypt(json_encode(['locale' => 'en', 'consent' => true,
            'fields' => ['example_message' => 'Studio synthetic inbox message', 'topic' => 'general']]), false),
        'expires' => now()->addDay()]);
    $expired = (string) Str::uuid();
    DB::table('submissions')->insert(['id' => $expired, 'brand' => $own['brand'], 'form' => $form,
        'request_key' => $expired, 'body' => 'Expired fixture must not be decrypted', 'expires' => now()->subDay()]);

    $operation = (string) Str::uuid();
    DB::table('operations')->insert(['id' => $operation, 'brand' => $own['brand'], 'actor' => $credentials['owner']['id'],
        'request_key' => $operation, 'digest' => 'synthetic-studio-fixture', 'status' => 'failed', 'reason' => 'Synthetic interrupted publication',
        'candidate' => json_encode(['entry' => ['id' => $archived, 'kind' => 'modules', 'name' => 'Studio operation sample',
            'document' => ['private' => 'PRIVATE_CANDIDATE_PAYLOAD']]])]);
    $media = (string) Str::uuid();
    DB::table('media')->insert(['id' => $media, 'brand' => $own['brand'], 'name' => 'Studio processing sample',
        'state' => 'failed', 'failed_step' => 'Synthetic conversion observation']);
    $logo = (string) Str::uuid();
    $logoBytes = file_get_contents(public_path('design-presets/stadium.webp'));
    if ($logoBytes === false || ! Storage::put('originals/'.$logo, $logoBytes)) {
        throw new RuntimeException('Could not prepare isolated Studio logo fixture.');
    }
    DB::table('media')->insert(['id' => $logo, 'brand' => $own['brand'], 'name' => 'Studio brand logo.webp',
        'state' => 'processing', 'mime' => 'image/webp', 'bytes' => strlen($logoBytes),
        'metadata' => json_encode(['alt' => ['en' => 'Studio test logo']])]);
    (new ProcessMedia($logo))->handle();
    if (! DB::table('media')->whereId($logo)->whereState('ready')->exists()) {
        throw new RuntimeException('Studio logo fixture did not complete normal media processing.');
    }
    $foreignLogo = (string) Str::uuid();
    if (! Storage::put('originals/'.$foreignLogo, $logoBytes)) {
        throw new RuntimeException('Could not prepare the second account image fixture.');
    }
    DB::table('media')->insert(['id' => $foreignLogo, 'brand' => $foreign['brand'], 'name' => 'Other account private image.webp',
        'state' => 'processing', 'mime' => 'image/webp', 'bytes' => strlen($logoBytes),
        'metadata' => json_encode(['alt' => ['en' => 'Second account private image']])]);
    (new ProcessMedia($foreignLogo))->handle();
    if (! DB::table('media')->whereId($foreignLogo)->whereState('ready')->exists()) {
        throw new RuntimeException('The second account image fixture did not complete.');
    }
    $connector = (string) Str::uuid();
    DB::table('integrations')->insert(['id' => $connector, 'brand' => $own['brand'], 'kind' => 'connectors', 'state' => 'disabled',
        'settings' => json_encode(['name' => 'Studio connector sample', 'adapter' => 'synthetic',
            'approved_endpoint' => 'https://provider.example.test/feed', 'secret_reference' => 'STUDIO_CI_REFERENCE',
            'refresh_seconds' => 300, 'max_stale_seconds' => 900, 'allowed_module_types' => ['leaderboard'], 'enabled' => false]),
        'snapshot' => '{"private":"PRIVATE_PROVIDER_SNAPSHOT"}']);

    return $own + ['credentials' => $credentials, 'foreign_brand' => $foreign['brand'],
        'archived' => $archived, 'submission' => $submission, 'expired' => $expired,
        'operation' => $operation, 'connector' => $connector, 'logo' => $logo, 'foreign_logo' => $foreignLogo];
});

echo json_encode($fixture, JSON_THROW_ON_ERROR);
