<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class NoticeTest extends BrandCase
{
    public function test_urgent_publication_requires_a_private_reason_even_inside_a_page()
    {
        $this->withoutVite();
        $load = fn ($file) => json_decode(file_get_contents(base_path("contracts/examples/$file.json")));
        $page = $load('page_shared_bindings');
        $page->nodes = [$load('modules/M13_announcement')];
        $page->nodes[0]->content->tone = 'urgent';
        $path = $this->make('pages', $page);
        $review = $this->getJson($path.'/impact')->assertOk()->assertJsonPath('requires_reason', true)->json();
        foreach ([null, '   ', str_repeat('a', 501)] as $reason) {
            $this->postJson($path.'/publications', ['reason' => $reason] + $review, ['Idempotency-Key' => (string) Str::uuid()])->assertStatus(422);
        }
        $note = 'Internal incident review';
        $job = $this->release($path, ['reason' => $note]);
        $this->assertSame('published', $job['status']);
        $this->assertSame($note, json_decode(DB::table('operations')->find($job['id'])->candidate)->editorial_reason);
        $this->get('/p/'.basename($path))->assertOk()->assertSee('urgent')->assertDontSee($note);
    }

    public function test_review_device_restrictions_on_legal_copy()
    {
        $node = json_decode(file_get_contents(base_path('contracts/examples/modules/M20_legal.json')));
        $node->content->body->am = json_decode(json_encode($node->content->body->en));
        $node->content->body->am->children[0]->children[0]->text = "የአካባቢ መመሪያ";
        $node->responsive->mobile = (object) ['visible' => false];
        $path = $this->make('modules', $node);
        $review = $this->getJson($path.'/impact')->assertOk()->assertJsonPath('requires_reason', true)->json();
        $this->postJson($path.'/publications', $review, ['Idempotency-Key' => (string) Str::uuid()])->assertStatus(422);
        $job = $this->release($path, ['reason' => 'Mobile has a separate reviewed notice.']);
        $this->assertSame('published', $job['status']);
    }

    public function test_unapproved_map_and_host_adapters_cannot_replace_a_working_directory()
    {
        $load = fn ($file) => json_decode(file_get_contents(base_path("contracts/examples/$file.json")));
        $page = $load('page_shared_bindings');
        $page->nodes = [$load('modules/M25_location_directory')];
        $path = $this->make('pages', $page);
        $live = $this->release($path)['release'];
        $page->nodes[0]->variant = 'map_list';
        $page->nodes[0]->content->map_provider_id = 'not-approved';
        $page->nodes[0]->content->locations[0]->latitude = 9.0;
        $page->nodes[0]->content->locations[0]->longitude = 38.7;
        foreach ([$page->nodes[0], $load('modules/M27_popup'), $load('modules/M28_sticky_actions')] as $node) {
            if ($node->type_key !== 'location_directory') {
                $node->content->scope = 'host';
            }
            $page->nodes = [$node];
            $bad = $this->make('pages', $page);
            $job = $this->release($bad);
            $this->assertSame('failed', $job['status']);
            $this->assertStringContainsString('External integration', $job['reason']);
            $this->assertSame($live, DB::table('brands')->whereId($this->brand)->value('live'));
        }
    }
}
