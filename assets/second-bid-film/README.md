# The Second Bid • Short film

This separate 53-second edit follows an unnamed negotiator who uses Digidex
to trace the relationship between a competitor and a past business contact.
The characters, deal and database are fictional. On-screen people are performers
in stock footage.

## Picture and audio

The street, office, restaurant and breakfast sequences use live-action footage.
See sources.txt for the [Mixkit](https://mixkit.co/license/) contributor pages.
Each selected item displayed the Stock Video Free License when downloaded
on 2026-12-27. The edit uses picture only from these clips. The source movies
are excluded from this repository. The local edit uses their 1080p downloads
named by numeric item ID. See footage.sha256 for the exact inputs.

The UI sequence uses real Digidex React screens and a 33-frame mouse drag.
Playwright connects the app to a temporary local Digidex CLI profile.
Runtime status, benchmark checks and empty linked conversations use fixture
responses. Camera framing, pointer and amber sweeps are editorial overlays.
ElevenLabs Brian reads the full script using eleven_v4. Sound supplied the effects and original score.
The additional contact sounds in trace.wav come from the Bloodshot scene
in ../trailer/trace.blood. The original stills are absent from this edit.

## Rebuild

Use a scratch copy with the numbered footage on macOS, Node 26, npm,
Georgia, Menlo and FFmpeg with libx264.

    shasum -a 256 -c footage.sha256
    npm ci
    bash ui.sh
    node finish.mjs
    bash verify.sh

The saved frames lock the map layout. To capture again in a separate copy,
start npm run dev at the repository root and run node capture.mjs here
with Google Chrome and the digidex CLI installed. Check the map positions
and camera marks again as generated IDs affect the layout.

## Share

Run node stage.mjs to split the master into 8 MiB static parts. Extract a poster from the master at 6.4 seconds as site/public/poster.jpg. Run Wrangler in site to
deploy the player. Save the deploy output as deploy.log in this folder and
run node public-check.mjs to verify playback, seeking and the file hash.

## Full-frame revision

The 16:9 edit has no burned-in captions or letterbox masks. The browser
uses the whole viewport and preserves the frame on other aspect ratios.
The recorded take in take-v4.mp3 contains all 13 lines of script.json without
the bracketed directions. narration.mjs places natural speech breaks at the
picture cues with no time stretching. Recheck the cuts for any replacement
take. To remix the existing picture without re-encoding it, run

    mkdir -p build
    node remix.mjs

Review build/review.mp4 before replacing Digidex.mp4.

## Original character references

Run `bash references.sh` from this directory with the adjacent second-bid
assets available. The local ZIP contains the four original frames and shot
directions. Use the portrait as the identity reference and the appropriate
scene as the first frame. Check a short breakfast test for facial continuity
before generating more clips. The current master still uses licensed footage.
