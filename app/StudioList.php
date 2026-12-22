<?php

namespace App;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\Validator;

final class StudioList
{
    // Apply only after the caller has restricted visibility. Search metadata,
    // never decrypted submission bodies. The management API has its own cursors.
    public static function window(Builder $q, string $kind, ?callable $decode = null, ?array $query = null): array
    {
        $records = in_array($kind, ['submissions', 'audit-events', 'releases', 'operations', 'invitations', 'revisions'], true);
        $input = Validator::make($query ?? request()->all(), [
            'ids' => $records || $kind === 'members' ? 'prohibited' : 'sometimes|array|list|min:1|max:25',
            'ids.*' => 'required|uuid|distinct',
            'picker' => $records || $kind === 'members' ? 'prohibited' : 'sometimes|boolean',
            'mime_group' => $kind === 'media' ? 'sometimes|in:image,video,text' : 'prohibited',
            'dataset_kind' => $kind === 'datasets' ? 'sometimes|in:leaderboard,results,agents' : 'prohibited',
            'page' => 'required|integer|min:1|max:1000000',
            'search' => 'nullable|string|max:200',
            'sort' => $records ? 'sometimes|in:recent,oldest' : 'sometimes|in:recent,name',
            'language' => $records || $kind === 'members' ? 'prohibited' : 'nullable|in:en,am',
        ])->validate();
        if (isset($input['ids'])) {
            $q->whereIn('id', $input['ids']);
        }
        if ($input['picker'] ?? false) {
            $kind === 'media' ? $q->whereState('ready') : $q->whereArchived(false);
        }
        if (isset($input['mime_group'])) {
            $q->where('mime', 'like', $input['mime_group'].'/%');
        }
        if (isset($input['dataset_kind'])) {
            $q->where('document->kind', $input['dataset_kind']);
        }
        $sort = $input['sort'] ?? 'recent';
        if ($sort === 'name') {
            $q->reorder()->orderByRaw('lower(name)')->orderBy('id');
        } elseif ($kind === 'members') {
            $q->reorder()->latest('users.created_at')->orderByDesc('staff');
        } elseif ($records) {
            $direction = $sort === 'oldest' ? 'asc' : 'desc';
            $q->reorder()->orderBy('created_at', $direction)->orderBy('id', $direction);
        }
        if ($input['language'] ?? null) {
            if (in_array($kind, ['pages', 'templates', 'footers'], true)) {
                $q->whereJsonContains('document->locales', $input['language']);
            } else {
                $field = $kind === 'media' ? 'metadata' : 'document';
                $q->whereRaw("jsonb_path_exists($field, ?::jsonpath)", ['$.**.'.$input['language']]);
            }
        }
        if (($search = trim($input['search'] ?? '')) !== '') {
            $columns = match ($kind) {
                'invitations' => 'email,role,id::text',
                'revisions' => "id::text,entry->>'revision',entry->>'version'",
                'members' => 'name,email,staff::text,role',
                'releases' => 'id::text,target,actor::text',
                'operations' => 'id::text,status,release::text,reason',
                'audit-events' => 'event,actor::text,target,id::text',
                'submissions' => 'form::text,id::text',
                'media' => "name,id::text,metadata->>'folder',metadata->>'tags'",
                default => 'name,slug,id::text',
            };
            $q->whereRaw("strpos(lower(concat_ws(' ',$columns)),lower(?)) > 0", [$search]);
        }
        // Selected IDs are already capped at one window. A second query can
        // count a record that disappears before the picker reads it.
        if (isset($input['ids'])) {
            $items = $q->limit(25)->get();

            return ['items' => $decode ? $items->map($decode) : $items,
                'total' => $items->count(), 'page' => 1, 'pages' => 1];
        }
        $total = (clone $q)->count();
        $pages = max(1, (int) ceil($total / 25));
        $page = min((int) $input['page'], $pages);
        $items = $q->forPage($page, 25)->get();
        if ($decode) {
            $items = $items->map($decode);
        }

        return compact('items', 'page', 'pages', 'total');
    }
}
