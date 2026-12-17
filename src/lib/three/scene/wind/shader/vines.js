// The hanging vines and their leaves: windMove's branch for them.

import { W, f, TAU, springOf, SP } from '../settings.js';

const L = W.leaf;

export const vineGlsl = /* glsl */ `  #if WIND_VINE
  if (windMode > 3.5 && windMode < 4.5) {
    // A vine, held at its top: it swings downwind with the wind there like a pendulum (its spring),
    // each strand on its own (its own phase) and later further down it, so a swing runs down the
    // strand; its leaves flip on their petioles.
    // Its own frame: the vine's matrix, or, joined with others into one mesh (vegetation/joinVines.js),
    // the origin and scale it had (its height in its own space from them: the vines only turn about y).
    vec3 origin = windOrigin.w > 0.0 ? windOrigin.xyz : modelMatrix[3].xyz;
    float height = windOrigin.w > 0.0 ? (w.y - windOrigin.y) / windOrigin.w : local.y;
    float hold = clamp((windKind.x - height) / ${f(W.vine.length)}, 0.0, 1.0);
    if (hold <= 0.0) return vec3(0.0);
    float ph = windHash(floor(origin * 4.0)); // the whole vine's phase, or its strand's
    if (windLimb.w > 0.0) ph = windHash(windLimb.xyz + floor(origin * 4.0));
    vec2 sp = windSpring(w.xz, windKind.z + ${f(W.vine.down)} * hold, ${f(springOf(SP.vine))});
    float wind = windFloor(sp.x) * gain;
    float sway = windNoise(${f(TAU / 3.1)} * t * (0.85 + 0.3 * ph) - hold * ${f(W.vine.wave)}, ph);
    o = (wd3 * wind * windLean + side * 0.3 * sway * windStir(wind, sp.y * gain)) * windKind.y * hold * hold;
    vec3 leaf = vec3(0.0);
    #ifdef USE_INSTANCING
      // The leaf's own space: its petiole at the origin, the blade along +y, facing +z (leaf.js).
      float s = windShake(windAt(w.xz, 0.0) * gain) * (0.4 + 0.6 * hold);
      if (s <= 0.0) return windToLocal(m, o);
      float hs = windHash(instanceMatrix[3].xyz);
      float fa = ${f(W.vine.flip)} * s * sin(t * ${f(L.rate * TAU)} * (0.75 + 0.5 * hs) + hs * ${f(TAU)});
      float ta = ${f(W.vine.twist)} * s * sin(t * ${f(L.rate * TAU * 0.8)} * (0.7 + 0.6 * fract(hs * 7.13)) + hs * 17.0);
      vec3 q = vec3(p.x, p.y * cos(fa) - p.z * sin(fa), p.y * sin(fa) + p.z * cos(fa));
      q = vec3(q.x * cos(ta) + q.z * sin(ta), q.y, -q.x * sin(ta) + q.z * cos(ta));
      leaf = q - p;
    #endif
    return windToLocal(m, o) + leaf;
  }
  #endif
`;
