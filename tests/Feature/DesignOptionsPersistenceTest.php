<?php

namespace Tests\Feature;

use App\Delivery;
use App\Resolver;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class DesignOptionsPersistenceTest extends BrandCase
{
    public function test_banner_content_survives_toggling_editing_and_publication_without_replacing_actions(): void
    {
        Storage::fake();
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $page = $load('page_shared_bindings');
        $page->nodes = [
            $load('modules/M07_payment_actions'),
            $load('modules/M14_countdown'),
            $load('modules/M16_social_strip'),
            $load('modules/M28_sticky_actions'),
        ];
        $banners = [
            ['compact_strip', 'wallet_levitation', 'lift'],
            ['inline', 'rolling_digits', 'roll'],
            ['single_strip', 'community_orbit', 'orbit'],
            ['floating', 'blooming_companion', 'bloom'],
        ];
        foreach ($page->nodes as $i => $node) {
            [$node->variant, $node->content->design_preset, $node->content->animation_style] = $banners[$i];
            $node->content->banner_mode = true;
            $node->content->banner_kicker = (object) ['en' => 'Banner '.$i, 'am' => 'ማስታወቂያ '.$i];
        }
        $page->nodes[1]->content->ends_at = now()->addDays(2)->toAtomString();
        $page->nodes[1]->content->banner_description = (object) ['en' => 'Starts soon', 'am' => 'በቅርቡ ይጀምራል'];
        $page->nodes[3]->content->banner_helper = (object) ['en' => 'Always within reach'];
        $path = $this->make('pages', $page);
        $draft = $this->getJson($path.'/draft')->assertOk()->assertJsonPath('document.nodes.0.content.banner_mode', true);
        $page->nodes[0]->content->banner_mode = false;
        $page->nodes[3]->content->banner_kicker->en = 'Quick access';
        $this->putJson($path.'/draft', ['document' => $page], ['If-Match' => $draft->json('etag')])->assertOk();
        $this->getJson($path.'/draft')->assertOk()
            ->assertJsonPath('document.nodes.0.content.banner_mode', false)
            ->assertJsonPath('document.nodes.0.content.banner_kicker.en', 'Banner 0')
            ->assertJsonPath('document.nodes.3.content.banner_kicker.am', 'ማስታወቂያ 3');
        $this->assertSame('published', $this->release($path)['status']);
        $live = Delivery::live(basename($path))[1];
        foreach ($page->nodes as $i => $node) {
            $this->assertEquals($node->content, $live->document->nodes[$i]->content);
            $this->assertEquals($node->actions, $live->document->nodes[$i]->actions);
        }
    }

    public function test_typography_round_trips_through_pages_footers_and_followed_and_pinned_modules(): void
    {
        Storage::fake();
        $load = fn ($key) => json_decode(file_get_contents(base_path("contracts/examples/$key.json")));
        $module = $load('modules/M10_rich_text');
        $module->content->body->am = clone $module->content->body->en;
        $module->style->typography = (object) [
            'body' => (object) [
                'font_family' => 'ethiopic', 'font_size' => 19, 'font_weight' => 600,
                'font_style' => 'italic', 'text_color' => '#112233',
            ],
        ];
        $path = $this->make('modules', $module);
        $draft = $this->getJson($path.'/draft')->assertOk()->assertJsonPath('document.style.typography.body.font_size', 19);
        $first = $this->release($path);
        $this->assertSame('published', $first['status']);
        $this->assertEquals($module->style->typography, Delivery::live(basename($path))[1]->document->style->typography);

        $footer = $load('standard_footer_publish_input');
        $footer->nodes[0]->style->typography = (object) ['heading' => (object) ['font_weight' => 800]];
        $footerPath = $this->make('footers', $footer);
        $this->assertSame('published', $this->release($footerPath)['status']);

        $page = $load('page_shared_bindings');
        foreach ($page->nodes as $shared) {
            $shared->shared_module_id = basename($path);
        }
        $page->nodes[1]->revision_id = Resolver::manifest($this->brand, $first['release'])[basename($path)]->revision;
        $faq = $load('modules/M09_faq');
        $faq->style->typography = (object) ['question' => (object) ['font_size' => 21]];
        $page->nodes[] = $faq;
        $page->footer = (object) ['mode' => 'selected', 'footer_id' => basename($footerPath)];
        $pagePath = $this->make('pages', $page);
        $this->assertSame('published', $this->release($pagePath)['status']);

        $headers = ['If-Match' => $draft->json('etag')];
        $module->style->typography->body->font_size = '19px';
        $this->putJson($path.'/draft', ['document' => $module], $headers)->assertUnprocessable();
        $this->getJson($path.'/draft')->assertJsonPath('document.style.typography.body.font_size', 19);
        $module->style->typography->body->font_size = 24;
        $this->putJson($path.'/draft', ['document' => $module], $headers)->assertOk();
        $this->assertSame('published', $this->release($path)['status']);
        $live = Delivery::live(basename($pagePath))[1];
        $this->assertEquals($module->style->typography, $live->document->nodes[0]->style->typography);
        $this->assertSame(19, $live->document->nodes[1]->style->typography->body->font_size);
        $this->assertSame(21, $live->document->nodes[2]->style->typography->question->font_size);
        $this->assertSame(800, $live->footer->nodes[0]->style->typography->heading->font_weight);
    }

    public function test_pocket_tiles_preserve_all_thirteen_bonus_cards_and_independent_overrides(): void
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $promotion = json_decode(file_get_contents(base_path('contracts/examples/modules/M04_promotion_collection.json')));
        $promotion->variant = 'cards_carousel';
        $promotion->content->design_preset = 'pocket';
        $promotion->content->animation_style = 'shine';
        $promotion->content->autoplay = true;
        $promotion->content->interval_ms = 5000;
        $template = $promotion->content->items[0];
        $presets = json_decode(file_get_contents(base_path('contracts/promotion_presets.json')))->presets;
        $promotion->content->items = array_map(function ($preset) use ($template) {
            $item = clone $template;
            $item->id = 'bonus_'.$preset->id;
            $item->title = (object) ['en' => $preset->title, 'am' => $preset->title];
            $item->artwork_preset = $preset->id;
            $item->highlight_value = (object) ['en' => $preset->value, 'am' => $preset->value];
            $item->highlight_unit = (object) ['en' => $preset->unit, 'am' => $preset->unit];
            if ($preset->support || $preset->am) {
                $item->summary = (object) array_filter([
                    'en' => $preset->support,
                    'am' => $preset->am ?: $preset->support,
                ], fn ($text) => $text !== '');
            }
            if (isset($preset->prefix)) {
                $item->highlight_prefix = (object) ['en' => $preset->prefix, 'am' => $preset->prefix];
            }

            return $item;
        }, $presets);
        $promotion->content->items[0]->design_preset = 'depth';
        $promotion->content->items[0]->animation_style = 'cascade';
        $promotion->content->items[1]->design_preset = 'panorama';
        $promotion->content->items[1]->animation_style = 'tilt';
        $page->nodes = [$promotion];

        $path = $this->make('pages', $page).'/draft';
        $saved = $this->getJson($path)->assertOk()->json();
        $cards = $saved['document']['nodes'][0]['content']['items'];
        $this->assertSame('pocket', $saved['document']['nodes'][0]['content']['design_preset']);
        $this->assertSame('shine', $saved['document']['nodes'][0]['content']['animation_style']);
        $this->assertCount(13, $cards);
        $this->assertSame(array_column($presets, 'id'), array_column($cards, 'artwork_preset'));
        $this->assertCount(13, array_unique(array_column($cards, 'id')));
        $this->assertCount(2, array_filter($cards, fn ($card) => $card['title']['en'] === 'Big Odds'));
        foreach ([4, 5, 11] as $index) {
            $this->assertSame($presets[$index]->am, $cards[$index]['summary']['am']);
        }

        $promotion->content->animation_style = 'cascade';
        $promotion->content->items[2]->animation_style = 'none';
        $this->putJson($path, ['document' => $page], ['If-Match' => $saved['etag']])->assertOk();
        $stored = $this->getJson($path)->assertOk()->json('document.nodes.0.content');
        $this->assertSame('pocket', $stored['design_preset']);
        $this->assertSame('cascade', $stored['animation_style']);
        $this->assertSame('depth', $stored['items'][0]['design_preset']);
        $this->assertSame('cascade', $stored['items'][0]['animation_style']);
        $this->assertSame('panorama', $stored['items'][1]['design_preset']);
        $this->assertSame('tilt', $stored['items'][1]['animation_style']);
        $this->assertArrayNotHasKey('design_preset', $stored['items'][2]);
        $this->assertSame('none', $stored['items'][2]['animation_style']);
        $this->assertSame($cards[11], $stored['items'][11]);
        $this->assertCount(13, $stored['items']);
        $this->assertDatabaseCount('media', 0);
    }

    public function test_card_designs_and_animations_survive_draft_save_and_independent_edits(): void
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $promotion = json_decode(file_get_contents(base_path('contracts/examples/modules/M04_promotion_collection.json')));
        $promotion->variant = 'cards_carousel';
        $promotion->content->design_preset = 'neon';
        $promotion->content->animation_style = 'float';
        $promotion->content->autoplay = true;
        $promotion->content->interval_ms = 5000;
        $promotion->content->sample_artwork = 'stadium';
        $first = $promotion->content->items[0];
        $first->design_preset = 'ticket';
        $first->animation_style = 'shine';
        $presets = json_decode(file_get_contents(base_path('contracts/promotion_presets.json')))->presets;
        $first->artwork_preset = $presets[0]->id;
        $second = clone $first;
        $second->id = 'second_card';
        $second->design_preset = 'panorama';
        $second->animation_style = 'none';
        $promotion->content->items[] = $second;
        $page->nodes = [$promotion];

        $path = $this->make('pages', $page).'/draft';
        $saved = $this->getJson($path)->assertOk()->json();
        $this->assertSame('ticket', $saved['document']['nodes'][0]['content']['items'][0]['design_preset']);
        $this->assertSame('shine', $saved['document']['nodes'][0]['content']['items'][0]['animation_style']);
        $this->assertSame('panorama', $saved['document']['nodes'][0]['content']['items'][1]['design_preset']);
        $this->assertSame('none', $saved['document']['nodes'][0]['content']['items'][1]['animation_style']);

        $first->animation_style = 'tilt';
        $this->putJson($path, ['document' => $page], ['If-Match' => $saved['etag']])->assertOk();
        $stored = json_decode(DB::table('documents')->whereBrand($this->brand)->whereId($saved['id'])->value('document'));
        $this->assertSame('ticket', $stored->nodes[0]->content->items[0]->design_preset);
        $this->assertSame('tilt', $stored->nodes[0]->content->items[0]->animation_style);
        $this->assertSame('panorama', $stored->nodes[0]->content->items[1]->design_preset);
        $this->assertSame('none', $stored->nodes[0]->content->items[1]->animation_style);
        $this->assertSame('neon', $stored->nodes[0]->content->design_preset);
        $this->assertSame('float', $stored->nodes[0]->content->animation_style);
        $this->assertSame('stadium', $stored->nodes[0]->content->sample_artwork);
        $this->assertFalse(property_exists($stored->nodes[0]->content->items[0], 'image'));
        $this->assertDatabaseCount('media', 0);
    }

    public function test_support_contact_designs_keep_channel_overrides_and_service_copy(): void
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $support = json_decode(file_get_contents(base_path('contracts/examples/modules/M15_support_panel.json')));
        $support->content->design_preset = 'paper_plane';
        $support->content->animation_style = 'drift';
        $support->content->response_note = (object) ['en' => 'Response times vary by channel.', 'am' => 'የመልስ ጊዜዎች ይለያያሉ።'];
        $support->content->channels[0]->design_preset = 'message_lift';
        $support->content->channels[0]->animation_style = 'none';
        $support->content->channels[0]->hours = (object) ['en' => 'Monday to Friday', 'am' => 'ከሰኞ እስከ አርብ'];
        $page->nodes = [$support];
        $path = $this->make('pages', $page).'/draft';
        $saved = $this->getJson($path)->assertOk()->json();
        $this->assertSame('paper_plane', $saved['document']['nodes'][0]['content']['design_preset']);
        $this->assertSame('message_lift', $saved['document']['nodes'][0]['content']['channels'][0]['design_preset']);
        $this->assertSame('none', $saved['document']['nodes'][0]['content']['channels'][0]['animation_style']);
        $this->assertSame('ከሰኞ እስከ አርብ', $saved['document']['nodes'][0]['content']['channels'][0]['hours']['am']);
        $support->content->channels[0]->animation_style = 'orbit';
        $this->putJson($path, ['document' => $page], ['If-Match' => $saved['etag']])->assertOk();
        $updated = $this->getJson($path)->assertOk()->json();
        $this->assertSame('orbit', $updated['document']['nodes'][0]['content']['channels'][0]['animation_style']);
        $this->assertSame('Response times vary by channel.', $updated['document']['nodes'][0]['content']['response_note']['en']);
        $support->content->design_preset = 'unapproved_design';
        $this->putJson($path, ['document' => $page], ['If-Match' => $updated['etag']])->assertStatus(422);
        $this->getJson($path)->assertOk()->assertJsonPath('document.nodes.0.content.design_preset', 'paper_plane');
    }

    public function test_generic_module_motion_survives_edits_and_can_return_to_none(): void
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $hero = json_decode(file_get_contents(base_path('contracts/examples/modules/M01_hero.json')));
        $hero->variant = 'text_only';
        unset($hero->content->image);
        $hero->content->animation_style = 'shine';
        $page->nodes = [$hero];
        $path = $this->make('pages', $page).'/draft';
        $saved = $this->getJson($path)->assertOk()->json();
        $this->assertSame('shine', $saved['document']['nodes'][0]['content']['animation_style']);
        $this->assertSame($hero->variant, $saved['document']['nodes'][0]['variant']);
        $this->assertArrayNotHasKey('design_preset', $saved['document']['nodes'][0]['content']);
        $hero->content->animation_style = 'none';
        $this->putJson($path, ['document' => $page], ['If-Match' => $saved['etag']])->assertOk();
        $updated = $this->getJson($path)->assertOk()->json();
        $this->assertSame('none', $updated['document']['nodes'][0]['content']['animation_style']);
        $this->assertSame($saved['document']['nodes'][0]['content']['headline'], $updated['document']['nodes'][0]['content']['headline']);
        $hero->content->animation_style = 'unapproved-animation';
        $this->putJson($path, ['document' => $page], ['If-Match' => $updated['etag']])->assertStatus(422);
        $this->getJson($path)->assertOk()->assertJsonPath('document.nodes.0.content.animation_style', 'none');
    }

    public function test_unknown_animation_is_rejected_without_replacing_the_saved_draft(): void
    {
        $page = json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
        $node = json_decode(file_get_contents(base_path('contracts/examples/modules/M03_icon_navigation.json')));
        $node->content->design_preset = 'floating_circles';
        $node->content->animation_style = 'pulse';
        $page->nodes = [$node];
        $path = $this->make('pages', $page).'/draft';
        $saved = $this->getJson($path)->assertOk()->json();
        $node->content->items[0]->animation_style = 'unregistered_script';
        $this->putJson($path, ['document' => $page], ['If-Match' => $saved['etag']])->assertStatus(422);
        $this->getJson($path)->assertOk()->assertJsonPath('version', 1)->assertJsonPath('document.nodes.0.content.animation_style', 'pulse');
    }
}
