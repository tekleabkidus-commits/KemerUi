<?php

namespace App\Api;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;

class Pages
{
    public static function of($query, $map, $column = 'id', $descending = false)
    {
        $r = request();
        abort_if(array_diff(array_keys($r->query()), ['limit', 'cursor']), 400, 'Unsupported filter.');
        $r->validate(['limit' => 'sometimes|integer|min:1|max:100', 'cursor' => 'sometimes|string|max:1200']);
        $size = (int) $r->query('limit', 25);
        $scope = $r->path().'/'.auth()->id();
        if ($r->has('cursor')) {
            $cursor = $r->query('cursor');
            try {
                [$path,$key] = json_decode(Crypt::decryptString($cursor));
            } catch (DecryptException) {
                abort(400, 'Invalid cursor.');
            }
            abort_unless($scope === $path, 400, 'Cursor does not match list.');
            $query->where($column, $descending ? '<' : '>', $key);
        }
        $rows = $query->orderBy($column, $descending ? 'desc' : 'asc')->limit($size + 1)->get();
        $more = count($rows) > $size;
        if ($more) {
            $rows->pop();
        }
        $cursor = $more ? Crypt::encryptString(json_encode([$scope, $rows->last()->{last(explode('.', $column))}])) : null;

        $operation = substr($r->route()->getName(), 4);
        $key = config("management.operations.$operation.output.properties.page_info") ? 'page_info' : 'page';

        return ['data' => $rows->map($map)->values(), $key => ['next_cursor' => $cursor, 'has_more' => $more]];
    }
}
