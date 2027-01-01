<?php

namespace Tests\Feature;

use App\Resolver;

class ResolverTest extends BrandCase
{
    public function test_modes()
    {
        $footer = json_decode(file_get_contents(base_path('contracts/examples/standard_footer_publish_input.json')));
        $saved = (object) $this->postJson($this->url.'/footers', ['name' => 'Legal', 'document' => $footer])->assertOk()->json();
        $saved->document = $footer;
        $f = Resolver::entry($saved);
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->nodes = [$f->document->nodes[0]];
        $entry = (object) ['kind' => 'pages', 'document' => $page, 'id' => 'test', 'revision' => 'test'];
        $entries = [$f->id => $f, (object) ['kind' => 'settings', 'document' => (object) ['default_footer_id' => $f->id, 'locales' => ['en']]]];
        foreach (['none', 'brand_default', 'selected'] as $mode) {
            $page->footer = (object) compact('mode');
            if ($mode === 'selected') {
                $page->footer->footer_id = $f->id;
            }
            $s = (new Resolver($this->brand, $entries))->build($entry);
            $this->assertEquals($mode !== 'none', isset($s->footer));
        }
    }
}
