<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class BrandTest extends BrandCase
{
    public function test_scopes()
    {
        $other = $this->brandFor(User::factory()->create());
        foreach (['Editor', 'Viewer', 'Administrator', 'Publisher'] as $role) {
            $u = User::factory()->create();
            $this->assign($u, $role);
            $this->actingAs($u)->getJson('/api/v1/studio/session')->assertJsonCount(1, 'brands')->assertJsonPath('brands.0.role', $role);
            $this->getJson('/api/v1/studio/brands/'.$other.'/members')->assertNotFound();
            $this->getJson($this->url.'/members')->assertStatus($role === 'Administrator' ? 200 : 403);
            $this->postJson($this->url.'/invitations', ['email' => $u->email, 'role' => 'Administrator'])->assertForbidden();
            $this->actingAs($this->owner)->deleteJson($this->url.'/members/'.$u->id)->assertNoContent();
            $this->actingAs($u)->getJson('/api/v1/studio/brands')->assertExactJson([]);
            $this->getJson($this->url.'/pages')->assertNotFound();
            $this->postJson($this->url.'/pages')->assertNotFound();
        }
        $this->actingAs($this->owner)->deleteJson($this->url.'/members/'.$this->owner->id)->assertForbidden();
    }

    public function test_cross_workspace_substitution_in_drafts_exports_and_previews()
    {
        Storage::fake();
        $other = User::factory()->create();
        $b = $this->brandFor($other);
        $base = '/api/v1/studio/brands/'.$b;
        $this->withoutVite();
        $load = fn ($file) => json_decode(file_get_contents(base_path('contracts/examples/'.$file.'.json')));
        $page = $load('page_shared_bindings');
        $page->nodes = [$load('modules/M09_faq')];
        $page->footer = (object) ['mode' => 'none'];
        $save = fn ($kind, $d) => $this->postJson($base.'/'.$kind, ['name' => 'Other', 'document' => $d])->assertOk()->json('id');
        $p = $save('pages', $page);
        $f = $save('footers', $load('standard_footer_publish_input'));
        $m = $save('modules', $page->nodes[0]);
        $asset = $this->postJson($base.'/media/uploads', ['file' => UploadedFile::fake()->image('other.png', 300, 100)])->assertOk()->json('id');
        $grant = $this->postJson("$base/pages/$p/previews")->assertOk()->json('url');
        $dest = $this->getJson($base.'/destinations')->assertOk()->json('id');
        $this->getJson($base.'/audit-events/export')->assertOk();
        $this->actingAs($this->owner);
        foreach (["pages/$p/draft", "footers/$f/draft", "modules/$m/draft", "media/$asset/usage", "destinations/$dest/draft"] as $suffix) {
            $this->getJson($this->url.'/'.$suffix)->assertNotFound();
            $this->getJson($base.'/'.$suffix)->assertNotFound();
        }
        $this->getJson($base.'/audit-events/export')->assertNotFound();
        $this->get($grant)->assertNotFound();
        $this->postJson($this->url."/pages/$p/previews")->assertNotFound();
        $this->get("/media/$asset/320")->assertNotFound();
        $this->postJson($base.'/media/'.$asset.'/archive')->assertNotFound();
        $reject = fn ($d) => $this->postJson($this->url.'/pages', ['name' => 'My page', 'document' => $d])->assertUnprocessable();
        $page->footer = (object) ['mode' => 'selected', 'footer_id' => $f];
        $reject($page);
        $page->footer = (object) ['mode' => 'none'];
        $page->nodes = [(object) ['kind' => 'shared_module', 'id' => 'ref', 'mode' => 'follow', 'shared_module_id' => $m]];
        $reject($page);
        $page->nodes = [$load('modules/M01_hero')];
        $page->nodes[0]->content->image->asset_id = $asset;
        $reject($page);
        $actions = $load('brand_destinations_draft')->actions;
        $actions[0]->type = 'open_page';
        $actions[0]->payload = (object) ['page_public_id' => $p];
        $this->putJson($this->url.'/destinations', ['document' => ['actions' => $actions]], ['If-Match' => '"v1"'])->assertUnprocessable();
        $this->assertDatabaseMissing('documents', ['brand' => $this->brand, 'kind' => 'pages']);
        $this->assertDatabaseHas('media', ['id' => $asset, 'state' => 'ready']);
        $this->actingAs($other)->get($grant)->assertOk();
    }
}
