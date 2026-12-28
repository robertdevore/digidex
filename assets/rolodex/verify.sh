#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
film=Digidex-Rolodex.mp4
ffprobe -v error -count_frames -show_streams -show_format -of json "$film" | node --input-type=module -e '
  import fs from "node:fs";
  import assert from "node:assert/strict";
  const { streams, format } = JSON.parse(fs.readFileSync(0, "utf8"));
  assert.equal(streams.length, 2);
  const picture = streams.find(stream => stream.codec_type === "video");
  const sound = streams.find(stream => stream.codec_type === "audio");
  assert.equal(picture.codec_name, "h264");
  assert.equal(picture.width, 1920);
  assert.equal(picture.height, 1080);
  assert.equal(picture.r_frame_rate, "30/1");
  assert.equal(Number(picture.nb_read_frames), 930);
  assert.equal(sound.codec_name, "aac");
  assert.equal(sound.channels, 2);
  assert.ok(Math.abs(Number(sound.duration) - Number(picture.duration)) < 0.05);
  assert.ok(Math.abs(Number(format.duration) - 31) < 0.05);
'
ffmpeg -hide_banner -v error -xerror -i "$film" -map 0:v:0 -map 0:a:0 -f null -
shasum -a 256 "$film"
