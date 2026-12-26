# Digidex for macOS

[Play the launch film](Digidex-Launch.mp4)

Who can introduce you to the editor of Dev Weekly? Follow a contact from People to Network, then trace a two-hop path from Maya Chen through Leo Park to the newsletter.

The names, relationships and task are fictional. The People, Network and Command Center stills use the Digidex frontend with a temporary profile served by the native CLI. The capture adapter routed domain requests to the CLI instead of opening the Tauri window. The CLI lacked the newer conversation-history action. The film uses only the dossier overview, network and task list.

The path graphic summarizes the output of the following command. MAYA and WEEKLY represent the IDs of the person and organization in the example profile.

```sh
digidex graph path "$MAYA" "$WEEKLY" --depth 2
```

The graph follows recorded relationships. The example uses unverified links. Digidex does not make an introduction on the user's behalf.

## Render

Use Node 26, npm and FFmpeg. Run `npm ci` and `node film.mjs preview` to inspect eight scenes. Move the existing MP4 aside before running `bash render.sh`. The renderer refuses to overwrite a master.

The cut uses the Digidex SVG, its sage and ink palette, Departure Mono, a rotating halftone globe and the instrumental Kujo Dither Proof launch cue. The end card omits version, date and download URL.
