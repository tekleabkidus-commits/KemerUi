<?php

// Included by the guarded, disposable PostgreSQL fixture runner in seed-families.php.
use App\Contract;
use App\Delivery;
use App\Documents;
use App\Media;
use App\ProcessMedia;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;

$mobile = (new Media)->upload(Request::create('/', 'POST', [], [], ['file' => UploadedFile::fake()->image('portrait.png', 450, 600)]), $brand)['id'];
(new ProcessMedia($mobile))->handle();
$template = $load('modules/M02_banner_slider');
$slide = $template->content->slides[0];
unset($slide->image->variant_id);
$slide->image->asset_id = $asset;
$slide->image->alt = (object) ['en' => 'Landscape artwork', 'am' => 'የመሬት ገጽታ'];
$start = now()->subDays(2)->toAtomString();
$end = now()->addDays(2)->toAtomString();
foreach (['full_bleed', 'rounded', 'split'] as $variant) {
    $minimal = $copy($template);
    $minimal->variant = $variant;
    Contract::check('modules', $minimal, $brand, true);
    $module = $save('modules', $minimal);
    $release($module);
    $page = $load('page_shared_bindings');
    $page->nodes = [$page->nodes[0]];
    $page->nodes[0]->shared_module_id = $module->id;
    $linked = $save('pages', $page);
    $release($linked);
    $node = $copy($minimal);
    $node->actions = $load('modules/M03_icon_navigation')->actions;
    $node->actions[0]->label->am = 'መረጃ';
    $node->style = (object) ['text_color' => '#123456', 'font_size' => 20];
    $node->accessibility = (object) ['heading_level' => 3];
    $node->responsive = (object) ['mobile' => (object) ['padding' => 8, 'image_ratio' => '1:1'], 'tablet' => (object) ['padding' => 16], 'desktop' => (object) ['padding' => 24]];
    $c = $node->content;
    $c->autoplay = true;
    $c->interval_ms = 5000;
    $c->transition = $variant === 'rounded' ? 'fade' : 'slide';
    $c->transition_ms = 240;
    $c->show_dots = $variant !== 'split';
    $c->slides = [];
    for ($i = 1; $i <= 5; $i++) {
        $item = $copy($slide);
        $item->id = "s$i";
        $item->image->focal_point = (object) ['x' => 0.3, 'y' => 0.6];
        $item->mobile_image = (object) ['kind' => 'image', 'asset_id' => $mobile, 'focal_point' => (object) ['x' => 0.8, 'y' => 0.2], 'alt' => (object) ['en' => 'Portrait artwork', 'am' => 'ምስል']];
        $item->headline = (object) ['en' => "Slide $i", 'am' => "ስላይድ $i"];
        $item->body = (object) ['en' => str_repeat('Details ', 30).$i, 'am' => str_repeat('ዝርዝር ', 30).$i];
        $item->starts_at = $i === 5 ? now()->addDay()->toAtomString() : $start;
        $item->ends_at = $i === 4 ? now()->subDay()->toAtomString() : $end;
        foreach (['primary', 'secondary'] as $key) {
            $item->buttons[] = (object) ['id' => $key, 'action' => $node->actions[0]->id, 'label' => (object) ['en' => "Read $key $i", 'am' => ($key === 'primary' ? 'ተጨማሪ' : 'መረጃ')." $i"], 'treatment' => $key];
        }
        $c->slides[] = $item;
    }
    $module = $save('modules', $node, $module);
    $release($module);
    ensureFixture(Delivery::live($linked->id)[1]->document->nodes[0]->content == $c, 'Follower did not receive the full slide set');
    if (($argv[2] ?? '') === 'placements') {
        $origin = 'https://host.example';
        Illuminate\Support\Facades\DB::table('brands')->whereId($brand)->update(['origins' => json_encode([$origin])]);
        $placements = [];
        foreach (['one', 'two'] as $key) {
            $input = ['target_kind' => 'module', 'target_public_id' => $module->id, 'name' => 'QA '.$key,
                'exact_origin' => $origin, 'placement_key' => $key, 'capabilities' => ['resize']];
            $request = Request::create("/api/v1/brands/$brand/placements", 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode($input));
            $placements[] = (new App\Api\Integrations)->handle('createPlacement', $request, $brand)['id'];
        }
        echo json_encode(['placements' => $placements, 'id' => $module->id, 'origin' => $origin]);

        return;
    }
    $max = $copy($node);
    for ($i = 6; $i <= 10; $i++) {
        $row = $copy($slide);
        $row->id = "s$i";
        $max->content->slides[] = $row;
    }
    $max->content->interval_ms = 20000;
    $max->content->transition_ms = 600;
    Contract::check('modules', $max, $brand, true);
    $max->content->slides[] = $copy($slide);
    $reject($max);
    foreach (['empty', 'duplicate', 'time', 'arrows', 'fast', 'slow', 'transition', 'kind', 'mobile', 'alt', 'missing', 'headline', 'body', 'label', 'buttons', 'button_id'] as $bad) {
        $wrong = $copy($node);
        $test = $wrong->content;
        $child = $test->slides[0];
        match ($bad) {
            'empty' => $test->slides = [],
            'duplicate' => $child->id = 's2',
            'time' => $child->ends_at = $start,
            'arrows' => $test->show_arrows = false,
            'fast' => $test->interval_ms = 4999,
            'slow' => $test->interval_ms = 20001,
            'transition' => $test->transition_ms = 601,
            'kind' => $child->image->kind = 'video',
            'mobile' => $child->mobile_image->kind = 'video',
            'alt' => $child->image->alt->am = ' ',
            'missing' => $child->image = null,
            'headline' => $child->headline->en = str_repeat('x', 101),
            'body' => $child->body->am = str_repeat('ሀ', 301),
            'label' => $child->buttons[0]->label->en = str_repeat('x', 41),
            'buttons' => $child->buttons[] = $child->buttons[0],
            'button_id' => $child->buttons[1]->id = 'primary',
        };
        $reject($wrong);
    }
    $page->nodes = [$copy($minimal), Documents::rekey($copy($node))];
    $independent = $save('pages', $page);
    $page->nodes = [$page->nodes[0]];
    $independent = $save('pages', $page, $independent);
    $release($independent);
    $wrong = $copy($node);
    $wrong->actions = [];
    $release($save('modules', $wrong, $module), 'failed');
    $save('modules', $node, Documents::find($brand, 'modules', $module->id));
    $out[] = ['id' => $module->id, 'linked' => $linked->id, 'single' => $independent->id, 'variant' => $variant, 'mobile' => $mobile, 'desktop' => $asset, 'content' => $c];
}
echo json_encode($out,JSON_THROW_ON_ERROR);
