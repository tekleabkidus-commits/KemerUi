#!/bin/bash
# Local Docker PostgreSQL and local Flysystem only. Use an isolated synthetic source.
set -euo pipefail
umask 077
dir=$(mktemp -d)
db=kemer_restore_$(date +%s)
docker exec kemer-db pg_dump -U postgres -Fc kemer > "$dir/kemer.dump"
cp -R storage/app/private "$dir/objects"
docker exec kemer-db createdb -U postgres -O kemer "$db"
docker exec -i kemer-db pg_restore -U postgres --exit-on-error -d "$db" < "$dir/kemer.dump"
for source in kemer "$db"; do
 docker exec kemer-db psql -U postgres -At -d "$source" -c 'select b.id,b.live,w.owner from brands b join workspaces w on w.id=b.workspace order by b.id; select brand,staff,role from members order by brand,staff' > "$dir/$source.roles"
done
cmp "$dir/kemer.roles" "$dir/$db.roles"
docker exec kemer-db psql -U postgres -At -d "$db" -c "select e.value->>'artifact' from releases, lateral jsonb_each(manifest) e union select 'variants/'||id||'/'||(v->>'file') from media, lateral jsonb_array_elements(variants) v where state='ready'" > "$dir/paths"
test -s "$dir/paths"
while read -r path;do
 [[ "$path" =~ ^(artifacts|variants)/[a-z0-9/-]+(\.json)?$ ]]
 cmp "storage/app/private/$path" "$dir/objects/$path"
done < "$dir/paths"
echo "Restore verified in $db and $dir. Object count $(wc -l < "$dir/paths")"
