# The Second Bid

A 36-second Digidex business thriller. All companies, people, records and deal
terms are fictional. The night and morning illustrations were created with
OpenAI image generation. Sound generated the original instrumental score.
The connection sound cues come from the Bloodshot film in ../trailer/trace.blood.

## Render

From a working copy on macOS with Node 26, FFmpeg 8, Georgia, Georgia Italic,
Arial Bold, DIN Condensed and Menlo, run the following commands.

    npm ci
    bash render.sh
    bash verify.sh

The checked-in frames under ui show the Digidex React app using a separate
CLI profile. The captures follow a competitor search, an advisor relationship
and a contact note. Desktop status, graph benchmarking and linked conversation
lists use idle responses. Cursor movement, connection highlights and camera
moves are editorial overlays.

To refresh the frames in a scratch copy, start the repository's npm run dev
server on port 1420. Run node capture.mjs from this folder with Chrome and
the digidex CLI installed. Each new profile generates new IDs and can change
the graph layout. Check the advisor placement and the resulting edit.

## Player

The Cloudflare Worker serves the player, poster and MP4 with byte-range support.
To stage a new render locally, copy Digidex.mp4 into site/public and generate
site/public/poster.jpg from a frame at 6 seconds. Run Wrangler from site.
The public-check.mjs script expects the Wrangler deployment output in v2.log
in this directory. It tests Chrome playback, seeking, ranges and the full
download against the local master.
