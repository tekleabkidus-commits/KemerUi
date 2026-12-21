<?php

namespace Tests\Feature;

use App\Contract;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class MediaTest extends BrandCase
{
    public function test_library()
    {
        Storage::fake();
        $url = $this->url.'/media/uploads';
        $this->postJson($url, ['file' => UploadedFile::fake()->createWithContent('bad.png', 'bogus')])->assertUnprocessable();
        $id = $this->postJson($url, ['file' => UploadedFile::fake()->image('picture.png', 800, 400)])->assertOk()->json('id');
        $this->getJson($this->url.'/media')->assertJsonPath('0.state', 'ready')->assertJsonPath('0.variants.2.width', 800);
        $this->get('/media/'.$id.'/320')->assertOk();
        $this->actingAs(User::factory()->create())->get('/media/'.$id.'/320')->assertNotFound();
    }

    public function test_gallery_requires_rights_and_contextual_alternatives_before_publication()
    {
        Storage::fake();
        $id = $this->postJson($this->url.'/media/uploads', ['file' => UploadedFile::fake()->image('trail.png', 600, 300)])->assertOk()->json('id');
        $gallery = json_decode(file_get_contents(base_path('contracts/examples/modules/M11_image_gallery.json')));
        $gallery->renderer_version = 'kemer-1';
        $image = $gallery->content->items[0]->image;
        $image->asset_id = $id;
        unset($image->variant_id);
        $reject = function ($message) use ($gallery) {
            try {
                Contract::check('modules', $gallery, $this->brand, true);
                $this->fail('Unexpected gallery acceptance');
            } catch (HttpException $e) {
                $this->assertSame(422, $e->getStatusCode());
                $this->assertStringContainsString($message, $e->getMessage());
            }
        };
        $reject('rights');
        DB::table('media')->whereId($id)->update(['metadata' => json_encode(['rights' => 'Synthetic illustration'])]);
        $image->alt->en = ' ';
        $reject('Describe');
        $image->alt->en = 'Trail at sunrise';
        $image->alt->am = 'በፀሐይ መውጫ ላይ ያለ መንገድ';
        foreach (['grid', 'masonry', 'carousel'] as $layout) {
            $gallery->variant = $layout;
            $path = $this->make('modules', $gallery);
            $job = $this->release($path);
            $this->assertSame('published', $job['status'], $job['reason'] ?? '');
            $this->get('/embed/modules/'.basename($path))->assertOk()->assertSee('Trail at sunrise')->assertDontSee('originals/');
        }
    }
}
