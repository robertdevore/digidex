#!/bin/bash
set -eu
node foley.mjs
ffmpeg -v error -y -framerate 24 -i frames/%d.jpg -f s16le -ar 48000 -ac 2 -i frames/room.pcm -vf 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p' -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -preset fast -crf 16 -c:a aac -b:a 192k -movflags +faststart public/Breakfast.mp4
ffmpeg -v error -xerror -i public/Breakfast.mp4 -f null -
ffprobe -v error -show_streams -of json public/Breakfast.mp4 | node -e '
const {streams:[v,a]}=JSON.parse(require("fs").readFileSync(0))
require("node:assert")(v.nb_frames==="120" && v.width===1280 && v.height===720 && v.avg_frame_rate==="24/1" && +v.duration===5 && a.channels===2 && Math.abs(+a.duration-5)<.03)
console.log("120 frames, 720p24, five seconds, stereo")'
