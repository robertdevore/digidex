#!/bin/bash
set -euo pipefail
mkdir -p build
for part in search dossier end;do
 node app.mjs "$part" | ffmpeg -v error -y -f rawvideo -pixel_format rgba -video_size 1920x1080 -framerate 24 -i - -vf 'scale=out_color_matrix=bt709,format=yuv420p' -c:v libx264 -preset ultrafast -crf 13 build/$part.mp4
done
