<?php

namespace Tests\Feature;

use App\Delivery;
use App\Resolver;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class PreviewArtifactTest extends BrandCase
{
    public function test_preview_and_publication_share_one_resolved_artifact_without_changing_the_draft()
    {
        Storage::fake();
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $page = $load('page_shared_bindings');
        $hero = $load('modules/M01_hero');
        $asset = $this->postJson($this->url.'/media/uploads', ['file' => UploadedFile::fake()->image('banner.png', 480, 270)])->assertOk()->json('id');
        $hero->content->image->asset_id = $asset;
        unset($hero->content->image->variant_id);
        $page->nodes = [$hero];
        $path = $this->make('pages', $page);
        $draft = $this->getJson($path.'/draft')->assertOk()->json('document');
        $preview = $this->postJson($path.'/previews')->assertOk()->json('grant_id');
        $snapshot = json_decode(DB::table('previews')->find($preview)->snapshot);
        $job = $this->release($path);
        $this->assertSame('published', $job['status']);
        $live = Delivery::live(basename($path))[1];
        $this->assertEquals($snapshot->document, $live->document);
        $this->assertSame($draft, $this->getJson($path.'/draft')->json('document'));
        $manifest = Resolver::manifest($this->brand, $job['release']);
        $this->assertSame([$asset], $manifest[basename($path)]->media_ids);
        $this->assertSame('Synthetic image reference', $live->document->nodes[0]->content->image->alt->en);
    }
}
