<?php

// Fixture harness in seed-families.php. No network media or external player.
use App\Media;
use App\ProcessMedia;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Symfony\Component\Process\Process;

$upload = function ($name, $bytes) use ($brand) {
    $file = UploadedFile::fake()->createWithContent($name, $bytes);
    $id = (new Media)->upload(Request::create('/', 'POST', [], [], ['file' => $file]), $brand)['id'];
    (new ProcessMedia($id))->handle();

    return $id;
};
$video = new Process(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=navy:s=480x270:d=3', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:v', 'libx264', '-c:a', 'aac', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1']);
$clip = $upload('trail.mp4', $video->mustRun()->getOutput());
$node = $load('modules/M12_video');
$node->renderer_version = 'kemer-1';
$c = $node->content;
$c->video_asset = (object) ['asset_id' => $clip, 'kind' => 'video'];
$c->poster = (object) ['asset_id' => $asset, 'kind' => 'image', 'decorative' => true];
$c->title = (object) ['en' => 'Trail briefing', 'am' => 'የጉዞ መረጃ'];
$c->description = (object) ['en' => 'A tone marks the start.', 'am' => 'ድምፅ መጀመሪያውን ያመለክታል።'];
$reject($node);
foreach (['en' => '[Tone]', 'am' => '[ድምፅ]'] as $lang => $cue) {
    $tracks[$lang] = $upload($lang.'.vtt', "WEBVTT\n\n00:00:00.000 --> 00:00:02.900\n$cue\n");
}
$c->captions = (object) $tracks;
foreach (['poster', 'captions', 'video_asset', 'provider'] as $field) {
    $bad = $copy($node);
    $content = $bad->content;
    match ($field) {
        'captions' => $content->captions->am = $asset,
        'poster' => $content->poster->asset_id = $clip,
        'video_asset' => $content->video_asset->asset_id = $asset,
        'provider' => $content->source_kind = 'approved_provider',
    };
    if ($field === 'provider') {
        unset($content->video_asset);
        $content->provider_video_id = 'unapproved';
    }
    $reject($bad);
}
if ($argv[1] !== 'videos') {
    return;
}
foreach (['player', 'split', 'poster'] as $variant) {
    $node->variant = $variant;
    $entry = $save('modules', $node);
    $release($entry);
    $out[$variant] = $entry->id;
}
echo json_encode($out);
