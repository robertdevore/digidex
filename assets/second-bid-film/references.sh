#!/bin/bash
set -euo pipefail
mkdir -p build/references
sheet=${1:-../second-bid/shots.png}
# Extract four separate first frames, excluding the seams of the original board.
for frame in dinner portrait pen breakfast; do
 case "$frame" in
 dinner) pos=2:2 ;;
 portrait) pos=838:2 ;;
 pen) pos=2:473 ;;
 breakfast) pos=838:473 ;;
 esac
 ffmpeg -v error -y -i "$sheet" -vf "crop=832:466:$pos" -frames:v 1 "build/references/$frame.png"
done
cp direction.txt build/references/
(cd build/references && zip -q ../../Second-Bid-References.zip dinner.png portrait.png pen.png breakfast.png direction.txt)
