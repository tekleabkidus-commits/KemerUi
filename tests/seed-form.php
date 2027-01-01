<?php

// This file runs inside the guarded local seed-families.php process.

config(['cms.forms' => true]);
$definition = $load('forms/definition_draft')->document;
$form = $save('form-definitions', $definition);
$release($form);
$node = $load('modules/M26_form_bound_to_definition');
$node->content->form_definition_id = $form->id;
$node->actions = $load('modules/M26_form')->actions;
$node->actions[0]->id = $node->content->privacy_action;
if (($group ?? null) === 'contacts') {

    return;
}
$node->variant = $argv[2] ?? 'stacked';
ensureFixture(in_array($node->variant, ['stacked', 'two_column', 'compact'], true), 'Invalid form layout');
$page = $load('page_shared_bindings');
$page->nodes = [$node];
$page->locales = ['en'];
$page->settings->locale_fallback->enabled = true;
$item = $save('pages', $page);
$release($item);
echo json_encode(['id' => $item->id, 'form' => $form->id]);
