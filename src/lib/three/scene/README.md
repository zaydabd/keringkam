# The scene

`index.js` (`createScene`) sets up the renderer, adds the two items and the passes over them, runs
the frame loop, takes the panels' changes (`setLook`, `setQuality`) and frees everything on
`destroy()`. What follows the sun listens for it (`settings/timeOfDay.js` `onSun`), so setting the
hour is one call.

- **stage/**: what frames the scene. Lights (`lights.js`), the shadows (`shadows.js`: what casts,
  from its maker's label, `../shadowLabel.js`, and when each light's are drawn), the camera's
  shots and moves (`camera.js`, with `shots.js` and `controls.js`), the resolution and its pacing
  (`resolution.js`) and the frame counter (`frameRate.js`). `loadSteps.js`: what is joined, trimmed and
  freed before the first frame, in order.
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
  (`sunRays.js`), takram's clouds (`takramClouds.js`, `takramWeather.js`), AO (`ao.js`), the ink,
  the watercolour pigment (`watercolour.js`), the sun rays added in, the glow (`bloom.js`), the
  finish (exposure, tone map, grade) and anti-aliasing. `meter.js` is a light meter for
  checking only (`?debug=meter`).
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
    own code there too. `?windcensus=s` logs every moving part after s seconds (the check for
    refactors).
  - `effects/leafBits.js`: small leaf bits blown off the plants in a strong push, and petals off the pink tree by the house.
  - `effects/index.js` (`createSunEffects`): the sun's effects below, the sun's disc and the
    clouds' shade, with their Look sliders.
  - `effects/sunDust.js`: dust specks that show only in the sun's beams.
  - `effects/sunBounce.js`: the sun patches on the floor lighting the room around them.
  - `effects/roomLight.js`: how light behaves in the room: it bounces (light probes), and shines on varnish, glaze and metal thread. The Room light setting.
  - `house/floorMirror.js`: the room mirrored in the polished floor. The Floor reflection setting.
  - `effects/curtainGlow.js`: curtains glowing with the sun behind them.
- **flood/** (`createFlood`): the river comes in, by the "Let the river in" button (`setFlood`); nothing of it is
  made before then. `settings.js` (its numbers, and the heights of the river and of the room's water over time),
  `leaks.js` (where it gets in: over the sills, through the lattice and the joints of the boards, house/room.js
  `boardSeams`), `pour.js` (those streams, their splashes and bubbles), `waves.js` (the small waves and the light
  they throw, traced through them), `waterPass.js` (the water itself, a pass before the glow: surface, murk,
  shafts, ripples of light), `pieces.js` (the chairs and low table, cut out of the room's merged meshes and
  floated), `fish.js` (empurau, tiger barbs, a crocodile outside), `motes.js` (specks and bubbles). The curtains
  and fabrics drift through the wind's shaders (`windFlood`, `wind/shader/`). The Effects panel changes it while
  it runs (`setLook`).
- **settings/**: what the panels control, kept in the browser. `look.js` (the Look panel's
  switches and sliders), `effects.js` (the Effects panel's: the flood, each theme's shader, ink and wash, the
  room's light; all of it changes at once, `setEffects`), `quality.js` (the Graphics panel: every number that trades picture for
  speed), `timeOfDay.js` (the sun's colour and place by the time of day), `exposure.js` (the
  camera's exposure, fixed by hand, and how bright the outside is against the room).

Shared by all of them:
- `themes/`: colours and looks. `styles.js`: the same room as an oil painting, anime, block print or
  pencil sketch, repainted by the shader in `post/restyle.js`; or made of songket, beads,
  shadow puppets, stained glass or cut paper (`post/craftLooks.js`). `setTheme` changes the theme while the
  page runs: its shader is compiled first (`post.prepareStyle`), then the ink and wash are swapped and the wood
  repainted (`house.repaint`). Only the clay look needs a reload (`switchesLive`).
- `shared/`: `layers.js` (render layers), `compileAhead.js` (full-screen shaders compiled in the background), `shaderPatch.js` (patching a built material's shader),
  `metrics.js` (the inspection metrics, `window.__interiorMetrics`),
  `stableShadows.js` (the sun's soft shadows, steady when the view turns), `perf.js` (the
  performance run, `?perf`), `debugMaterials.js` (the clay and flat looks)
- `paint/core.js`: the brush tools
- `../common.js` and `../textures.js`: the fabric photos and their texture store
- `../vegetation/`: the plants, and `stylised.js`, the plant builder both items use
- `../../utils/`: random, noise and URL options
