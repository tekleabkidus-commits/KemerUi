<?php

namespace Tests\Feature;

use App\Activate;
use App\Contract;
use App\Models\User;
use App\Resolver;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\Process\Process;

class PublishTest extends BrandCase
{
    public function test_footer_membership_default_change_and_rejoin()
    {
        Storage::fake();
        $this->withoutVite();
        $load = fn ($name) => json_decode(file_get_contents(base_path("contracts/examples/$name.json")));
        $d = $load('standard_footer_publish_input');
        $d->nodes[0]->content->heading->en = 'First footer';
        $f = $this->make('footers', $d);
        $this->release($f);
        $d->nodes[0]->content->heading->en = 'Other footer';
        $other = $this->make('footers', $d);
        $this->release($other);
        $settings = $this->getJson($this->url.'/settings/draft')->json();
        $url = $this->url.'/settings/'.$settings['id'];
        $settings['document']['default_footer_id'] = basename($f);
        $this->putJson($url.'/draft', $settings, ['If-Match' => '"v1"'])->assertOk();
        $this->release($url);
        $page = $load('page_shared_bindings');
        $page->nodes = [$load('modules/M09_faq')];
        foreach (['brand_default', 'selected', 'none'] as $mode) {
            $page->footer = (object) ['mode' => $mode];
            if ($mode === 'selected') {
                $page->footer->footer_id = basename($f);
            }
            $path = $this->make('pages', $page);
            $paths[$mode] = $path;
            $first[$mode] = $this->release($path)['release'];
        }
        $show = fn ($mode) => $this->get('/p/'.basename($paths[$mode]))->assertOk();
        $d->nodes[0]->content->heading->en = 'New footer';
        $this->putJson($f.'/draft', ['document' => $d], ['If-Match' => '"v1"'])->assertOk();
        foreach (['brand_default', 'selected'] as $mode) {
            $show($mode)->assertSee('First footer')->assertDontSee('New footer');
        }
        $this->release($f);
        foreach (['brand_default', 'selected'] as $mode) {
            $show($mode)->assertSee('New footer')->assertDontSee('First footer');
        }
        $show('none')->assertDontSee('New footer')->assertDontSee('First footer');
        $this->release($paths['selected'], ['release_id' => $first['selected']], 'rollbacks');
        $path = $paths['selected'];
        $preview = fn () => $this->postJson($path.'/previews', ['rejoin' => true])->assertOk()->json();
        $stale = $preview();
        $this->get($stale['url'])->assertOk()->assertSee('New footer');
        $d->nodes[0]->content->heading->en = 'Latest footer';
        $this->putJson($f.'/draft', ['document' => $d], ['If-Match' => '"v2"'])->assertOk();
        $this->release($f);
        $show('selected')->assertSee('First footer');
        $show('brand_default')->assertSee('Latest footer');
        $reject = function ($grant) use ($path) {
            $review = $this->getJson($path.'/impact')->assertOk()->json();
            $this->postJson($path.'/publications', ['rejoin' => true, 'preview_grant' => $grant['grant_id']] + $review,
                ['Idempotency-Key' => (string) Str::uuid()])->assertConflict();
        };
        $reject($stale);
        $fresh = $preview();
        $reject($fresh);
        $this->get($fresh['url'])->assertOk()->assertSee('Latest footer');
        $this->deleteJson($this->url.'/previews/'.$fresh['grant_id'])->assertNoContent();
        $reject($fresh);
        $show('selected')->assertSee('First footer');
        $fresh = $preview();
        $this->get($fresh['url'])->assertOk()->assertSee('Latest footer');
        $this->travel(31)->minutes();
        $reject($fresh);
        $this->travelBack();
        $fresh = $preview();
        $this->get($fresh['url'])->assertOk();
        Queue::fake();
        $pending = $this->release($path, ['rejoin' => true, 'preview_grant' => $fresh['grant_id']]);
        $changed = $this->release($f);
        (new Activate($changed['id']))->handle();
        (new Activate($pending['id']))->handle();
        $this->assertDatabaseHas('operations', ['id' => $pending['id'], 'status' => 'conflict']);
        $show('selected')->assertSee('First footer');
        $fresh = $preview();
        $this->get($fresh['url'])->assertOk();
        $accepted = $this->release($path, ['rejoin' => true, 'preview_grant' => $fresh['grant_id']]);
        (new Activate($accepted['id']))->handle();
        $show('selected')->assertSee('Latest footer');
        $settings['document']['default_footer_id'] = basename($other);
        $this->putJson($url.'/draft', $settings, ['If-Match' => '"v2"'])->assertOk();
        $change = $this->release($url);
        (new Activate($change['id']))->handle();
        $show('brand_default')->assertSee('Other footer');
        $show('selected')->assertSee('Latest footer')->assertDontSee('Other footer');
        $show('none')->assertDontSee('Other footer');
    }

    public function test_pending_unrelated_candidates_merge()
    {
        Storage::fake();
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M10_rich_text.json')))];
        $a = $this->make('pages', $page);
        $b = $this->make('pages', $page);
        Queue::fake();
        $one = $this->release($a);
        $two = $this->release($b);
        $duplicate = $this->release($a);
        foreach ([$one, $two, $duplicate] as $job) {
            (new Activate($job['id']))->handle();
        }
        $this->getJson($this->url.'/jobs/'.$duplicate['id'])->assertJsonPath('status', 'conflict');
        $this->getJson($this->url.'/releases')->assertJsonCount(2, 'entries');
        $this->assertDatabaseCount('releases', 2);
    }

    public function test_graph_limits()
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->nodes = [];
        $node = json_decode(file_get_contents(base_path('contracts/examples/modules/M10_rich_text.json')));
        for ($i = 0; $i < 100; $i++) {
            $node->id = 'content_'.$i;
            $page->nodes[] = clone $node;
        }
        $this->make('pages', $page);
        $node->id = 'overflow';
        $page->nodes[] = $node;
        $this->postJson($this->url.'/pages', ['name' => 'Too long', 'document' => $page])->assertUnprocessable();
        $wrap = fn ($n) => (object) ['kind' => 'group', 'id' => (string) Str::uuid(), 'children' => [$n]];
        $page->nodes = [$wrap($wrap($node))];
        $this->make('pages', $page);
        $page->nodes = [$wrap($page->nodes[0])];
        $this->postJson($this->url.'/pages', ['name' => 'Too deep', 'document' => $page])->assertUnprocessable();
    }

    public function test_form_and_inbox()
    {
        Storage::fake();
        config(['cms.forms' => true]);
        $doc = json_decode(file_get_contents(base_path('contracts/examples/forms/definition_draft.json')))->document;
        $f = $this->make('form-definitions', $doc);
        $this->assertEquals('published', $this->release($f)['status']);
        $url = '/public/v1/forms/'.basename($f).'/submissions';
        $body = json_decode(file_get_contents(base_path('contracts/examples/forms/submission.json')), true);
        $body['form_revision_id'] = $this->getJson($this->url.'/releases')->json('entries.'.basename($f).'.revision');
        $headers = ['Idempotency-Key' => $body['submission_id']];
        $this->postJson($url, ['consent' => false] + $body, $headers)->assertUnprocessable();
        $this->postJson($url, $body, $headers)->assertStatus(202);
        $this->postJson($url, $body, $headers)->assertStatus(202);
        $this->assertDatabaseCount('submissions', 1);
        $this->getJson($this->url.'/submissions')->assertJsonCount(1);
        $other = User::factory()->create();
        $this->assign($other, 'Editor');
        $this->actingAs($other)->getJson($this->url.'/submissions')->assertForbidden();
        $this->postJson($f.'/publications')->assertForbidden();
    }

    public function test_manual_dataset()
    {
        Storage::fake();
        foreach (['agents', 'leaderboard', 'results'] as $kind) {
            $d = json_decode(file_get_contents(base_path("contracts/examples/datasets/{$kind}_draft.json")))->content;
            $path = $this->make('datasets', $d);
            $this->assertEquals('published', $this->release($path)['status']);
        }
    }

    public function test_schedules_and_rollback()
    {
        Storage::fake();
        $d = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $d->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json')))];
        $p = $this->make('pages', $d);
        $review = $this->getJson($p.'/impact')->json();
        $response = $this->postJson($p.'/publications', $review + ['scheduled_at' => now()->addHour()->format('Y-m-d\TH:i:s.v\Z')], ['Idempotency-Key' => (string) Str::uuid()])->assertStatus(202);
        $job = $response->json('job_id');
        $first = $this->release($p);
        $this->travel(61)->minutes();
        (new Activate($job))->handle();
        $this->getJson($this->url.'/jobs/'.$job)->assertJsonPath('status', 'conflict');
        $late = $this->postJson($p.'/publications', $this->getJson($p.'/impact')->json() + ['scheduled_at' => now()->addHour()->toAtomString()], ['Idempotency-Key' => (string) Str::uuid()])->assertStatus(202)->json('job_id');
        $this->travel(80)->minutes();
        (new Activate($late))->handle();
        $this->getJson($this->url.'/jobs/'.$late)->assertJsonPath('status', 'conflict');
        $d->settings->visibility = (object) ['ends_at' => now()->subMinute()->toAtomString()];
        $this->putJson($p.'/draft', ['document' => $d], ['If-Match' => '"v1"'])->assertOk();
        $this->assertSame('conflict', $this->release($p)['status']);
        $this->assertEquals($first['release'], DB::table('brands')->whereId($this->brand)->value('live'));
        $withdraw = $this->release($p, [], 'archive');
        $this->get('/p/'.basename($p))->assertNotFound();
        $this->postJson($this->url.'/releases/rollbacks', ['release_id' => $first['release'], 'base_release_id' => $withdraw['release']], ['Idempotency-Key' => (string) Str::uuid()])->assertStatus(202);
        $this->assertNotEquals($first['release'], DB::table('brands')->whereId($this->brand)->value('live'));
        $this->withoutVite()->get('/p/'.basename($p))->assertOk();
    }

    public function test_preview()
    {
        $d = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $d->nodes = [];
        $p = $this->make('pages', $d);
        $this->withoutVite();
        $a = $this->postJson($p.'/previews')->assertOk()->json();
        $this->get($a['url'])->assertOk()->assertHeader('Referrer-Policy', 'no-referrer');
        $this->deleteJson($this->url.'/previews/'.$a['grant_id'])->assertNoContent();
        $this->get($a['url'])->assertNotFound();
        $b = $this->postJson($p.'/previews')->json();
        $this->travel(31)->minutes();
        $this->get($b['url'])->assertNotFound();
        auth()->logout();
        $this->get('/p/'.basename($p))->assertNotFound();
        $this->get('/embed/pages/'.basename($p))->assertNotFound();
    }

    public function test_uploaded_hero_followers_and_pins()
    {
        Storage::fake();
        $media = $this->url.'/media';
        $upload = fn () => $this->postJson($media.'/uploads', ['file' => UploadedFile::fake()->image('hero.png', 500, 300)])->assertOk()->json('id');
        $asset = $upload();
        $hero = json_decode(file_get_contents(base_path('contracts/examples/modules/M01_hero.json')));
        $hero->content->image->asset_id = $asset;
        unset($hero->content->image->variant_id);
        $m = $this->make('modules', $hero);
        $settings = $this->getJson($this->url.'/settings/draft')->json();
        $settings['document']['locales'] = ['en'];
        $this->putJson($this->url.'/settings/draft', $settings, ['If-Match' => '"v1"'])->assertOk();
        $this->assertEquals('published', $this->release($this->url.'/settings/'.$settings['id'])['status']);
        $initial = $this->release($m);
        $this->assertEquals('published', $initial['status']);
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        foreach ($page->nodes as $n) {
            $n->shared_module_id = basename($m);
        }
        $page->nodes[1]->revision_id = (string) Str::uuid();
        $this->postJson($this->url.'/pages', ['name' => 'Invalid pin', 'document' => $page])->assertUnprocessable();
        $page->nodes[1]->revision_id = $initial['release'];
        Contract::check('pages', $page, $this->brand);
        $page->nodes[1]->revision_id = Resolver::manifest($this->brand, $initial['release'])[basename($m)]->revision;
        $p = $this->make('pages', $page);
        $this->assertEquals('published', $this->release($p)['status']);
        $this->getJson($media.'/'.$asset.'/usage')->assertJsonCount(2, 'live');
        $this->postJson($media.'/'.$asset.'/archive')->assertConflict();
        $hero->content->headline->en = 'Updated heading';
        $this->putJson($m.'/draft', ['document' => $hero], ['If-Match' => '"v1"'])->assertOk();
        $this->assertEquals('published', $this->release($m)['status']);
        $this->withoutVite()->get('/embed/pages/'.basename($p))->assertOk()->assertSee('Updated heading')->assertSee('Example headline');
        $this->get('/embed/modules/'.basename($m))->assertOk()->assertSee('Updated heading')->assertDontSee('Example headline');
        auth()->logout();
        $this->get('/media/'.$asset.'/320')->assertOk();
    }

    public function test_shared_build_failure_and_stale_impact()
    {
        Storage::fake();
        $d = json_decode(file_get_contents(base_path('contracts/examples/standard_footer_publish_input.json')));
        $f = $this->make('footers', $d);
        $this->release($f);
        $p = clone $d;
        $p->footer = (object) ['mode' => 'selected', 'footer_id' => basename($f)];
        $p->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json')))];
        $url = $this->make('pages', $p);
        $first = $this->release($url);
        $review = $this->getJson($url.'/impact')->json();
        $this->release($f);
        $this->postJson($url.'/publications', $review, ['Idempotency-Key' => (string) Str::uuid()])->assertConflict();
        $live = DB::table('brands')->whereId($this->brand)->value('live');
        $before = Resolver::manifest($this->brand, $live);
        $writes = 0;
        $disk = Storage::disk();
        Storage::shouldReceive('put')->twice()->andReturnUsing(function ($path, $data) use (&$writes, $disk) {
            return ++$writes === 1 ? $disk->put($path, $data) : false;
        });
        $this->assertSame('failed', $this->release($f)['status']);
        $this->assertEquals($live, DB::table('brands')->whereId($this->brand)->value('live'));
        $this->assertEquals($before, Resolver::manifest($this->brand, $live));
    }

    public function test_template_copy_and_create_retry()
    {
        Storage::fake();
        $source = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $source->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M17_tabs.json')))];
        $template = $this->make('templates', $source);
        $this->assertEquals('published', $this->release($template)['status']);
        $data = ['title' => 'New', 'slug' => 'new', 'template_id' => basename($template)];
        $headers = ['Idempotency-Key' => (string) Str::uuid()];
        $copy = $this->postJson($this->url.'/pages', $data, $headers)->assertOk()->json();
        $this->postJson($this->url.'/pages', $data, $headers)->assertJsonPath('id', $copy['id']);
        $tabs = $copy['document']['nodes'][0];
        $this->assertNotEquals($source->nodes[0]->id, $tabs['id']);
        $this->assertSame($tabs['content']['tabs'][0]['child_ids'][0], $tabs['children'][0]['id']);
        $this->assertEquals('published', $this->release($this->url.'/pages/'.$copy['id'])['status']);
        $this->getJson($template.'/draft')->assertJsonPath('document.nodes.0.id', $source->nodes[0]->id);
    }

    public function test_data_snapshot_and_page()
    {
        Storage::fake();
        $data = json_decode(file_get_contents(base_path('contracts/examples/datasets/leaderboard_draft.json')))->content;
        $dataset = $this->make('datasets', $data);
        $this->release($dataset);
        $d = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $d->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M21_leaderboard.json')))];
        $d->nodes[0]->content->dataset_id = basename($dataset);
        $p = $this->make('pages', $d);
        $this->assertSame('published', $this->release($p)['status']);
        $data->records[0]->public_alias = 'Updated name';
        $this->putJson($dataset.'/draft', ['document' => $data], ['If-Match' => '"v1"'])->assertOk();
        $this->withoutVite()->get('/p/'.basename($p))->assertSee('Synthetic participant')->assertDontSee('Updated name');
        $preview = $this->postJson($p.'/previews')->assertOk()->json('url');
        $this->get($preview)->assertOk()->assertSee('Synthetic participant')->assertDontSee('Updated name');
        $this->release($dataset);
        $this->get('/p/'.basename($p))->assertSee('Updated name');
        $this->get($preview)->assertOk()->assertSee('Synthetic participant')->assertDontSee('Updated name');
        $next = $this->postJson($p.'/previews')->assertOk()->json('url');
        $this->get($next)->assertOk()->assertSee('Updated name');
    }

    public function test_queued_membership_recheck()
    {
        Storage::fake();
        $d = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $d->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M10_rich_text.json')))];
        $p = $this->make('pages', $d);
        $u = User::factory()->create();
        $this->assign($u, 'Publisher');
        $this->actingAs($u)->putJson($p.'/draft', ['document' => $d], ['If-Match' => '"v1"'])->assertForbidden();
        $review = $this->getJson($p.'/impact')->json();
        $id = $this->postJson($p.'/publications', $review + ['scheduled_at' => now()->addHour()->toAtomString()], ['Idempotency-Key' => (string) Str::uuid()])->assertStatus(202)->json('job_id');
        $this->actingAs($this->owner)->deleteJson($this->url.'/members/'.$u->id)->assertNoContent();
        $this->travel(61)->minutes();
        (new Activate($id))->handle();
        $this->getJson($this->url.'/jobs/'.$id)->assertJsonPath('status', 'failed');
        $this->assertDatabaseCount('releases', 0);
    }

    public function test_full_catalogue_page()
    {
        Storage::fake();
        config(['cms.forms' => true]);
        $load = fn ($name) => json_decode(file_get_contents(base_path('contracts/examples/'.$name.'.json')));
        $page = $load('page_shared_bindings');
        $page->nodes = [];
        $upload = fn ($file) => $this->postJson($this->url.'/media/uploads', ['file' => $file])->assertOk()->json('id');
        $image = $upload(UploadedFile::fake()->image('cover.png', 480, 240));
        DB::table('media')->whereId($image)->update(['metadata' => json_encode(['rights' => 'Synthetic test artwork'])]);
        $ffmpeg = new Process(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=160x90:d=0.5', '-c:v', 'libx264', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1']);
        $video = $upload(UploadedFile::fake()->createWithContent('clip.mp4', $ffmpeg->mustRun()->getOutput()));
        $dest = $load('brand_destinations_draft');
        $dest->actions[1]->id = 'contact_example';
        $destinations = $this->putJson($this->url.'/destinations', ['document' => $dest], ['If-Match' => '"v1"'])->assertOk()->json('id');
        $this->assertSame('published', $this->release($this->url.'/destinations/'.$destinations)['status']);
        $form = $this->make('form-definitions', $load('forms/definition_draft')->document);
        $this->release($form);
        foreach (['leaderboard', 'results', 'agents'] as $type) {
            $d = $load('datasets/'.$type.'_draft');
            $source = $this->make('datasets', $d->content);
            $datasets[$d->dataset_id] = basename($source);
            $this->release($source);
        }
        $modules = json_decode(file_get_contents(base_path('contracts/module_catalogue.json')))->modules;
        foreach ($modules as $module) {
            $node = $load('modules/'.$module->id.'_'.$module->type_key);
            if ($module->id === 'M26') {
                $node = $load('modules/M26_form_bound_to_definition');
                $node->content->form_definition_id = basename($form);
            }
            if (isset($node->content->dataset_id)) {
                $node->content->dataset_id = $datasets[$node->content->dataset_id];
            }
            Contract::visit($node, function ($o) use ($image, $video) {
                if (isset($o->asset_id)) {
                    $o->asset_id = $o->kind === 'video' ? $video : $image;
                    unset($o->variant_id);
                }
                if (isset($o->renderer_version)) {
                    $o->renderer_version = 'kemer-1';
                }
            });
            $page->nodes[] = $node;
        }
        $url = $this->make('pages', $page);
        $this->getJson($url.'/draft')->assertJsonCount(28, 'document.nodes');
        $job = $this->release($url);
        $this->assertSame('published', $job['status'], $job['reason'] ?? '');
        $public = $this->withoutVite()->get('/embed/pages/'.basename($url))->assertOk();
        $manifest = Resolver::manifest($this->brand, $job['release']);
        $snapshot = json_decode(Storage::get($manifest[basename($url)]->artifact));
        $record = $snapshot->datasets->{$datasets['dataset_m24_synthetic']}->records[0];
        $this->assertEqualsCanonicalizing(['id', 'display_name', 'region', 'payment_method_keys', 'contact_action_id', 'availability', 'observed_at'], array_keys((array) $record));
        $public->assertDontSee('private_phone')->assertDontSee('private_email');
        $agents = $load('datasets/agents_draft')->content;
        $agents->records[0]->private_phone = 'not public';
        $this->postJson($this->url.'/datasets', ['name' => 'Invalid', 'document' => $agents])->assertUnprocessable();
        foreach ($modules as $m) {
            $public->assertSee('"type_key":"'.$m->type_key.'"', false);
        }
    }

    public function test_atomic_footer()
    {
        Storage::fake();
        $footer = json_decode(file_get_contents(base_path('contracts/examples/standard_footer_publish_input.json')));
        $f = $this->make('footers', $footer);
        $this->assertEquals('published', $this->release($f)['status']);
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->nodes = [$footer->nodes[0]];
        $page->footer = (object) ['mode' => 'selected', 'footer_id' => basename($f)];
        $p = $this->make('pages', $page);
        $first = $this->release($p);
        $this->assertEquals('published', $first['status']);
        $this->withoutVite()->get('/p/'.basename($p))->assertOk()->assertSee('Synthetic standard footer');
        $this->get('/embed/pages/'.basename($p))->assertOk();
        $page->nodes = [];
        $this->putJson($p.'/draft', ['document' => $page], ['If-Match' => '"v1"'])->assertOk();
        $this->assertEquals('failed', $this->release($p)['status']);
        $this->assertEquals($first['release'], DB::table('brands')->whereId($this->brand)->value('live'));
        $this->assertEquals('published', $this->release($f)['status']);
        $this->getJson($p.'/draft')->assertJsonPath('document.nodes', []);
        $this->assertEquals('published', $this->release($p, ['release_id' => $first['release']], 'rollbacks')['status']);
        $this->getJson($f.'/impact')->assertJsonCount(1, 'affected');
    }

    private function example(int $number)
    {
        return json_decode(file_get_contents(glob(base_path(sprintf('contracts/examples/modules/M%02d_*.json', $number)))[0]));
    }

    public function test_catalogue_publication_guards()
    {
        Storage::fake();
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->footer = (object) ['mode' => 'none'];
        $reject = function ($node, $match = null) use ($page) {
            $page->nodes = [$node];
            try {
                Contract::check('pages', $page, $this->brand, true);
                $this->fail('Accepted invalid '.$node->type_key);
            } catch (HttpException $e) {
                $this->assertSame(422, $e->getStatusCode());
                if ($match) {
                    $this->assertStringContainsString($match, $e->getMessage());
                }
            }
        };
        $node = $this->example(1);
        $node->variant = 'text_only';
        unset($node->content->image);
        $node->content->buttons = [(object) ['id' => 'button', 'label' => (object) ['en' => 'Information'], 'action' => 'unknown', 'treatment' => 'primary']];
        $page->nodes = [$node];
        $job = $this->release($this->make('pages', $page));
        $this->assertSame('failed', $job['status']);
        $this->assertStringContainsString('Resolve destination', $job['reason']);
        $node = $this->example(2);
        $node->content->show_arrows = false;
        $reject($node);
        $node = $this->example(5);
        $node->content->starts_at = '2026-01-01T11:00:00Z';
        $node->content->ends_at = '2026-01-01T10:00:00Z';
        $reject($node, 'End must follow');
        $node = $this->example(9);
        $other = clone $node->content->items[0];
        $other->id = 'second';
        $node->content->items[] = $other;
        $node->content->initially_open_ids = [$node->content->items[0]->id, 'second'];
        $reject($node, 'Only one FAQ');
        $node = $this->example(10);
        $node->content->body->en->children[0]->type = 'script';
        $reject($node);
        $node = $this->example(13);
        $node->variant = 'dismissible';
        $node->content->dismissible = false;
        $reject($node);
        foreach ([17, 27, 28] as $child) {
            $node = $this->example(17);
            $nested = $this->example($child);
            $nested->id = $node->children[0]->id;
            $node->children[0] = $nested;
            $reject($node);
        }
        $node = $this->example(18);
        $column = clone $node->content->columns[0];
        $column->id = 'extra';
        $node->content->columns[] = $column;
        $reject($node, 'Column count');
        $node = $this->example(19);
        $node->variant = 'qr';
        $node->content->show_qr = false;
        $reject($node);
        $node = $this->example(25);
        $node->content->locations[0]->latitude = 8.5;
        $reject($node, 'coordinates');
    }

    public function test_variant_content_and_actions_survive_persistence_and_publication()
    {
        Storage::fake();
        $this->withoutVite();
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->footer = (object) ['mode' => 'none'];
        $image = $this->postJson($this->url.'/media/uploads', ['file' => UploadedFile::fake()->image('hero.png', 800, 400)])->assertOk()->json('id');
        $hero = $this->example(1);
        $hero->content->image->asset_id = $image;
        unset($hero->content->image->variant_id);
        $hero->actions = $this->example(3)->actions;
        $hero->content->buttons = [(object) ['id' => 'one', 'label' => (object) ['en' => 'First', 'am' => 'አንድ'], 'action' => $hero->actions[0]->id, 'treatment' => 'primary']];
        $hero->style = (object) ['text_color' => '#112233', 'gap' => 0, 'shadow' => 'subtle'];
        $hero->responsive = (object) ['mobile' => (object) ['crop_position' => (object) ['x' => 0.7, 'y' => 0.2], 'padding' => 0]];
        $hero->accessibility = (object) ['heading_level' => 3, 'label' => (object) ['en' => 'Feature']];
        $promo = $this->example(4);
        $item = clone $promo->content->items[0];
        $item->id = 'second';
        $promo->content->items[] = $item;
        $step = $this->example(8);
        $s = clone $step->content->steps[0];
        $s->id = 'second';
        $s->image = $hero->content->image;
        $step->content->steps[] = $s;
        $page->nodes = [$hero, $promo, $step];
        $hero->content->image->decorative = false;
        foreach ($page->nodes as $node) {
            $node->visibility->expiry_behavior = 'hide';
        }
        $path = $this->make('pages', $page);
        $version = 1;
        foreach (['image_left', 'image_right', 'image_only', 'text_only', 'image_overlay'] as $i => $variant) {
            $hero->variant = $variant;
            $promo->variant = ['cards_carousel', 'compact_list', 'cards_grid'][$i % 3];
            if (! $i) {
                $step->content->steps = array_reverse($step->content->steps);
                unset($s->image);
            }
            $this->putJson($path.'/draft', ['document' => $page], ['If-Match' => '"v'.$version++.'"'])->assertOk();
            $saved = $this->getJson($path.'/draft')->assertOk()->json('document');
            $this->assertEquals(json_decode(json_encode($page), true), $saved);
            $job = $this->release($path);
            $this->assertSame('published', $job['status'], $job['reason'] ?? '');
            $entry = Resolver::manifest($this->brand, $job['release'])[basename($path)];
            $this->assertEquals($page, json_decode(Storage::get($entry->artifact))->document);
            $this->get('/embed/pages/'.basename($path))->assertOk()->assertSee($variant)->assertSee('First');
        }
    }

    public function test_scheduled_rollback_and_legal_history()
    {
        Storage::fake();
        $this->withoutVite();
        $doc = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $doc->footer = (object) ['mode' => 'none'];
        $doc->nodes = [$this->example(20)];
        $text = $doc->nodes[0]->content->body->en->children[0]->children[0];
        $text->text = 'Reviewed initial policy';
        $p = $this->make('pages', $doc);
        $first = $this->release($p)['release'];
        $original = Resolver::manifest($this->brand, $first);
        $text->text = 'Revised policy';
        $this->putJson($p.'/draft', ['document' => $doc], ['If-Match' => '"v1"'])->assertOk();
        $second = $this->release($p)['release'];
        $this->get('/p/'.basename($p))->assertSee('Revised policy')->assertDontSee('Reviewed initial policy');
        $planned = $this->release($p, ['scheduled_at' => now()->addMinutes(10)->toAtomString()]);
        $this->postJson($this->url.'/releases/rollbacks', ['release_id' => $first, 'base_release_id' => $second], ['Idempotency-Key' => (string) Str::uuid()])->assertAccepted();
        $current = DB::table('brands')->whereId($this->brand)->value('live');
        $this->assertNotContains($current, [$first, $second]);
        $this->assertEquals($original, Resolver::manifest($this->brand, $current));
        $this->assertEquals($original, Resolver::manifest($this->brand, $first));
        $this->travel(11)->minutes();
        (new Activate($planned['id']))->handle();
        $this->getJson($this->url.'/jobs/'.$planned['id'])->assertJsonPath('status', 'conflict');
        $this->get('/p/'.basename($p))->assertSee('Reviewed initial policy')->assertDontSee('Revised policy');
        $this->assertDatabaseCount('releases', 3);
    }

    public function test_footer_validation_failure_and_candidate_merge()
    {
        Storage::fake();
        $this->withoutVite();
        $load = fn ($name) => json_decode(file_get_contents(base_path("contracts/examples/$name.json")));
        $footer = $load('standard_footer_publish_input');
        $page = $load('page_shared_bindings');
        $page->nodes = [$load('modules/M09_faq')];
        $both = function ($doc) {
            Contract::visit($doc, function ($part) {
                if (isset($part->en)) {
                    $part->am = $part->en;
                }
            });
        };
        $both($footer);
        $both($page);
        $f = $this->make('footers', $footer);
        $this->assertSame('published', $this->release($f)['status']);
        $unrelated = $this->make('pages', $page);
        $this->release($unrelated);
        $page->footer = (object) ['mode' => 'selected', 'footer_id' => basename($f)];
        $english = $this->make('pages', $page);
        $this->release($english);
        $page->locales = ['en', 'am'];
        $bilingual = $this->make('pages', $page);
        $this->assertSame('published', $this->release($bilingual)['status']);
        $live = fn () => DB::table('brands')->whereId($this->brand)->value('live');
        $original = $live();
        $heading = $footer->nodes[0]->content->heading;
        $heading->en = 'Updated footer';
        unset($heading->am);
        $save = fn ($url, $doc, $version) => $this->putJson($url.'/draft', ['document' => $doc], ['If-Match' => '"v'.$version.'"'])->assertOk();
        $save($f, $footer, 1);
        $failed = $this->release($f);
        $this->assertSame('failed', $failed['status']);
        $this->assertStringContainsString('Missing translation (am)', $failed['reason']);
        $this->assertSame($original, $live());
        foreach ([$english, $bilingual] as $path) {
            $this->get('/p/'.basename($path))->assertOk()->assertSee('Example heading')->assertDontSee('Updated footer');
        }
        $heading->am = 'አዲስ';
        $save($f, $footer, 2);
        $impactPath = '/api/v1/brands/'.$this->brand.'/footers/'.basename($f).'/impact';
        $review = $this->getJson($impactPath)->assertOk()->json();
        $this->assertEqualsCanonicalizing([basename($english), basename($bilingual)], array_column($review['following_consumers'], 'id'));
        $this->assertEmpty($review['pinned_consumers']);
        $page->nodes[0]->content->items[0]->question->en = 'Unrelated draft';
        $save($bilingual, $page, 1);
        Queue::fake();
        $pending = $this->release($f);
        $other = $this->release($unrelated);
        $activate = function ($job) {
            (new Activate($job['id']))->handle();

            return $this->getJson($this->url.'/jobs/'.$job['id'])->assertOk()->json();
        };
        $this->assertSame('published', $activate($other)['status']);
        $before = Resolver::manifest($this->brand, $live());
        $this->assertSame('published', $activate($pending)['status']);
        $after = Resolver::manifest($this->brand, $live());
        $this->assertEquals($before[basename($unrelated)], $after[basename($unrelated)]);
        foreach ([$english, $bilingual] as $path) {
            $key = basename($path);
            $this->assertNotSame($before[$key]->revision, $after[$key]->revision);
            $this->assertSame($after[basename($f)]->revision, $after[$key]->deps->{basename($f)});
            $this->get('/p/'.$key)->assertOk()->assertSee('Updated footer')->assertDontSee('Unrelated draft');
        }
        $waiting = $this->release($f);
        $this->assertSame('published', $activate($this->release($english))['status']);
        $keep = $live();
        $this->assertSame('conflict', $activate($waiting)['status']);
        $this->assertSame($keep, $live());
        $this->assertSame('published', $activate($this->release($english, ['release_id' => $original], 'rollbacks'))['status']);
        $review = $this->getJson($impactPath)->assertOk()->json();
        $this->assertSame([basename($bilingual)], array_column($review['following_consumers'], 'id'));
        $this->assertSame([basename($english)], array_column($review['pinned_consumers'], 'id'));
        $rolled = Resolver::manifest($this->brand, $live());
        $this->assertTrue($rolled[basename($english)]->pinned);
        $this->assertSame($before[basename($english)]->revision, $rolled[basename($english)]->revision);
        $this->assertSame($after[basename($bilingual)]->revision, $rolled[basename($bilingual)]->revision);
    }

    public function test_delivery_projects_result_identity_and_observation_time()
    {
        Storage::fake();
        $this->withoutVite();
        $source = json_decode(file_get_contents(base_path('contracts/examples/datasets/results_draft.json')))->content;
        $result = $source->records[0];
        $result->masked_identifier = '***1024';
        $result->amount = '2048.00';
        $result->observed_at = now()->subHour()->toIso8601String();
        $result->event_at = now()->subDays(2)->toIso8601String();
        $result->private_email = 'unapproved@example.org';
        $this->postJson($this->url.'/datasets', ['name' => 'Invalid', 'document' => $source])->assertUnprocessable();
        unset($result->private_email);
        $dataset = $this->make('datasets', $source);
        $this->assertSame('published', $this->release($dataset)['status']);
        $doc = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $feed = $this->example(22);
        $feed->content->dataset_id = basename($dataset);
        $doc->nodes = [$feed, $this->example(23)];
        $p = $this->make('pages', $doc);
        $id = basename($p);
        $alias = $this->release($p);
        $this->assertSame('published', $alias['status']);
        $show = fn () => $this->get('/p/'.$id)->assertOk()->assertDontSee('2048.00')->assertDontSee('unapproved@example.org')->assertSee($result->observed_at)->assertSee($result->event_at);
        $show()->assertSee($result->public_alias)->assertDontSee($result->masked_identifier)->assertSee('Synthetic demonstration data')->assertSee('2026-12-21T09:00:00Z');
        $feed->content->identity_display = 'masked_identifier';
        $this->putJson($p.'/draft', ['document' => $doc], ['If-Match' => '"v1"'])->assertOk();
        $masked = $this->release($p);
        $this->assertSame('published', $masked['status']);
        $show()->assertDontSee($result->public_alias)->assertSee($result->masked_identifier);
        $this->travel(2)->hours();
        $show()->assertDontSee($result->public_alias)->assertSee($result->masked_identifier);
        $this->assertSame('published', $this->release($dataset)['status']);
        $show()->assertDontSee($result->public_alias)->assertSee($result->masked_identifier);
        $this->release($p, ['release_id' => $alias['release']], 'rollbacks');
        $show()->assertSee($result->public_alias)->assertDontSee($result->masked_identifier);
    }

    public function test_brand_destination_changes_only_after_release_and_telegram_parameters_survive()
    {
        Storage::fake();
        $this->withoutVite();
        $dest = json_decode(file_get_contents(base_path('contracts/examples/brand_destinations_draft.json')));
        $entry = $this->putJson($this->url.'/destinations', ['document' => $dest], ['If-Match' => '"v1"'])->assertOk()->json('id');
        $d = $this->url.'/destinations/'.$entry;
        $this->release($d);
        $doc = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $nav = $this->example(3);
        $nav->actions = [];
        $nav->content->items[0]->action = 'support';
        $social = $this->example(16);
        $a = $social->actions[0];
        $a->type = 'telegram';
        $a->payload = (object) ['username' => 'DemoExample', 'start' => 'qa_123-x'];
        $download = $this->example(19);
        $download->variant = 'qr';
        $download->content->show_qr = true;
        $media = $this->postJson($this->url.'/media/uploads', ['file' => UploadedFile::fake()->image('photo.png', 840, 480)])->assertOk()->json('id');
        $hero = $this->example(1);
        $hero->content->image->asset_id = $media;
        unset($hero->content->image->variant_id);
        $footer = json_decode(file_get_contents(base_path('contracts/examples/standard_footer_publish_input.json')));
        $standard = $this->make('footers', $footer);
        $this->release($standard);
        $settings = $this->getJson($this->url.'/settings/draft')->json();
        $settings['document']['theme']['colors']['primary'] = '#1B3267';
        $settings['document']['default_footer_id'] = basename($standard);
        $this->putJson($this->url.'/settings/draft', $settings, ['If-Match' => '"v1"'])->assertOk();
        $this->assertSame('published', $this->release($this->url.'/settings/'.$settings['id'])['status']);
        $doc->footer = (object) ['mode' => 'brand_default'];
        $doc->nodes = [$nav, $social, $download, $hero];
        $page = $this->make('pages', $doc);
        $first = $this->release($page);
        $this->assertSame('published', $first['status']);
        $dest->actions[1]->payload->url = 'https://demo.example/updated';
        $this->putJson($this->url.'/destinations', ['document' => $dest], ['If-Match' => '"v2"'])->assertOk();
        $view = fn () => $this->get('/p/'.basename($page))->assertOk()->assertSee('qa_123-x')->assertSee('DemoExample');
        $view()->assertSee('support')->assertDontSee('updated');
        $this->assertSame('published', $this->release($d)['status']);
        $view()->assertSee('updated');
        $past = Resolver::manifest($this->brand, $first['release'])[basename($page)];
        $snapshot = json_decode(Storage::get($past->artifact));
        $this->assertSame('#1B3267', $snapshot->settings->theme->colors->primary);
        Contract::check('footers', $footer, $this->brand, true);
        $this->assertEquals($footer, $snapshot->footer);
        $this->assertSame([320, 640, 840], array_column($snapshot->media->$media, 'width'));
        $this->assertSame('https://demo.example/information', $snapshot->document->nodes[2]->actions[0]->payload->url);
        $this->assertTrue($snapshot->document->nodes[2]->content->show_qr);
        $actions = $snapshot->actions;
        $this->assertSame('https://demo.example/support', $actions[0]->payload->url);
    }
}
