#!/bin/bash
set -euo pipefail
ffmpeg -v error -xerror -i Digidex.mp4 -f null -
ffprobe -v error -show_streams -of json Digidex.mp4 | node -e '
const {streams:[v,a]} = JSON.parse(require("fs").readFileSync(0))
require("assert")(v.width===1920 && v.height===1080 && v.nb_frames==="1272" &&
  v.codec_name==="h264" && v.pix_fmt==="yuv420p" && v.avg_frame_rate==="24/1" &&
  a.channels===2 && a.codec_name==="aac" && Math.abs(+a.duration-53)<0.05)
console.log("Verified 1272 frames at 1080p24 and 53 seconds of stereo AAC")
'
ffmpeg -v error -i Digidex.mp4 -vf "select='eq(n,36)+eq(n,76)+eq(n,149)+eq(n,203)+eq(n,277)+eq(n,318)+eq(n,369)+eq(n,404)+eq(n,457)+eq(n,490)+eq(n,539)+eq(n,598)+eq(n,648)+eq(n,692)+eq(n,751)+eq(n,790)+eq(n,835)+eq(n,911)+eq(n,972)+eq(n,1026)+eq(n,1062)+eq(n,1109)+eq(n,1152)+eq(n,1220)',scale=352:198,tile=3x8" -frames:v 1 -y preview.jpg
