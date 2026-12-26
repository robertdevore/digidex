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
ffmpeg -v error -i Digidex.mp4 -vf "select='eq(n,50)+eq(n,120)+eq(n,195)+eq(n,262)+eq(n,360)+eq(n,432)+eq(n,492)+eq(n,575)+eq(n,630)+eq(n,720)',scale=480:270,tile=2x5" -frames:v 1 -y preview.jpg
