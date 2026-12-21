// The painted sky dome for the view outside: a watercolour blue wash, no clouds (the clouds are
// takram's, post/takramClouds.js; the user, 2026-12-06: "get rid of anything from the old clouds").

import * as THREE from 'three';
import { rng, canvas, texture, css, vary, blot } from '../paint/core.js';

/**
 * The sky for the window view: the blue gradient fading to the haze colour at the horizon, and
 * (R4's watercolour, pass e6) an uneven wash over it and paper grain. Equirectangular: the upper
 * half of the canvas is the sky, the lower half takes the haze colour.
 */
export function paintSoftSky(seed = 25, { colours: C, pattern: P, haze }) {
  const r = rng(seed);
  const W = 2048;
  const H = 1024;
  const horizon = H / 2;
  const [c, g] = canvas(W, H);
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  // The blue is painted more saturated than it should look: the room's grade takes about a third
  // of the colour out again.
  for (const [at, colour] of C.gradient) sky.addColorStop(at, colour);
  sky.addColorStop(1, `rgb(${haze})`);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, horizon);
  g.fillStyle = `rgb(${haze})`;
  g.fillRect(0, horizon, W, horizon);
  const { wash: Wa, grain: Gr } = P;
  if (Wa) {
    // broad flat strokes of a paler and a deeper blue
    for (let n = 0; n < Wa.strokes; n++) {
      const y = horizon * (0.05 + 0.9 * r());
      const len = vary(r, Wa.length);
      blot(
        g,
        W,
        r() * W,
        y,
        len / 2,
        vary(r, Wa.thick) / 2,
        css(r() < 0.5 ? C.washLight : C.washDeep),
        vary(r, Wa.opacity),
      );
    }
    // blooms: irregular pale patches where water ran back into the drying wash
    for (let n = 0; n < Wa.blooms; n++) {
      const x = r() * W,
        y = horizon * (0.15 + 0.7 * r()),
        rad = vary(r, Wa.bloom);
      for (let k = 0; k < 5; k++)
        blot(
          g,
          W,
          x + (r() - 0.5) * rad * 1.6,
          y + (r() - 0.5) * rad * 0.6,
          rad * (0.4 + 0.4 * r()),
          rad * (0.2 + 0.2 * r()),
          css(C.washLight),
          0.12,
        );
    }
  }
  if (Gr) {
    // paper grain over the whole sky: tiny pale and dark specks
    for (let n = 0; n < Gr.count; n++) {
      g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${Gr.opacity})` : `rgba(${css(C.pool)},${Gr.opacity})`;
      g.fillRect(r() * W, r() * horizon, 1 + r(), 1 + r());
    }
  }
  const t = texture(c, [1, 1], false);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
