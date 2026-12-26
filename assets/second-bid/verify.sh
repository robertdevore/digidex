#!/bin/bash
set -euo pipefail
ffmpeg -v error -xerror -i Digidex.mp4 -f null -
ffprobe -v error -show_streams -of json Digidex.mp4 | node -e '
const {streams:[v,a]} = JSON.parse(require("fs").readFileSync(0))
require("assert")(v.width===1920 && v.height===1080 && v.nb_frames==="864" &&
  v.codec_name==="h264" && v.pix_fmt==="yuv420p" && v.avg_frame_rate==="24/1" &&
  a.channels===2 && a.codec_name==="aac" && Math.abs(+a.duration-36)<0.05)
console.log("Verified 864 frames at 1080p24 and 36 seconds of stereo AAC")
'
ffmpeg -v error -i Digidex.mp4 -vf "select='eq(n,72)+eq(n,162)+eq(n,249)+eq(n,295)+eq(n,348)+eq(n,419)+eq(n,564)+eq(n,630)+eq(n,710)+eq(n,806)',scale=480:270,tile=2x5" -frames:v 1 -y preview.jpg
