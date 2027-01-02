<?php

namespace Tests\Unit;

use App\Contract;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class DesignOptionsTest extends TestCase
{
    private function designOptionGroups(): array
    {
        $groups = json_decode(file_get_contents(base_path('contracts/design_options.json')), true)['groups'];
        return array_merge($groups, ...array_map(fn ($group) => array_map(
            fn ($compatible) => array_merge($group, $compatible),
            $group['compatible_modules'] ?? []
        ), $groups));
    }

    private function example(string $module): object
    {
        return json_decode(file_get_contents(glob(base_path("contracts/examples/modules/{$module}_*.json"))[0]));
    }

    private function rejects(object $node, string $schema = 'module'): void
    {
        try {
            Contract::schema($schema, $node, 'ModuleNode');
            $this->fail('Invalid design content was accepted.');
        } catch (HttpException $error) {
            $this->assertSame(422, $error->getStatusCode());
        }
    }

    public function test_legacy_examples_remain_valid_without_presentation_fields(): void
    {
        foreach (glob(base_path('contracts/examples/modules/M*.json')) as $file) {
            $node = json_decode(file_get_contents($file));
            Contract::schema('module', $node);
            Contract::schema('page_draft', $node, 'ModuleNode');
            $this->assertFalse(property_exists($node->content, 'design_preset'));
            $this->assertFalse(property_exists($node->content, 'sample_artwork'));
        }
        $catalogue = json_decode(file_get_contents(base_path('contracts/module_catalogue.json')), true);
        $this->assertCount(28, $catalogue['modules']);
        foreach ($catalogue['modules'] as $module) {
            $this->assertStringStartsWith('1. ', $module['name']);
            $this->assertDoesNotMatchRegularExpression('/^1\. 1\. /', $module['name']);
        }
        $this->assertSame(88, array_sum(array_map(fn ($m) => count($m['variants']), $catalogue['modules'])));
    }

    public function test_all_modules_accept_bounded_typography_overrides_and_inherit_unset_values(): void
    {
        $catalogue = json_decode(file_get_contents(base_path('contracts/module_catalogue.json')));
        $roles = $catalogue->common_settings->style->typography->roles;
        $this->assertCount(28, array_unique($roles));
        $text = (object) array_fill_keys($roles, (object) ['font_size' => 10]);
        $text->heading = (object) [
            'font_family' => 'system-ui', 'font_size' => 96, 'font_weight' => 800,
            'font_style' => 'italic', 'text_color' => '#0F2d41C0',
        ];
        $text->value = (object) ['font_family' => 'monospace', 'text_color' => 'transparent'];
        foreach ($catalogue->modules as $family) {
            $node = $this->example($family->id);
            $node->style->typography = $text;
            Contract::schema('module', $node);
            Contract::schema('page_draft', $node, 'ModuleNode');
        }
        $node->style->typography = null;
        Contract::schema('module', $node);
    }

    public function test_typography_rejects_unknown_roles_unsafe_css_and_invalid_types(): void
    {
        $node = $this->example('M10');
        foreach ([
            ['selector' => ['font_weight' => 400]],
            ['body' => 'font-size: 12px'],
            ['title' => ['css' => 'display:none']],
            ['body' => ['font_size' => 9]],
            ['body' => ['font_size' => 97]],
            ['body' => ['font_size' => 12.5]],
            ['body' => ['font_size' => '16']],
            ['label' => ['font_weight' => 450]],
            ['label' => ['font_weight' => '600']],
            ['input' => ['font_family' => 'custom-font']],
            ['input' => ['font_family' => 'serif;display:none']],
            ['note' => ['font_style' => 'oblique']],
            ['link' => ['text_color' => 'red']],
            ['link' => ['text_color' => 'url(https://invalid.example)']],
        ] as $invalid) {
            $node->style->typography = json_decode(json_encode($invalid));
            $this->rejects($node);
            $this->rejects($node, 'page_draft');
        }
    }

    public function test_all_twenty_banner_presets_accept_copy_in_draft_and_publication(): void
    {
        $count = 0;
        foreach ($this->designOptionGroups() as $group) {
            $family = $group['module_id'];
            if (! in_array($family, ['M07', 'M14', 'M16', 'M28'], true)) {
                continue;
            }
            $node = $this->example($family);
            $node->variant = $group['variant'];
            $node->content->banner_mode = true;
            $node->content->banner_kicker = (object) ['en' => 'Quick access'];
            $node->content->banner_icon = (object) ['source' => 'bundled', 'key' => 'star'];
            if ($family === 'M14') {
                $node->content->banner_description = (object) ['en' => str_repeat('A', 240)];
            }
            if ($family === 'M28') {
                $node->content->banner_helper = (object) ['en' => 'Always within reach'];
            }
            foreach ($group['designs'] as $i => $design) {
                $node->content->design_preset = $design['key'];
                $node->content->animation_style = $group['animations'][$i]['key'];
                Contract::schema('module', $node);
                Contract::schema('page_draft', $node, 'ModuleNode');
                $count++;
            }
            $node->content->banner_mode = false;
            $node->content->banner_kicker = null;
            Contract::schema('module', $node);
            $node->content->banner_kicker = (object) ['en' => ''];
            Contract::schema('page_draft', $node, 'ModuleNode');
            $this->rejects($node);
        }
        $this->assertSame(20, $count);
    }

    public function test_banner_fields_reject_invalid_types_locales_lengths_and_unrelated_families(): void
    {
        foreach ([
            ['M07', 'banner_mode', 'true'],
            ['M16', 'banner_mode', 1],
            ['M07', 'banner_kicker', 'Plain string'],
            ['M16', 'banner_kicker', (object) ['fr' => 'Label']],
            ['M14', 'banner_kicker', (object) ['en' => str_repeat('A', 81)]],
            ['M14', 'banner_description', (object) ['am' => 'Removed language']],
            ['M28', 'banner_helper', (object) ['en' => str_repeat('A', 81)]],
            ['M07', 'banner_icon', 'star'],
            ['M15', 'banner_icon', (object) ['source' => 'bundled', 'key' => 'star']],
            ['M16', 'banner_description', (object) ['en' => 'Wrong module']],
            ['M14', 'banner_helper', (object) ['en' => 'Wrong module']],
            ['M15', 'banner_mode', true],
        ] as [$family, $field, $value]) {
            $node = $this->example($family);
            $node->content->$field = $value;
            $this->rejects($node);
            $this->rejects($node, 'page_draft');
        }
    }

    public function test_design_and_animation_are_independent_at_module_and_item_level(): void
    {
        foreach ($this->designOptionGroups() as $group) {
            foreach ($group['designs'] as $design) {
                foreach ($group['animations'] as $animation) {
                    $node = $this->example($group['module_id']);
                    $node->content->design_preset = $design['key'];
                    $node->content->animation_style = $animation['key'];
                    $node->content->sample_artwork = 'stadium';
                    if ($group['collection']) {
                        $item = $node->content->{$group['collection']}[0];
                        $item->design_preset = $group['designs'][count($group['designs']) - 1]['key'];
                        $item->animation_style = 'none';
                    }
                    Contract::schema('module', $node);
                    Contract::schema('page_draft', $node, 'ModuleNode');
                    $this->assertSame($design['key'], $node->content->design_preset);
                    $this->assertSame($animation['key'], $node->content->animation_style);
                }
            }
        }
    }

    public function test_nullable_overrides_and_safe_rail_limits_are_supported(): void
    {
        foreach (['M03' => 1000, 'M04' => 2500] as $module => $shortest) {
            $node = $this->example($module);
            $node->content->autoplay = true;
            $node->content->interval_ms = $shortest;
            $node->content->items[0]->design_preset = null;
            $node->content->items[0]->animation_style = null;
            Contract::schema('module', $node);
            $node->content->interval_ms = 20000;
            Contract::schema('module', $node);
            foreach ([$shortest - 1, 20001, '5000'] as $invalid) {
                $node->content->interval_ms = $invalid;
                $this->rejects($node);
                $this->rejects($node, 'page_draft');
            }
        }
        $node = $this->example('M03');
        $node->content->image_treatment = 'circle';
        $node->content->items[0]->image_treatment = 'full_image';
        Contract::schema('module', $node);
        $this->assertSame('full_image', $node->content->items[0]->image_treatment);
        $node->content->items[0]->image_treatment = 'raw_html';
        $this->rejects($node);
    }

    public function test_the_box_and_the_way_of_sliding_are_optional_and_limited(): void
    {
        $choices = ['slide_mode' => [['step', 'flow', null], ['spin', 1]]];
        foreach ($choices as $field => [$allowed, $refused]) {
            foreach ($allowed as $value) {
                $node = $this->example('M03');
                $node->content->$field = $value;
                Contract::schema('module', $node);
                Contract::schema('page_draft', $node, 'ModuleNode');
            }
            foreach ($refused as $value) {
                $node = $this->example('M03');
                $node->content->$field = $value;
                $this->rejects($node);
                $this->rejects($node, 'page_draft');
            }
        }
        // Saved sections keep their look: nothing is filled in for them.
        $node = $this->example('M03');
        Contract::schema('module', $node);
        foreach (array_keys($choices) as $field) {
            $this->assertFalse(property_exists($node->content, $field));
        }
    }

    public function test_every_section_keeps_sizes_within_their_limits(): void
    {
        $limits = json_decode(file_get_contents(base_path('contracts/module_catalogue.json')), true)['common_settings']['style']['size'];
        foreach (range(1, 28) as $number) {
            $module = sprintf('M%02d', $number);
            foreach ($limits['percent'] + $limits['px'] as $key => $limit) {
                foreach ([$limit['minimum'], $limit['maximum']] as $value) {
                    $node = $this->example($module);
                    $node->style ??= (object) [];
                    $node->style->size = (object) [$key => $value, 'phone' => (object) [$key => $value]];
                    Contract::schema('module', $node);
                    Contract::schema('page_draft', $node, 'ModuleNode');
                }
            }
            foreach ([['all' => 49], ['all' => '80'], ['gap' => -1], ['width' => 10], ['phone' => (object) ['phone' => (object) []]]] as $size) {
                $node = $this->example($module);
                $node->style ??= (object) [];
                $node->style->size = (object) $size;
                $this->rejects($node);
                $this->rejects($node, 'page_draft');
            }
        }
    }

    public function test_unknown_or_cross_family_choices_are_rejected(): void
    {
        foreach ($this->designOptionGroups() as $group) {
            foreach (['design_preset', 'animation_style', 'sample_artwork'] as $field) {
                $node = $this->example($group['module_id']);
                $node->content->{$field} = 'not_an_approved_option';
                $this->rejects($node);
                $this->rejects($node, 'page_draft');
            }
            if ($group['collection']) {
                $node = $this->example($group['module_id']);
                $node->content->{$group['collection']}[0]->design_preset = 'not_an_approved_option';
                $this->rejects($node);
            }
        }
        $node = $this->example('M04');
        $node->content->design_preset = 'floating_circles';
        $this->rejects($node);
        $node->content->design_preset = 'editorial'; // D03 was not approved.
        $this->rejects($node);
        $navigation = $this->example('M03');
        $navigation->content->design_preset = 'pocket'; // D10 belongs to promotions only.
        $this->rejects($navigation);
        $this->rejects($navigation, 'page_draft');
    }

    public function test_promotion_artwork_is_an_allowlisted_preset_not_a_media_id(): void
    {
        $presets = json_decode(file_get_contents(base_path('contracts/promotion_presets.json')), true)['presets'];
        $this->assertCount(14, $presets);
        foreach ($presets as $preset) {
            $node = $this->example('M04');
            $item = $node->content->items[0];
            $item->artwork_preset = $preset['id'];
            $item->highlight_value = (object) ['en' => $preset['value']];
            $item->highlight_unit = (object) ['en' => $preset['unit']];
            $item->highlight_prefix = (object) ['en' => 'UP TO'];
            Contract::schema('module', $node);
            $this->assertFalse(property_exists($item, 'image'));
        }
        $node->content->items[0]->artwork_preset = 'https://untrusted.example/image.webp';
        $this->rejects($node);
        // The person and the moving box of a color card come from fixed lists as well.
        $cards = json_decode(file_get_contents(base_path('contracts/promo_cards.json')), true);
        $node = $this->example('M04');
        $item = $node->content->items[0];
        foreach ($cards['designs'] as $design) {
            $item->design_preset = $design;
            $item->box_word = (object) ['en' => 'WIN'];
            foreach ([...array_column($cards['people'], 'id'), 'none'] as $person) {
                $item->person_preset = $person;
                Contract::schema('module', $node);
            }
            foreach ([...array_column($cards['boxes'], 'key'), 'none'] as $box) {
                $item->box_animation = $box;
                Contract::schema('module', $node);
            }
            Contract::schema('page_draft', $node, 'ModuleNode');
        }
        foreach (['person_preset' => '../people/x', 'box_animation' => 'video', 'box_word' => (object) ['en' => str_repeat('X', 13)]] as $field => $wrong) {
            $bad = json_decode(json_encode($node));
            $bad->content->items[0]->{$field} = $wrong;
            $this->rejects($bad);
        }
        $node->content->items[0]->artwork_preset = $presets[0]['id'];
        $node->content->items[0]->highlight_value = (object) ['en' => str_repeat('X', 41)];
        $this->rejects($node);
    }

    public function test_sample_artwork_does_not_remove_publication_requirements(): void
    {
        $hero = $this->example('M01');
        $hero->content->sample_artwork = 'stadium';
        unset($hero->content->image);
        Contract::schema('page_draft', $hero, 'ModuleNode');
        $this->rejects($hero);

        $promotion = $this->example('M04');
        $promotion->content->design_preset = 'neon';
        $promotion->content->sample_artwork = 'stadium';
        unset($promotion->content->items[0]->action);
        Contract::schema('page_draft', $promotion, 'ModuleNode');
        $this->rejects($promotion);
    }

    public function test_remaining_module_motions_are_optional_allowlisted_and_schema_compatible(): void
    {
        $configured = array_column($this->designOptionGroups(), 'module_id');
        $catalogue = json_decode(file_get_contents(base_path('contracts/module_catalogue.json')), true)['modules'];
        $motions = json_decode(file_get_contents(base_path('contracts/design_options.json')), true)['module_animations'];
        $families = array_values(array_filter($catalogue, fn ($m) => !in_array($m['id'], $configured, true)));
        $this->assertCount(21, $families);
        $this->assertCount(5, $motions);
        foreach ($families as $family) {
            foreach ($motions as $motion) {
                $node = $this->example($family['id']);
                $node->content->animation_style = $motion['key'];
                Contract::schema('module', $node);
                Contract::schema('page_draft', $node, 'ModuleNode');
                $this->assertSame($motion['key'], $node->content->animation_style);
            }
            $node->content->animation_style = 'unapproved_script';
            $this->rejects($node);
            $node->content->animation_style = 'none';
            Contract::schema('module', $node);
            $node->content->animation_style = null;
            Contract::schema('page_draft', $node, 'ModuleNode');
        }
    }

    public function test_all_schema_copies_keep_the_same_presentation_allowlists(): void
    {
        $expected = json_decode(file_get_contents(base_path('contracts/module.schema.json')), true)['$defs'];
        $found = 0;
        foreach (glob(base_path('contracts/*.schema.json')) as $file) {
            $defs = json_decode(file_get_contents($file), true)['$defs'] ?? [];
            if (! isset($defs['M03Content'])) {
                continue;
            }
            $found++;
            $this->assertSame($expected['Style']['properties']['typography'], $defs['Style']['properties']['typography'], basename($file));
            $this->assertSame($expected['Style']['properties']['size'], $defs['Style']['properties']['size'], basename($file));
            foreach (['interval_ms', 'slide_mode'] as $field) {
                $this->assertSame($expected['M03Content']['properties'][$field], $defs['M03Content']['properties'][$field], basename($file));
            }
            foreach (range(1, 28) as $number) {
                $key = sprintf('M%02dContent', $number);
                $this->assertSame($expected[$key]['properties']['sample_artwork'], $defs[$key]['properties']['sample_artwork'], basename($file));
                $this->assertSame($expected[$key]['properties']['animation_style'], $defs[$key]['properties']['animation_style'], basename($file));
            }
            foreach ($this->designOptionGroups() as $group) {
                $key = $group['module_id'].'Content';
                foreach (['design_preset', 'animation_style'] as $field) {
                    $this->assertSame($expected[$key]['properties'][$field], $defs[$key]['properties'][$field], basename($file));
                }
                if ($group['collection']) {
                    $property = $defs[$key]['properties'][$group['collection']];
                    if (! isset($property['items'])) {
                        $property = $property['anyOf'][0];
                    }
                    foreach (['design_preset', 'animation_style'] as $field) {
                        $this->assertSame($expected[$key]['properties'][$field], $property['items']['properties'][$field], basename($file));
                    }
                }
            }
        }
        $this->assertSame(9, $found);
        $promotions = array_values(array_filter($this->designOptionGroups(), fn ($g) => $g['module_id'] === 'M04'))[0];
        $this->assertSame(['D04', 'D06', 'D08', 'D09', 'D10'], array_column($promotions['designs'], 'preview'));
        $this->assertSame(['neon', 'ticket', 'depth', 'panorama', 'pocket', 'cutout', 'sunburst', 'blocks', 'night'], array_column($promotions['designs'], 'key'));
        $this->assertCount(5, $promotions['animations']);
    }
}
