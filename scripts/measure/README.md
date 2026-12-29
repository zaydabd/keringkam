# Measuring scripts

The scripts we use again and again to check a change. Each drives this PC's own Chrome
(`playwright-core`, no browser download) against the dev server, which must be running
(`npm run dev`; pass `--url=http://localhost:<port>` if it is not on 5174).

| Script | What it gives | Example |
|---|---|---|
| `window-shot.mjs` | The window shot with every pass, the clock stopped, for before/after pictures. Takes `--q=` (any test options, such as `quality=veryHigh`), `--w --h --dpr --t --wait`. | `node scripts/measure/window-shot.mjs out.png --q=quality=veryHigh` |
| `visitor-shot.mjs` | Opens the window through the menu with the clock running. Use it to check for outlines that stand still while leaves sway. | `node scripts/measure/visitor-shot.mjs out.png --q=quality=veryHigh` |
| `diff.mjs` | The share of pixels that differ between two same-size PNGs, and a picture of where (red). About 1.5% is noise. | `node scripts/measure/diff.mjs a.png b.png diff.png` |
| `crossings.mjs` | Where two shapes pass through each other, triangle by triangle. A module, not a command. | `node --test tests/roomClearance.test.mjs` uses it |
| `triangles.mjs` | Triangles drawn in one frame at the window, by pass and by plant mesh. Writes JSON. | `node scripts/measure/triangles.mjs out.json --q=quality=medium` |
| `gpu-times.cjs` | GPU time of each pass (seat shot, the move, window shot). Use `--gl=default` for the real GPU. | `node scripts/measure/gpu-times.cjs out.json --gl=default --url=http://localhost:5174 --q=quality=veryHigh` |
| `seen-outside.mjs` | What of the garden and the house's outside can be seen from inside the room, part by part. Run it before cutting or adding detail there (`garden.js` `GARDEN.unseen`, `exterior.js`). | `node scripts/measure/seen-outside.mjs out.json --q=quality=veryHigh` |
| `memory.mjs` | What fills the page's memory: geometry by mesh kind, textures, JS heap. Takes `--q=` (default `quality=veryHigh`). | `node scripts/measure/memory.mjs out.json` |
| `heap-snapshot.mjs` | A saved heap snapshot's buffers grouped by what holds them. | `node scripts/measure/heap-snapshot.mjs page.heapsnapshot` |
| `settings.mjs` | A preset's graphics settings with changes, as JSON for `LS=...`. | `LS=$(PRESET=high node scripts/measure/settings.mjs ao=full) node scripts/measure/window-shot.mjs out.png` |

Rules learned (PERFORMANCE.md has the full list):
- An address sets nothing. `--q=` hands the page its test options (`src/lib/utils/testOptions.js` lists them all).
- `debug=1` enables inspection with the visitor's rendering settings. Use `--q=quality=veryHigh&sway=off` in quotes for a wind-free shot.
- Trust a pass's median, not the frame total: the GPU timer's total jumps 1 to 2 ms at random.

`scripts/shot.mjs` (`npm run shot`) is the general screenshot from any eye or shot.
The one-off scripts written for a single question stay with their findings in `research/`.
