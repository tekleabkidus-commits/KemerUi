<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class StudioListTest extends BrandCase
{
    public function test_inbox_audit_and_media_windows_apply_scope_before_count_and_decode()
    {
        $form = basename($this->make('form-definitions', json_decode(file_get_contents(base_path('contracts/examples/forms/definition_draft.json')))->document));
        $editor = User::factory()->create();
        $this->assign($editor, 'Editor');
        foreach (range(1, 103) as $i) {
            $id = (string) Str::uuid();
            $row = ['brand' => $this->brand, 'created_at' => now()->subMinutes($i)];
            DB::table('media')->insert($row + ['id' => $id, 'state' => 'ready', 'name' => "File $i", 'metadata' => json_encode(['folder' => 'QA%_', 'alt' => ['am' => 'ምስል']])]);
            DB::table('audit')->insert($row + ['actor' => $editor->id, 'event' => 'window.event', 'target' => $id]);
            DB::table('submissions')->insert($row + ['id' => $id, 'request_key' => $id, 'form' => $form,
                'body' => encrypt(json_encode(['text' => "Private $i"]), false), 'expires' => now()->addDay()]);
        }
        $this->getJson($this->url.'/media?page=5&search=QA%25_&language=am')->assertJsonPath('items.2.name', 'File 103')->assertJsonCount(3, 'items');
        $this->getJson($this->url.'/media')->assertJsonCount(103);
        $this->getJson($this->url.'/submissions?page=5')->assertJsonPath('items.2.body.text', 'Private 103');
        $this->getJson($this->url.'/submissions?page=1&sort=oldest')->assertJsonPath('items.0.id', $id);
        $this->getJson($this->url.'/submissions?page=1&search=Private')->assertJsonPath('total', 0);
        $this->getJson($this->url.'/submissions?page=1&sort=name')->assertUnprocessable();
        $this->actingAs($editor)->getJson($this->url.'/submissions?page=5')->assertForbidden();
        $this->getJson($this->url.'/audit-events?page=5&event=window.event')->assertJsonPath('total', 103)->assertJsonPath('items.2.target', $id);
        $this->getJson($this->url.'/audit-events?page=1&search=inbox.read')->assertJsonPath('total', 0);
        $this->getJson($this->url.'/audit-events?page=1&language=am')->assertUnprocessable();
    }
}
