#!/bin/bash
set -euo pipefail
test -f frames/95.png
node cut.mjs | ffmpeg -loglevel warning -y -f rawvideo -pixel_format rgba -video_size 1920x1080 -framerate 24 -i - \
  -i score.wav -i station.wav -i trace.wav \
  -filter_complex '[1:a]volume=1.16[m];[2:a]volume=1.35[s];[3:a]adelay=12000:all=1[a];[m][s][a]amix=inputs=3:normalize=0:duration=first,alimiter=limit=0.91:level=0:latency=1,afade=t=out:st=31.25:d=0.75[mix]' \
  -map 0:v -map '[mix]' -vf 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,noise=alls=3:allf=t+u' \
  -c:v libx264 -crf 16 -preset veryfast -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 256k -ar 48000 -movflags +faststart -metadata title="Digidex — The Last Train" Digidex.mp4
