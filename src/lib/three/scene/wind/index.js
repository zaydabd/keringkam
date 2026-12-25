// Wind (the user, 2026-12-04: "now i want to add aesthetics.. wind"; "curtains should also sway";
// then, on the first version: "wind is supposed to be realistic", "wind should also affect
// individual leaves not just the entire thing", "for now let it be a constant breeze, like a
// sine.. that control is by a sine wave for now", "the leaf shake dont make it like everywhere
// like random", "blow more left to right with it going in a bit", "curtains should flutter a bit
// too sometimes based on wind strength").
//
// How it moves, after the usual game method (GPU Gems 3 ch. 16, Crysis: main bending and detail
// bending; SpeedTree's leaf tumble; Ghost of Tsushima's wind scrolled across the land), all in the
// vertex shaders, after the scene is made (like tones.js):
//   - One control: the wind's strength over time, for now a sine (`breeze`). It travels downwind
//     at `speed`, so each place feels a push a moment after the place upwind of it: bands of push
//     roll across the far bank's grass. The way it blows is the river's (riverside/water.js
//     WIND.dir), so the water and the plants agree.
//   - Each plant bends downwind from its own base (`windRoot`: its base and height, per vertex),
//     the top most, keeping its length (a bend, not a stretch), as a spring: the lean builds up,
//     swings a little past and settles, big plants slower; its top answers later than its base, so
//     the push runs up it; a light sway of its own on top (detuned sines, so it never repeats).
//     Things ease back as the wind drops, never past upright. (The user, on the springless
//     version: "when the branch leans it looks too robotic".)
//   - Its branches move on their own (GPU Gems 3 ch. 6): each limb and twig turns about its own
//     joint (`windLimb`, `windTwig`: per vertex, from the plant generators), out of step with the
//     rest; the wind presses back the ones that face it, the ones on the lee side flap, the ones
//     side-on swing sideways, and all stir most while the push builds. A bush's leaves, which have
//     no branches, swing with made-up canes and sprigs (house/garden/garden.js); a vine's strands
//     each swing on their own, later further down. A plant without them: its
//     parts out of step by where they sit round its axis.
//   - Each leaf turns on its stalk (the cards: about the card's stalk end; the vines' leaves: about
//     their petiole) and turns edge-on a little, each at its own rate, but only where the wind is
//     strong at that moment, and most on the outside facing the wind: the shake passes through a
//     bush with the push, and the leaves are still between pushes.
//   - The curtains swing in on the wind as a spring (the user, on the first version: "the curtains
//     should be blowing more", "could also baloon up abit"): a back window's bellies into the room
//     above its tie-back and its tail swings in below it, the hem lifting; the side window's
//     bellies in. Ripples run down their folds; at the top of a strong push their free edges
//     flutter. The valances' hems stir. The Look panel's Curtains slider sets how much.
//   - The fabrics in the room stir a little where they hang free of what they rest on (the user:
//     "the songkets and thingfs insidew justtt a bit"), the songket over the window rail most.
//   - The room's plants sway gently, less the further from the back windows; the strands that
//     trail from a pot swing in from where they leave it.
//   - The flags in front of the Assembly fly out and wave; the bridge's banners flutter.
//   - The bougainvillea's cards keep their depth from where they rest (its "range"), so overlapping
//     cards cannot swap front and back as they move (the flicker fix, bougainvillea/materials.js,
//     holds). Its edge pass (materials.js userData.edge) moves with it.
//   - The ink (toon.js createOutline) draws every object with one material of its own: that
//     material takes the move too, read from a byte per vertex that says how each moving object
//     moves (patchOverrides), so the lines stay on what moves.
//   - The shadows stay where they are (the painted ones are traced against fixed boxes).
// Not moved: the room's furniture and walls, and the hyacinth (it floats on the water and already
//
// The files: settings.js (the numbers and the kinds), clock.js (the strength over time),
// movers.js (what moves, from the makers' labels), cloth.js (the room's fabrics), shader/ (the
// vertex shader, in pieces). This file puts them together.

import { chainCompile } from '../shared/shaderPatch.js';
import { INK_LAYER } from '../shared/layers.js';
import { NOWHERE, settings } from './settings.js';
import { createWindClock } from './clock.js';
import { gatherMovers, handed, fnv } from './movers.js';
import { addCloth } from './cloth.js';
import { patchVertex } from './shader/index.js';
import { EVERY_MODE } from './shader/branches.js';

export { WIND_LOOK, windRise, windGaps } from './settings.js';

/**
 * Adds the wind to the plants under `roots` (the outside's), the room's plants under `room`, and
 * the `curtains` and `valances` meshes, once, after the scene is made (scene/index.js); the room's
 * fabrics come later (addCloth). `indoors`: the room's walls (x0 x1 z0 z1), where the wind
 * weakens away from the back windows. `river` is the water's uniforms (uWind: the way it
 * blows; uWindStrength: how hard), shared so both move as one, and `setRiver(strength)`, which
 * the strength drives. `control` is { sine, strength, lean }: pushes that come and go, or a steady wind, at `strength` (0..1);
 * `lean` multiplies how far the plants lean in a full push (the Lean slider); `pickup` (0..1) is the
 * Pick-up slider (how quickly the push builds up); `period`, `lull`, `vary` and `varyGap` the sine's (clock.js setControl); `curtains` (0..2) the Curtains slider.
 * Returns { stats, update(t), set(on), setControl(control), strengthAt(x, z), way(), window,
 * patchOverrides(overrides), addCloth(meshes), dispose() } (strengthAt, way and window: for the
 * leaf bits, leafBits.js).
 */
export function applyWind({
  roots,
  room = null,
  indoors = null,
  curtains,
  valances = null,
  river,
  setRiver,
  on,
  control = { sine: true, strength: 0.5, lean: 1, pickup: 0, curtains: 1 },
}) {
  const clock = createWindClock({ river, setRiver, on, control, curtains });
  const { shared } = clock;
  // What the movers hand over in their labels: where the curtains hang (house/index.js), the
  // flags' size (riverside/index.js); and the room's walls. The shaders read them as they compile,
  // after the walk below.
  const at = {
    ...NOWHERE,
    room: indoors ?? NOWHERE.room,
    curtain: { ...NOWHERE.curtain, ...handed(curtains?.material) },
  };
  const found = gatherMovers({ roots, room, curtains, valances, shared, at });
  const { movers, seen, stats, code, defaults } = found;
  let overridesPatched = false;

  return {
    stats,
    update: clock.update,
    set: clock.set,
    strengthAt: clock.strengthAt,
    way: clock.way,
    gust: clock.gust,
    breeze: clock.breeze,
    window: clock.window,
    setControl: clock.setControl,
    /**
     * The materials a pass draws every object with (scene.overrideMaterial: the ink's edges and
     * masks, toon.js): each takes the move of the object it is drawing, from its geometry.
     */
    patchOverrides(overrides) {
      // The meshes joined since the movers were found, too (below).
      const joined = [];
      for (const r of [...roots, room]) r?.traverse((o) => o.isMesh && o.userData.windKind && joined.push(o));
      const drawn = [...new Set([...movers, ...joined])];
      for (const { material: m, layer } of overrides) {
        // Only the movements of what it draws: the edges' shader with all of them takes the driver
        // about 0.4 s to build, and it is another shader for instanced meshes (which here stay still).
        const modesOf = (instanced) => [
          ...new Set(
            drawn
              .filter((o) => !!o.isInstancedMesh === instanced && o.layers.mask & (1 << layer))
              .map((o) => settings(o.userData.windKind)[0]),
          ),
        ];
        const moves = {
          plain: layer === INK_LAYER ? EVERY_MODE : modesOf(false), // the room's fabrics come later (addCloth)
          instanced: modesOf(true),
        };
        chainCompile(m, `wind-any ${moves.plain}|${moves.instanced}`, (shader) => {
          Object.assign(shader.uniforms, shared);
          patchVertex(shader, moves, 0, at);
        });
        // Still objects lack the attributes: they read these, code 0 (no move).
        m.defaultAttributeValues = { ...m.defaultAttributeValues, windCode: [0], ...defaults };
      }
      // Each moving object's geometry says how it moves, in a byte per vertex the ink reads (its
      // kind, CODES). Not a uniform set as each object is drawn: the ink draws every object with
      // this one material, and would upload its uniforms again between them.
      movers.forEach(code);
      // And the meshes joined since the movers were found (the garden's vines, vegetation/joinVines.js;
      // the room's plants, joinMeshes.js): they keep the mover's userData but not its geometry, so
      // without their own code the ink drew their edges and masks still while the leaves swayed,
      // outlines left behind the leaves, a ghost (the user, 2026-12-17: "check the outlines ... it
      // should follow the leaves").
      joined.forEach(code);
      overridesPatched = true;
    },
    /**
     * The room's fabrics (house/fabricLoader.js), once draped and before their shaders are
     * compiled: each stirs where it hangs free (cloth.js). Returns { name: m at most }.
     */
    addCloth: (meshes) => addCloth(meshes, found, overridesPatched),
    /**
     * Every moving part (`?windcensus`, scene/index.js): its name path, kind, numbers, a hash of
     * its wind attributes and of its compiled vertex shader. Two builds that move the same give
     * the same list (the check for refactors of the wind).
     */
    census() {
      const rows = [];
      for (const o of movers) {
        let path = '';
        for (let a = o; a; a = a.parent) path = `${a.name || a.type}/${path}`;
        const m = [o.material].flat()[0];
        const g = o.geometry?.attributes ?? {};
        const attrs = ['windRoot', 'windLimb', 'windTwig', 'windFree', 'windCode']
          .map((k) =>
            g[k]
              ? `${k}:${g[k].array ? fnv(Array.from(g[k].array, (v) => v.toFixed(4)).join()) : 'on the GPU only'}`
              : '',
          )
          .filter(Boolean)
          .join(' ');
        rows.push(
          `${path} | ${o.userData.windKind} | ${JSON.stringify(seen.get(m))} | ${attrs} | shader ${m.userData.windShader ?? '-'} | noAO ${!!o.userData.noAO}`,
        );
      }
      return rows.sort();
    },
    dispose: clock.dispose, // the patched materials are the scene's
  };
}
