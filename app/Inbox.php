<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class Inbox
{
    public function index($brand)
    {
        Scope::check($brand, 'inbox');
        Scope::audit($brand, 'inbox.read', $brand);

        return DB::table('submissions')->whereBrand($brand)->where('expires', '>', now())->latest()->limit(100)->get(['id', 'form', 'created_at', 'body'])->each(function ($s) {
            $s->body = json_decode(decrypt($s->body, false));
        });
    }

    public function submit(Request $r, $id)
    {
        abort_unless(config('cms.forms'), 403, 'Forms are disabled.');
        abort_if(strlen($r->getContent()) > 65536, 413);
        $body = json_decode($r->getContent());
        Contract::schema('form_submission', $body);
        $doc = DB::table('documents')->whereId($id)->whereKind('form-definitions')->first();
        abort_unless($doc, 404);
        abort_if($doc->disabled, 410);
        $b = DB::table('brands')->whereId($doc->brand)->first();
        $entry = Resolver::manifest($b->id, $b->live)[$id] ?? null;
        abort_unless($entry && $entry->revision === $body->form_revision_id, 409, 'Form has changed. Reload.');
        $definition = $entry->document;
        if ($definition->consent->mode === 'required_checkbox') {
            abort_unless($body->consent ?? false, 422, 'Consent required.');
        }
        $fields = (array) $body->fields;
        abort_if(array_diff(array_keys($fields), array_column($definition->fields, 'key')), 422, 'Unexpected fields.');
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
            abort_if(! $ok || is_string($v) && mb_strlen($v) > ($f->max_length ?? 5000), 422, 'Invalid field '.$f->key);
        }
        $key = $body->submission_id;
        abort_if($r->header('Idempotency-Key') !== $key, 400);
        DB::table('submissions')->insertOrIgnore(['id' => Str::uuid(), 'brand' => $b->id, 'form' => $id, 'revision' => $entry->revision, 'request_key' => $key, 'body' => encrypt(json_encode($body), false), 'expires' => now()->addDays($definition->retention_days)]);
        $saved = DB::table('submissions')->whereForm($id)->whereRequestKey($key)->first();
        abort_if(json_decode(decrypt($saved->body, false)) != $body, 409, 'Duplicate key with changed fields.');

        return response()->json(['receipt_id' => $saved->id, 'received_at' => date(DATE_ATOM, strtotime($saved->created_at)), 'status' => 'accepted'], 202);
    }
}
