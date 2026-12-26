<?php

namespace App\Api;

use App\English;
use App\DispatchRecovery;
use App\Media;
use App\ProcessMedia;
use App\Scope;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class Assets
{
    private function grant($b, $id)
    {
        return DB::table('upload_grants')->whereBrand($b)->whereActor(auth()->id())->whereId($id)->whereCompleted(false)->where('expires', '>', now())->lockForUpdate()->firstOrFail();
    }

    public function receive(Request $r, $b, $id)
    {
        Scope::check($b, 'edit');

        return DB::transaction(function () use ($r, $b, $id) {
            $g = $this->grant($b, $id);
            abort_if($g->received, 409);
            $input = json_decode($g->input);
            $tmp = tmpfile();
            $bytes = stream_copy_to_stream($r->getContent(true), $tmp, $input->size_bytes + 1);
            abort_unless($bytes === $input->size_bytes, 422, 'Wrong upload length.');
            $file = stream_get_meta_data($tmp)['uri'];
            $mime = Media::inspect($file, $input->filename, $bytes);
            abort_unless($mime === $input->content_type || ($input->content_type === 'text/vtt' && $mime === 'text/plain'), 422, 'Unexpected file format.');
            rewind($tmp);
            abort_unless(Storage::put("originals/$id", $tmp), 503);
            DB::table('upload_grants')->whereId($id)->update(['received' => true]);

            return response()->noContent();
        });
    }

    private function view($m)
    {
        $meta = English::only(json_decode($m->metadata));
        $usage = $meta->usage ?? match ($m->mime) {
            'video/mp4' => 'video','text/plain','text/vtt' => 'caption','image/svg+xml' => 'icon',default => 'image'
        };
        $variants = [];
        foreach (json_decode($m->variants) as $v) {
            $a = ['id' => $m->id.'_'.$v->file, 'url' => url("/media/$m->id/$v->file"), 'kind' => $usage, 'size_bytes' => $v->size_bytes ?? Storage::size("variants/$m->id/$v->file")];
            if (isset($v->width)) {
                $a += ['width' => $v->width, 'height' => $v->height];
            }
            $variants[] = $a;
        }

        return compact('usage', 'variants') + ['id' => $m->id, 'brand_id' => $m->brand, 'filename' => $m->name, 'status' => $m->state, 'version' => $m->version, 'etag' => '"v'.$m->version.'"', 'detected_type' => $m->mime, 'size_bytes' => $m->bytes];
    }

    public static function job($m)
    {
        return ['job_id' => $m->id, 'state' => match ($m->state) {
            'processing' => 'building','failed' => 'failed',default => 'succeeded'
        }, 'status_url' => url("/api/v1/brands/$m->brand/jobs/$m->id")];
    }

    public function handle($op, $r, $b)
    {
        $id = $r->route('mediaId');
        $q = DB::table('media')->whereBrand($b)->where('state', '!=', 'archived');
        if ($op === 'listMedia') {
            return Pages::of($q, $this->view(...));
        }
        if ($op === 'createMediaUpload') {
            $size = match ($r->content_type) {
                'video/mp4' => 104857600,'image/svg+xml' => 262144,'text/vtt' => 1048576,default => 10485760
            };
            abort_if($r->size_bytes > $size, 413);
            abort_if($r->content_type === 'video/webm', 415, 'Use MP4 with H.264 video.');
            abort_if(strpbrk($r->filename, '/\\') !== false || trim($r->filename) === '', 422);
            $usage = match ($r->content_type) {
                'video/mp4' => ['video'],'text/vtt' => ['caption'],default => ['icon', 'image']
            };
            abort_unless(in_array($r->usage, $usage), 422, 'Usage and format do not match.');
            $id = (string) Str::uuid();
            $expires = now()->addMinutes(15);
            DB::table('upload_grants')->insert(compact('id', 'expires') + ['brand' => $b, 'actor' => auth()->id(), 'input' => $r->getContent()]);

            return ['upload_id' => $id, 'upload_url' => url("/api/v1/brands/$b/media/uploads/$id/bytes"), 'method' => 'PUT', 'headers' => (object) ['Content-Type' => 'application/octet-stream'], 'expires_at' => $expires->toIso8601String(), 'size_limit_bytes' => $size];
        }
        if ($op === 'completeMediaUpload') {
            $id = $r->route('uploadId');
            $grant = $this->grant($b, $id);
            $input = json_decode($grant->input);
            abort_unless($grant->received && $input->size_bytes === $r->uploaded_size_bytes, 422, 'Check uploaded bytes.');
            abort_unless(Storage::exists("originals/$id") && Storage::size("originals/$id") === $input->size_bytes, 503, 'Original unavailable. Retry after storage recovery.');
            DB::table('media')->insert(['id' => $id, 'brand' => $b, 'name' => $input->filename, 'uploader' => auth()->id(), 'mime' => $input->content_type, 'bytes' => $input->size_bytes, 'metadata' => json_encode(['usage' => $input->usage]), 'state' => 'processing']);
            DB::table('upload_grants')->whereId($id)->update(['completed' => true]);
            Scope::audit($b, 'upload', $id);
            DispatchRecovery::afterCommit(new ProcessMedia($id));

            return self::job($q->whereId($id)->first());
        }
        if ($op === 'archiveMedia') {
            DB::table('brands')->whereId($b)->lockForUpdate()->firstOrFail();
            $q->lockForUpdate();
        }
        $m = $q->whereId($id)->firstOrFail();
        if ($op === 'getMediaUsage') {
            $ref = fn ($d) => ['id' => $d->id, 'kind' => rtrim($d->kind, 's'), 'title' => $d->name];
            $drafts = DB::table('documents')->whereBrand($b)->whereRaw('document::text like ?', ["%$id%"])->get()->map($ref)->all();
            foreach (Media::indirect($b, $id, array_column($drafts, 'id')) as $consumer => $draft) {
                $drafts[] = ['id' => $consumer, 'kind' => rtrim($draft['kind'], 's'), 'title' => $draft['name']];
            }
            $live = Scope::check($b)->live;
            $versions = $current = [];
            foreach (DB::table('releases')->whereBrand($b)->whereRaw('manifest::text like ?', ["%$id%"])->cursor() as $release) {
                foreach (json_decode($release->manifest) as $d) {
                    if (! in_array($id, $d->media_ids ?? [])) {
                        continue;
                    }
                    $row = $ref($d) + ['revision_id' => $d->revision];
                    $versions[$d->revision] = $row;
                    if ($release->id === $live) {
                        $current[$d->revision] = $row;
                    }
                }
            }
            $preview = DB::table('previews')->whereBrand($b)->where('expires', '>', now())->whereRaw('snapshot::text like ?', ["%$id%"])->exists();

            return ['media_id' => $id, 'live_references' => array_values($current), 'draft_references' => $drafts, 'retained_revision_references' => array_values(array_diff_key($versions, $current)), 'may_archive' => ! $versions && ! $drafts && ! $preview && $m->state !== 'processing'];
        }
        if ($op === 'getMedia') {
            return $this->view($m);
        }
        Gateway::precondition($m->version);
        if ($op === 'archiveMedia') {
            return (new Media)->change($r, $b, $id);
        }

        return $this->view((new Media)->metadata($r, $b, $id));
    }
}
