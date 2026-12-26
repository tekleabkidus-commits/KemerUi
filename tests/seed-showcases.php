<?php

// The guarded seed-families.php harness publishes each minimum before this edit.
use App\Contract;

$list = $tournament ? 'prizes' : 'items';
if ($tournament) {
    $c->title = (object) ['en' => 'Highland trail challenge'];
    $c->description = (object) ['en' => 'Awards for the community trail event'];
    $c->terms = (object) ['en' => 'One entry per participant.'];
    $c->image = $artwork;
    $c->action = 'learn';
    $c->starts_at = now()->subDay()->toAtomString();
    $c->ends_at = $expires;
} else {
    $c->heading = (object) ['en' => 'Explore the collection'];
    $c->desktop_columns = 4;
    $c->mobile_columns = 2;
}
$c->$list = [];
for ($i = 1; $i <= ($tournament ? 10 : 60); $i++) {
    $item = $copy($minimal->content->{$list}[0]);
    $item->id = "item_$i";
    if ($tournament) {
        $item->label = (object) ['en' => "Prize tier $i"];
        $item->amount = $i === 1 ? '123456789012345678901.20' : (11 - $i).'00.00';
        $item->currency = 'ETB';
    } else {
        $item->title = (object) ['en' => "Highland trail $i"];
        $item->provider = (object) ['en' => 'Trail studio'];
        $item->badge = (object) ['en' => 'New'];
        $item->image = $copy($artwork);
        if ($i % 2) {
            $item->action = 'learn';
        }
    }
    $c->{$list}[] = $item;
}
Contract::check('modules', $full, $brand, true);
foreach (['extra', 'empty', 'duplicate', 'title', 'blank', 'long', 'invalid', 'required', 'boundary'] as $bad) {
    $wrong = $copy($full);
    $data = $wrong->content;
    $row = $data->{$list}[0];
    $field = $tournament ? 'label' : 'title';
    match ($bad) {
        'extra' => $data->{$list}[] = (object) (['id' => 'extra'] + (array) $row),
        'empty' => $data->$list = [],
        'duplicate' => $row->id = 'item_2',
        'title' => $tournament ? $data->title->en = ' ' : $row->title->en = ' ',
        'blank' => $row->$field->am = ' ',
        'long' => $row->$field->en = str_repeat('x', $tournament ? 61 : 81),
        'invalid' => $tournament ? $row->amount = '-1.00' : $row->image->kind = 'icon',
        'required' => $tournament ? $row->currency = 'etb' : $row->action = '',
        'boundary' => $tournament ? $data->ends_at = $data->starts_at : $data->mobile_columns = 4,
    };
    $reject($wrong);
}
