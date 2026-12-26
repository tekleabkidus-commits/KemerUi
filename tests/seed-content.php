<?php

// Run only from the guarded synthetic workspace in seed-families.php.
use App\Contract;
use App\Delivery;
use App\Documents;
use App\Media;
use App\ProcessMedia;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;

$group = $argv[1];
[$source, $variants] = match ($group) {
    'panels' => ['M17_tabs', ['underline', 'pills', 'vertical']],
    'comparison' => ['M18_comparison_table', ['table', 'cards', 'benefits']],
    'downloads' => ['M19_app_download', ['split', 'compact', 'qr']],
    'policy' => ['M20_legal', ['compact', 'full', 'links']],
    'locations' => ['M25_location_directory', ['cards', 'list']],
    'contacts' => ['M26_form', ['stacked', 'two_column', 'compact']],
    'sticky' => ['M28_sticky_actions', ['bottom', 'top', 'floating']],
    'manual-editor' => ['M23_statistics', []],
    'rankings' => ['M21_leaderboard', ['table', 'podium', 'cards']],
    'results' => ['M22_results_feed', ['list', 'cards', 'table']],
    'metrics' => ['M23_statistics', ['tiles', 'strip', 'large']],
    'agents' => ['M24_agent_directory', ['cards', 'list', 'featured']],
    'popups' => ['M27_popup', ['modal', 'bottom_sheet', 'side_drawer']],
    'images' => ['M11_image_gallery', ['grid', 'masonry', 'carousel']],
    'movies' => ['M12_video', ['player', 'split', 'poster']],
    'notices' => ['M13_announcement', ['static', 'ticker', 'dismissible']],
    'timers' => ['M14_countdown', ['digits', 'inline', 'card']],
    'support' => ['M15_support_panel', ['large_card', 'compact', 'channel_grid']],
    'social' => ['M16_social_strip', ['single_strip', 'chips', 'cards']],
};
$text = fn ($en) => (object) ['en' => $en];
$action = fn ($id) => (object) ['id' => $id, 'type' => 'open_url', 'payload' => (object) ['url' => "https://demo.example/$id"], 'target' => 'new_tab', 'label' => $text('Details')];
$template = $load('modules/'.$source);
$c = $template->content;
$body = function ($en) use ($load, $copy) {
    $body = $load('modules/M20_legal')->content->body;
    $body->en->children[0]->children[0]->text = $en;

    return $body;
};
if ($group === 'manual-editor') {
    require __DIR__.'/seed-manual.php';
    $editor = json_decode(stream_get_contents(STDIN));
    $actor = App\Models\User::create(['email' => $editor->email, 'name' => 'QA Editor', 'password' => $editor->password]);
    Illuminate\Support\Facades\DB::table('members')->insert(['brand' => $brand, 'staff' => $actor->id, 'role' => 'Editor']);
    $page = $load('page_shared_bindings');
    $page->nodes = array_map($manual, ['rankings', 'results', 'metrics', 'agents', 'popups', 'locations', 'contacts', 'sticky']);
    $entry = $save('pages', $page);
    $release($entry);
    echo json_encode(['id' => $entry->id, 'brand' => $brand]);

    return;
}
$advanced = in_array($group, ['rankings', 'results', 'metrics', 'agents', 'locations', 'contacts', 'sticky', 'popups'], true);
if ($advanced) {
    require __DIR__.'/seed-manual.php';
    $template = $manual($group);
} elseif ($group === 'panels') {
    foreach ($c->tabs as $i => $tab) {
        $tab->label = $text("Stop $i");
        $template->children[$i]->content->body = $body("Trail $i");
    }
} elseif ($group === 'downloads') {
    $unlicensed = $copy($template);
    $unlicensed->content->image = (object) ['kind' => 'image', 'asset_id' => $asset, 'decorative' => true];
    $reject($unlicensed);
    $req = Request::create('/', 'PATCH', ['rights' => 'Synthetic QA artwork']);
    $req->headers->set('If-Match', '"v1"');
    (new Media)->metadata($req, $brand, $asset);
} elseif ($group === 'policy') {
    $c->body = $body('First notice');
} elseif ($group === 'movies') {
    require __DIR__.'/seed-videos.php';
    $template = $copy($node);
    unset($template->content->description);
} elseif ($group === 'images') {
    $c->items[0]->image = (object) ['kind' => 'image', 'asset_id' => $asset, 'decorative' => true];
    $reject($template);
    $file = UploadedFile::fake()->image('portrait.png', 240, 320);
    $portrait = (new Media)->upload(Request::create('/', 'POST', [], [], ['file' => $file]), $brand)['id'];
    (new ProcessMedia($portrait))->handle();
    foreach ([$asset, $portrait] as $id) {
        $req = Request::create('/', 'PATCH', ['rights' => 'Synthetic QA artwork']);
        $req->headers->set('If-Match', '"v1"');
        (new Media)->metadata($req, $brand, $id);
    }
} elseif ($group === 'notices') {
} elseif ($group === 'timers') {
    $c->ends_at = now()->addHours(30)->toISOString();
} else {
    if ($group !== 'support') {
        $c->channels[0]->service = 'website';
    }
}
foreach ($variants as $variant) {
    $minimal = $copy($template);
    $minimal->variant = $variant;
    if ($variant === 'dismissible') {
        $reject($minimal);
        $minimal->content->dismissible = true;
    }
    if ($variant === 'qr') {
        $reject($minimal);
        $minimal->content->show_qr = true;
    }
    Contract::check('modules', $minimal, $brand, true);
    $module = $save('modules', $minimal);
    $release($module);
    $page = $load('page_shared_bindings');
    $page->locales = ['en'];
    $page->nodes = [$page->nodes[0]];
    $page->nodes[0]->shared_module_id = $module->id;
    $linked = $save('pages', $page);
    $release($linked);
    $full = $copy($minimal);
    $full->style = (object) ['text_color' => '#123456'];
    $full->responsive = (object) ['mobile' => (object) ['padding' => 8], 'tablet' => (object) ['padding' => 16], 'desktop' => (object) ['padding' => 24]];
    $full->visibility->ends_at = now()->addDays(2)->toAtomString();
    $full->visibility->expiry_behavior = 'hide';
    $c = $full->content;
    $label = $text('Trail updates');
    if ($advanced) {
        $full->content = $manualFull($group, $c, $variant);
        if ($group === 'locations') {
            $c->locations = [];
            foreach (range(1, 6) as $j) {
                $c->locations[] = (object) ['id' => "site_$j", 'name' => $text("Camp $j"),
                    'address' => $text("Trail road $j"), 'hours' => $text('09:00–16:00'),
                    'latitude' => 9.0, 'longitude' => 38.7, 'directions_action' => "route_$j"];
                $full->actions[] = $action("route_$j");
            }
        } elseif ($group === 'sticky') {
            $c->items = $full->actions = [];
            $c->offset_px = 8;
            foreach (range(1, 5) as $j) {
                $c->items[] = (object) ['id' => "link_$j", 'label' => $text("Stop $j"), 'action' => "link_$j"];
                $full->actions[] = $action("link_$j");
            }
        } elseif ($group === 'contacts') {
            $c->submit_label = $text('Send feedback');
            $c->success_message = $text('Feedback received');
        } elseif ($group === 'popups') {
            $full->actions = [$action('help')];
        }
    } elseif ($group === 'panels') {
        $c->heading = $label;
        $c->activation = $variant === 'pills' ? 'automatic' : 'manual';
        $c->tabs = $full->children = [];
        foreach (range(1, 8) as $i) {
            $child = $copy($template->children[0]);
            $child->id = "view_$i";
            $child->content->body = $body(str_repeat("Trail $i ", $i * 3));
            $full->children[] = $child;
            $c->tabs[] = (object) ['id' => "stop_$i", 'label' => $text("Stop $i"), 'child_ids' => [$child->id]];
        }
        $c->initial_tab_id = 'stop_2';
    } elseif ($group === 'comparison') {
        $c->title = $label;
        $c->footnote = $text('Estimates only');
        $c->columns = $c->rows = [];
        foreach (range(1, 5) as $i) {
            $c->columns[] = (object) ['id' => "plan_$i", 'label' => $text("Option $i"), 'highlight' => $i === 2];
        }
        foreach (range(1, 20) as $i) {
            $c->rows[] = (object) ['id' => "row_$i", 'label' => $text("Route $i"), 'cells' => array_map(fn ($j) => $text("Value $i.$j"), range(1, 5))];
        }
    } elseif ($group === 'downloads') {
        $c->title = $label;
        $c->description = $text('Offline trail map');
        $c->version_label = $text('Map 2.1');
        $c->platform_label = $text('Download for Android');
        $c->instructions = $body('Check the map edition.');
        $c->image = $unlicensed->content->image;
        $full->actions = [$action('map')];
        $c->download_action = 'map';
    } elseif ($group === 'policy') {
        $c->title = $label;
        $c->age_notice = $text('Check the local age rules.');
        $c->effective_date_label = $text('Edition 2026');
        $c->body = $body('Use marked paths only.');
        foreach (range(1, 12) as $i) {
            $full->actions[] = $action("policy_$i");
            $c->links[] = (object) ['id' => "notice_$i", 'action' => "policy_$i", 'label' => $text("Policy $i")];
        }
    } elseif ($group === 'images') {
        $c->heading = $label;
        $c->lightbox = true;
        $c->desktop_columns = 6;
        $c->items = [];
        foreach (range(1, 30) as $i) {
            $alt = $text("View $i");
            $image = (object) ['asset_id' => $i % 2 ? $asset : $portrait, 'kind' => 'image', 'alt' => $alt, 'ratio' => '1:1'];
            $c->items[] = (object) ['id' => "view_$i", 'image' => $image, 'caption' => $text("Hill $i")];
        }
        $c->items[29]->image->decorative = true;
        unset($c->items[29]->image->alt, $c->items[29]->caption);
    } elseif ($group === 'movies') {
        $c->description = $node->content->description;
        $c->loop = true;
    } elseif ($group === 'notices') {
        $c->tone = 'warning';
        $c->persistence_hours = 1;
        $c->messages = [];
        foreach (range(1, 10) as $i) {
            $c->messages[] = (object) ['id' => "news_$i", 'text' => $text("Trail notice $i")];
        }
        $full->actions = [$action('detour')];
        $c->messages[0]->action = 'detour';
    } elseif ($group === 'timers') {
        $c->title = $label;
        $c->starts_at = now()->subDay()->toISOString();
        $c->show_days = $variant !== 'inline';
        $c->expiry_action = $variant === 'card' ? 'hide' : 'message';
        $full->actions = [$action('trail')];
        $c->action = 'trail';
    } else {
        $support = $group === 'support';
        $c->heading = $label;
        if ($support) {
            $c->description = $text('Contact a guide');
            $c->response_note = $text('Replies during service hours.');
        }
        $c->channels = $full->actions = [];
        foreach (range(1, $support ? 6 : 8) as $i) {
            $destination = $action("desk_$i");
            $row = (object) ['id' => "contact_$i", 'action' => $destination->id, 'icon' => (object) ['source' => 'bundled', 'key' => 'information']];
            if ($support) {
                $row->label = $text("Guide help desk $i");
                $row->hours = $text('Weekdays 09:00–16:00');
            } else {
                $row->label = $text("Telegram updates $i");
                $row->benefit = $text('Route changes');
                $row->service = $destination->type = 'telegram';
                $destination->payload = (object) ['username' => 'SyntheticTrailBot', 'start' => "trip_$i"];
            }
            $c->channels[] = $row;
            $full->actions[] = $destination;
        }
    }
    foreach (range(1, 5) as $i) {
        $bad = $copy($full);
        $x = $bad->content;
        match ($group) {
            'rankings', 'results', 'agents', 'metrics', 'locations', 'contacts', 'sticky', 'popups' => $invalidate($group, $x, $i),
            'images' => match ($i) {
                1 => $x->items = [],
                2 => $x->items[] = (object) (['id' => 'extra'] + (array) $x->items[0]),
                3 => $x->desktop_columns = 7,
                4 => $x->items[0]->caption->en = str_repeat('x', 241),
                5 => $x->items[0]->image->alt->en = ' ',
            },
            'movies' => match ($i) {
                1 => $x->title->en = ' ',
                2 => $x->description->en = str_repeat('x', 501),
                3 => $x->provider_video_id = 'second_source',
                4 => $x->title->en = str_repeat('a', 101),
                5 => $x->captions->en = $asset,
            },
            'notices' => match ($i) {
                1 => $x->messages = [],
                2 => $x->messages[] = (object) (['id' => 'extra'] + (array) $x->messages[0]),
                3 => $x->persistence_hours = 169,
                4 => $x->messages[0]->text->en = str_repeat('x', 241),
                5 => $x->messages[0]->text->en = ' ',
            },
            'timers' => match ($i) {
                1 => $x->timezone = 'Imaginary/Clock',
                2 => $x->starts_at = $x->ends_at,
                3 => $x->ends_at = 'tomorrow',
                4 => $x->ended_text->en = str_repeat('x', 161),
                5 => $x->title->en = ' ',
            },
            'panels' => match ($i) {
                1 => $x->tabs = [],
                2 => $x->tabs[1]->child_ids = $x->tabs[0]->child_ids,
                3 => $x->initial_tab_id = 'missing',
                4 => $x->tabs[0]->label->en = str_repeat('x', 51),
                5 => $x->tabs[0]->label->en = ' ',
            },
            'comparison' => match ($i) {
                1 => $x->columns = [],
                2 => $x->rows[0]->cells = [$text('Value')],
                3 => $x->columns[0]->id = $x->columns[1]->id,
                4 => $x->rows[0]->label->en = str_repeat('x', 101),
                5 => $x->rows[0]->cells[0]->en = ' ',
            },
            'downloads' => match ($i) {
                1 => $x->platform_label->en = ' ',
                2 => $x->description->en = str_repeat('x', 501),
                3 => $x->instructions = $body('  '),
                4 => $x->version_label->en = str_repeat('x', 41),
                5 => $x->title->en = ' ',
            },
            'policy' => match ($i) {
                1 => $x->body = $body('  '),
                2 => $x->links[] = (object) (['id' => 'extra'] + (array) $x->links[0]),
                3 => $x->links[1]->id = $x->links[0]->id,
                4 => $x->age_notice->en = str_repeat('x', 81),
                5 => $x->links[0]->label->en = ' ',
            },
            default => match ($i) {
                1 => $x->channels = [],
                2 => $x->channels[] = (object) (['id' => 'extra'] + (array) $x->channels[0]),
                3 => $x->channels[0]->icon->key = 'unknown',
                4 => $x->channels[0]->label->en = str_repeat('x', 61),
                5 => $x->channels[0]->label->en = ' ',
            },
        };
        $reject($bad);
    }
    Contract::check('modules', $full, $brand, true);
    $module = $save('modules', $full, $module);
    ensureFixture(Delivery::live($linked->id)[1]->document->nodes[0]->content == $minimal->content, 'Draft leaked into follower');
    $release($module);
    ensureFixture(Delivery::live($linked->id)[1]->document->nodes[0]->content == $c, 'Follower missed update');
    $page->nodes = [$copy($full), Documents::rekey($copy($full))];
    $page->nodes[1]->style = (object) [];
    $independent = $save('pages', $page);
    if ($group !== 'sticky') {
        $release($independent);
    } else {
        $release($independent, 'failed');
    }
    array_shift($page->nodes);
    $independent = $save('pages', $page, $independent);
    $release($independent);
    $wrong = $copy($full);
    match ($group) {
        'images' => $wrong->content->items[0]->image->alt->en = ' ',
        'panels' => $wrong->content->tabs[0]->label->en = ' ',
        'comparison' => $wrong->content->rows[0]->cells[0]->en = ' ',
        'locations' => $wrong->content->locations[0]->address->en = ' ',
        'contacts' => $wrong->content->fields[0]->required = true,
        'rankings', 'results', 'agents' => $wrong->content->title->en = ' ',
        'metrics' => $wrong->content->metrics[0]->label->en = ' ',
        'movies' => $wrong->content->captions->en = $asset,
        default => $wrong->actions = [],
    };
    $release($save('modules', $wrong, $module), 'failed');
    ensureFixture(Delivery::live($module->id)[1]->document->content == $c, 'Failed build changed live content');
    $save('modules', $full, Documents::find($brand, 'modules', $module->id));
    $out[] = ['id' => $module->id, 'variant' => $variant, 'type' => $full->type_key, 'linked' => $linked->id, 'reset' => $independent->id, 'ends' => $full->visibility->ends_at, 'deadline' => $c->ends_at ?? null];
}
if ($group === 'sticky' && ($argv[2] ?? '') === 'lifecycle') {
    $origin = 'https://host.example';
    Illuminate\Support\Facades\DB::table('brands')->whereId($brand)->update(['origins' => json_encode([$origin])]);
    foreach ($out as $index => $row) {
        $input = ['target_kind' => 'module', 'target_public_id' => $row['id'], 'name' => 'QA '.$index,
            'exact_origin' => $origin, 'placement_key' => 'sticky_'.$index, 'capabilities' => ['resize']];
        $request = Request::create("/api/v1/brands/$brand/placements", 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode($input));
        $out[$index]['placement'] = (new App\Api\Integrations)->handle('createPlacement', $request, $brand)['id'];
    }
}
echo json_encode($out, JSON_THROW_ON_ERROR);
if ($group === 'rankings' && ($argv[2] ?? '') === 'refresh') {
    echo "\n";
    ensureFixture(trim(fgets(STDIN)) === 'publish', 'Expected refresh request');
    $data = Documents::find($brand, 'datasets', $template->content->dataset_id);
    $data->document->records[1]->rank = 5;
    $data->document->records[1]->observed_at = now()->toISOString();
    $release($save('datasets', $data->document, $data));
}
