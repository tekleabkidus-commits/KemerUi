<?php

namespace Tests\Feature;

use App\ProcessMedia;
use App\Resolver;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\Process\Exception\ProcessFailedException;
use Symfony\Component\Process\Process;

class MediaPipelineTest extends BrandCase
{
    private $media;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake();
        $this->withoutVite();
        $this->media = $this->url.'/media';
    }

    private function upload($file)
    {
        return $this->postJson($this->media.'/uploads', ['file' => $file])->assertOk()->json('id');
    }

    private function hero($image)
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M01_hero.json')))];
        $ref = $page->nodes[0]->content->image;
        unset($ref->variant_id);
        $ref->asset_id = $image;
        $ref->ratio = '16:9';
        $ref->focal_point = (object) ['x' => 0.25, 'y' => 0.5];

        return $page;
    }

    private function snapshot($job, $path)
    {
        $this->assertSame('published', $job['status']);
        $e = Resolver::manifest($this->brand, $job['release'])[basename($path)];

        return json_decode(Storage::get($e->artifact));
    }

    public function test_oversized_object_never_reaches_the_converter()
    {
        Queue::fake();
        $id = $this->upload(UploadedFile::fake()->image('truncated.png', 60, 36));
        Storage::append("originals/$id", str_repeat('x', 65536));
        try {
            (new ProcessMedia($id))->handle();
            $this->fail('Unexpected conversion');
        } catch (\RuntimeException $e) {
            $this->assertSame('Incomplete original.', $e->getMessage());
        }
        $this->assertDirectoryDoesNotExist(sys_get_temp_dir().'/media-'.$id);
        $this->assertDatabaseHas('media', ['id' => $id, 'state' => 'failed', 'failed_step' => 'retrieve original']);
        $this->assertEmpty(Storage::files("variants/$id"));
    }

    public function test_missing_original_fails_then_recovers_once_through_the_editor()
    {
        Queue::fake();
        $id = $this->upload(UploadedFile::fake()->image('retry.png', 600, 360));
        $status = '/api/v1/brands/'.$this->brand.'/jobs/'.$id;
        Storage::move("originals/$id", "isolated/$id");
        try {
            (new ProcessMedia($id))->handle();
            $this->fail('Expected original retrieval to fail.');
        } catch (\RuntimeException $e) {
            $this->assertSame('Original unavailable.', $e->getMessage());
        }
        $this->getJson($status)->assertOk()->assertJsonPath('state', 'failed');
        $this->assertDatabaseHas('media', ['id' => $id, 'failed_step' => 'retrieve original']);
        Storage::move("isolated/$id", "originals/$id");
        $this->postJson($this->media."/$id/retry")->assertNoContent();
        $this->postJson($this->media."/$id/retry")->assertConflict();
        $this->getJson($status)->assertJsonPath('state', 'building');
        (new ProcessMedia($id))->handle();
        $this->getJson($status)->assertJsonPath('state', 'succeeded');
        $this->assertDatabaseHas('media', ['id' => $id, 'state' => 'ready', 'failed_step' => null]);
        $this->get("/media/$id/320")->assertOk();
    }

    public function test_linked_drafts_and_crops_preserve_live_releases()
    {
        $id = $this->upload(UploadedFile::fake()->image('first.png', 900, 480));
        $a = $this->make('pages', $this->hero($id));
        $b = $this->make('pages', $this->hero($id));
        $first = $this->release($a);
        $live = $this->snapshot($first, $a);
        $this->getJson($this->media)->assertJsonPath('0.width', 900)->assertJsonPath('0.height', 480)->assertJsonPath('0.usage_count', 2)->assertJsonPath('0.uploader', $this->owner->id);
        $body = ['tags' => ['cover'], 'rights' => 'Studio QA', 'folder' => 'Library', 'focal_point' => ['x' => 0.9, 'y' => 0.8]];
        $this->patchJson($this->media.'/'.$id, $body, ['If-Match' => '"v1"'])->assertOk();
        $this->getJson($b.'/draft')->assertJsonPath('version', 1);
        $this->patchJson($this->media.'/'.$id, $body, ['If-Match' => '"v1"'])->assertStatus(412);
        $api = '/api/v1/brands/'.$this->brand.'/media/'.$id;
        $this->patchJson($api, ['replacement_scope' => 'linked_uses', 'alt' => ['en' => 'Studio'], 'focal_point' => $body['focal_point']], ['If-Match' => '"v2"'])->assertOk()->assertJsonPath('version', 3);
        foreach ([$a, $b] as $path) {
            $this->getJson($path.'/draft')->assertJsonPath('version', 2)->assertJsonPath('document.nodes.0.content.image.focal_point.x', 0.9)->assertJsonPath('document.nodes.0.content.image.alt.en', 'Studio');
        }
        $this->assertEquals($live, $this->snapshot($first, $a));
        $this->assertSame(0.25, $live->document->nodes[0]->content->image->focal_point->x);
        $replace = $this->upload(UploadedFile::fake()->image('second.png', 500, 700));
        $doc = $this->hero($replace);
        $doc->nodes[0]->content->image->ratio = '1:1';
        $this->putJson($a.'/draft', ['document' => $doc], ['If-Match' => '"v2"'])->assertOk();
        $this->get('/p/'.basename($a))->assertSee($id)->assertDontSee($replace);
        $new = $this->snapshot($this->release($a), $a);
        $this->assertSame('1:1', $new->document->nodes[0]->content->image->ratio);
        $this->assertSame(500, last($new->media->$replace)->width);
        $this->assertSame('16:9', $this->snapshot($first, $a)->document->nodes[0]->content->image->ratio);
        $this->get('/p/'.basename($a))->assertSee($replace)->assertDontSee($id);
        $this->getJson($b.'/draft')->assertJsonPath('document.nodes.0.content.image.asset_id', $id);
        $this->postJson($this->media.'/'.$id.'/archive')->assertConflict();
        $this->release($a, ['release_id' => $first['release']], 'rollbacks');
        $this->get('/p/'.basename($a))->assertSee($id)->assertDontSee($replace);
    }

    public function test_preflight_rejects_wrong_extension_mime_size_dimensions_and_bad_decode()
    {
        $image = UploadedFile::fake()->image('test.png', 20, 10);
        $bytes = file_get_contents($image->path());
        $bad = fn ($name, $data) => $this->postJson($this->media.'/uploads', ['file' => UploadedFile::fake()->createWithContent($name, $data)])->assertUnprocessable();
        $bad('wrong.jpg', $bytes);
        $bad('bad.png', 'plain text');
        $bad('large.png', $bytes.str_repeat('x', 10485760));
        $bad('wide.png', substr_replace($bytes, pack('NN', 10000, 6000), 16, 8));
        $path = '/api/v1/brands/'.$this->brand.'/media/uploads';
        $input = ['filename' => 'image.png', 'size_bytes' => strlen($bytes), 'usage' => 'image', 'content_type' => 'image/jpeg'];
        $url = $this->postJson($path, $input, ['Idempotency-Key' => (string) Str::uuid()])->assertCreated()->json('upload_url');
        $this->call('PUT', $url, [], [], [], ['HTTP_ACCEPT' => 'application/json', 'CONTENT_TYPE' => 'application/octet-stream'], $bytes)->assertUnprocessable();
        $this->assertDatabaseCount('media', 0);
        Queue::fake();
        $partial = substr($bytes, 0, 36);
        $this->badConversion('partial.png', $partial);
    }

    private function badConversion($filename, $data)
    {
        $id = $this->upload(UploadedFile::fake()->createWithContent($filename, $data));
        try {
            (new ProcessMedia($id))->handle();
            $this->fail('Conversion unexpectedly succeeded');
        } catch (ProcessFailedException) {
            $this->assertDatabaseHas('media', ['id' => $id, 'state' => 'failed', 'failed_step' => 'validate and decode']);
        }
        $this->get('/media/'.$id.'/320')->assertNotFound();
        $this->assertSame($data, Storage::get('originals/'.$id));
        $this->postJson($this->url.'/pages', ['name' => 'Cannot use', 'document' => $this->hero($id)])->assertUnprocessable();

        return $id;
    }

    public function test_svg_alpha_and_rejected_animation_do_not_change_live_hero()
    {
        $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="12" fill="#225588"/></svg>';
        $i = imagecreatetruecolor(48, 48);
        imagealphablending($i, false);
        imagesavealpha($i, true);
        imagefill($i, 0, 0, imagecolorallocatealpha($i, 255, 255, 255, 127));
        imagefilledrectangle($i, 15, 15, 28, 28, imagecolorallocatealpha($i, 0, 0, 0, 0));
        ob_start();
        imagepng($i);
        $png = ob_get_clean();
        foreach (['icon.svg' => $svg, 'clear.png' => $png] as $name => $data) {
            $id = $this->upload(UploadedFile::fake()->createWithContent($name, $data));
            $p = $this->make('pages', $this->hero($id));
            $grant = $this->postJson($p.'/previews')->assertOk()->json();
            $this->get($grant['url'])->assertOk()->assertSee($id)->assertDontSee('<svg', false);
            $bytes = $this->get('/media/'.$id.'/320')->assertOk()->assertHeader('Content-Type', 'image/webp')->streamedContent();
            $image = imagecreatefromstring($bytes);
            $this->assertSame(127, imagecolorsforindex($image, imagecolorat($image, 0, 0))['alpha']);
            $this->assertSame(0, imagecolorsforindex($image, imagecolorat($image, imagesx($image) / 2, imagesy($image) / 2))['alpha']);
            $live = $this->release($p);
            $this->get('/p/'.basename($p))->assertOk()->assertSee($id)->assertDontSee('<svg', false);
            $this->assertSame($bytes, $this->get('/media/'.$id.'/320')->assertOk()->streamedContent());
        }
        $animated = (new Process(['node', '--input-type=module', '-e', 'import sharp from "sharp";process.stdout.write(await sharp(Buffer.concat([Buffer.alloc(400,0),Buffer.alloc(400,255)]),{raw:{width:10,height:20,channels:4,pageHeight:10}}).webp({delay:[300,300],loop:0}).toBuffer())'], base_path()))->mustRun()->getOutput();
        Queue::fake();
        $failed = $this->badConversion('animation.webp', $animated);
        $this->putJson($p.'/draft', ['document' => $this->hero($failed)], ['If-Match' => '"v1"'])->assertUnprocessable();
        $this->assertSame($live['release'], DB::table('brands')->whereId($this->brand)->value('live'));
        $this->get('/p/'.basename($p))->assertOk()->assertSee($id)->assertDontSee($failed);
        $this->assertSame($bytes, $this->get('/media/'.$id.'/320')->assertOk()->streamedContent());
    }

    public function test_indirect_media_consumers_through_footer_and_pin_are_not_rewritten()
    {
        $asset = $this->upload(UploadedFile::fake()->image('first.png', 800, 400));
        $other = $this->upload(UploadedFile::fake()->image('new.png', 800, 400));
        $hero = $this->hero($asset)->nodes[0];
        $hero->content->headline->am = 'ርዕስ';
        $hero->content->image->alt->am = 'ምስል';
        $module = $this->make('modules', $hero);
        $release = $this->release($module)['release'];
        $ref = (object) ['kind' => 'shared_module', 'id' => 'linked', 'shared_module_id' => basename($module), 'mode' => 'follow'];
        $footer = json_decode(file_get_contents(base_path('contracts/examples/standard_footer_publish_input.json')));
        $footer->nodes = [$ref];
        $foot = $this->make('footers', $footer);
        $page = $this->hero($other);
        $page->footer = (object) ['mode' => 'selected', 'footer_id' => basename($foot)];
        $follower = $this->make('pages', $page);
        $ref->mode = 'pinned';
        $ref->revision_id = $release;
        $page->footer = (object) ['mode' => 'none'];
        $page->nodes = [$ref];
        $pin = $this->make('pages', $page);
        $url = $this->media."/$asset/usage";
        $review = $this->getJson($url)->assertOk()->assertJsonCount(1, 'drafts')->assertJsonCount(3, 'indirect')->json();
        $this->getJson("/api/v1/brands/$this->brand/media/$asset/usage")->assertOk()->assertJsonCount(4, 'draft_references');
        $this->postJson($url, ['token' => $review['token'], 'replacement' => $other])->assertNoContent();
        foreach ([$foot, $follower, $pin] as $path) {
            $this->getJson($path.'/draft')->assertJsonPath('version', 1);
        }
        $this->getJson($url)->assertOk()->assertJsonCount(1, 'indirect')->assertJsonPath('indirect.'.basename($pin).'.version', 1);
    }
}
