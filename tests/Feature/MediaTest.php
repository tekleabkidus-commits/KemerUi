<?php
namespace Tests\Feature;
use Illuminate\Support\Facades\Storage;
use Illuminate\Http\UploadedFile;
class MediaTest extends BrandTest{
public function test_library(){
 Storage::fake();
 $url=$this->url.'/media/uploads';
 $this->postJson($url,['file'=>UploadedFile::fake()->createWithContent('bad.png','bogus')])->assertUnprocessable();
 $id=$this->postJson($url,['file'=>UploadedFile::fake()->image('picture.png',800,400)])->assertOk()->json('id');
 $this->getJson($this->url.'/media')->assertJsonPath('0.state','ready')->assertJsonPath('0.variants.2.width',800);
 $this->get('/media/'.$id.'/320')->assertOk();
 $this->actingAs(\App\Models\User::factory()->create())->get('/media/'.$id.'/320')->assertNotFound();
}
}
