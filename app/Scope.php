<?php

namespace App;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class Scope
{
    public static function brands(int $actor)
    {
        return DB::table('brands as b')->join('workspaces as w', 'w.id', 'b.workspace')
            ->whereNull('b.archived_at')
            ->leftJoin('members as m', fn ($q) => $q->on('m.brand', 'b.id')->where('m.staff', $actor)->where('m.suspended', false))
            ->where(fn ($q) => $q->where('w.owner', $actor)->orWhereNotNull('m.role'))
            ->selectRaw("b.*,coalesce(m.also_editor,false) also_editor,coalesce(m.integration_access,false) integration_access,case when w.owner=? then 'Owner' else m.role end role, (w.owner=? or coalesce(m.inbox,false)) inbox", [$actor, $actor]);
    }

    public static function check(string $brand, string $ability = 'read', ?int $actor = null)
    {
        $actor ??= auth()->id();
        abort_unless(Str::isUuid($brand), 404);
        $b = self::brands($actor)->where('b.id', $brand)->first();
        abort_unless($b, 404);
        $allowed = match ($ability) {
            'integration' => $b->role === 'Owner' || ($b->role === 'Administrator' && $b->integration_access),
            'read' => true,'inbox' => $b->inbox,'owner' => $b->role === 'Owner',
            'edit','publish','admin' => ($ability === 'edit' && $b->also_editor) || in_array($b->role, ['Owner', 'Administrator', match ($ability) {
                'edit' => 'Editor','publish' => 'Publisher',default => ''
            }], true),
            default => false
        };
        abort_unless($allowed, 403, 'Missing '.$ability.' permission.');

        return $b;
    }

    public static function audit($brand, $event, $target, $version = null, $actor = null)
    {
        $actor ??= auth()->id();
        DB::table('audit')->insert(compact('brand', 'actor', 'event', 'target', 'version'));
    }
}
