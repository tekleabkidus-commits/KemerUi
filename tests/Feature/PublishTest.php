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
use Symfony\Component\Process\Process;

class PublishTest extends BrandCase
{
    protected function make($kind, $doc)
    {
        return $this->url.'/'.$kind.'/'.$this->postJson($this->url.'/'.$kind, ['document' => $doc, 'name' => 'Test'])->assertOk()->json('id');
    }

    protected function release($path, $extra = [], $action = 'publications')
    {
        $review = $this->getJson($path.'/impact')->assertOk()->json();
        $key = ['Idempotency-Key' => (string) Str::uuid()];
        $url = $path.'/'.$action;
        $id = $this->postJson($url, $extra + $review, $key)->assertStatus(202)->json('job_id');
        $this->postJson($url, $extra + $review, $key)->assertJsonPath('job_id', $id);
        $this->postJson($url, ['different' => 1], $key)->assertConflict();

        return $this->getJson($this->url.'/jobs/'.$id)->assertOk()->json();
    }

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
        $d->nodes[0]->content->heading->en = 'Latest footer';
        $this->putJson($f.'/draft', ['document' => $d], ['If-Match' => '"v2"'])->assertOk();
        $this->release($f);
        $show('selected')->assertSee('First footer');
        $show('brand_default')->assertSee('Latest footer');
        $this->release($paths['selected'], ['rejoin' => true]);
        $show('selected')->assertSee('Latest footer');
        $settings['document']['default_footer_id'] = basename($other);
        $this->putJson($url.'/draft', $settings, ['If-Match' => '"v2"'])->assertOk();
        $this->release($url);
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
        $this->postJson($this->url.'/invitations', ['email' => $other->email, 'role' => 'Editor'])->assertOk();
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
        $page->nodes[1]->revision_id = $initial['release'];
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
        $this->release($dataset);
        $this->get('/p/'.basename($p))->assertSee('Updated name');
    }

    public function test_queued_membership_recheck()
    {
        Storage::fake();
        $d = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $d->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M10_rich_text.json')))];
        $p = $this->make('pages', $d);
        $u = User::factory()->create();
        $this->postJson($this->url.'/invitations', ['email' => $u->email, 'role' => 'Publisher'])->assertOk();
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
}
