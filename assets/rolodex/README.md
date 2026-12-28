# Digidex · Your digital Rolodex

A 31-second product film for [Digidex v0.1.0](https://github.com/robertdevore/digidex/releases/tag/v0.1.0). It shows how to find a contact, recover a conversation, and see who is connected. The interface frames come from Digidex running with a separate profile.

The Bloodshot timeline drives all 930 frames. It sets the cuts and provides the easing for the card fan, screen moves, and introduction trace. The Canvas compositor draws the monochrome graphics and places the captured screens and Departure Mono titles. FFmpeg encodes the picture and mixes Brian’s ElevenLabs v4 voiceover with an original Sound instrumental.

## Render

Install Node, FFmpeg, and Departure Mono. Set `DEPARTURE_MONO_FONT` if the font is outside `~/Library/Fonts`.

```sh
npm ci
npm run stills
npm run render
./verify.sh
```

The checked-in plates, audio stems, and `motion.tsv` reproduce the cut. To refresh motion with Bloodshot revision `a08a238ef37841e9a03dfda31c40f7a56df5bb70` and Blood 0.0.23, copy `rolodex.blood` to `src/examples/flagship/` in a configured Bloodshot checkout. Run `./scripts/bloodshot build rolodex`, then run `./target/rolodex 2>&1 | sed -n 's/^motion //p'`. Save the output as `motion.tsv`.

To refresh the plates, start Digidex’s Vite server on port 1431 and set `DIGIDEX_CLI` to a CLI built from the same source. Run `npm run capture` with Google Chrome installed. The capture script creates and removes its own profile.
