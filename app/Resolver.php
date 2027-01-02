<?php

namespace App;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Ramsey\Uuid\Uuid;

class Resolver
{
    /** The key of a button whose link nobody has chosen yet. It is shown, but it cannot be pressed. */
    public const UNLINKED = 'choose_destination';

    private array $deps = [];

    private array $frozen = [];

    // Keep these editorial details in the private manifest only.
    public function bindings()
    {
        $bindings = $this->frozen;
        foreach ($this->entries as $id => $e) {
            if (isset($this->deps[$id]) || in_array($e->kind, ['settings', 'destinations'])) {
                $bindings[$e->revision] = self::binding($e);
            }
        }

        return array_values($bindings);
    }

    private static function binding($e)
    {
        return ['id' => $e->id, 'kind' => $e->kind, 'name' => $e->name, 'revision' => $e->revision, 'version' => $e->version];
    }

    private array $media = [];

    private array $datasets = [];

    private array $forms = [];

    private array $actions = [];

    private array $used = [];

    private array $targets = [];

    private int $count = 0;

    private ?array $websites = null;

    public function __construct(private string $brand, private array $entries, private bool $preview = false) {}

    public static function manifest($brand, $release): array
    {
        if (! $release) {
            return [];
        }
        abort_unless(Str::isUuid($release), 422, 'Invalid release.');
        $json = DB::table('releases')->whereBrand($brand)->whereId($release)->value('manifest');
        abort_unless($json, 422, 'Unknown release.');

        return (array) English::only(json_decode($json));
    }

    public static function pinnedRelease(string $brand, string $module, $revision): string
    {
        abort_unless(Str::isUuid($revision), 422, 'Select a published module revision.');
        // Older studio drafts stored the containing release instead of the revision.
        $rows = DB::table('releases')->whereBrand($brand)->whereRaw("manifest -> ? ->> 'kind' = 'modules'", [$module]);
        $release = (clone $rows)->whereRaw("manifest -> ? ->> 'revision' = ?", [$module, $revision])
            ->oldest()->orderBy('id')->value('id') ?? $rows->whereId($revision)->value('id');
        abort_unless($release, 422, 'Unknown module revision.');

        return $release;
    }

    public static function entry($doc)
    {
        return (object) ['id' => $doc->id, 'kind' => $doc->kind, 'name' => $doc->name, 'version' => $doc->version, 'revision' => (string) Str::uuid(), 'document' => $doc->document, 'deps' => [], 'pinned' => false];
    }

    private function dependency($id, $kind)
    {
        $entry = $this->entries[$id] ?? null;
        abort_unless($entry && $entry->kind === $kind, 422, "Publish the selected $kind first.");
        $this->deps[$id] = $entry->revision;

        return $entry;
    }

    private function asset($id)
    {
        if (isset($this->media[$id])) {
            return;
        }
        Contract::reference($this->brand, 'media', $id);
        $this->media[$id] = json_decode(DB::table('media')->whereId($id)->whereBrand($this->brand)->value('variants'));
    }

    /** How many buttons in this document still wait for a link. */
    public static function unlinked($document): int
    {
        $count = 0;
        Contract::visit($document, function ($o) use (&$count) {
            foreach ($o as $field => $value) {
                $count += (int) ($value === self::UNLINKED && self::actionField((string) $field));
            }
        });

        return $count;
    }

    public static function actionField(string $field): bool
    {
        return $field !== 'expiry_action' && preg_match('/(^action$|^action_id$|_action$|_action_id$|^action_ref$)/', $field);
    }

    private function inspect($o, $locales, $actions)
    {
        if (isset($o->asset_id)) {
            $this->asset($o->asset_id);
        }
        foreach ($o->captions ?? [] as $id) {
            $this->asset($id);
        }
        if ($this->preview) {
            return;
        }
        foreach ($o as $k => $id) {
            if (! is_string($id) || ! self::actionField($k)) {
                continue;
            }
            if ($id === self::UNLINKED) {
                abort_if($k === 'privacy_action', 422, 'Choose the privacy link of the form.');

                continue;
            }
            $a = $actions[$id] ?? null;
            // A registry alias and its concrete target are both needed by the
            // renderer. An inline action with the same key shadows the alias.
            if ($a && ($this->actions[$id] ?? null) === $a) {
                $this->used[$id] = $a;
            }
            if (($a->type ?? null) === 'brand_destination') {
                $dest = $a->payload->destination_key;
                $a = $this->actions[$dest] ?? null;
                if ($a) {
                    $this->used[$dest] = $a;
                }
            }
            abort_unless($a && in_array($a->type, ['open_url', 'open_page', 'telegram', 'scroll_to', 'open_dialog', 'download']), 422, "Resolve destination: $id");
            abort_if(($a->target ?? '') === 'host', 422, 'No approved host adapter.');
            if ($a->type === 'open_url' && SiteLink::short($a->payload->url ?? null)) {
                abort_unless($this->preview || $this->websites(), 422, 'The link '.$a->payload->url.' needs your website. Add it under Share, Allowed websites, and publish again.');
            }
            if ($k === 'download_action' && ($o->show_qr ?? false)) {
                abort_unless($a->type === 'open_url' && SiteLink::valid($a->payload->url ?? null), 422, 'Choose a public HTTPS link or a short link for QR delivery.');
            }
            if ($a->type === 'open_page') {
                $page = $this->dependency($a->payload->page_public_id, 'pages')->document;
                abort_unless(self::pageAvailable($a, $page), 422, "Unavailable page delivery mode or locale: $id");
            }
            if ($a->type === 'download') {
                $this->asset($a->payload->asset_id);
            }
            if (in_array($a->type, ['scroll_to', 'open_dialog'])) {
                $this->targets[$a->type.'.'.$a->payload->node_id] = $a;
            }
        }
    }

    /** The websites that may show this brand. */
    private function websites(): array
    {
        return $this->websites ??= json_decode(DB::table('brands')->whereId($this->brand)->value('origins') ?? '[]');
    }

    public static function pageAvailable(object $action, object $page): bool
    {
        $mode = ($action->target ?? '') === 'embed' ? 'embed' : 'standalone';
        $locale = $action->payload->locale ?? null;

        return ($page->settings->delivery->$mode ?? true) && (! $locale || in_array($locale, $page->locales, true));
    }

    public static function nodeAvailable(object $action, object $document, ?object $footer = null, ?int $at = null, ?string $locale = null, ?string $band = null): bool
    {
        $matches = [];
        $walk = function ($nodes, $enabled = true) use (&$walk, $action, &$matches, $at, $locale, $band) {
            foreach ($nodes as $node) {
                $visible = $enabled && ($node->visibility->enabled ?? true);
                if ($at !== null) {
                    $v = $node->visibility ?? null;
                    $visible = $visible && (! isset($v->starts_at) || strtotime($v->starts_at) <= $at)
                        && (! isset($v->ends_at) || strtotime($v->ends_at) > $at)
                        && (! isset($v->locales) || in_array($locale, $v->locales, true))
                        && (! isset($v->devices) || in_array($band, $v->devices, true))
                        && ($node->responsive->$band->visible ?? true);
                }
                if (($node->id ?? null) === $action->payload->node_id) {
                    $matches[] = $visible && ($action->type !== 'open_dialog' || ($node->type_key ?? '') === 'popup');
                }
                $walk($node->children ?? [], $visible);
            }
        };
        $walk($document->nodes ?? [$document]);
        $walk($footer->nodes ?? []);

        return $matches === [true];
    }

    // A second projection needs its own artifact key. Rebuilding the same
    // ordered composition must keep that key stable even as scores change.
    private function projectionKey(string $source): string
    {
        $position = 1;
        do {
            $key = Uuid::uuid5($this->brand, 'projection/'.$source.'/'.$position++)->toString();
        } while (isset($this->datasets[$key]) || isset($this->entries[$key]));

        return $key;
    }

    private function dataset($node, $data)
    {
        $c = $node->content;
        $id = $c->dataset_id;
        if ($data->kind === 'results') {
            $rows = [];
            foreach ($data->records as $record) {
                $row = clone $record;
                if ($c->identity_display === 'masked_identifier') {
                    abort_unless(trim($row->masked_identifier ?? '') !== '' && preg_match('/[*•]/u', $row->masked_identifier), 422, 'Provide an approved masked identifier.');
                    unset($row->public_alias);
                } else {
                    unset($row->masked_identifier);
                }
                if ($c->show_amount) {
                    abort_unless(isset($row->amount,$row->currency), 422, 'Supply both result amount and currency.');
                } else {
                    unset($row->amount,$row->currency);
                }
                $rows[] = $row;
            }
            $data = (object) ['kind' => 'results', 'records' => $rows];
        }
        // A single page may show different public projections of the same snapshot.
        // Only rewrite the expanded artifact binding. The authoring ID stays intact.
        if (isset($this->datasets[$id]) && $this->datasets[$id] != $data) {
            $node->content = clone $c;
            $node->content->dataset_id = $id = $this->projectionKey($id);
        }
        $this->datasets[$id] = $data;
    }

    private function expand($nodes, $locales, $level = 1, $path = [], $tabs = false)
    {
        foreach ($nodes as $i => $n) {
            abort_if($level > 3, 422, 'Expanded depth exceeded.');
            if ($n->kind === 'shared_module') {
                $id = $n->shared_module_id;
                abort_if(in_array($id, $path), 422, 'Shared module cycle.');
                if ($n->mode === 'pinned') {
                    $past = self::manifest($this->brand, self::pinnedRelease($this->brand, $id, $n->revision_id));
                    $e = $past[$id] ?? null;
                    abort_unless($e && $e->kind === 'modules', 422, 'Invalid pinned module revision.');
                    $resolver = new self($this->brand, $past, $this->preview);
                    $resolver->actions = $this->actions;
                    foreach ($past as $x) {
                        if ($x->kind === 'destinations') {
                            $resolver->actions = array_column($x->document->actions, null, 'id');
                        }
                    }
                    $node = $resolver->expand([$e->document], $locales, $level, [...$path, $id], $tabs)[0];
                    $this->targets += $resolver->targets;
                    // Resolve aliases against the frozen registry, never against
                    // the brand's current destination with the same name.
                    $local = array_replace($resolver->used, array_column($node->actions ?? [], null, 'id'));
                    foreach ($local as $key => $action) {
                        if ($action->type === 'brand_destination' && isset($resolver->used[$action->payload->destination_key])) {
                            $local[$key] = clone $resolver->used[$action->payload->destination_key];
                            $local[$key]->id = $key;
                        }
                    }
                    $node->actions = array_values($local);
                    $this->frozen[$e->revision] = self::binding($e);
                    foreach ($resolver->bindings() as $binding) {
                        $this->frozen[$binding['revision']] = $binding;
                    }
                    $this->count += $resolver->count;
                    $this->media += $resolver->media;
                    // One dataset ID can occur at several historical revisions.
                    // A pinned subtree must never display an earlier sibling's rows.
                    foreach ($resolver->datasets as $source => $data) {
                        $binding = $source;
                        if (isset($this->datasets[$source]) && $this->datasets[$source] != $data) {
                            $binding = $this->projectionKey($source);
                            Contract::visit($node, function ($child) use ($source, $binding) {
                                if (($child->content->dataset_id ?? null) === $source) {
                                    $child->content = clone $child->content;
                                    $child->content->dataset_id = $binding;
                                }
                            });
                        }
                        $this->datasets[$binding] = $data;
                    }
                    foreach ($resolver->forms as $formId => $binding) {
                        $this->bindForm($formId, $binding);
                    }
                } else {
                    $e = $this->dependency($id, 'modules');
                    $node = $this->expand([clone $e->document], $locales, $level, [...$path, $id], $tabs)[0];
                }
                $node->id = $n->id;
                $nodes[$i] = $node;
                abort_if($this->count > 100, 422, 'Expanded module limit exceeded.');

                continue;
            }
            $n = clone $n;
            $nodes[$i] = $n;
            if (in_array($n->kind, ['promo_widget', 'feature_widget', 'winners_widget'], true)) {
                // Only the place is published. The widget itself always shows the brand's codes or its feature of this moment.
                $n->brand = $this->brand;

                continue;
            }
            $type = $n->type_key ?? '';
            if ($type) {
                abort_if(++$this->count > 100, 422, 'Expanded module limit exceeded.');
                abort_if($tabs && in_array($type, ['tabs', 'popup', 'sticky_actions']), 422, 'Invalid tab child.');
                $a = array_column($n->actions ?? [], null, 'id') + $this->actions;
                $c = $n->content;
                Contract::visit($c, fn ($o) => $this->inspect($o, $locales, $a));
                if (! $this->preview) {
                    abort_if(($n->data_source->mode ?? '') === 'connector' || ($c->scope ?? '') === 'host' || ($c->source_kind ?? '') === 'provider' || isset($c->map_provider_id), 422, 'External integration is not configured.');
                }
                // A private snapshot can present a published manual dataset.
                // Apply the same projection as live delivery, never a draft source.
                if (isset($c->dataset_id) && (! $this->preview || isset($this->entries[$c->dataset_id]))) {
                    $data = $this->dependency($c->dataset_id, 'datasets')->document;
                    abort_if($data->kind !== (['leaderboard' => 'leaderboard', 'results_feed' => 'results', 'agent_directory' => 'agents'][$type] ?? null), 422, 'Dataset type mismatch.');
                    Contract::visit($data, fn ($o) => $this->inspect($o, $locales, $a));
                    $nodes[$i] = $n = clone $n;
                    $this->dataset($n, $data);
                }
                if (! $this->preview || isset($this->entries[$c->form_definition_id ?? ''])) {
                    if (isset($c->form_definition_id)) {
                        $form = $this->dependency($c->form_definition_id, 'form-definitions');
                        abort_if($form->document->privacy_action_id !== $c->privacy_action, 422, 'Privacy destination mismatch.');
                        abort_unless($this->preview || config('cms.forms'), 422, 'Enable forms after privacy review.');
                        abort_if(count($c->fields) !== count($form->document->fields), 422, 'Form fields changed.');
                        foreach ($form->document->fields as $j => $field) {
                            $f = $c->fields[$j];
                            abort_if($field->key !== $f->key || $field->input_type !== $f->input_type || $field->required !== $f->required || count($field->options) !== count($f->options), 422, 'Rebind the form definition.');
                        }
                        $this->bindForm($form->id, (object) ['revision' => $form->revision, 'document' => $form->document]);
                    }
                }
            }
            if (isset($n->children)) {
                $n->children = $this->expand($n->children, $locales, $level + 1, $path, $tabs || $type === 'tabs');
            }
        }

        return $nodes;
    }

    private function bindForm($id, $binding)
    {
        abort_if(isset($this->forms[$id]) && $this->forms[$id]->revision !== $binding->revision, 422, 'One page cannot mix multiple revisions of the same form.');
        $this->forms[$id] = $binding;
    }

    public function build($entry)
    {
        $kind = $entry->kind;
        $d = clone $entry->document;
        Contract::check($kind, $d, $this->brand, ! $this->preview);
        $settings = null;
        foreach ($this->entries as $e) {
            if ($e->kind === 'settings') {
                $settings = $e->document;
            }
            if ($e->kind === 'destinations') {
                $this->actions = array_column($e->document->actions, null, 'id');
            }
        }
        if (! $settings) {
            $settings = Studio::defaults();
        }
        // Brand artwork is opt-in and uses the same immutable media inventory
        // as module artwork. A settings preview may be newer than the live
        // settings entry, so collect its candidate reference explicitly.
        $brandTheme = ($kind === 'settings' ? $d : $settings)->theme ?? (object) [];
        if (($logo = Contract::brandLogo($brandTheme, $this->brand)) !== null) {
            $this->asset($logo);
        }
        if ($kind === 'settings' && $d->default_footer_id) {
            $this->dependency($d->default_footer_id, 'footers');
        }
        $footer = null;
        if (in_array($kind, ['pages', 'modules', 'footers'])) {
            $locales = $d->locales ?? $settings->locales;
            abort_if(array_diff($locales, $settings->locales), 422, 'Enable these languages on the brand.');
            if ($kind === 'modules') {
                $d = $this->expand([$d], $locales, 1, [$entry->id])[0];
            } else {
                $d->nodes = $this->expand($d->nodes, $locales, 1, [$entry->id]);
                if ($kind === 'pages' && $d->footer->mode !== 'none') {
                    $fid = $d->footer->mode === 'selected' ? $d->footer->footer_id : $settings->default_footer_id;
                    // A brand without a standard footer simply has none.
                    if ($fid) {
                        $footer = clone $this->dependency($fid, 'footers')->document;
                        $footer->nodes = $this->expand($footer->nodes, $locales);
                    }
                }
            }
        }

        // A shared reference can introduce an otherwise forbidden component
        // into a standard footer, including after a later module update.
        if ($kind === 'footers' || $footer) {
            Contract::visit(($footer ?? $d)->nodes, function ($node) {
                abort_if(in_array($node->type_key ?? null, ['popup', 'sticky_actions', 'form'], true), 422, 'Invalid footer component.');
            });
        }
        if ($kind === 'pages' && ! $this->preview) {
            $bars = [];
            Contract::visit($d->nodes, function ($node) use (&$bars) {
                if (($node->type_key ?? null) === 'sticky_actions' && ($node->visibility->enabled ?? true)) {
                    $edge = $node->variant === 'top' ? 'top' : 'bottom';
                    abort_if(isset($bars[$edge]), 422, 'Only one sticky bar per edge.');
                    $bars[$edge] = true;
                }
            });
        }
        if (in_array($kind, ['pages', 'modules'])) {
            foreach ($this->targets as $action) {
                abort_unless(self::nodeAvailable($action, $d, $footer), 422, 'Missing, disabled, ambiguous or incompatible target node: '.$action->payload->node_id);
            }
        }

        $snapshot = (object) ['document' => $d, 'settings' => $settings, 'footer' => $footer, 'actions' => array_values($this->preview ? $this->actions : $this->used), 'media' => $this->media, 'datasets' => $this->datasets, 'forms' => $this->forms, 'revision' => $entry->revision, 'deps' => $this->deps, 'renderer_version' => 'kemer-1'];

        return $snapshot;
    }
}
