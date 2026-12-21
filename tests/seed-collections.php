<?php

// Loaded only by seed-families.php after the disposable local environment guard.
use App\Contract;
use App\Delivery;
use App\Documents;
use App\Media;
use App\ProcessMedia;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;

$nav = $argv[1] === 'navigation';
// Recognizable synthetic artwork makes failed media delivery visible.
$height = $nav ? 480 : 270;
$art = imagecreatetruecolor(480, $height);
imagefill($art, 0, 0, imagecolorallocate($art, 105, 196, 213));
imagefilledellipse($art, 332, $height / 3, 104, 104, imagecolorallocate($art, 255, 224, 114));
imagefilledpolygon($art, [0, $height, 0, $height * 0.6, 160, $height * 0.3, 240, $height * 0.6, 400, (int) ($height * 0.45), 480, (int) ($height * 0.65), 480, $height], imagecolorallocate($art, 15, 74, 105));
ob_start();
imagepng($art);
$upload = UploadedFile::fake()->createWithContent('hills.png', ob_get_clean());
$asset = (new Media)->upload(Request::create('/', 'POST', [], [], ['file' => $upload]), $brand)['id'];
(new ProcessMedia($asset))->handle();
$payment = $argv[1] === 'payments';
$editorial = $argv[1] === 'editorial';
$tournament = $argv[1] === 'tournaments';
$game = $argv[1] === 'games';
[$source, $variants] = match ($argv[1]) {
    'navigation' => ['M03_icon_navigation', ['rail', 'grid', 'pill']],
    'promotions' => ['M04_promotion_collection', ['cards_grid', 'cards_carousel', 'compact_list']],
    'tournaments' => ['M05_tournament_showcase', ['prize_hero', 'compact_card', 'tier_list']],
    'payments' => ['M07_payment_actions', ['two_buttons', 'stacked', 'compact_strip']],
    'editorial' => ['M10_rich_text', ['plain', 'callout', 'split']],
    'games' => ['M06_game_showcase', ['art_grid', 'horizontal_rail', 'provider_logos']],
};
$template = $load('modules/'.$source);
$label = $nav ? 'label' : 'title';
$artwork = (object) ['asset_id' => $asset, 'kind' => 'image', 'decorative' => true];
if ($payment) {
    $template->content->actions_list[0]->label->am = 'ገንዘብ ያስገቡ';
} elseif ($editorial) {
    $template->content->body->am = $copy($template->content->body->en);
    $template->content->body->am->children[0]->children[0]->text = 'የሙከራ ጽሑፍ';
} elseif ($tournament) {
    $template->content->title->am = 'ውድድር';
    $template->content->prizes[0]->label->am = 'ሽልማት';
} else {
    $template->content->items[0]->$label->am = 'ምሳሌ';
}
if ($game) {
    $template->content->items[0]->image = $artwork;
    $reject($template);
    $request = Request::create('/', 'PATCH', ['rights' => 'Synthetic artwork created for testing']);
    $request->headers->set('If-Match', '"v1"');
    (new Media)->metadata($request, $brand, $asset);
}
if (! $editorial) {
    $template->actions[0]->label->am = 'መረጃ';
}
$expires = now()->addDay()->toAtomString();
$keys = array_keys(json_decode(file_get_contents(base_path('contracts/bundled_icons.json')), true));
foreach ($variants as $variant) {
    $minimal = $copy($template);
    $minimal->variant = $variant;
    Contract::check('modules', $minimal, $brand, true);
    $module = $save('modules', $minimal);
    $release($module);
    $page = $load('page_shared_bindings');
    $page->locales = ['en', 'am'];
    foreach ([$page->settings->title, $page->settings->metadata->title, $page->settings->metadata->description] as $v) {
        $v->am = 'የሙከራ ገጽ';
    }
    $page->nodes = [$page->nodes[0]];
    $page->nodes[0]->shared_module_id = $module->id;
    $linked = $save('pages', $page);
    $release($linked);
    $full = $copy($minimal);
    $full->style = (object) ['text_color' => '#123456'];
    $full->responsive = (object) ['mobile' => (object) ['padding' => 8], 'tablet' => (object) ['padding' => 16], 'desktop' => (object) ['padding' => 24]];
    $full->visibility->ends_at = now()->addDays(2)->toAtomString();
    $full->visibility->expiry_behavior = $variant === 'grid' ? 'message' : 'hide';
    $full->actions[] = (object) ['id' => 'learn', 'type' => 'open_url', 'payload' => (object) ['url' => 'https://demo.example/updated'], 'target' => 'new_tab', 'label' => (object) ['en' => 'Learn', 'am' => 'ይማሩ']];
    $c = $full->content;
    if ($payment || $editorial) {
        require __DIR__.'/seed-core.php';
    } elseif ($game || $tournament) {
        require __DIR__.'/seed-showcases.php';
    } else {
        $c->desktop_columns = $nav ? 5 : 3;
        $c->mobile_columns = $nav ? 3 : 1;
        $c->items = [];
        for ($i = 1; $i <= ($nav ? 24 : 30); $i++) {
            $row = $copy($minimal->content->items[0]);
            $row->id = "item_$i";
            $row->$label = (object) ['en' => "Explore the highland trails $i", 'am' => "የደጋ የእግር ጉዞ መንገዶችን ያስሱ $i"];
            $row->badge = (object) ['en' => "New $i", 'am' => "አዲስ $i"];
            if ($i % 2) {
                $row->action = 'learn';
            }
            $image = (object) ['asset_id' => $asset, 'kind' => $nav ? 'icon' : 'image', 'decorative' => true];
            if ($nav) {
                $row->highlight = $i === 1;
                $row->icon = $i === 2 ? (object) ['source' => 'asset', 'media' => $image] : (object) ['source' => 'bundled', 'key' => $keys[($i + 2) % count($keys)]];
            } else {
                $row->image = $image;
                $row->summary = (object) ['en' => 'Explore the weekend programme', 'am' => 'የሳምንቱን መርሃ ግብር ያስሱ'];
                $row->starts_at = ($i === 4 ? now()->addHours(12) : now()->subDay())->toAtomString();
                $row->ends_at = $i === 5 ? now()->subHour()->toAtomString() : $expires;
            }
            $c->items[] = $row;
        }
        Contract::check('modules', $full, $brand, true);
        $extra = $copy($full);
        $extra->content->items[] = $copy($c->items[0]);
        last($extra->content->items)->id = 'extra';
        $reject($extra);
        foreach (['empty', 'duplicate', 'blank', 'long', 'badge', 'columns', 'required', 'invalid'] as $bad) {
            $wrong = $copy($full);
            $item = $wrong->content->items[0];
            match ($bad) {
                'empty' => $wrong->content->items = [],
                'duplicate' => $item->id = 'item_2',
                'blank' => $item->$label->am = ' ',
                'long' => $item->$label->en = str_repeat('x', $nav ? 41 : 101),
                'badge' => $item->badge->am = str_repeat('ሀ', $nav ? 17 : 25),
                'columns' => $wrong->content->mobile_columns = 7,
                'required' => $item->action = '',
                'invalid' => $nav ? $item->icon->key = 'not_bundled' : $item->ends_at = $item->starts_at,
            };
            $reject($wrong);
        }
        $c->items = array_slice($c->items, 0, $nav ? 20 : 5);
    }
    $module = $save('modules', $full, $module);
    ensureFixture(Delivery::live($linked->id)[1]->document->nodes[0]->content == $minimal->content, 'Draft leaked into follower');
    $release($module);
    ensureFixture(Delivery::live($linked->id)[1]->document->nodes[0]->content == $c, 'Linked publication lost the edit');
    $page->nodes = [$copy($full), Documents::rekey($copy($full))];
    $page->nodes[1]->style = (object) [];
    $independent = $save('pages', $page);
    $release($independent);
    array_shift($page->nodes);
    if ($payment) {
        $guide = $load('modules/M08_step_guide');
        $guide->content->title->am = 'መመሪያ';
        $step = $guide->content->steps[0];
        $step->title->am = 'መመሪያ';
        $step->body->am = $copy($step->body->en);
        $step->body->am->children[0]->children[0]->text = 'መመሪያ';
        $page->nodes[0]->content->actions_list[0]->guide_module_id = $guide->id;
        $page->nodes[] = $guide;
    }
    $independent = $save('pages', $page, $independent);
    $release($independent);
    $wrong = $copy($full);
    $wrong->actions = [];
    $release($save('modules', $wrong, $module), 'failed');
    ensureFixture(Delivery::live($module->id)[1]->document->content == $c, 'Failed build changed live content');
    $save('modules', $full, Documents::find($brand, 'modules', $module->id));
    $out[] = ['id' => $module->id, 'variant' => $variant, 'type' => $full->type_key, 'linked' => $linked->id, 'reset' => $independent->id, 'ends' => $full->visibility->ends_at, 'expires' => $expires];
}
echo json_encode($out, JSON_THROW_ON_ERROR);
