# The Last Train

A 32-second Digidex trailer. The people, train, messages and records are fictional.
The app captures show search, dossiers, introductions, and linked
evidence. The product stores records locally on a Mac.
See the repository README and HOW_TO for the application workflow.

## Rebuild

Use a separate working copy of this folder on Intel macOS with Docker Desktop,
Node 26, npm, FFmpeg 8 and the system fonts DIN Condensed Bold, Arial Bold
and Menlo. Run these commands from that folder.

    npm ci
    bash prepare.sh
    bash build.sh
    bash render.sh
    bash verify.sh
    docker rm -f dexfilm

The setup script creates a container named dexfilm and downloads Bloodshot,
Blood 0.0.23 and wgpu-native. The package mirror and Arch base image can change.
The Bloodshot film in trace.blood generates the network audio
from 12s to 16s. This cut uses the native app graph in place of the Bloodshot graphics. The Node compositor
places the labels, fictional records, station scenes and Digidex title. FFmpeg
mixes the score and station ambience with the Bloodshot track and encodes the MP4.
The icon comes from assets/icon.svg. The four station plates were created with
OpenAI image generation. The original instrumental and station foley were
generated separately with Sound. No customer data or film clips are used.

## App capture

The checked-in ui folder contains the frames used for this edit. To capture
again, run npm run dev in the repository root and node capture.mjs here with
Chrome and the digidex CLI installed. Use a scratch copy. Each run generates
new record IDs, so review the network layout and camera framing before rendering.

The capture drives the actual Digidex React frontend. A Playwright bridge
passes domain reads to the native CLI using a temporary profile of fictional
records. Desktop-only runtime status, benchmarking and linked conversation
lists return idle or empty values. The cursor, camera moves, underline and
amber edge sweeps are editorial overlays. The line endpoints come from
React Flow paths in the running app.
