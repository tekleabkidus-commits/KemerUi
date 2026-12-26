<?php

namespace Tests\Feature;

use App\Delivery;
use App\English;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** Content saved while the Studio still offered Amharic keeps working in English. */
class EnglishContentTest extends BrandCase
{
    private function bilingual(object $value): object
    {
        foreach ($value as $key => $child) {
            if (is_object($child) && property_exists($child, 'en')) {
                $child->am = is_string($child->en) ? 'አማርኛ' : json_decode(json_encode($child->en));
            } elseif (is_object($child)) {
                $this->bilingual($child);
            } elseif (is_array($child)) {
                array_map(fn ($item) => is_object($item) ? $this->bilingual($item) : null, $child);
            }
        }

        return $value;
    }

    public function test_reduction_keeps_english_and_shows_text_that_only_existed_in_amharic(): void
    {
        $old = (object) ['title' => (object) ['en' => 'Offer', 'am' => 'ቅናሽ'], 'note' => (object) ['am' => 'ማስታወሻ'],
            'empty' => (object) ['en' => '', 'am' => 'ጽሑፍ'], 'locales' => ['am', 'en'], 'default_locale' => 'am',
            'typography' => (object) ['font_family' => 'ethiopic'], 'items' => [(object) ['label' => (object) ['en' => 'One', 'am' => 'አንድ']]]];
        $before = json_encode($old);
        $this->assertEquals((object) ['title' => (object) ['en' => 'Offer'], 'note' => (object) ['en' => 'ማስታወሻ'],
            'empty' => (object) ['en' => 'ጽሑፍ'], 'locales' => ['en'], 'default_locale' => 'en',
            'typography' => (object) ['font_family' => 'system-ui'], 'items' => [(object) ['label' => (object) ['en' => 'One']]]], English::only($old));
        $this->assertSame($before, json_encode($old), 'Reading must not change the stored value.');
    }

    public function test_an_old_bilingual_draft_and_its_live_release_open_publish_and_display_in_english(): void
    {
        Storage::fake();
        $this->withoutVite();
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $page->nodes = [json_decode(file_get_contents(base_path('contracts/examples/modules/M09_faq.json')))];
        $path = $this->make('pages', $page);
        $id = basename($path);
        $this->assertSame('published', $this->release($path)['status']);

        // Recreate what an older version wrote: both languages in the draft,
        // the manifest and the immutable artifact it points to.
        $draft = $this->bilingual($page);
        $draft->locales = ['en', 'am'];
        DB::table('documents')->whereId($id)->update(['document' => json_encode($draft)]);
        $release = DB::table('releases')->find(DB::table('brands')->whereId($this->brand)->value('live'));
        $manifest = json_decode($release->manifest);
        $artifact = json_decode(Storage::get($manifest->$id->artifact));
        $artifact->document = $this->bilingual($artifact->document);
        $bytes = json_encode($artifact, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        Storage::put($manifest->$id->artifact, $bytes);
        $manifest->$id->artifact_sha256 = hash('sha256', $bytes);
        DB::table('releases')->whereId($release->id)->update(['manifest' => json_encode($manifest)]);

        $this->get('/p/'.$id)->assertOk()->assertDontSee('አማርኛ')->assertDontSee('"am"', false);
        $this->assertFalse(property_exists(Delivery::live($id)[1]->document->settings->title, 'am'));
        $this->getJson($path.'/draft')->assertOk()->assertJsonPath('document.locales', ['en'])
            ->assertJsonMissingPath('document.settings.title.am');
        $this->assertSame('published', $this->release($path)['status']);
        $this->assertSame($bytes, Storage::get($manifest->$id->artifact), 'Published files are never rewritten.');
    }
}
