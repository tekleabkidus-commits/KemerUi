<?php

// Shared published fixture harness in seed-collections.php.
use App\Contract;

$icon = (object) ['source' => 'asset', 'media' => (object) ['asset_id' => $asset, 'kind' => 'icon', 'decorative' => true]];
$labels = fn ($en, $am) => (object) compact('en', 'am');
if ($payment) {
    $c->heading = $labels('Account options', 'የመለያ አማራጮች');
    $c->supporting_text = $labels('Use the service to manage your account.', 'መለያዎን ለማስተዳደር አገልግሎቱን ይጠቀሙ።');
    $c->actions_list = [];
    $full->actions = [];
    foreach (['deposit', 'withdraw', 'help', 'limits'] as $i => $key) {
        $labelText = $labels(['Deposit funds', 'Withdraw funds', 'Get help', 'Account limits'][$i], ['ገንዘብ ያስገቡ', 'ገንዘብ ያውጡ', 'እርዳታ ያግኙ', 'የመለያ ገደቦች'][$i]);
        $c->actions_list[] = (object) ['id' => 'item_'.$key, 'label' => $labelText, 'action' => $key, 'emphasis' => $i ? 'secondary' : 'primary',
            'icon' => $i === 2 ? $icon : (object) ['source' => 'bundled', 'key' => ['arrow', 'shield', 'help', 'information'][$i]]];
        $full->actions[] = (object) ['id' => $key, 'type' => 'open_url', 'label' => $labelText, 'target' => 'new_tab', 'payload' => (object) ['url' => "https://demo.example/$key"]];
    }
    Contract::check('modules', $full, $brand, true);
    foreach (range(1, 9) as $case) {
        $bad = $copy($full);
        $row = $bad->content->actions_list[0];
        match ($case) {
            1 => $bad->content->actions_list = [],
            2 => $bad->content->actions_list[] = (object) (['id' => 'extra'] + (array) $row),
            3 => $row->label->am = ' ',
            4 => $row->label->en = str_repeat('x', 41),
            5 => $row->id = 'item_help',
            6 => $row->emphasis = 'urgent',
            7 => $row->action = '',
            8 => $row->icon->key = 'missing',
            9 => $row->guide_module_id = 'missing',
        };
        $reject($bad);
    }
} else {
    $c->heading = $labels('Walking the ridge', 'የተራራ ላይ ጉዞ');
    $c->tone = 'warning';
    $c->icon = $icon;
    $full->accessibility = (object) ['heading_level' => 3];
    $paragraph = fn ($text) => (object) ['type' => 'paragraph', 'children' => [(object) ['type' => 'text', 'text' => $text]]];
    foreach (['en', 'am'] as $locale) {
        $am = $locale === 'am';
        $link = (object) ['type' => 'link', 'action_id' => 'learn', 'children' => [(object) ['type' => 'text', 'text' => $am ? 'ይማሩ' : 'Learn']]];
        $intro = $paragraph($am ? 'የጉዞ መረጃ ' : 'Travel information ');
        $intro->children[0]->marks = ['strong', 'emphasis'];
        $intro->children[] = $link;
        $heading = (object) ['type' => 'heading', 'level' => 2, 'children' => [(object) ['type' => 'text', 'text' => $am ? 'ምን ይዘው ይምጡ' : 'What to bring']]];
        $list = (object) ['type' => 'bullet_list', 'children' => [(object) ['type' => 'list_item', 'children' => [$paragraph($am ? 'ውሃ' : 'Water')]]]];
        $callout = (object) ['type' => 'callout', 'tone' => 'information', 'children' => [$paragraph($am ? 'በመንገዱ ላይ ይቆዩ።' : 'Stay on the trail.')]];
        $c->body->$locale->children = [$intro, $heading, $list, $callout, $paragraph('https://demo.example/'.str_repeat('trail', 40))];
    }
    Contract::check('modules', $full, $brand, true);
    $limit = $copy($minimal);
    $limit->content->body->en->children = [$paragraph(str_repeat('x', 20000))];
    Contract::check('modules', $limit, $brand, true);
    $limit->content->body->en->children[] = $paragraph('x');
    $reject($limit);
    foreach (range(1, 8) as $case) {
        $bad = $copy($full);
        $body = $bad->content->body->am;
        match ($case) {
            1 => $body->children = [$paragraph(' ')],
            2 => $body->children[0]->type = 'iframe',
            3 => $body->children[0]->children[0]->marks = ['style'],
            4 => $body->children[0]->children[1]->href = 'https://demo.example',
            5 => $body->children[1]->level = 7,
            6 => $bad->content->tone = 'urgent',
            7 => $bad->content->heading->en = str_repeat('x', 121),
            8 => $body->children[0]->onclick = 'unsupported',
        };
        $reject($bad);
    }
}
