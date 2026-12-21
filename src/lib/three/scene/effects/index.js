// The sun's effects in the room (scene/index.js), each with its Look panel slider:
//   dust     glints where dust crosses a beam, stirred by the wind (sunDust.js); with the rays
//   glow     the curtains and valances glow where the sun shines on their far side (curtainGlow.js)
//   bounce   the sun patches on the floor light the room around them (sunBounce.js): the room,
//            its plants, and its fabrics once draped (addFabric)
//   clouds   a cloud over the sun dims it (post/takramClouds.js cover, the Look panel's Cloud shade)
// and the sun's disc in the sky (riverside/sunDisc.js). Each follows the sun's colour and strength
// itself (timeOfDay.js onSun); the sliders set how much of it each shows (setLook).
// Not in the clay theme or the debug views; ?off=glow and ?off=sunbounce leave those out.

import { applyCurtainGlow } from './curtainGlow.js';
import { createSunBounce } from './sunBounce.js';
import { createSunDust } from './sunDust.js';

/**
 * The sun's effects. `post`: the post passes (post/post.js: rays, takram); `room`: the room's
 * group; `look`: the Look panel's values at the start. Returns { items (each update(t, dt), for
 * the frame), setLook(look), addFabric(mesh), setView(heightPx, fov), dispose() }.
 */
export function createSunEffects({
  renderer,
  scene,
  post,
  sun,
  shadows,
  time,
  wind,
  room,
  roomPlants,
  sunDisc,
  look,
  clay,
  debug,
  off,
}) {
  const items = [];
  const owned = [];
  const own = (x) => (x && owned.push(x), x);
  const plain = clay || debug;

  const dust = post.rays ? own(createSunDust({ sun, wind, amount: look.rays })) : null;
  if (post.rays) {
    post.rays.setAmount(look.rays); // the Look panel's Sun rays slider
    items.push(post.rays); // the rays' streaks slide slowly (post/sunRays.js)
    scene.add(dust.group);
    items.push(dust);
  }
  post.bloom?.setAmount(look.bloom); // the Look panel's Glow slider (post/bloom.js)
  const glow =
    plain || off.has('glow')
      ? null
      : own(
          applyCurtainGlow({
            materials: [room?.getObjectByName('sheer')?.material, room?.getObjectByName('valance')?.material],
            sun,
            shadows,
            amount: look.curtainGlow,
          }),
        );
  if (glow) items.push(glow);
  const bounce = plain || off.has('sunbounce') ? null : own(createSunBounce({ renderer, sun, amount: look.sunBounce }));
  if (bounce) {
    bounce.add(room);
    bounce.add(roomPlants);
    items.push(bounce);
  }

  // The sky: the sun's disc, and takram's clouds (the Look panel's Clouds) over it.
  let current = look;
  post.takram?.setCover(look.clouds);
  if (sunDisc) items.push({ update: () => sunDisc.update(sun.color) });
  if (post.takram && time && !debug) {
    items.push({
      update() {
        const s = 1 - current.cloudShade * post.takram.cover();
        if (Math.abs(s - time.shade()) < 0.003) return;
        time.setShade(s); // the sun's beams, dust, glow and bounce listen (onSun)
      },
    });
  }

  function setLook(l) {
    current = l;
    post.takram?.setCover(l.clouds);
    post.rays?.setAmount(l.rays);
    dust?.setAmount(post.raysOn?.() === false ? 0 : l.rays); // no dust with the Sun rays setting off
    glow?.setAmount(l.curtainGlow);
    bounce?.setAmount(l.sunBounce);
    if (post.outline) post.outline.material.uniforms.throughFade.value = l.inkThrough ?? 0.5; // toon.js
    post.bloom?.setAmount(l.bloom);
  }
  setLook(look);

  return {
    items,
    setLook,
    /** The look again, after a Graphics change it depends on (Sun rays: the dust). */
    refresh: () => setLook(current),
    /** A fabric once draped: lit by the sun patches too. */
    addFabric: (mesh) => bounce?.add(mesh),
    /** The view's height in drawing-buffer pixels and its vertical field of view (the dust's glints). */
    setView: (heightPx, fov) => dust?.setView(heightPx, fov),
    dispose() {
      for (const x of owned.reverse()) x.dispose();
    },
  };
}
