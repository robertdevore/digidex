# Breakfast

Five-second 3D acting test for The Second Bid. The negotiator and room are
original procedural models based on the breakfast and portrait panels in
../second-bid/shots.png. No stock frames or generated motion clips are used.

Blood 0.0.23 and Bloodshot a08a238 produce 120 rows of minimum-jerk curves
in poses.txt. Columns control the cup, gaze, head turn, nod, eyelids, smile
and hand release. To refresh them on Linux, use a disposable copy of the
configured Bloodshot workspace with its compiler and native dependencies.

    bash clock.sh /absolute/path/to/bloodshot "$PWD"

The saved poses let the rest of the render run independently. Use Node 26,
Chrome and FFmpeg with libx264. Three.js constructs the geometry, articulates
the joints and renders shadow and focus passes. foley.mjs models the sound of
ceramic contact, cloth and room tone. No narration or music is included.

    npm ci
    node render.mjs
    bash encode.sh

Use node render.mjs 0 46 75 119 to inspect selected frames. The encode step
requires all 120 frames. It decodes the result and checks both streams.
The public directory is the only deployed content. Run Wrangler from here
and save its output as deploy.log for node check.mjs to test playback,
looping, seeking and byte-for-byte download integrity.
