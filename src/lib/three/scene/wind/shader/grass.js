// The far bank's blades: windMove's branch for them.

import { W, f, TAU } from '../settings.js';

const L = W.leaf;

export const grassGlsl = /* glsl */ `  #if WIND_GRASS
  if (windMode > 2.5 && windMode < 3.5) {
    // Grass: unit blades, root 0 .. tip 1. The tip leans with the wind at the blade, and shivers in a strong push.
    float hold = p.y;
    if (hold <= 0.0) return vec3(0.0);
    float wind = windAt(w.xz, 0.05) * gain;
    float shiver = windShake(wind);
    if (shiver > 0.0) {
      float hs = windHash(floor(m[3].xyz * 8.0));
      shiver *= sin(t * ${f(L.rate * TAU * 1.3)} * (0.8 + 0.4 * hs) + hs * ${f(TAU)});
    }
    o = (wd3 * windKind.y * wind * min(windLean, ${f(W.grass.leanUpTo)}) + (side * 0.7 + wd3 * 0.3) * windKind.z * shiver) * length(m[1].xyz) * hold * hold;
    return windToLocal(m, o);
  }
  #endif
`;
