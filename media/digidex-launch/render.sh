#!/bin/bash
set -eu -o pipefail
node film.mjs | ffmpeg -loglevel error -n -f rawvideo -pix_fmt rgba -s 1920x1080 -r 60 -i - -i launch.flac -af 'volume=1.8dB,afade=t=out:st=24.65:d=0.85' -c:v libx264 -preset veryfast -crf 14 -pix_fmt yuv420p -c:a aac -b:a 256k -movflags +faststart Digidex-Launch.mp4
