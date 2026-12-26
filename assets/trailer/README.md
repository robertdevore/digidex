# The Last Train

A 32-second Digidex trailer. The people, train, messages and records are fictional.
The graphics dramatize search, dossiers, introductions, communication history,
evidence and follow-ups. The product stores records locally on a Mac.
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
The Bloodshot film in trace.blood animates the connection between three people
from 12s to 16s and produces the synchronized sound cues. The Node compositor
places the labels, fictional records, station scenes and Digidex title. FFmpeg
mixes the score and station ambience with the Bloodshot track and encodes the MP4.
The icon comes from assets/icon.svg. The four station plates were created with
OpenAI image generation. The original instrumental and station foley were
generated separately with Sound. No customer data or film clips are used.
