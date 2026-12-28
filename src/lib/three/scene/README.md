# The scene

`index.js` (`createScene`) sets up the renderer, adds the two items and the passes over them, runs
the frame loop, takes the Look panel's changes (`setLook`) and frees everything on
`destroy()`. What follows the sun listens for it (`settings/timeOfDay.js` `onSun`), so setting the
hour is one call.

- **stage/**: what frames the scene. Lights (`lights.js`), the shadows (`shadows.js`: what casts,
  from its maker's label, `../shadowLabel.js`, and when each light's are drawn), the camera's
  shots and moves (`camera.js`, with `shots.js` and `shotMove.js`; a visitor cannot turn or move it), the resolution and its pacing
  (`resolution.js`) and the frame counter (`frameRate.js`). `loadSteps.js`: what is joined, sorted, packed, trimmed and
  freed before the first frame, in order. `seenParts.js`: only the triangles, leaves and blades that show from where the camera is
  are drawn, by ready-made lists (`scripts/seen/` makes them). `drawOrder.js`: solid things before the cut-out leaves. `windowFirst.js`: the opening, the window view faded in,
  then the seat. `steady.js`: the frame rate's limit (30 on phones and tablets, 60 on computers) and an even 30 for a computer that cannot hold 60 (`settings/device.js` picks a new visitor's preset). `shadersFirst.js`: the shaders started first, from a
  ready-made list (`../readyMade.js`, `../loadReadyMade.js`; `npm run ready-made` makes the files).
- **world/**: the shared layout. `PLAN` (the room), `HOUSE` (its shell), `SITE` and `WINDOW_EYE`
  (the riverside).
- **Items.** Each one returns `{ group, update(t, dt), dispose() }`:
  - **house/** (`createHouse`): the room, furniture, curtains, fabrics, the house's shell, its
    paint, and `garden/` (the garden and the house's plant placement). The room's pieces are built
    in metres from shared shapes: `shapes.js` (carved strokes, flowers, tendrils, mouldings, bent and
    lofted bars) and `turning.js` (lathe profiles). `furniture.js`, `curtains.js`, `lattice.js`,
    `hangings.js`, `room.js` and `pots.js` (what the room's plants stand in) use them. Nothing in the
    room may pass through anything else, at rest or in the wind: `tests/roomClearance.test.mjs`. One part has
    one vertex colour, which the ink reads as its id: join relief with `join` to keep lines out of it.
  - **riverside/** (`createRiverside`): from where the garden ends to the far bank. That covers
    the waterfront, forecourt, river, bridge, the Assembly building, the banks and the far
    bank's grass and plants, plus its own paint and sky. Its `dispose()` owns the riverside geometry
    and delegates cleanup to its bridge, vegetation, and other builders with their own resources.
- **post/**: the passes on the finished image (`post.js`, in order): the sun rays' march
  (`sunRays.js`), takram's clouds (`takramClouds.js`, `takramWeather.js`), AO (`ao.js`), the ink (which lays the AO on),
  the watercolour pigment (`watercolour.js`), the glow (`bloom.js`), the finish (`finish.js`: the
  sun rays and the glow added in, exposure, tone map) and anti-aliasing. `fullScreen.js` has the
  vertex shader and material every full-screen draw shares, and what a phone need not copy to memory. `meter.js` is a light meter for
  checking only (`debug=meter`).
- **style/**: the hand-painted look. `toon.js` (the ink outline; the toon ramp is utils/three.js toonGradient), and the look
  outside: passes that run once, after the items are made, over the outside's
  materials (the room is never touched). Each returns its stats, and blend and tones also
  `set()` and `dispose()`:
  `style/outside.js` (`applyOutsideLook`) runs them in order:
  - `style/mix.js` (`applyMix`): one light and stronger colours outside.
  - `style/blend.js` (`applyBlend`): painted shadows under things, and the outside's bounce light.
    Each part reports its own (a riverside builder's `shadows`, the plants' and the garden's
    places); painted again when the sun moves, on the graphics card (`style/shadowPaint.js`).
  - `style/tones.js` (`applyTones`): lighter tops on the crowns.
  They patch materials with `shared/shaderPatch.js`.
- **wind/** and **effects/**: things that move or glow, added after the items are made:
  - `wind/` (`applyWind`, `index.js`): the wind on the plants, branches, curtains, fabrics and flags.
    Everything that moves says what it is: its maker labels its material with
    `labelWind(material, kind, own)` (`../windLabel.js`); an unlabelled part stays still (the console
    names one that sits beside a plant's labelled parts; parts still on purpose say `still`). A
    label may carry the part's own numbers (merged over its kind's, `settings.js`) and its
    measurements: the curtains where they hang (`house/index.js`), the flags their size
    (`riverside/index.js`), each fabric how it hangs (`house/clothHang.js`). The room's walls come in
    as `indoors`. Files: `settings.js` (WIND_LOOK and the kind tables), `clock.js` (the strength over
    time, the springs, windTex), `movers.js` (the walk, the patching, roots and branches),
    `cloth.js` (the fabrics), `shader/` (the vertex shader in pieces: common, plants, vines, grass,
    curtains, cloth, flags; `index.js` puts them together and patches a material). The ink draws
    every mover with its kind's default numbers (CODES), so a plant with its own numbers needs its
    own code there too.
  - `effects/leafBits.js`: small leaf bits blown off the plants in a strong push, and petals off the pink tree by the house.
  - `effects/index.js` (`createSunEffects`): the sun's effects below, the sun's disc and the
    clouds' shade, with their Look sliders.
  - `effects/sunDust.js`: dust specks that show only in the sun's beams.
  - `effects/sunBounce.js`: the sun patches on the floor lighting the room around them.
  - `effects/curtainGlow.js`: curtains glowing with the sun behind them.
- **settings/**: what the panels control, kept in the browser. `look.js` (the Look panel's
  switches and sliders), `quality.js` (the Graphics panel: every number that trades picture for
  speed), `timeOfDay.js` (the sun's colour and place by the time of day), `exposure.js` (the
  camera's exposure, fixed by hand, and how bright the outside is against the room).

Shared by all of them:
- `themes/`: colours and looks
- `shared/`: `layers.js` (render layers), `roundness.js` (how many sides round things get), `shaderPatch.js` (patching a built material's shader),
  `metrics.js` (the inspection metrics, `window.__interiorMetrics`),
  `stableShadows.js` (the sun's soft shadows, steady when the view turns), `perf.js` (the
  performance run, `perf`), `debugMaterials.js` (the clay and flat looks)
- `paint/core.js`: the brush tools
- `../common.js` and `../textures.js`: the fabric photos and their texture store
- `../geometry/`: how small a vertex's numbers are stored (`vertexFormats.js`), and the finished scene packed so (`packGeometry.js`)
- `../vegetation/`: the plants, and `stylised.js`, the plant builder both items use
- `../../utils/`: random, noise and URL options
