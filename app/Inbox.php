<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class Inbox
{
    public function index($brand)
    {
        Scope::check($brand, 'inbox');
        Scope::audit($brand, 'inbox.read', $brand);

        $q = DB::table('submissions')->whereBrand($brand)->where('expires', '>', now())->select(['id', 'form', 'created_at', 'expires', 'body', 'status', 'version']);
        request()->validate(['status' => 'sometimes|in:new,reviewed,closed']);
        if (request()->filled('status')) $q->whereStatus(request()->status);
        $decode = function ($s) {
            $s->body = json_decode(decrypt($s->body, false));
            $s->etag = '"v'.$s->version.'"';

            return $s;
        };

        return request()->has('page') ? StudioList::window($q, 'submissions', $decode) : $q->latest()->limit(100)->get()->map($decode);
    }

    public function submit(Request $r, $id)
    {
        abort_unless(config('cms.forms'), 403, 'Forms are disabled.');
        abort_unless($r->isJson(), 415, 'Send application/json.');
        abort_if(strlen($r->getContent()) > 65536, 413);
        $body = json_decode($r->getContent());
        Contract::schema('form_submission', $body);
        $doc = DB::table('documents')->whereId($id)->whereKind('form-definitions')->first();
        abort_unless($doc, 404);
        abort_if($doc->disabled || $doc->archived, 410);
        $b = DB::table('brands')->whereId($doc->brand)->first();
        $manifest = Resolver::manifest($b->id, $b->live);
        $entry = $manifest[$id] ?? null;
        abort_unless($entry && $entry->kind === 'form-definitions', 409, 'Form is no longer available.');
        $definition = $entry->document;
        $consumer = null;
        $visibility = null;
        if ($entry->revision !== $body->form_revision_id) {
            [$definition, $consumer, $visibility] = $this->retainedDefinition($manifest, $id, $body->form_revision_id, $definition);
        }
        if ($definition->consent->mode === 'required_checkbox') {
            abort_unless($body->consent ?? false, 422, 'Consent required.');
        }
        $fields = (array) $body->fields;
        abort_if(array_diff(array_keys($fields), array_column($definition->fields, 'key')), 422, 'Unexpected fields.');
        $errors = [];
        foreach ($definition->fields as $f) {
            $v = $fields[$f->key] ?? null;
            if (! $f->required && ($v === null || $v === '')) {
                continue;
            }
            $ok = match ($f->input_type) {
                'checkbox' => is_bool($v) && (! $f->required || $v),
                'select' => in_array($v, array_column($f->options, 'key'), true),
                'email' => is_string($v) && filter_var($v, FILTER_VALIDATE_EMAIL),
                default => is_string($v) && trim($v) !== ''
            };
            if (! $ok || is_string($v) && mb_strlen($v) > ($f->max_length ?? 5000)) {
                $errors['fields.'.$f->key] = ['Review this field.'];
            }
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }
        $key = $body->submission_id;
        abort_if($r->header('Idempotency-Key') !== $key, 400);
        // No object reads while holding these locks. Serialize acceptance
        // with release switches, form suspension and page withdrawal.
        return DB::transaction(function () use ($b, $consumer, $visibility, $id, $body, $key, $definition) {
            $brand = DB::table('brands')->whereId($b->id)->sharedLock()->firstOrFail();
            abort_if($brand->live !== $b->live || $brand->archived_at, 409, 'Release changed. Reload.');
            $active = fn ($target) => DB::table('documents')->whereBrand($b->id)->whereId($target)
                ->whereArchived(false)->whereDisabled(false)->sharedLock()->first();
            abort_unless($active($id), 410);
            abort_if($consumer && (! $active($consumer) || ! $this->visible($visibility)), 409, 'Form is no longer available.');
            DB::table('submissions')->insertOrIgnore(['id' => Str::uuid(), 'brand' => $b->id, 'form' => $id, 'revision' => $body->form_revision_id, 'request_key' => $key, 'body' => encrypt(json_encode($body), false), 'expires' => now()->addDays($definition->retention_days)]);
            $saved = DB::table('submissions')->whereForm($id)->whereRequestKey($key)->first();
            // JSON member order is insignificant, but numeric-looking
            // strings and boolean answers are distinct submissions.
            abort_if($this->canonical(json_decode(decrypt($saved->body, false))) !== $this->canonical($body), 409, 'Duplicate key with changed fields.');

            return response()->json(['receipt_id' => $saved->id, 'received_at' => date(DATE_ATOM, strtotime($saved->created_at)), 'status' => 'accepted'], 202);
        });
    }

    private function canonical(object $data): array
    {
        $values = (array) $data;
        ksort($values);
        foreach ($values as $key => $value) {
            if (is_object($value)) {
                $values[$key] = $this->canonical($value);
            }
        }

        return $values;
    }

    private function visible(?object $visibility): bool
    {
        $time = now();

        return ($visibility->enabled ?? true) && (! isset($visibility->starts_at) || $time->gte($visibility->starts_at))
            && (! isset($visibility->ends_at) || $time->lt($visibility->ends_at));
    }

    // Only an active public artifact may authorize an older version. History alone is insufficient.
    private function retainedDefinition($manifest, $id, $revision, $current)
    {
        foreach ($manifest as $page) {
            if (! in_array($page->kind, ['pages', 'modules']) || ($page->form_revisions->{$id} ?? null) !== $revision) {
                continue;
            }
            if (! DB::table('documents')->whereId($page->id)->whereArchived(false)->whereDisabled(false)->exists()) {
                continue;
            }
            $visibility = $page->document->settings->visibility ?? null;
            if (! $this->visible($visibility)) {
                continue;
            }
            $snapshot = ReleaseAudit::read($page);
            $binding = $snapshot->forms->{$id} ?? null;
            if (($binding->revision ?? null) !== $revision) {
                continue;
            }
            $old = $binding->document;
            abort_if($old->privacy_action_id !== $current->privacy_action_id || $this->canonical($old->consent) !== $this->canonical($current->consent), 409, 'Consent has changed. Reload.');
            $old->retention_days = min($current->retention_days, $old->retention_days);

            return [$old, $page->id, $visibility];
        }
        abort(409, 'Form has changed. Reload.');
    }
}
