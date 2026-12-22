<?php

namespace Tests\Feature;

use App\Delivery;
use App\Resolver;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class FormLifecycleTest extends BrandCase
{
    public function test_disabled_and_wrong_content_type_do_not_collect_or_disclose()
    {
        $url = '/public/v1/forms/'.Str::uuid().'/submissions';
        foreach ([false => 403, true => 415] as $enabled => $expected) {
            config(['cms.forms' => (bool) $enabled]);
            $response = $this->post($url, ['unexpected' => 'private'], ['Accept' => 'text/html'])
                ->assertStatus($expected)->assertHeader('Content-Type', 'application/json')->assertDontSee('private');
            $response->assertJsonPath('request_id', $response->headers->get('X-Request-ID'));
            $this->assertTrue((new \Opis\JsonSchema\Validator)->validate(
                json_decode($response->getContent()), \App\Api\Gateway::schema(config('management.schemas.Error'))
            )->isValid());
        }
        $this->assertDatabaseCount('submissions', 0);
    }

    private function load($name)
    {
        return json_decode(file_get_contents(base_path("contracts/examples/$name.json")));
    }

    private function postForm($url, $body)
    {
        return $this->postJson($url, $body, ['Idempotency-Key' => $body['submission_id']]);
    }

    public function test_durable_receipt_replay_invalid_burst_throttle_and_recovery()
    {
        Storage::fake();
        config(['cms.forms' => true]);
        $definition = $this->load('forms/definition_draft')->document;
        $path = $this->make('form-definitions', $definition);
        $id = basename($path);
        $published = $this->release($path);
        $url = "/public/v1/forms/$id/submissions";
        $data = (array) $this->load('forms/submission');
        $data['fields'] = (array) $data['fields'];
        $data['form_revision_id'] = Resolver::manifest($this->brand, $published['release'])[$id]->revision;
        $this->postForm($url, ['consent' => false] + $data)->assertUnprocessable();
        $this->postForm($url, ['fields' => ['topic' => 'General example']] + $data)->assertUnprocessable();
        $this->postForm($url, ['fields' => ['topic' => 'general', 'extra' => 'not allowed']] + $data)->assertUnprocessable();
        $this->assertDatabaseCount('submissions', 0);
        $receipt = $this->postForm($url, $data)->assertAccepted()->assertJsonPath('status', 'accepted')->json();
        $this->postForm($url, $data)->assertAccepted()->assertExactJson($receipt);
        $this->postForm($url, ['fields' => ['topic' => 'technical']] + $data)->assertConflict();
        $this->assertDatabaseCount('submissions', 1);
        $row = DB::table('submissions')->find($receipt['receipt_id']);
        $this->assertStringNotContainsString('Synthetic example only', $row->body);
        $this->assertEquals($data, json_decode(decrypt($row->body, false), true));
        for ($i = 0; $i < 6; $i++) {
            $new = ['submission_id' => (string) Str::uuid()] + $data;
            $response = $this->postForm($url, $new);
            if ($i < 2) {
                $response->assertAccepted();
            } else {
                $response->assertStatus(429)->assertHeader('Retry-After');
            }
        }
        $this->assertDatabaseCount('submissions', 3);
        $this->travel(65)->seconds();
        $this->postForm($url, $new)->assertAccepted();
        $this->getJson($this->url.'/submissions')->assertOk()->assertJsonCount(4);
    }

    public function test_bound_definition_validation_retention_and_current_acceptance_policy()
    {
        Storage::fake();
        config(['cms.forms' => true]);
        $definition = $this->load('forms/definition_draft')->document;
        $path = $this->make('form-definitions', $definition);
        $id = basename($path);
        $this->assertSame('published', $this->release($path)['status']);
        $page = $this->load('page_shared_bindings');
        $node = $this->load('modules/M26_form_bound_to_definition');
        $node->content->form_definition_id = $id;
        $node->actions = $this->load('modules/M26_form')->actions;
        $node->actions[0]->id = $node->content->privacy_action;
        $page->locales = ['en', 'am'];
        $page->settings->locale_fallback->enabled = true;
        $page->nodes = [$node];
        $p = $this->make('pages', $page);
        $publish = $this->release($p);
        $this->assertSame('published', $publish['status'], $publish['reason'] ?? '');
        $original = $publish['release'];
        $prior = Delivery::live(basename($p))[1]->forms->$id;
        $this->assertEquals($definition->consent, $prior->document->consent);
        $this->assertSame($prior->revision, Resolver::manifest($this->brand, $original)[basename($p)]->form_revisions->$id);
        $oldRevision = $prior->revision;
        $definition->fields[1]->options[] = (object) ['key' => 'other', 'label' => (object) ['en' => 'Other']];
        $save = function ($version) use ($path, $definition) {
            $this->putJson($path.'/draft', ['document' => $definition], ['If-Match' => '"v'.$version.'"'])->assertOk();
        };
        $save(1);
        $this->assertSame($oldRevision, Delivery::live(basename($p))[1]->forms->$id->revision);
        $this->assertSame('failed', $this->release($path)['status']);
        $this->assertSame($original, DB::table('brands')->find($this->brand)->live);
        array_pop($definition->fields[1]->options);
        $definition->fields[1]->options[0]->label->en = 'General information';
        $definition->retention_days = 30;
        $save(2);
        $this->assertSame('published', $this->release($path)['status']);
        $current = Delivery::live(basename($p))[1]->forms->$id;
        $this->assertNotSame($oldRevision, $current->revision);
        $this->assertSame('General information', $current->document->fields[1]->options[0]->label->en);
        $this->assertSame('General example', $prior->document->fields[1]->options[0]->label->en);
        $url = "/public/v1/forms/$id/submissions";
        $body = (array) $this->load('forms/submission');
        $body['form_revision_id'] = $oldRevision;
        $this->postForm($url, $body)->assertConflict();
        $this->assertSame('published', $this->release($p, ['release_id' => $original], 'rollbacks')['status']);
        $this->assertSame($oldRevision, Delivery::live(basename($p))[1]->forms->$id->revision);
        $artifact = Resolver::manifest($this->brand, $original)[basename($p)]->artifact;
        $bytes = Storage::get($artifact);
        Storage::put($artifact, $bytes.' ');
        $this->postForm($url, $body)->assertStatus(503);
        $this->assertDatabaseCount('submissions', 0);
        Storage::put($artifact, $bytes);
        $receipt = $this->postForm($url, $body)->assertAccepted()->json('receipt_id');
        $row = DB::table('submissions')->find($receipt);
        $this->assertSame($oldRevision, $row->revision);
        $this->assertLessThanOrEqual(now()->addDays(30)->timestamp + 1, strtotime($row->expires));
        DB::table('documents')->whereId(basename($p))->update(['disabled' => true]);
        $this->postForm($url, ['submission_id' => (string) Str::uuid()] + $body)->assertConflict();
        DB::table('documents')->whereId(basename($p))->update(['disabled' => false]);
        DB::table('documents')->whereId($id)->update(['archived' => true]);
        $this->postForm($url, ['submission_id' => (string) Str::uuid()] + $body)->assertStatus(410);
        DB::table('documents')->whereId($id)->update(['archived' => false, 'disabled' => true]);
        $this->postForm($url, ['submission_id' => (string) Str::uuid()] + $body)->assertStatus(410);
        $this->assertDatabaseCount('submissions', 1);
    }
}
