#!/bin/bash
set -euo pipefail
ffmpeg -v error -xerror -i Digidex.mp4 -f null -
ffprobe -v error -show_streams -of json Digidex.mp4 | node -e '
const {streams:[v,a]} = JSON.parse(require("fs").readFileSync(0))
require("assert")(v.width===1920 && v.height===1080 && v.nb_frames==="768" &&
  v.codec_name==="h264" && v.pix_fmt==="yuv420p" && v.avg_frame_rate==="24/1" &&
  a.channels===2 && a.codec_name==="aac" && Math.abs(+a.duration-32)<0.05)
console.log("Verified 768 frames at 1080p24 and 32 seconds of stereo AAC")
'
ffmpeg -v error -i Digidex.mp4 -vf "select='eq(n,187)+eq(n,240)+eq(n,290)+eq(n,353)+eq(n,389)+eq(n,417)+eq(n,449)+eq(n,490)+eq(n,573)+eq(n,720)',scale=480:270,tile=2x5" -frames:v 1 -y preview.jpg
