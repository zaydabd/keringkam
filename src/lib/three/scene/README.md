# The scene

`index.js` (`createScene`) sets up the renderer, adds the two items, runs the frame loop and
frees everything on `destroy()`.

- **stage/**: what frames the scene. Lights, camera shots, controls and frame pacing.
- **world/**: the shared layout. `PLAN` (the room), `HOUSE` (its shell), `SITE` and `WINDOW_EYE`
  (the riverside).
- **Items.** Each one returns `{ group, update(t, dt), dispose() }`:
  - **house/** (`createHouse`): the room, furniture, curtains, fabrics, the house's shell, its
    paint, and `garden/` (the garden and the house's plant placement).
  - **riverside/** (`createRiverside`): from where the garden ends to the far bank. That covers
    the waterfront, forecourt, river, boats, bridge, the Assembly building, the banks and the far
    bank's grass and plants, plus its own paint and sky.
- **post/**: the passes on the finished image. AO, ink, watercolour pigment, the exposure meter,
  the finish and anti-aliasing.
- **The look outside.** Passes run once, after the items are made, over the outside's
  materials (the room is never touched). Each returns its stats, and blend and tones also
  `set()` and `dispose()`:
  - `mix.js` (`applyMix`): one light and stronger colours outside.
  - `blend.js` (`applyBlend`): painted shadows under things, and the outside's bounce light.
  - `tones.js` (`applyTones`): lighter tops on the crowns.
  - `look.js`: the Look panel's switches for all three, kept in the browser.
  - `shaderPatch.js`: the shared way they patch a material's shader.

Shared by all of them:
- `themes/`: colours and looks
- `layers.js`: render layers
- `toon.js`: toon ramp and outline
- `quality.js`: settings
- `stableShadows.js`: the sun's soft shadows, steady when the view turns
- `perf.js`: the performance run (`?perf`)
- `debugMaterials.js`
- `paint/core.js`: the brush tools
- `../vegetation/`: the plants, and `stylised.js`, the plant builder both items use
- `../../utils/`: random, noise and URL options
