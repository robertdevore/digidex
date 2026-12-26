#!/bin/bash
set -e
cp trace.blood bloodshot/src/examples/flagship/
docker exec -e WGPU_HOME=/film/wgpu dexfilm ./scripts/bloodshot verify trace
docker exec -e WGPU_HOME=/film/wgpu dexfilm ./scripts/bloodshot render trace target/trace.mp4
mkdir -p frames
ffmpeg -loglevel error -y -i bloodshot/target/trace.mp4 -start_number 0 frames/%d.png
cp bloodshot/target/trace.wav .
