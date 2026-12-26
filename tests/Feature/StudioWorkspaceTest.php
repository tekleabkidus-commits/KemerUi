<?php

namespace Tests\Feature;

use App\DispatchRecovery;
use App\Documents;
use App\Models\User;
use App\ProcessMedia;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class StudioWorkspaceTest extends BrandCase
{
    private function member(string $role, bool $inbox = false): User
    {
        $user = User::factory()->create();
        DB::table('members')->insert(['staff' => $user->id, 'brand' => $this->brand, 'role' => $role, 'inbox' => $inbox]);

        return $user;
    }

    private function document(string $kind, ?string $brand = null, array $changes = []): string
    {
        $id = (string) Str::uuid();
        DB::table('documents')->insert($changes + ['id' => $id, 'brand' => $brand ?? $this->brand, 'kind' => $kind,
            'name' => 'Archived '.$kind, 'version' => 4, 'archived' => true, 'disabled' => false,
            'document' => json_encode(['fixture' => 'Retained private content', 'language' => 'am'])]);

        return $id;
    }

    private function releaseRow(string $brand): string
    {
        $id = (string) Str::uuid();
        DB::table('releases')->insert(['id' => $id, 'brand' => $brand, 'actor' => $this->owner->id,
            'target' => 'Retained release', 'manifest' => '{}']);

        return $id;
    }

    private function submissionRow(string $form, ?string $brand = null, array $changes = []): string
    {
        $id = (string) Str::uuid();
        DB::table('submissions')->insert($changes + ['id' => $id, 'brand' => $brand ?? $this->brand, 'form' => $form,
            'revision' => (string) Str::uuid(), 'request_key' => $id,
            'body' => encrypt(json_encode(['fields' => ['message' => 'Private retained answer']]), false),
            'expires' => now()->addDay()]);

        return $id;
    }

    public function test_workspace_settings_require_owner_and_current_version_and_expose_only_delivery_metadata(): void
    {
        config(['mail.mailers.smtp.password' => 'private-smtp-value', 'cms.purge_url' => 'https://private-purge.example/token',
            'cms.provider_endpoints' => ['private-provider-value']]);
        $read = $this->getJson($this->url.'/workspace')->assertOk()->assertHeader('ETag', '"v1"')
            ->assertJsonPath('can_manage', true)->assertJsonPath('preferences.default_language', 'en')
            ->assertJsonPath('preferences.timezone', 'Africa/Addis_Ababa')->assertJsonPath('preferences.autosave', true)
            ->assertJsonPath('delivery.purge_configured', true)->assertJsonPath('delivery.provider_count', 1)
            ->assertDontSee('private-smtp-value')->assertDontSee('private-purge.example')->assertDontSee('private-provider-value');
        $workspace = $read->json('id');
        $payload = ['name' => 'Studio workspace', 'preferences' => ['default_language' => 'am',
            'timezone' => 'Africa/Addis_Ababa', 'start_page' => 'pages', 'autosave' => false]];
        $this->putJson($this->url.'/workspace', $payload)->assertStatus(428);
        $this->putJson($this->url.'/workspace', ['preferences' => ['unexpected' => true]] + $payload, ['If-Match' => '"v1"'])->assertUnprocessable();
        $this->putJson($this->url.'/workspace', $payload, ['If-Match' => '"v1"'])->assertOk()
            ->assertHeader('ETag', '"v2"')->assertJsonPath('version', 2)->assertJsonPath('name', 'Studio workspace')
            ->assertJsonPath('preferences.default_language', 'am')->assertJsonPath('preferences.autosave', false);
        $this->putJson($this->url.'/workspace', ['name' => 'Stale overwrite'] + $payload, ['If-Match' => '"v1"'])->assertStatus(412);
        $this->assertDatabaseHas('workspaces', ['id' => $workspace, 'name' => 'Studio workspace', 'version' => 2]);
        $this->assertDatabaseHas('audit', ['brand' => $this->brand, 'actor' => $this->owner->id,
            'event' => 'workspace.settings', 'target' => $workspace, 'version' => 2]);
    }

    public function test_workspace_reads_and_writes_follow_all_roles_and_foreign_workspace_scope(): void
    {
        $foreignOwner = User::factory()->create();
        $foreign = $this->brandFor($foreignOwner);
        $payload = ['name' => 'Unauthorized rename', 'preferences' => ['default_language' => 'en',
            'timezone' => 'UTC', 'start_page' => 'overview', 'autosave' => true]];
        foreach (['Administrator', 'Editor', 'Publisher', 'Viewer'] as $role) {
            $user = $this->member($role);
            $this->actingAs($user);
            $response = $this->getJson($this->url.'/workspace')->assertOk()->assertJsonPath('can_manage', false);
            if ($role === 'Administrator') {
                $response->assertJsonStructure(['delivery' => ['mail_driver', 'storage_driver', 'queue_driver']]);
            } else {
                $response->assertJsonMissingPath('delivery');
            }
            $this->putJson($this->url.'/workspace', $payload, ['If-Match' => '"v1"'])->assertForbidden();
            $this->getJson('/api/v1/studio/brands/'.$foreign.'/workspace')->assertNotFound();
            $this->getJson('/api/v1/studio/brands/'.$foreign.'/operations')->assertNotFound();
        }
        $this->actingAs($this->owner)->getJson('/api/v1/studio/brands/'.$foreign.'/workspace')->assertNotFound();
        $workspace = DB::table('brands')->whereId($this->brand)->value('workspace');
        $this->assertDatabaseHas('workspaces', ['id' => $workspace, 'name' => 'Test', 'version' => 1]);
    }

    public function test_unpublished_drafts_can_be_archived_and_leave_ordinary_lists(): void
    {
        $id = $this->document('pages', null, ['name' => 'Spare draft', 'archived' => false]);
        $url = $this->url.'/archive/pages/'.$id;
        $this->getJson($this->url.'/pages?page=1&search=Spare')->assertOk()->assertJsonPath('total', 1);
        $this->postJson($url)->assertStatus(428);
        $this->postJson($url, [], ['If-Match' => '"v3"'])->assertStatus(412);
        $this->actingAs($this->member('Viewer'))->postJson($url, [], ['If-Match' => '"v4"'])->assertForbidden();
        $this->actingAs($this->owner);

        // A pending publication must be cancelled first, or it would publish an archived draft.
        $job = (string) Str::uuid();
        DB::table('operations')->insert(['id' => $job, 'brand' => $this->brand, 'actor' => $this->owner->id, 'request_key' => $job,
            'digest' => 'fixture', 'status' => 'scheduled', 'candidate' => json_encode(['entry' => ['id' => $id]])]);
        $this->postJson($url, [], ['If-Match' => '"v4"'])->assertStatus(409);
        DB::table('operations')->whereId($job)->update(['status' => 'cancelled']);

        // Live content must be withdrawn first.
        $release = $this->releaseRow($this->brand);
        DB::table('releases')->whereId($release)->update(['manifest' => json_encode([$id => ['id' => $id, 'kind' => 'pages', 'revision' => (string) Str::uuid()]])]);
        DB::table('brands')->whereId($this->brand)->update(['live' => $release]);
        $this->postJson($url, [], ['If-Match' => '"v4"'])->assertStatus(409);
        DB::table('brands')->whereId($this->brand)->update(['live' => null]);

        $this->postJson($url, [], ['If-Match' => '"v4"'])->assertOk()->assertJsonPath('archived', true)->assertJsonPath('version', 5);
        $this->postJson($url, [], ['If-Match' => '"v5"'])->assertStatus(409);
        $this->getJson($this->url.'/pages?page=1&search=Spare')->assertOk()->assertJsonPath('total', 0);
        $this->getJson($this->url.'/pages?ids[]='.$id.'&page=1')->assertOk()->assertJsonPath('total', 1);
        $this->getJson($this->url.'/archive?search=Spare')->assertOk()->assertJsonPath('total', 1);
        $this->assertDatabaseHas('audit', ['brand' => $this->brand, 'event' => 'archive.private pages', 'target' => $id, 'version' => 5]);
        $this->postJson($this->url.'/archive/settings/'.$id, [], ['If-Match' => '"v5"'])->assertNotFound();
        $this->postJson($url.'/restore', ['reviewed' => true], ['If-Match' => '"v5"'])->assertOk()->assertJsonPath('archived', false);
    }

    public function test_studio_shell_cannot_be_framed_or_leak_reset_links(): void
    {
        foreach (['/', '/admin', '/admin/reset/token'] as $path) {
            $this->get($path)->assertOk()->assertHeader('X-Frame-Options', 'DENY')->assertHeader('Referrer-Policy', 'same-origin');
        }
    }

    public function test_archive_search_is_bounded_and_restricts_brand_kind_and_archived_state(): void
    {
        $foreign = $this->brandFor($this->owner);
        foreach (range(1, 27) as $i) {
            $this->document('modules', null, ['name' => $i === 27 ? 'Needle%_ sample' : 'Archived module '.$i]);
        }
        $this->document('modules', $foreign, ['name' => 'Needle%_ sample']);
        $this->document('modules', null, ['name' => 'Active sample', 'archived' => false]);
        $asset = (string) Str::uuid();
        DB::table('media')->insert(['id' => $asset, 'brand' => $this->brand, 'name' => 'Archived picture', 'state' => 'archived']);
        DB::table('media')->insert(['id' => (string) Str::uuid(), 'brand' => $foreign, 'name' => 'Foreign picture', 'state' => 'archived']);
        DB::table('media')->insert(['id' => (string) Str::uuid(), 'brand' => $this->brand, 'name' => 'Active picture', 'state' => 'ready']);
        $this->getJson($this->url.'/archive?page=999')->assertOk()->assertJsonPath('total', 28)
            ->assertJsonPath('page', 2)->assertJsonPath('pages', 2)->assertJsonCount(3, 'items');
        $this->getJson($this->url.'/archive?kind=media')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('items.0.id', $asset)->assertJsonPath('items.0.etag', '"v1"');
        $this->getJson($this->url.'/archive?kind=modules&search=needle%25_')->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('items.0.name', 'Needle%_ sample')->assertJsonMissingPath('items.0.document');
        $this->getJson($this->url.'/archive?kind=unknown')->assertUnprocessable();
        $this->getJson($this->url.'/archive?page=0')->assertUnprocessable();
        $viewer = $this->member('Viewer');
        $this->actingAs($viewer)->getJson($this->url.'/archive')->assertOk();
        $this->getJson('/api/v1/studio/brands/'.$foreign.'/archive')->assertNotFound();
    }

    public function test_private_archive_restore_preserves_content_disabled_state_and_live_release_for_every_kind(): void
    {
        $release = $this->releaseRow($this->brand);
        DB::table('brands')->whereId($this->brand)->update(['live' => $release]);
        $foreign = $this->brandFor($this->owner);
        $foreignId = $this->document('modules', $foreign);
        $this->postJson($this->url.'/archive/modules/'.$foreignId.'/restore', ['reviewed' => true], ['If-Match' => '"v4"'])->assertNotFound();
        foreach (Documents::KINDS as $i => $kind) {
            $disabled = $i % 2 === 0;
            $id = $this->document($kind, null, ['disabled' => $disabled]);
            $original = DB::table('documents')->whereId($id)->value('document');
            $path = $this->url.'/archive/'.$kind.'/'.$id.'/restore';
            if ($kind === 'pages') {
                $this->postJson($path, ['reviewed' => true])->assertStatus(428);
                $this->postJson($path, ['reviewed' => false], ['If-Match' => '"v4"'])->assertUnprocessable();
                $this->postJson($path, ['reviewed' => true], ['If-Match' => '"v3"'])->assertStatus(412);
            }
            $this->postJson($path, ['reviewed' => true], ['If-Match' => '"v4"'])->assertOk()
                ->assertJsonPath('id', $id)->assertJsonPath('version', 5)->assertJsonPath('etag', '"v5"')
                ->assertJsonPath('archived', false)->assertJsonPath('disabled', $disabled);
            $this->assertSame($original, DB::table('documents')->whereId($id)->value('document'));
            $this->assertSame($release, DB::table('brands')->whereId($this->brand)->value('live'));
            $this->assertDatabaseHas('audit', ['brand' => $this->brand, 'event' => 'restore.private '.$kind, 'target' => $id, 'version' => 5]);
            $this->postJson($path, ['reviewed' => true], ['If-Match' => '"v5"'])->assertConflict();
        }
        $this->assertDatabaseCount('releases', 1);
        $this->assertDatabaseCount('operations', 0);
        $this->assertDatabaseHas('documents', ['id' => $foreignId, 'archived' => true, 'version' => 4]);
        $this->assertSame('{}', DB::table('releases')->whereId($release)->value('manifest'));
    }

    public function test_private_restore_requires_current_edit_or_admin_permission(): void
    {
        $id = $this->document('modules');
        $path = $this->url.'/archive/modules/'.$id.'/restore';
        $editor = $this->member('Editor');
        foreach (['Viewer', 'Publisher'] as $role) {
            $this->actingAs($this->member($role))->postJson($path, ['reviewed' => true], ['If-Match' => '"v4"'])->assertForbidden();
        }
        $settings = $this->document('settings');
        $settingsPath = $this->url.'/archive/settings/'.$settings.'/restore';
        $this->actingAs($editor)->postJson($settingsPath, ['reviewed' => true], ['If-Match' => '"v4"'])->assertForbidden();
        $this->postJson($path, ['reviewed' => true], ['If-Match' => '"v4"'])->assertOk();
        $this->actingAs($this->member('Administrator'))->postJson($settingsPath, ['reviewed' => true], ['If-Match' => '"v4"'])->assertOk();
        DB::table('members')->whereBrand($this->brand)->whereStaff($editor->id)->update(['suspended' => true]);
        $this->actingAs($editor)->postJson($path, ['reviewed' => true], ['If-Match' => '"v5"'])->assertNotFound();
    }

    public function test_media_restore_requires_original_bytes_and_schedules_normal_reprocessing(): void
    {
        Storage::fake();
        Queue::fake();
        $id = (string) Str::uuid();
        DB::table('media')->insert(['id' => $id, 'brand' => $this->brand, 'name' => 'Retained picture',
            'state' => 'archived', 'version' => 2, 'variants' => '[{"width":640,"path":"old/rendition"}]']);
        $path = $this->url.'/archive/media/'.$id.'/restore';
        $this->postJson($path, ['reviewed' => true], ['If-Match' => '"v2"'])->assertConflict();
        $this->assertDatabaseHas('media', ['id' => $id, 'state' => 'archived', 'version' => 2]);
        Storage::put('originals/'.$id, 'retained original bytes');
        $this->postJson($path, ['reviewed' => true])->assertStatus(428);
        $this->postJson($path, ['reviewed' => true], ['If-Match' => '"v1"'])->assertStatus(412);
        $this->postJson($path, ['reviewed' => true], ['If-Match' => '"v2"'])->assertOk()
            ->assertJsonPath('state', 'processing')->assertJsonPath('version', 3)->assertJsonPath('etag', '"v3"');
        $this->assertSame('retained original bytes', Storage::get('originals/'.$id));
        // A durable processing row remains recoverable even if the after-commit dispatch was interrupted.
        DispatchRecovery::run();
        Queue::assertPushed(ProcessMedia::class, fn ($job) => $job->id === $id);
        $this->assertDatabaseHas('media', ['id' => $id, 'state' => 'processing', 'version' => 3]);
        $this->assertDatabaseHas('audit', ['brand' => $this->brand, 'event' => 'restore.media', 'target' => $id, 'version' => 3]);
        $this->postJson($path, ['reviewed' => true], ['If-Match' => '"v3"'])->assertConflict();
        $foreign = $this->brandFor($this->owner);
        $this->postJson('/api/v1/studio/brands/'.$foreign.'/archive/media/'.$id.'/restore', ['reviewed' => true], ['If-Match' => '"v3"'])->assertNotFound();
    }

    public function test_preview_inventory_only_lists_current_actors_unexpired_grants_and_never_snapshots(): void
    {
        $this->freezeTime();
        $viewer = $this->member('Viewer');
        $foreign = $this->brandFor($this->owner);
        $grant = function (string $brand, int $actor, $expires): string {
            $id = (string) Str::uuid();
            DB::table('previews')->insert(['id' => $id, 'brand' => $brand, 'actor' => $actor,
                'expires' => $expires, 'snapshot' => '{"private":"private-preview-snapshot"}']);

            return $id;
        };
        foreach (range(1, 27) as $i) $mine = $grant($this->brand, $this->owner->id, now()->addHour());
        $otherActor = $grant($this->brand, $viewer->id, now()->addHour());
        $grant($this->brand, $this->owner->id, now());
        $grant($foreign, $this->owner->id, now()->addHour());
        $this->getJson($this->url.'/previews?page=999')->assertOk()->assertJsonPath('total', 27)
            ->assertJsonPath('page', 2)->assertJsonCount(2, 'items')->assertDontSee('private-preview-snapshot')
            ->assertJsonMissingPath('items.0.snapshot');
        $this->actingAs($viewer)->getJson($this->url.'/previews')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('items.0.id', $otherActor)->assertJsonPath('items.0.url', '/preview/'.$otherActor);
        $this->deleteJson($this->url.'/previews/'.$mine)->assertNoContent();
        $this->assertDatabaseHas('previews', ['id' => $mine]);
        $this->getJson('/api/v1/studio/brands/'.$foreign.'/previews')->assertNotFound();
        $this->actingAs($this->owner)->deleteJson($this->url.'/previews/'.$mine)->assertNoContent();
        $this->assertDatabaseMissing('previews', ['id' => $mine]);
        $this->travel(61)->minutes();
        $this->getJson($this->url.'/previews')->assertOk()->assertJsonPath('total', 0)->assertJsonCount(0, 'items');
    }

    public function test_operations_inventory_strips_candidates_and_scopes_counts_media_and_delivery_receipts(): void
    {
        config(['cms.hosted_test' => true]);
        $foreign = $this->brandFor($this->owner);
        $release = $this->releaseRow($this->brand);
        $foreignRelease = $this->releaseRow($foreign);
        DB::table('brands')->whereId($this->brand)->update(['live' => $release]);
        foreach ([$release, $foreignRelease] as $releaseId) {
            DB::table('outbox')->insert(['release' => $releaseId, 'purge_required' => true]);
        }
        $target = (string) Str::uuid();
        $candidate = json_encode(['entry' => ['id' => $target, 'kind' => 'modules', 'name' => 'Reviewed card',
            'document' => ['private_value' => 'raw-candidate-must-stay-private']], 'preview_grant' => (string) Str::uuid()]);
        foreach ([$this->brand, $foreign] as $brand) {
            DB::table('operations')->insert(['id' => (string) Str::uuid(), 'brand' => $brand, 'actor' => $this->owner->id,
                'request_key' => (string) Str::uuid(), 'digest' => 'fixture', 'candidate' => $candidate,
                'status' => 'failed', 'reason' => 'Build error']);
            DB::table('media')->insert(['id' => (string) Str::uuid(), 'brand' => $brand, 'name' => 'Failed picture', 'state' => 'failed',
                'failed_step' => 'conversion', 'metadata' => '{"private":"private-media-metadata"}']);
        }
        $response = $this->getJson($this->url.'/operations')->assertOk()->assertJsonPath('jobs.total', 1)
            ->assertJsonPath('jobs.items.0.target.id', $target)->assertJsonPath('jobs.items.0.target.name', 'Reviewed card')
            ->assertJsonMissingPath('jobs.items.0.candidate')->assertJsonCount(1, 'failed_media')
            ->assertJsonPath('pending_markers', 1)->assertJsonPath('pending_purges', 1)->assertJsonPath('live_release', $release)
            ->assertJsonPath('inbox_new', 0)->assertDontSee('raw-candidate-must-stay-private')->assertDontSee('private-media-metadata');
        $this->assertEquals(1, $response->json('counts.failed'));
        $this->assertArrayHasKey('pulses', $response->json());
        $this->getJson($this->url.'/operations?search=raw-candidate')->assertOk()->assertJsonPath('jobs.total', 0);
        $viewer = $this->member('Viewer');
        $this->actingAs($viewer)->getJson($this->url.'/operations')->assertOk()
            ->assertJsonPath('inbox_new', null)->assertJsonMissingPath('pulses');
        $this->getJson('/api/v1/studio/brands/'.$foreign.'/operations')->assertNotFound();
    }

    public function test_inbox_status_requires_permission_current_version_and_retained_scoped_record(): void
    {
        $this->freezeTime();
        $form = $this->document('form-definitions', null, ['archived' => false]);
        $id = $this->submissionRow($form);
        $second = $this->submissionRow($form);
        $expired = $this->submissionRow($form, null, ['expires' => now(), 'body' => 'expired-not-decryptable']);
        $foreign = $this->brandFor($this->owner);
        $foreignForm = $this->document('form-definitions', $foreign, ['archived' => false]);
        $foreignId = $this->submissionRow($foreignForm, $foreign, ['body' => 'foreign-not-decryptable']);
        $before = DB::table('submissions')->whereId($id)->first();
        $editor = $this->member('Editor');
        $path = $this->url.'/submissions/'.$id;
        $this->actingAs($editor)->getJson($this->url.'/submissions?page=1')->assertForbidden();
        $this->patchJson($path, ['status' => 'reviewed'], ['If-Match' => '"v1"'])->assertForbidden();
        DB::table('members')->whereBrand($this->brand)->whereStaff($editor->id)->update(['inbox' => true]);
        $this->getJson($this->url.'/submissions?page=1')->assertOk()->assertJsonPath('total', 2);
        $this->patchJson($path, ['status' => 'reviewed'])->assertStatus(428);
        $this->patchJson($path, ['status' => 'unknown'], ['If-Match' => '"v1"'])->assertUnprocessable();
        $this->patchJson($path, ['status' => 'reviewed'], ['If-Match' => '"v0"'])->assertStatus(412);
        $this->patchJson($path, ['status' => 'reviewed'], ['If-Match' => '"v1"'])->assertOk()
            ->assertJsonPath('status', 'reviewed')->assertJsonPath('version', 2)->assertJsonPath('etag', '"v2"');
        $this->patchJson($path, ['status' => 'closed'], ['If-Match' => '"v1"'])->assertStatus(412);
        $this->getJson($this->url.'/submissions?page=1&status=new')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('items.0.id', $second)->assertJsonPath('items.0.version', 1)->assertJsonPath('items.0.etag', '"v1"');
        $this->getJson($this->url.'/submissions?page=1&status=reviewed')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('items.0.id', $id)->assertJsonPath('items.0.version', 2);
        $this->getJson($this->url.'/submissions?status=reviewed')->assertOk()->assertJsonCount(1)
            ->assertJsonPath('0.body.fields.message', 'Private retained answer');
        $this->getJson($this->url.'/submissions?page=1&status=unknown')->assertUnprocessable();
        $this->getJson($this->url.'/operations')->assertOk()->assertJsonPath('inbox_new', 1);
        foreach ([$expired, $foreignId] as $invisible) {
            $this->patchJson($this->url.'/submissions/'.$invisible, ['status' => 'reviewed'], ['If-Match' => '"v1"'])->assertNotFound();
            $this->getJson('/api/v1/brands/'.$this->brand.'/submissions/'.$invisible)->assertNotFound();
        }
        $api = '/api/v1/brands/'.$this->brand.'/submissions';
        $this->getJson($api.'/'.$id)->assertOk()->assertJsonPath('status', 'reviewed')
            ->assertJsonPath('fields.message', 'Private retained answer');
        $this->getJson($api)->assertOk()->assertJsonCount(2, 'data');
        $after = DB::table('submissions')->whereId($id)->first();
        $this->assertSame($before->body, $after->body);
        $this->assertSame($before->expires, $after->expires);
        $this->assertSame($before->revision, $after->revision);
        $this->assertDatabaseHas('audit', ['brand' => $this->brand, 'event' => 'inbox.reviewed', 'target' => $id, 'version' => 2]);
        DB::table('members')->whereBrand($this->brand)->whereStaff($editor->id)->update(['inbox' => false]);
        $this->patchJson($path, ['status' => 'closed'], ['If-Match' => '"v2"'])->assertForbidden();
        $this->getJson($api.'/'.$id)->assertForbidden();
        $this->assertDatabaseHas('submissions', ['id' => $id, 'status' => 'reviewed', 'version' => 2]);
    }

    public function test_integration_inventory_requires_current_grant_and_only_returns_scoped_allowlisted_configuration(): void
    {
        $foreign = $this->brandFor($this->owner);
        $settings = ['name' => 'Approved connector', 'adapter' => 'fixture', 'approved_endpoint' => 'https://provider.example/feed',
            'secret_reference' => 'CI_PROVIDER_REFERENCE', 'refresh_seconds' => 300, 'max_stale_seconds' => 900,
            'allowed_module_types' => ['leaderboard'], 'enabled' => false, 'secret_value' => 'must-never-leave-storage'];
        foreach (range(1, 26) as $i) {
            DB::table('integrations')->insert(['id' => (string) Str::uuid(), 'brand' => $this->brand, 'kind' => 'connectors',
                'settings' => json_encode(['name' => $i === 26 ? 'Needle%_ connector' : 'Connector '.$i] + $settings),
                'state' => 'disabled', 'snapshot' => '{"private":"private-provider-snapshot"}']);
        }
        DB::table('integrations')->insert(['id' => (string) Str::uuid(), 'brand' => $foreign, 'kind' => 'connectors',
            'settings' => json_encode(['name' => 'Needle%_ connector'] + $settings), 'state' => 'disabled']);
        $targetPage = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $targetPage->nodes = [];
        $target = basename($this->make('pages', $targetPage));
        $placement = (string) Str::uuid();
        DB::table('integrations')->insert(['id' => $placement, 'brand' => $this->brand, 'kind' => 'placements', 'state' => 'unverified',
            'settings' => json_encode(['name' => 'Approved placement', 'placement_key' => 'fixture', 'initial_height' => 640,
                'exact_origin' => 'https://host.example', 'target_kind' => 'page', 'target_public_id' => $target,
                'capabilities' => ['resize'], 'private_debug' => 'must-never-leave-storage'])]);
        $path = $this->url.'/integrations/connectors';
        $this->getJson($path.'?page=999')->assertOk()->assertJsonPath('total', 26)->assertJsonPath('page', 2)
            ->assertJsonCount(1, 'items')->assertDontSee('must-never-leave-storage')->assertDontSee('private-provider-snapshot')
            ->assertJsonMissingPath('items.0.settings')->assertJsonMissingPath('items.0.snapshot')
            ->assertJsonPath('items.0.secret_reference', 'CI_PROVIDER_REFERENCE')->assertJsonPath('items.0.etag', '"v1"');
        $this->getJson($path.'?search=needle%25_')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('items.0.name', 'Needle%_ connector');
        $this->getJson($this->url.'/integrations/placements')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('items.0.id', $placement)->assertJsonPath('items.0.initial_height', 640)
            ->assertJsonMissingPath('items.0.private_debug');
        $this->getJson($path.'?page=0')->assertUnprocessable();
        $this->getJson($this->url.'/integrations/unsupported')->assertNotFound();
        foreach (['Administrator', 'Editor', 'Publisher', 'Viewer'] as $role) {
            $user = $this->member($role);
            $this->actingAs($user)->getJson($path)->assertForbidden();
            if ($role === 'Administrator') $administrator = $user;
        }
        DB::table('members')->whereBrand($this->brand)->whereStaff($administrator->id)->update(['integration_access' => true]);
        $this->actingAs($administrator)->getJson($path)->assertOk()->assertJsonPath('total', 26);
        $this->getJson('/api/v1/studio/brands/'.$foreign.'/integrations/connectors')->assertNotFound();
        DB::table('members')->whereBrand($this->brand)->whereStaff($administrator->id)->update(['integration_access' => false]);
        $this->getJson($path)->assertForbidden();
    }

    public function test_profile_updates_preserve_legacy_preferences_and_unmodified_notification_flags(): void
    {
        $this->owner->preferences = ['language' => 'en', 'timezone' => 'UTC', 'reduce_motion' => false, 'compact' => true,
            'legacy_shortcuts' => ['canvas', 'media'],
            'notifications' => ['publication' => true, 'review' => false, 'failure' => true, 'inbox' => true]];
        $this->owner->save();
        $this->actingAs($this->owner->fresh());
        $payload = ['name' => 'Studio owner', 'language' => 'am', 'timezone' => 'Africa/Addis_Ababa', 'reduce_motion' => true];
        $this->patchJson('/api/v1/profile', $payload)->assertOk()->assertJsonPath('name', 'Studio owner')
            ->assertJsonPath('preferences.language', 'am')->assertJsonPath('preferences.compact', true)
            ->assertJsonPath('preferences.legacy_shortcuts', ['canvas', 'media'])->assertJsonPath('preferences.notifications.inbox', true);
        $this->patchJson('/api/v1/profile', $payload + ['notifications' => ['inbox' => false], 'compact' => false])->assertOk()
            ->assertJsonPath('preferences.compact', false)->assertJsonPath('preferences.notifications.inbox', false)
            ->assertJsonPath('preferences.notifications.publication', true)->assertJsonPath('preferences.notifications.review', false)
            ->assertJsonPath('preferences.notifications.failure', true)->assertJsonPath('preferences.legacy_shortcuts', ['canvas', 'media']);
        $this->patchJson('/api/v1/profile', $payload + ['notifications' => ['unknown' => true]])->assertUnprocessable();
        $this->assertSame(['canvas', 'media'], $this->owner->fresh()->preferences['legacy_shortcuts']);
        $other = User::factory()->create();
        $this->actingAs($other)->patchJson('/api/v1/profile', ['name' => 'Other staff'] + $payload)->assertOk();
        $this->assertSame('Studio owner', $this->owner->fresh()->name);
        $this->assertFalse($this->owner->fresh()->preferences['notifications']['inbox']);
    }
}
