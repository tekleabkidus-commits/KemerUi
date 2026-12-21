<?php

// Invoked only through the guarded local bootstrap. Probe contention from
// another PostgreSQL session during slow private-store writes.
use App\Media;
use App\ProcessMedia;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

$footer = $load('standard_footer_publish_input');
$f = $save('footers', $footer);
$release($f);
$page = $load('page_shared_bindings');
$page->footer = (object) ['mode' => 'selected', 'footer_id' => $f->id];
$page->nodes = [$load('modules/M09_faq')];
foreach (range(1, 3) as $i) {
    $release($save('pages', $page));
}
$id = (new Media)->upload(Request::create('/', 'POST', [], [], ['file' => UploadedFile::fake()->image('slow.png', 800, 600)]), $brand)['id'];
config(['database.connections.probe' => config('database.connections.pgsql')]);
$other = DB::connection('probe');
$store = Storage::getFacadeRoot();
$probe = new class($store, $other, $brand, $id)
{
    public array $blocked = [];

    public function __construct(private $disk, private $db, private $brand, private $media) {}

    public function __call($name, $args)
    {
        if ($name === 'put') {
            $table = str_starts_with($args[0], 'variants/') ? 'media' : 'brands';
            $key = $table === 'media' ? $this->media : $this->brand;
            $this->blocked[$table][] = ! $this->db->table($table)->whereId($key)->lock('for update skip locked')->first();
            usleep(150000);
        }

        return $this->disk->$name(...$args);
    }
};
Storage::swap($probe);
$times = [];
DB::listen(function ($q) use (&$times) {
    if (str_starts_with($q->sql, 'insert into "operations"')) {
        $times = [];
    }
    if ($q->connectionName === 'pgsql' && preg_match('/from "(brands|media)".*for update|^update "(brands|media)"/', $q->sql, $m)) {
        $times[$m[1] ?: $m[2]] ??= hrtime(true);
    }
});
foreach (['media', 'brands'] as $table) {
    $times = [];
    $start = hrtime(true);
    if ($table === 'media') {
        (new ProcessMedia($id))->handle();
        ensureFixture(DB::table('media')->find($id)->state === 'ready', 'Media failed');
    } else {
        $release($f);
    }
    $end = hrtime(true);
    printf("%s total %.1f ms, first row lock/write through return %.1f ms, blocked at %d of %d delayed writes\n",
        $table, ($end - $start) / 1e6, ($end - $times[$table]) / 1e6, array_sum($probe->blocked[$table]), count($probe->blocked[$table]));
}
Storage::swap($store);
ensureFixture(! array_sum(array_merge(...array_values($probe->blocked))), 'Row locked during storage write');
