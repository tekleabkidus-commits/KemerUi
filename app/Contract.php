<?php

namespace App;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Opis\JsonSchema\Errors\ErrorFormatter;
use Opis\JsonSchema\Validator;

class Contract
{
    public static function schema($name, $doc, $fragment = null)
    {
        $schema = json_decode(file_get_contents(base_path("contracts/$name.schema.json")));
        if ($fragment) {
            $schema->{'$ref'} = '#/$defs/'.$fragment;
        }
        $result = (new Validator)->validate($doc, $schema);
        if ($result->hasError()) {
            $formatter = new ErrorFormatter;
            // A page node matches one of several schemas. Prefer a concrete
            // leaf violation over wrapper errors and irrelevant sibling kinds.
            $best = null;
            $depth = -1;
            $formatter->formatFlat($result->error(), function ($error) use (&$best, &$depth) {
                $score = count($error->data()->fullPath()) * 2
                    + (int) (! $error->subErrors() && ($error->args()['expected'] ?? null) !== 'null');
                if ($score > $depth) {
                    $best = $error;
                    $depth = $score;
                }

                return '';
            });
            $pointer = $formatter->formatErrorKey($best);
            // A required-property error points at the containing object.
            // Link to the missing control even when its value was removed.
            if ($best->keyword() === 'required' && isset($best->args()['missing'][0])) {
                $pointer = rtrim($pointer, '/').'/'.strtr($best->args()['missing'][0], ['~' => '~0', '/' => '~1']);
            }
            abort(422, mb_substr($pointer.' · '.$formatter->formatErrorMessage($best), 0, 450));
        }
    }

    private static function bundled(string $key): bool
    {
        static $icons;
        $icons ??= json_decode(file_get_contents(base_path('contracts/bundled_icons.json')), true);

        return isset($icons[$key]);
    }

    private static function icon(object $icon, string $brand): void
    {
        if ($icon->source === 'bundled') {
            abort_unless(self::bundled($icon->key), 422, 'Select a bundled icon.');

            return;
        }
        $id = $icon->media->asset_id;
        abort_unless(Str::isUuid($id) && DB::table('media')->whereBrand($brand)->whereId($id)->whereState('ready')->where('mime', 'like', 'image/%')->exists(), 422, 'Select a ready image for this icon.');
    }

    private static function video(object $content, string $brand): void
    {
        abort_unless($content->source_kind === 'uploaded' && isset($content->video_asset) && ! isset($content->provider_video_id), 422, 'Select an uploaded video. No provider adapter is approved.');
        $first = function ($id) use ($brand) {
            self::reference($brand, 'media', $id);

            return json_decode(DB::table('media')->whereBrand($brand)->whereId($id)->value('variants'))[0] ?? null;
        };
        $clip = $first($content->video_asset->asset_id);
        abort_unless(($clip->type ?? null) === 'video/mp4', 422, 'Select a processed video.');
        abort_unless(str_starts_with($first($content->poster->asset_id)->type ?? '', 'image/'), 422, 'Select a processed poster image.');
        foreach ($content->captions ?? [] as $id) {
            abort_unless(($first($id)->type ?? null) === 'text/vtt', 422, 'Select a processed WebVTT caption file.');
        }
        abort_if(($clip->has_audio ?? false) && ! (array) ($content->captions ?? []), 422, 'Attach captions for the audio track before publication.');
    }

    public static function brandLogo(object $theme, string $brand): ?string
    {
        if (! isset($theme->logo)) {
            return null;
        }
        $logo = $theme->logo;
        $id = $logo->asset_id ?? null;
        abort_unless(($logo->kind ?? null) === 'image' && is_string($id) && Str::isUuid($id)
            && DB::table('media')->whereBrand($brand)->whereId($id)->whereState('ready')->where('mime', 'like', 'image/%')->exists(),
            422, 'Choose a ready image in this brand for the logo.');

        return $id;
    }

    /**
     * Fill every empty picture where the section uses the built-in artwork: the
     * renderer draws that artwork, so nothing is missing. Returns what to empty again.
     */
    private static function pictured(object $doc): array
    {
        $filled = [];
        $art = (object) ['asset_id' => '00000000-0000-4000-8000-000000000000', 'kind' => 'image', 'decorative' => true];
        self::visit($doc, function ($node) use ($art, &$filled) {
            $c = $node->content ?? null;
            if (! is_object($c)) {
                return;
            }
            $places = ($c->sample_artwork ?? null) !== 'stadium' ? [] : match ($node->type_key ?? '') {
                'hero' => ($node->variant ?? '') === 'text_only' ? [] : [$c],
                'video' => [$c],
                'banner_slider' => $c->slides ?? [],
                'game_showcase', 'image_gallery' => $c->items ?? [],
                default => [],
            };
            // A game with a bundled picture needs no upload.
            if (($node->type_key ?? '') === 'game_showcase' && ! $places && is_array($c->items ?? null)) {
                $places = array_filter($c->items, fn ($item) => is_object($item) && isset($item->game_picture));
            }
            $field = ($node->type_key ?? '') === 'video' ? 'poster' : 'image';
            foreach ($places as $place) {
                if (is_object($place) && ! isset($place->$field)) {
                    $place->$field = $art;
                    $filled[] = [$place, $field];
                }
            }
        });

        return $filled;
    }

    public static function check($kind, $doc, $brand, $strict = false)
    {
        abort_unless(is_object($doc), 422, 'Supply a document.');
        // The schema check also writes default values into the document.
        $filled = $strict && in_array($kind, ['pages', 'modules', 'footers', 'templates'], true) ? self::pictured($doc) : [];
        match ($kind) {
            'settings' => self::schema('brand_settings', $doc, 'BrandSettingsInput'),
            'destinations' => self::schema('destinations', (object) ['version' => 1, 'etag' => 'v1', 'actions' => $doc->actions ?? null]),
            'datasets' => self::schema($strict ? 'dataset_snapshot' : 'dataset_draft', $doc, 'DatasetContent'),
            'form-definitions' => self::schema($strict ? 'form_definition' : 'form_definition_draft', $doc, 'FormDefinitionContent'),
            'modules' => self::schema($strict ? 'module' : 'page_draft', $doc, 'ModuleNode'),
            'footers' => self::schema($strict ? 'footer' : 'page_draft', $doc),
            default => self::schema($strict ? 'page' : 'page_draft', $doc)
        };
        foreach ($filled as [$place, $field]) {
            unset($place->$field);
        }
        if ($strict && $kind === 'datasets') {
            Provider::records($doc);
        }
        if (isset($doc->locales)) {
            abort_unless(in_array($doc->default_locale, $doc->locales), 422, 'Enable default locale.');
        }
        if ($kind === 'settings' && self::brandLogo($doc->theme, $brand) !== null && $strict && ! ($doc->theme->logo->decorative ?? false)) {
            abort_unless(trim($doc->theme->logo->alt->en ?? '') !== '', 422, 'Describe the brand logo.');
        }
        if ($kind === 'footers') {
            abort_if($doc->footer->mode !== 'none', 422, 'A footer cannot attach another footer.');
        }
        $footer = $doc->footer->footer_id ?? $doc->default_footer_id ?? null;
        if ($footer !== null) {
            self::reference($brand, 'footers', $footer);
        }
        $ids = [];
        $count = 0;
        $automatic = 0;
        $guides = [];
        $guideRefs = [];
        $shared = [];
        $walk = function ($nodes, $level = 1, $tabs = false) use (&$shared, &$walk, &$ids, &$count, $strict, $brand, $kind, &$guides, &$guideRefs, &$automatic) {
            foreach ($nodes as $n) {
                abort_if($level > 3 || isset($ids[$n->id]), 422, 'Duplicate node ID or depth exceeds three.');
                $ids[$n->id] = true;
                if ($n->kind === 'shared_module') {
                    $shared[strtolower($n->shared_module_id)] = true;
                    if ($n->mode === 'pinned') {
                        Resolver::pinnedRelease($brand, $n->shared_module_id, $n->revision_id ?? null);
                    }
                }
                if (in_array($n->kind, ['module', 'shared_module', 'promo_widget', 'feature_widget', 'winners_widget'])) {
                    abort_if(++$count > 100, 422, 'Maximum of 100 modules.');
                }
                $type = $n->type_key ?? '';
                if ($tabs && in_array($type, ['popup', 'tabs', 'sticky_actions'])) {
                    abort(422, 'Invalid tab child.');
                }
                if ($kind === 'footers' && in_array($type, ['popup', 'sticky_actions', 'form'])) {
                    abort(422, 'Invalid footer component.');
                }
                if ($strict && $type === 'promotion_collection') {
                    foreach ($n->content->items as $item) {
                        foreach ($item->title as $title) {
                            abort_if(trim($title) === '', 422, 'Provide a visible promotion title.');
                        }
                        if (isset($item->image)) {
                            $image = $item->image;
                            abort_unless($image->kind === 'image' && Str::isUuid($image->asset_id) && DB::table('media')->whereBrand($brand)->whereId($image->asset_id)->whereState('ready')->where('mime', 'like', 'image/%')->exists(), 422, 'Choose a ready promotion image.');
                        }
                    }
                }
                if ($strict && $type === 'icon_navigation') {
                    foreach ($n->content->items as $item) {
                        self::icon($item->icon, $brand);
                        foreach ($item->label as $label) {
                            abort_if(trim($label) === '' || mb_strlen($label) > 40, 422, 'Provide a visible navigation label of up to 40 characters.');
                        }
                        foreach ($item->badge ?? [] as $badge) {
                            abort_if(trim($badge) === '' || mb_strlen($badge) > 16, 422, 'Use up to 16 characters for the navigation badge.');
                        }
                        foreach ($item->line ?? [] as $line) {
                            abort_if(trim($line) === '' || mb_strlen($line) > 60, 422, 'Use up to 60 characters for the line under the name.');
                        }
                        foreach ($item->how_label ?? [] as $word) {
                            abort_if(trim($word) === '' || mb_strlen($word) > 16, 422, 'Use up to 16 characters for the video button.');
                        }
                    }
                }
                if ($type === 'faq') {
                    $c = $n->content;
                    $open = $c->initially_open_ids ?? [];
                    abort_if(array_diff($open, array_column($c->items ?? [], 'id')), 422, 'Unknown initially open question.');
                    abort_if($n->variant === 'single_open' && count($open) > 1, 422, 'Only one FAQ can be open.');
                }
                if ($strict && in_array($type, ['faq', 'step_guide'])) {
                    $faq = $type === 'faq';
                    $rows = $faq ? $n->content->items : $n->content->steps;
                    foreach ($rows as $row) {
                        foreach (($faq ? $row->question : $row->title) as $label) {
                            abort_if(trim($label) === '', 422, 'Enter a question or step title.');
                        }
                        foreach (($faq ? $row->answer : $row->body) as $answer) {
                            $body = '';
                            self::visit($answer, function ($token) use (&$body) {
                                if (($token->type ?? null) === 'text') {
                                    $body .= $token->text;
                                }
                            });
                            abort_if(trim($body) === '' || mb_strlen($body) > 10000, 422, 'Supply meaningful text of up to 10,000 characters.');
                        }
                    }
                }
                if ($strict && $type) {
                    $c = $n->content;
                    if ($type === 'hero' || $type === 'banner_slider') {
                        foreach ($type === 'hero' ? [$c] : $c->slides as $banner) {
                            abort_if($n->variant !== 'text_only' && ! isset($banner->image) && ! isset($c->sample_artwork), 422, 'Choose a picture for the banner, or its text-only layout.');
                            foreach ([$banner->headline ?? [], ...array_column($banner->buttons, 'label')] as $translation) {
                                foreach ($translation as $text) {
                                    abort_if(trim($text) === '', 422, 'Enter a headline and label each button.');
                                }
                            }
                            foreach ([$banner->image ?? null, $banner->mobile_image ?? null] as $image) {
                                if (! $image) {
                                    continue;
                                }
                                abort_unless($image->kind === 'image' && Str::isUuid($image->asset_id) && DB::table('media')->whereBrand($brand)->whereId($image->asset_id)->whereState('ready')->where('mime', 'like', 'image/%')->exists(), 422, 'Choose a ready image for this banner.');
                                if (! ($image->decorative ?? false)) {
                                    abort_unless((array) ($image->alt ?? []), 422, 'Describe the artwork or mark it as decorative.');
                                    foreach ($image->alt ?? [] as $alt) {
                                        abort_if(trim($alt) === '', 422, 'Describe the artwork or mark it as decorative.');
                                    }
                                }
                            }
                        }
                    }
                    if (in_array($type, ['tournament_showcase', 'game_showcase', 'image_gallery', 'app_download'])) {
                        $games = $type === 'game_showcase';
                        $gallery = $type === 'image_gallery';
                        $rows = $games || $gallery ? $c->items : [$c];
                        $images = [];
                        foreach ($rows as $row) {
                            foreach ($row->title ?? [] as $title) {
                                abort_if(trim($title) === '', 422, 'Provide a visible showcase title.');
                            }
                            abort_unless(! isset($row->game_picture) || self::bundled($row->game_picture), 422, 'Select a game picture from the list.');
                            if (isset($row->image)) {
                                $image = $row->image;
                                abort_unless($image->kind === 'image' && Str::isUuid($image->asset_id), 422, 'Select showcase artwork.');
                                if (! ($image->decorative ?? false)) {
                                    abort_unless((array) ($image->alt ?? []), 422, 'Describe the image or mark it decorative.');
                                    foreach ($image->alt as $alt) {
                                        abort_if(trim($alt) === '', 422, 'Describe the image or mark it decorative.');
                                    }
                                }
                                $images[$image->asset_id] = true;
                            }
                        }
                        if ($images) {
                            $artwork = DB::table('media')->whereBrand($brand)->whereIn('id', array_keys($images))
                                ->whereState('ready')->where('mime', 'like', 'image/%')->get();
                            abort_if(count($artwork) !== count($images), 422, 'Choose ready showcase images.');
                            foreach ($artwork as $asset) {
                                abort_if(($games || $gallery || $type === 'app_download') && trim(json_decode($asset->metadata)->rights ?? '') === '', 422, 'Record artwork rights in Media before publication.');
                            }
                        }
                        foreach ($c->prizes ?? [] as $prize) {
                            foreach ($prize->label as $label) {
                                abort_if(trim($label) === '', 422, 'Provide a visible prize label.');
                            }
                        }
                    }
                    if ($type === 'step_guide') {
                        $guides[] = $n->id;
                    }
                    $labels = match ($type) {
                        'countdown' => [$c->title, $c->ended_text],
                        'video', 'leaderboard', 'results_feed', 'agent_directory' => [$c->title],
                        'location_directory' => [$c->title, ...array_column($c->locations, 'name'), ...array_column($c->locations, 'address')],
                        'form' => [$c->title, $c->submit_label, $c->success_message, ...array_column($c->fields, 'label')],
                        'statistics' => [...array_column($c->metrics, 'label'), ...array_column($c->metrics, 'source_label')],
                        'tabs' => array_column($c->tabs, 'label'),
                        'comparison_table' => [...array_column($c->columns, 'label'), ...array_column($c->rows, 'label')],
                        'app_download' => [$c->title, $c->platform_label],
                        'legal' => array_column($c->links, 'label'),
                        'popup' => [$c->title, ...array_column($c->buttons, 'label')],
                        'sticky_actions' => array_column($c->items, 'label'),
                        'announcement' => array_column($c->messages, 'text'),
                        'support_panel' => [$c->heading, ...array_column($c->channels, 'label')],
                        'social_strip' => array_column($c->channels, 'label'),
                        default => [],
                    };
                    foreach ($labels as $label) {
                        foreach ($label as $text) {
                            abort_if(trim($text) === '', 422, 'Provide visible text.');
                        }
                    }
                    if (in_array($type, ['support_panel', 'social_strip'], true)) {
                        foreach ($c->channels as $channel) {
                            if (isset($channel->icon)) {
                                self::icon($channel->icon, $brand);
                            }
                        }
                    }
                    if ($type === 'video') {
                        self::video($c, $brand);
                    }
                    if (in_array($type, ['legal', 'app_download', 'popup'])) {
                        foreach (($type !== 'app_download' ? $c->body : ($c->instructions ?? [])) as $translation) {
                            $text = '';
                            self::visit($translation, function ($token) use (&$text) {
                                if (($token->type ?? null) === 'text') {
                                    $text .= $token->text;
                                }
                            });
                            abort_if(trim($text) === '' || mb_strlen($text) > 10000, 422, 'Supply meaningful text of up to 10,000 characters.');
                        }
                    }
                    if ($type === 'rich_text') {
                        if (isset($c->icon)) {
                            self::icon($c->icon, $brand);
                        }
                        foreach ($c->body as $translation) {
                            $text = '';
                            self::visit($translation, function ($token) use (&$text) {
                                if (($token->type ?? null) === 'text') {
                                    $text .= $token->text;
                                }
                            });
                            abort_if(trim($text) === '' || mb_strlen($text) > 20000, 422, 'Provide up to 20,000 characters of meaningful text.');
                        }
                    }
                    if ($type === 'payment_actions') {
                        foreach ($c->actions_list as $item) {
                            foreach ($item->label as $label) {
                                abort_if(trim($label) === '', 422, 'Label each account action.');
                            }
                            if (isset($item->icon)) {
                                self::icon($item->icon, $brand);
                            }
                        }
                        $guideRefs = array_merge($guideRefs, array_column($c->actions_list, 'guide_module_id'));
                    }
                    if ($type === 'sticky_actions') {
                        foreach ($c->items as $item) {
                            if (isset($item->icon)) {
                                self::icon($item->icon, $brand);
                            }
                        }
                    }
                    if ($type === 'popup' && $c->trigger !== 'manual') {
                        abort_if(++$automatic > 1, 422, 'Only one automatic popup is allowed.');
                    }
                    if ($type === 'countdown') {
                        abort_unless(in_array($c->timezone, timezone_identifiers_list()), 422, 'Choose a valid time zone.');
                    }
                    if ($type === 'banner_slider') {
                        abort_unless($c->show_arrows, 422, 'Slider arrows are required.');
                    }
                    if ($type === 'announcement' && $n->variant === 'dismissible') {
                        abort_unless($c->dismissible, 422, 'Enable dismissal.');
                    }
                    if ($type === 'app_download' && $n->variant === 'qr') {
                        abort_unless($c->show_qr, 422, 'Enable QR.');
                    }
                    if (in_array($type, ['leaderboard', 'results_feed', 'agent_directory'], true)) {
                        abort_unless(isset($c->dataset_id) || ($n->data_source->mode ?? null) === 'connector', 422, 'Select a manual dataset.');
                    }
                    if ($type === 'statistics' && ($n->data_source->mode ?? 'manual') === 'manual') {
                        foreach ($c->metrics as $metric) {
                            abort_unless(isset($metric->manual_value, $metric->observed_at) && strtotime($metric->observed_at) <= now()->timestamp, 422, 'Record a value and its actual observation time.');
                        }
                    }
                    if ($type === 'leaderboard' && isset($c->period_starts_at,$c->period_ends_at)) {
                        abort_if(strtotime($c->period_starts_at) >= strtotime($c->period_ends_at), 422, 'Ranking period must end after it starts.');
                    }
                    if ($type === 'comparison_table') {
                        foreach ($c->rows as $row) {
                            foreach ($row->cells as $cell) {
                                foreach ($cell as $value) {
                                    abort_if(trim($value) === '', 422, 'Enter a comparison value or explicitly label it unknown.');
                                }
                            }
                            abort_if(count($row->cells) !== count($c->columns), 422, 'Column count mismatch.');
                        }
                    }
                    if ($type === 'location_directory') {
                        foreach ($c->locations as $loc) {
                            abort_if(isset($loc->latitude) !== isset($loc->longitude), 422, 'Provide both coordinates.');
                        }
                    }
                    if ($type === 'tabs') {
                        $actual = array_column($n->children ?? [], 'id');
                        $refs = array_merge(...array_column($c->tabs, 'child_ids'));
                        sort($actual);
                        sort($refs);
                        abort_if($refs !== $actual || ! in_array($c->initial_tab_id, array_column($c->tabs, 'id')), 422, 'Assign each child to one tab and choose an initial tab.');
                    }
                }
                $walk($n->children ?? [], $level + 1, $tabs || $type === 'tabs');
            }
        };
        $walk($kind === 'modules' ? [$doc] : ($doc->nodes ?? []));
        if ($shared) {
            $keys = array_keys($shared);
            abort_unless(collect($keys)->every(fn ($key) => Str::isUuid($key))
                && DB::table('documents')->whereBrand($brand)->whereKind('modules')
                    ->whereArchived(false)->whereIn('id', $keys)->count() === count($keys),
                422, 'Choose available modules in this brand.');
        }
        if ($strict) {
            abort_if(array_diff($guideRefs, $guides), 422, 'Guide must reference a step guide in this document.');
        }
        self::visit($doc, function ($o) use ($brand, $strict) {
            if ($strict) {
                foreach ($o as $field => $items) {
                    if (! is_array($items)) {
                        continue;
                    }
                    foreach (['id', 'key'] as $property) {
                        $values = array_column($items, $property);
                        abort_if(count($values) !== count(array_unique($values)), 422, 'Duplicate '.$property.' in '.$field.'.');
                    }
                }
            }
            if (isset($o->dataset_id)) {
                self::reference($brand, 'datasets', $o->dataset_id);
            }
            if (isset($o->form_definition_id)) {
                self::reference($brand, 'form-definitions', $o->form_definition_id);
            }
            if (($o->type ?? null) === 'download' && isset($o->payload->asset_id)) {
                $asset = $o->payload->asset_id;
                self::reference($brand, 'media', $asset);
                $variants = json_decode(DB::table('media')->whereBrand($brand)->whereId($asset)->value('variants'));
                abort_unless(collect($variants)->contains(fn ($v) => $asset.'_'.$v->file === ($o->payload->variant_id ?? null)), 422, 'Choose a variant of this asset.');
            }
            if (isset($o->payload->page_public_id)) {
                self::reference($brand, 'pages', $o->payload->page_public_id);
            }
            if (isset($o->captions)) {
                foreach ($o->captions as $caption) {
                    self::reference($brand, 'media', $caption);
                }
            }
            if (isset($o->asset_id)) {
                self::reference($brand, 'media', $o->asset_id);
            }
            if (isset($o->starts_at,$o->ends_at)) {
                abort_if(strtotime($o->starts_at) >= strtotime($o->ends_at), 422, 'End must follow start.');
            }
            if (isset($o->payload->url)) {
                abort_unless(SiteLink::valid($o->payload->url), 422, 'Use HTTPS without credentials, or a short link such as /en/promotions.');
            }
            if (isset($o->actions)) {
                abort_if(count(array_unique(array_column($o->actions, 'id'))) !== count($o->actions), 422, 'Duplicate destination key.');
            }
        });
    }

    public static function reference($brand, $kind, $id)
    {
        $q = $kind === 'media' ? DB::table('media')->whereState('ready') : DB::table('documents')->whereKind($kind)->whereArchived(false);
        abort_unless(Str::isUuid($id) && $q->whereBrand($brand)->whereId($id)->exists(), 422, "Choose available $kind in this brand.");
    }

    public static function visit($value, $cb)
    {
        if (is_object($value)) {
            $cb($value);
        }
        if (is_object($value) || is_array($value)) {
            foreach ($value as $v) {
                self::visit($v, $cb);
            }
        }
    }
}
