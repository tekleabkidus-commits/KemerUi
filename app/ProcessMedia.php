<?php

namespace App;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;

class ProcessMedia implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $id) {}

    public function handle()
    {
        // A delayed duplicate must not overwrite renditions while another
        // worker is converting this asset. The transaction owns only a per-asset advisory
        // lock until the terminal update. Worker death releases the claim.
        $error = DB::transaction(fn () => $this->convert());
        if ($error) {
            throw $error;
        }
    }

    private function processor(array $command): Process
    {
        $limits = app()->environment('testing') ? config('cms.test_processor_limits') : null;

        return new Process(['python3', '-I', base_path('scripts/processor.py'), ...($limits ?? [20, 512, 25]), ...$command],
            // A web server request does not pass PATH on by itself.
            env: ['PATH' => getenv('PATH') ?: '/usr/local/bin:/usr/bin:/bin'], timeout: 30);
    }

    private function convert(): ?\Throwable
    {
        $id = $this->id;
        $q = DB::table('media')->whereId($id)->whereState('processing');
        if (! DB::selectOne('select pg_try_advisory_xact_lock(hashtextextended(?, 0)) as claimed', ['convert:'.$id])->claimed
            || ! ($m = $q->first())) {
            return null;
        }
        $dir = sys_get_temp_dir().'/media-'.$id;
        $src = null;
        $step = 'retrieve original';
        try {
            // Only the advisory-lock holder can reclaim this asset's scratch
            // files after abrupt worker death. Never follow a substituted path.
            if ((! is_dir($dir) && ! mkdir($dir, 0700)) || is_link($dir)
                || fileowner($dir) !== posix_geteuid() || (fileperms($dir) & 077) !== 0) {
                throw new \RuntimeException('No private temporary media storage.');
            }
            $src = $dir.'/source';
            foreach (glob($src.'*') as $leftover) {
                unlink($leftover);
            }
            if ($m->bytes < 1 || $m->bytes > 100 * 1024 * 1024) {
                throw new \RuntimeException('Invalid original size.');
            }
            $stream = Storage::readStream("originals/$id");
            if (! is_resource($stream)) {
                throw new \RuntimeException('Original unavailable.');
            }
            $output = null;
            try {
                $output = fopen($src, 'xb');
                // A replaced or corrupt object must not fill the worker volume.
                if (! $output || stream_copy_to_stream($stream, $output, $m->bytes + 1) !== $m->bytes) {
                    throw new \RuntimeException('Incomplete original.');
                }
            } finally {
                if ($output) {
                    fclose($output);
                }
                fclose($stream);
            }
            $ext = strtolower(pathinfo($m->name, PATHINFO_EXTENSION));
            $step = 'validate and decode';
            if ($ext === 'mp4') {
                $args = ['-protocol_whitelist', 'file', '-f', 'mov', '-i', $src];
                $info = json_decode($this->processor(['ffprobe', '-v', 'error', ...$args, '-show_streams', '-show_format', '-of', 'json'])->mustRun()->getOutput());
                if (($info->format->duration ?? 301) > 300 || ! in_array('h264', array_column($info->streams, 'codec_name'))) {
                    throw new \Exception('Unsupported video');
                }
                $this->processor(['ffmpeg', '-v', 'error', ...$args, '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-map_metadata', '-1', '-f', 'mp4', $src.'.0'])->mustRun();
                $stream = collect($info->streams)->firstWhere('codec_type', 'video');
                $list = [['file' => 0, 'type' => 'video/mp4', 'has_audio' => in_array('audio', array_column($info->streams, 'codec_type'), true), 'width' => $stream->width, 'height' => $stream->height]];
            } elseif ($ext === 'vtt') {
                $raw = str_replace("\r", '', file_get_contents($src));
                if (! str_starts_with($raw, "WEBVTT\n\n") || str_contains($raw, '<') || ! mb_check_encoding($raw, 'UTF-8')) {
                    throw new \Exception('Invalid captions');
                }
                $last = '';
                foreach (array_slice(explode("\n\n", trim($raw)), 1) as $cue) {
                    if (! preg_match('/^(\d\d:[0-5]\d:[0-5]\d\.\d{3}) --> (\d\d:[0-5]\d:[0-5]\d\.\d{3})\n./', $cue, $match) || $match[1] < $last || $match[1] >= $match[2]) {
                        throw new \Exception('Invalid cue');
                    }
                    $last = $match[2];
                }
                if (! $last) {
                    throw new \Exception('No cues');
                }
                file_put_contents($src.'.0', $raw);
                $list = [['file' => 0, 'type' => 'text/vtt']];
            } else {
                $process = $this->processor(['node', base_path('scripts/variants.mjs'), $src, $ext]);
                $list = json_decode($process->mustRun()->getOutput(), true, flags: JSON_THROW_ON_ERROR);
            }
            $step = 'write variants';
            foreach ($list as &$v) {
                $v['type'] ??= 'image/webp';
                $file = $v['file'];
                $v['size_bytes'] = filesize($src.'.'.$file);
                if (! Storage::put("variants/$id/$file", fopen($src.'.'.$file, 'rb'))) {
                    throw new \Exception('Storage error');
                }
            }
            $last = last($list);
            $q->update(['state' => 'ready', 'failed_step' => null, 'width' => $last['source_width'] ?? $last['width'] ?? null, 'height' => $last['source_height'] ?? $last['height'] ?? null, 'variants' => json_encode($list)]);
        } catch (\Throwable $e) {
            if ($e instanceof \Symfony\Component\Process\Exception\ProcessFailedException) {
                $step = match ($e->getProcess()->getExitCode()) {
                    124 => 'processor timeout',
                    125 => 'processor memory limit',
                    126 => 'processor CPU limit',
                    default => $step,
                };
            }
            $q->update(['state' => 'failed', 'failed_step' => $step]);

            return $e;
        } finally {
            if ($src) {
                foreach (glob($src.'*') as $path) {
                    unlink($path);
                }
                rmdir($dir);
            }
        }

        return null;
    }
}
