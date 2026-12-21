<?php

// Loaded only by the guarded local content fixture. Dataset observations and
// amounts are synthetic, with no external service, fetch or automatic refresh.
$manual = function ($group) use ($save, $release, $load, $text, $copy, $body, $action) {
    $node = $load('modules/'.match ($group) {
        'rankings' => 'M21_leaderboard',
        'results' => 'M22_results_feed',
        'agents' => 'M24_agent_directory',
        'metrics' => 'M23_statistics',
        'popups' => 'M27_popup',
    });
    $c = $node->content;
    if ($group === 'metrics') {
        $m = $c->metrics[0];
        $m->label = $text('Distance', 'ርቀት');
        $m->source_label = $text('Trail survey', 'የጉዞ ጥናት');
        $m->observed_at = now()->subMinutes(15)->toISOString();

        return $node;
    }
    $c->title = $text('Trail notes', 'የጉዞ ማስታወሻ');
    if ($group === 'popups') {
        $c->body = $body('Meeting point', 'መነሻ ቦታ');

        return $node;
    }
    $kind = $group === 'rankings' ? 'leaderboard' : $group;
    $dataset = $load("datasets/{$kind}_draft")->content;
    $seed = $dataset->records[0];
    $dataset->records = [];
    foreach (range(1, 7) as $i) {
        $row = $copy($seed);
        $row->id = "entry_$i";
        $row->observed_at = now()->subHours(2)->toISOString();
        if ($group === 'agents') {
            $row->display_name = $text("Guide $i", "መሪ $i");
            $row->region = $text($i % 2 ? 'South' : 'North', $i % 2 ? 'ደቡብ' : 'ሰሜን');
            $row->availability = 'available';
            $row->contact_action_id = "agent_$i";
            $node->actions[] = $action("agent_$i");
        } else {
            $row->public_alias = "Walker $i";
            if ($group === 'results') {
                $row->masked_identifier = "W***$i";
                $row->event_label = $text("Finish $i", "መድረሻ $i");
                $row->event_at = now()->subDays(2)->toISOString();
                $row->amount = "$i.00";
            } else {
                $c->score_label = $text('Points', 'ነጥቦች');
                $row->rank = max(1, $i - 1);
            }
        }
        $dataset->records[] = $row;
    }
    $data = $save('datasets', $dataset);
    $release($data);
    $c->dataset_id = $data->id;

    return $node;
};
$manualFull = function ($group, $c, $variant) use ($text, $body, $copy) {
    if ($group !== 'metrics') {
        $c->title = $text('Trail updates', 'የጉዞ መረጃ');
    }
    switch ($group) {
        case 'agents':
            $c->show_availability = true;
            $c->page_size = 2;
            $c->filters = ['name', 'region', 'payment_method', 'availability'];
            break;
        case 'results':
            $c->identity_display = $variant === 'list' ? 'approved_alias' : 'masked_identifier';
            $c->show_amount = true;
            $c->max_items = 5;
            break;
        case 'rankings':
            $c->max_rows = 5;
            $c->period_starts_at = now()->subDays(3)->toISOString();
            $c->period_ends_at = now()->addDay()->toISOString();
            break;
        case 'metrics':
            $c->animate = true;
            $m = $c->metrics[0];
            $c->metrics = [];
            foreach (range(0, 7) as $i) {
                $metric = $copy($m);
                $metric->key = "trail_$i";
                $metric->label = $text("Trail $i", "ጉዞ $i");
                $metric->unit = $text('km', 'ኪ.ሜ');
                $metric->manual_value = (string) $i;
                $c->metrics[] = $metric;
            }
            break;
        case 'popups':
            $c->frequency_hours = 1;
            $c->body = $body('Read the safety guide.', 'የደህንነት መመሪያውን ያንብቡ።');
            $c->buttons = [(object) ['id' => 'guide', 'treatment' => 'primary', 'action' => 'help', 'label' => $text('Guide', 'መመሪያ')]];
            break;
    }

    return $c;
};
$invalidate = function ($group, $x, $i) {
    if ($group === 'metrics') {
        return match ($i) {
            1 => $x->metrics = [],
            2 => $x->metrics[0]->key = $x->metrics[1]->key,
            3 => $x->metrics[0]->observed_at = now()->addDays(2)->toISOString(),
            4 => $x->metrics[0]->label->am = ' ',
            5 => $x->metrics[0]->source_label->en = ' ',
        };
    }
    if ($i === 1) {
        $x->title->en = ' ';
    } elseif ($i === 2) {
        $x->title->am = str_repeat('ሀ', 101);
    } elseif ($group === 'popups') {
        match ($i) {
            3 => $x->frequency_hours = 169,
            4 => $x->delay_seconds = 1,
            5 => $x->scroll_percent = 10,
        };
    } elseif ($i === 3) {
        unset($x->dataset_id);
    } else {
        $field = match ($group) {
            'results' => 'max_items',
            'rankings' => 'max_rows',
            'agents' => 'page_size',
        };
        $x->$field = $i === 4 ? 0 : 101;
    }
};
