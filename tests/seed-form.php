<?php

// This file runs inside the guarded local seed-families.php process.

config(['cms.forms' => true]);
$definition = $load('forms/definition_draft')->document;
$definition->fields[0]->label->am = "መልዕክት";
$definition->fields[1]->label->am = "ርዕስ";
$definition->success_message->am = "ተቀብለናል";
$definition->consent->label->am = 'እስማማለሁ';
$definition->fields[1]->options[0]->label->am = 'አጠቃላይ';
$definition->fields[1]->options[1]->label->am = 'ቴክኒካዊ';
$form = $save('form-definitions', $definition);
$release($form);
$node = $load('modules/M26_form_bound_to_definition');
$node->content->form_definition_id = $form->id;
$node->content->fields[1]->options[0]->am = 'አጠቃላይ';
$node->content->fields[1]->options[1]->am = 'ቴክኒካዊ';
$node->content->fields[1]->label->am = 'ርዕስ';
$node->content->submit_label->am = 'ላክ';
$node->content->success_message->am = 'ተቀብለናል';
$node->actions = $load('modules/M26_form')->actions;
$node->actions[0]->id = $node->content->privacy_action;
if (($group ?? null) === 'contacts') {
    $node->content->title->am = 'አስተያየት';
    $node->content->fields[0]->label->am = 'መልዕክት';
    $node->actions[0]->label->am = 'ግላዊነት';

    return;
}
$node->variant = $argv[2] ?? 'stacked';
ensureFixture(in_array($node->variant, ['stacked', 'two_column', 'compact'], true), 'Invalid form layout');
$page = $load('page_shared_bindings');
$page->nodes = [$node];
$page->locales = ['en', 'am'];
$page->settings->locale_fallback->enabled = true;
$item = $save('pages', $page);
$release($item);
echo json_encode(['id' => $item->id, 'form' => $form->id]);
