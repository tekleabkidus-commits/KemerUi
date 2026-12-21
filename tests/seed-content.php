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
    'images' => ['M11_image_gallery', ['grid', 'masonry', 'carousel']],
    'movies' => ['M12_video', ['player', 'split', 'poster']],
    'notices' => ['M13_announcement', ['static', 'ticker', 'dismissible']],
    'timers' => ['M14_countdown', ['digits', 'inline', 'card']],
    'support' => ['M15_support_panel', ['large_card', 'compact', 'channel_grid']],
    'social' => ['M16_social_strip', ['single_strip', 'chips', 'cards']],
};
$text = fn ($en, $am) => (object) compact('en', 'am');
$action = fn ($id) => (object) ['id' => $id, 'type' => 'open_url', 'payload' => (object) ['url' => "https://demo.example/$id"], 'target' => 'new_tab', 'label' => $text('Details', 'ዝርዝር')];
$template = $load('modules/'.$source);
$c = $template->content;
if ($group === 'movies') {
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
    $c->messages[0]->text->am = 'መረጃ';
} elseif ($group === 'timers') {
    $c->title->am = 'ሰዓት';
    $c->ended_text->am = 'አብቅቷል';
    $c->ends_at = now()->addHours(30)->toISOString();
} else {
    $template->actions[0]->label->am = 'መረጃ';
    $c->channels[0]->label->am = 'ድጋፍ';
    if ($group === 'support') {
        $c->heading->am = 'ድጋፍ';
    } else {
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
    Contract::check('modules', $minimal, $brand, true);
    $module = $save('modules', $minimal);
    $release($module);
    $page = $load('page_shared_bindings');
    $page->locales = ['en', 'am'];
    foreach ([$page->settings->title, $page->settings->metadata->title, $page->settings->metadata->description] as $title) {
        $title->am = 'የሙከራ ገጽ';
    }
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
    $label = $text('Trail updates', 'የጉዞ መረጃ');
    if ($group === 'images') {
        $c->heading = $label;
        $c->lightbox = true;
        $c->desktop_columns = 6;
        $c->items = [];
        foreach (range(1, 30) as $i) {
            $alt = $text("View $i", "እይታ $i");
            $image = (object) ['asset_id' => $i % 2 ? $asset : $portrait, 'kind' => 'image', 'alt' => $alt, 'ratio' => '1:1'];
            $c->items[] = (object) ['id' => "view_$i", 'image' => $image, 'caption' => $text("Hill $i", "ተራራ $i")];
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
            $c->messages[] = (object) ['id' => "news_$i", 'text' => $text("Trail notice $i", "የጉዞ ማስታወቂያ $i")];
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
            $c->description = $text('Contact a guide', 'መመሪያ ሰጪውን ያነጋግሩ');
            $c->response_note = $text('Replies during service hours.', 'በሥራ ሰዓት መልስ ይሰጣል።');
        }
        $c->channels = $full->actions = [];
        foreach (range(1, $support ? 6 : 8) as $i) {
            $destination = $action("desk_$i");
            $row = (object) ['id' => "contact_$i", 'action' => $destination->id, 'icon' => (object) ['source' => 'bundled', 'key' => 'information']];
            if ($support) {
                $row->label = $text("Guide help desk $i", "የጉዞ ድጋፍ $i");
                $row->hours = $text('Weekdays 09:00–16:00', 'ከሰኞ እስከ ዓርብ 09:00–16:00');
            } else {
                $row->label = $text("Telegram updates $i", "የቴሌግራም መረጃ $i");
                $row->benefit = $text('Route changes', 'የመንገድ ለውጦች');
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
            'images' => match ($i) {
                1 => $x->items = [],
                2 => $x->items[] = (object) (['id' => 'extra'] + (array) $x->items[0]),
                3 => $x->desktop_columns = 7,
                4 => $x->items[0]->caption->en = str_repeat('x', 241),
                5 => $x->items[0]->image->alt->am = ' ',
            },
            'movies' => match ($i) {
                1 => $x->title->en = ' ',
                2 => $x->description->en = str_repeat('x', 501),
                3 => $x->provider_video_id = 'second_source',
                4 => $x->title->am = str_repeat('ሀ', 101),
                5 => $x->captions->am = $asset,
            },
            'notices' => match ($i) {
                1 => $x->messages = [],
                2 => $x->messages[] = (object) (['id' => 'extra'] + (array) $x->messages[0]),
                3 => $x->persistence_hours = 169,
                4 => $x->messages[0]->text->en = str_repeat('x', 241),
                5 => $x->messages[0]->text->am = ' ',
            },
            'timers' => match ($i) {
                1 => $x->timezone = 'Imaginary/Clock',
                2 => $x->starts_at = $x->ends_at,
                3 => $x->ends_at = 'tomorrow',
                4 => $x->ended_text->en = str_repeat('x', 161),
                5 => $x->title->am = ' ',
            },
            default => match ($i) {
                1 => $x->channels = [],
                2 => $x->channels[] = (object) (['id' => 'extra'] + (array) $x->channels[0]),
                3 => $x->channels[0]->icon->key = 'unknown',
                4 => $x->channels[0]->label->en = str_repeat('x', 61),
                5 => $x->channels[0]->label->am = ' ',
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
    $release($independent);
    array_shift($page->nodes);
    $independent = $save('pages', $page, $independent);
    $release($independent);
    $wrong = $copy($full);
    match ($group) {
        'images' => $wrong->content->items[0]->image->alt->am = ' ',
        'movies' => $wrong->content->captions->am = $asset,
        default => $wrong->actions = [],
    };
    $release($save('modules', $wrong, $module), 'failed');
    ensureFixture(Delivery::live($module->id)[1]->document->content == $c, 'Failed build changed live content');
    $save('modules', $full, Documents::find($brand, 'modules', $module->id));
    $out[] = ['id' => $module->id, 'variant' => $variant, 'type' => $full->type_key, 'linked' => $linked->id, 'reset' => $independent->id, 'ends' => $full->visibility->ends_at, 'deadline' => $c->ends_at ?? null];
}
echo json_encode($out, JSON_THROW_ON_ERROR);
