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
    // Sample the whole leaf at its stalk root. A blade can turn around that
    // point but must travel by exactly the same world displacement as its stem.
    #ifdef USE_INSTANCING
      vec3 anchor = m[3].xyz;
      float height = instanceMatrix[3].y;
    #else
      vec3 anchor = w;
      float height = local.y;
    #endif
    if (windOrigin.w > 0.0) height = (anchor.y - origin.y) / windOrigin.w;
    float hold = clamp((windKind.x - height) / ${f(W.vine.length)}, 0.0, 1.0);
    if (hold <= 0.0) return vec3(0.0);
    float ph = windHash(floor(origin * 4.0));
    vec2 sp = windSpring(anchor.xz, windKind.z + ${f(W.vine.down)} * hold, ${f(springOf(SP.vine))});
    float wind = windFloor(sp.x) * gain;
    float clock = ${f(TAU / 3.1)} * t;
    float wave = hold * ${f(W.vine.wave)};
    float sway = windNoise(clock * (0.85 + 0.3 * ph) - wave, ph);
    if (windLimb.w > 0.0) {
      // Match the parent at the fork, then ease into the strand's own swing.
      float strand = windHash(windLimb.xyz + floor(origin * 4.0));
      float free = smoothstep(0.0, windLimb.w * 0.4, windLimb.y - height);
      sway = mix(sway, windNoise(clock * (0.85 + 0.3 * strand) - wave, strand), free);
    }
    o = (wd3 * wind * windLean + side * 0.3 * sway * windStir(wind, sp.y * gain)) * windKind.y * hold * hold;
    #ifdef USE_INSTANCING
      // A rotated leaf in the narrowed middle panel has non-orthogonal axes.
      // Use the full inverse here so the panel scale cannot shift the pivot.
      vec3 move = inverse(mat3(m)) * o;
      // The leaf's own space: its petiole at the origin, the blade along +y, facing +z (leaf.js).
      float s = windShake(windAt(anchor.xz, 0.0) * gain) * (0.4 + 0.6 * hold);
      if (s <= 0.0) return move;
      float hs = windHash(anchor);
      float fa = ${f(W.vine.flip)} * s * sin(t * ${f(L.rate * TAU)} * (0.75 + 0.5 * hs) + hs * ${f(TAU)});
      float ta = ${f(W.vine.twist)} * s * sin(t * ${f(L.rate * TAU * 0.8)} * (0.7 + 0.6 * fract(hs * 7.13)) + hs * 17.0);
      vec3 q = vec3(p.x, p.y * cos(fa) - p.z * sin(fa), p.y * sin(fa) + p.z * cos(fa));
      q = vec3(q.x * cos(ta) + q.z * sin(ta), q.y, -q.x * sin(ta) + q.z * cos(ta));
      return move + (q - p);
    #else
      return windToLocal(m, o);
    #endif
  }
  #endif
`;
