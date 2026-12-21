<?php

namespace Tests\Feature;

class DraftTest extends BrandCase
{
    public function test_conflict_and_validation()
    {
        $d = json_decode(file_get_contents(base_path('contracts/examples/page_incomplete_draft.json')));
        $p = ['name' => 'Home', 'document' => $d];
        $id = $this->postJson($this->url.'/pages', $p)->assertOk()->json('id');
        $url = $this->url.'/pages/'.$id.'/draft';
        $h = ['If-Match' => '"v1"'];
        $p['name'] = 'Updated';
        $this->putJson($url, $p, $h)->assertOk();
        $this->putJson($url, $p)->assertStatus(428);
        $this->putJson($url, $p, $h)->assertStatus(412)->assertJsonPath('current_version', 2);
        $this->getJson($url)->assertJsonPath('name', 'Updated')->assertHeader('ETag', '"v2"');
        $d->nodes[0]->variant = 'wrong';
        $this->postJson($this->url.'/pages', $p)->assertUnprocessable();
    }

    public function test_theme_and_unsafe_destination()
    {
        $settings = $this->getJson($this->url.'/settings/draft')->json('document');
        $this->putJson($this->url.'/settings/draft', ['document' => $settings], ['If-Match' => '"v1"'])->assertOk();
        $doc = json_decode(file_get_contents(base_path('contracts/examples/brand_destinations_draft.json')));
        $doc->actions[0]->payload->url = 'javascript:bad';
        $this->putJson($this->url.'/destinations', ['document' => $doc], ['If-Match' => '"v1"'])->assertUnprocessable();
    }
}
