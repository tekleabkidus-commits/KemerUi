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
}
