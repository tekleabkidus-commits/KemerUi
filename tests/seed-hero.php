<?php

// Shares the guarded, disposable fixture environment and versioned writes in seed-families.php.
use App\Contract;
use App\Delivery;
use App\Documents;
use App\Media;
use App\ProcessMedia;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;

$loadProfile = ($argv[2] ?? '') === 'load';
if ($loadProfile) {
    // Deterministic high-detail synthetic source exercises real transcoding,
    // responsive selection, transfer and decoding without customer artwork.
    $image = imagecreatetruecolor(720, 1080);
    $pattern = new Random\Randomizer(new Random\Engine\Mt19937(209));
    for ($y = 0; $y < 1080; $y++) {
        for ($x = 0; $x < 720; $x++) {
            $shade = $pattern->getInt(0, 126);
            imagesetpixel($image, $x, $y, (($shade + intdiv($x, 6)) << 16) | (($shade + intdiv($y, 9)) << 8) | $shade);
        }
    }
    ob_start();
    imagepng($image);
    $file = UploadedFile::fake()->createWithContent('mobile.png', ob_get_clean());
} else {
    $file = UploadedFile::fake()->image('mobile.png', 360, 540);
}
$mobile = (new Media)->upload(Request::create('/', 'POST', [], [], ['file' => $file]), $brand)['id'];
(new ProcessMedia($mobile))->handle();
$template = $load('modules/M01_hero');
unset($template->content->image->variant_id);
$template->content->headline->am = 'የመጀመሪያ ርዕስ';
$template->content->image->asset_id = $asset;
$template->content->image->decorative = false;
$template->visibility->expiry_behavior = 'hide';
$template->content->image->alt = (object) ['en' => 'Landscape banner', 'am' => 'ሰፊ ምስል'];
foreach (['image_overlay', 'image_left', 'image_right', 'image_only', 'text_only'] as $variant) {
    $minimal = $copy($template);
    $minimal->variant = $variant;
    if ($variant === 'text_only') {
        unset($minimal->content->image);
    } else {
        $bad = $copy($minimal);
        unset($bad->content->image);
        $reject($bad);
    }
    Contract::check('modules', $minimal, $brand, true);
    $module = $save('modules', $minimal);
    $release($module);
    $page = $load('page_shared_bindings');
    if ($loadProfile) {
        $page->locales = ['en', 'am'];
        $page->settings->locale_fallback->enabled = true;
    }
    $page->nodes = [$page->nodes[0]];
    $page->nodes[0]->shared_module_id = $module->id;
    $linked = $save('pages', $page);
    $release($linked);
    $node = $copy($template);
    $node->variant = $variant;
    $node->actions = $load('modules/M03_icon_navigation')->actions;
    $action = $node->actions[0];
    $action->label->am = 'መረጃ';
    $c = $node->content;
    $c->headline = (object) ['en' => 'Updated', 'am' => trim(str_repeat('የመረጃ ገጽ ሙከራ ', 7))];
    $c->body = (object) ['en' => 'Published details', 'am' => trim(str_repeat('ለበለጠ መረጃ እዚህ ይጫኑ። ', 15))];
    $c->badge = (object) ['en' => 'Today', 'am' => 'ዛሬ'];
    $c->overlay_opacity = 0.65;
    $c->image->focal_point = (object) ['x' => 0.25, 'y' => 0.8];
    $c->mobile_image = (object) ['kind' => 'image', 'asset_id' => $mobile, 'decorative' => true, 'focal_point' => (object) ['x' => 0.75, 'y' => 0.2]];
    $first = (object) ['id' => 'one', 'label' => (object) ['en' => 'Learn more', 'am' => 'ዝርዝር መረጃ'], 'action' => $action->id, 'treatment' => 'primary'];
    $second = $copy($first);
    $second->id = 'two';
    $second->label = (object) ['en' => 'Details', 'am' => 'ዝርዝር'];
    $second->treatment = $variant === 'image_overlay' ? 'secondary' : 'text';
    $c->buttons = [$first, $second];
    $node->accessibility = (object) ['heading_level' => 3];
    $node->style->text_color = '#123456';
    $node->style->font_size = 20;
    $node->responsive = (object) ['mobile' => (object) ['padding' => 8, 'image_ratio' => '1:1'], 'tablet' => (object) ['padding' => 16], 'desktop' => (object) ['padding' => 24]];
    $module = $save('modules', $node, $module);
    $release($module);
    $snapshot = Delivery::live($linked->id)[1];
    ensureFixture($snapshot->document->nodes[0]->content == $c, 'Published hero content diverged');
    foreach (['headline' => 101, 'badge' => 25, 'body' => 501] as $name => $len) {
        $wrong = $copy($node);
        $wrong->content->$name->en = str_repeat('a', $len);
        $reject($wrong);
    }
    foreach (['headline', 'label', 'alt', 'action', 'kind', 'opacity', 'extra', 'duplicate', 'button'] as $field) {
        $wrong = $copy($node);
        $test = $wrong->content;
        match ($field) {
            'headline' => $test->headline->en = ' ',
            'label' => $test->buttons[0]->label->am = '  ',
            'alt' => $test->image->alt->am = ' ',
            'action' => $test->buttons[0]->action = '',
            'kind' => $test->image->kind = 'video',
            'opacity' => $test->overlay_opacity = 0.86,
            'extra' => $test->buttons[] = $test->buttons[0],
            'duplicate' => $test->buttons[1]->id = 'one',
            'button' => $test->buttons[1]->label->en = str_repeat('a', 41)
        };
        $reject($wrong);
    }
    $local = $copy($page);
    $local->nodes = [$copy($node), Documents::rekey($copy($node))];
    $local->nodes[1]->style = (object) [];
    $independent = $save('pages', $local);
    $local->nodes = [$local->nodes[1]];
    $independent = $save('pages', $local, $independent);
    $release($independent);
    $wrong = $copy($node);
    $wrong->actions = [];
    $release($save('modules', $wrong, $module), 'failed');
    $save('modules', $node, Documents::find($brand, 'modules', $module->id));
    if ($loadProfile && $variant === 'image_left') {
        $mix = $copy($page);
        $faq = $load('modules/M09_faq');
        $question = $faq->content->items[0];
        $question->question->am = 'ጥያቄ';
        $question->answer->am = $copy($question->answer->en);
        $question->answer->am->children[0]->children[0]->text = 'መልስ';
        $guide = $load('modules/M10_rich_text');
        $guide->content->body->am = $copy($guide->content->body->en);
        $guide->content->body->am->children[0]->children[0]->text = 'መመሪያ';
        $mix->nodes = [...$mix->nodes, $faq, $guide];
        $mixed = $save('pages', $mix);
        $release($mixed);
    }
    $out[] = ['mix' => $mixed->id ?? null, 'id' => $module->id, 'linked' => $linked->id, 'reset' => $independent->id, 'variant' => $variant, 'mobile' => $mobile, 'desktop' => $asset, 'content' => $c];
}
echo json_encode($out, JSON_THROW_ON_ERROR);
