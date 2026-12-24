// The outside's look (scene/index.js), over what the riverside and the garden built:
//   sun     the plants outside share the scene's sun (?plantsun=old keeps their own light,
//           FOLIAGE_SUN behind the viewer, to compare); the room's plants keep it
//   mix     one light and one palette (mix.js); off in the Look panel or ?mix=off, made at load
//   blend   painted shadows under things, and the outside's own bounce light (blend.js)
//   tones   lighter tops on the crowns (tones.js)
// The blend and the tones switch while the page runs (set); none of them in the clay theme or
// the debug views.

import { setFoliageSun } from '../../vegetation/celFoliage.js';
import { applyMix } from './mix.js';
import { applyBlend } from './blend.js';
import { applyTones } from './tones.js';

/**
 * The outside's look over `landscape` (riverside/index.js) and `house` (its garden and outside
 * ground). Returns { set(look), repaint(), stats(), dispose() }.
 */
export function applyOutsideLook({ renderer, landscape, house, sun, look, params, clay, debug }) {
  const roots = [landscape.group, house.outsidePlants];
  if (params.get('plantsun') !== 'old') {
    for (const root of roots) if (root) setFoliageSun(root, sun.userData.toSun); // follows the sun through the day (timeOfDay.js)
  }
  const plain = clay || debug;
  if (!plain && look.mix) console.info('[mix]', JSON.stringify(applyMix({ roots, ground: house.outsideGround })));
  const blend = plain
    ? null
    : applyBlend({
        renderer,
        casters: [...landscape.casters, ...house.outsideCasters],
        ground: {
          toonUp: [...landscape.ground.toonUp, ...house.outsideShadowed],
          toon: landscape.ground.toon,
          cel: landscape.ground.cel,
        },
        roots,
        materials: house.outsideMaterials,
        lawn: house.outsideGround?.color,
        sun, // painted again when it moves (it listens: timeOfDay.js onSun)
        look,
      });
  const tones = plain ? null : applyTones({ roots, on: look.tones });
  if (tones) console.info('[tones]', JSON.stringify(tones.stats));
  return {
    /** The Look panel's switches: the shadows, bounce and tones change at once; the mix needs a reload. */
    set(l) {
      blend?.set(l);
      tones?.set(l.tones);
    },
    /** Paints the shadows under things: before the first frame, and after casters were hidden or shown (blend.js repaint). */
    repaint() {
      blend?.repaint();
    },
    stats: () => blend?.stats ?? null,
    dispose() {
      tones?.dispose?.();
      blend?.dispose();
    },
  };
}
