#!/bin/sh
# Called by the actual worker through the same supervisor as conversions.
set -eu
umask 077
cd "$(dirname "$0")/.."
scratch=$(mktemp -d "${TMPDIR:-/tmp}/kemer-check.XXXXXXXX")
trap 'rm -f "$scratch/source" "$scratch/source.320" "$scratch/out.mp4"; rmdir "$scratch"' EXIT
test -r /proc/self/statm
python3 -I -c 'import os, resource, ctypes; assert os.getpgrp() == os.getsid(0); assert resource.getrlimit(resource.RLIMIT_FSIZE)[0] == 128 << 20'
node -e 'if(process.versions.node.split(".")[0]!=="24") process.exit(1)'
printf '%s' '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="red"/></svg>' > "$scratch/source"
node scripts/variants.mjs "$scratch/source" svg
test -s "$scratch/source.320"
ffmpeg -v error -nostdin -i public/sample-colours.mp4 -map 0:v:0 -c copy -map_metadata -1 "$scratch/out.mp4"
test "$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name -of csv=p=0 "$scratch/out.mp4")" = h264
ffmpeg -v error -nostdin -i "$scratch/out.mp4" -frames:v 1 -f null -
ffmpeg -v error -nostdin -f lavfi -i anullsrc -t 0.1 -c:a aac -f adts - | ffmpeg -v error -nostdin -i pipe: -f null -
