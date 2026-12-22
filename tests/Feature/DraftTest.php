<?php

namespace Tests\Feature;

class DraftTest extends BrandCase
{
    public function test_missing_nested_action_value_points_at_the_control_and_keeps_last_valid_draft()
    {
        $module = json_decode(file_get_contents(base_path('contracts/examples/modules/M03_icon_navigation.json')));
        $module->actions[] = (object) ['id' => 'second', 'type' => 'open_url', 'target' => 'new_tab',
            'label' => (object) ['en' => 'Other'], 'payload' => (object) ['url' => 'https://example.org/other']];
        $path = $this->make('modules', $module).'/draft';
        unset($module->actions[1]->payload->url);
        $failure = $this->putJson($path, ['document' => $module], ['If-Match' => '"v1"'])->assertUnprocessable();
        $this->assertStringStartsWith('/actions/1/payload/url · ', $failure->json('message'));
        $this->getJson($path)->assertHeader('ETag', '"v1"')->assertJsonPath('document.actions.1.payload.url', 'https://example.org/other');
    }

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

    public function test_studio_paged_results_are_scoped_stable_and_keep_picker_arrays()
    {
        foreach (['pages', 'templates', 'footers', 'modules', 'datasets', 'form-definitions'] as $kind) {
            $url = $this->url.'/'.$kind;
            $a = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
            $a->nodes = [];
            $b = json_decode(json_encode($a));
            $b->locales = ['am'];
            $b->default_locale = 'am';
            $b->settings->locale_fallback->fallback_locale = 'am';
            $fixture = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
            if ($kind === 'modules') {
                $a = $fixture('modules/M01_hero');
                unset($a->content->image);
                $a->variant = 'text_only';
                $b = json_decode(json_encode($a));
                $b->content->headline->am = 'ርዕስ';
            } elseif ($kind === 'datasets') {
                $a = $fixture('datasets/agents_draft')->content;
                $b = json_decode(json_encode($a));
                $a->records = [];
                $b->records[0]->display_name = (object) ['am' => 'ስም'];
            } elseif ($kind === 'form-definitions') {
                $a = $fixture('forms/definition_draft')->document;
                $b = json_decode(json_encode($a));
                $b->success_message->am = 'ሰላም';
            }
            $this->postJson($url, ['name' => 'zulu', 'document' => $a])->assertOk();
            $this->postJson($url, ['name' => 'Alpha%_', 'document' => $b])->assertOk();
            $this->getJson($url)->assertOk()->assertJsonCount(2);
            $this->getJson($url.'?page=1&sort=name')->assertJsonPath('items.0.name', 'Alpha%_');
            $this->getJson($url.'?page=7&search=%25_')->assertJsonPath('page', 1)->assertJsonPath('total', 1);
            $this->getJson($url.'?page=1&language=am')->assertJsonPath('items.0.name', 'Alpha%_')->assertJsonPath('total', 1);
            $this->getJson($url.'?page=0')->assertUnprocessable();
            $this->getJson($url.'?page=1&sort=unknown')->assertUnprocessable();
        }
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
