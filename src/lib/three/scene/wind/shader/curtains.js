// The curtains and valances (house/curtains.js), from where they hang: their label (house/index.js).

import { W, f, TAU, springOf } from '../settings.js';

const C = W.curtain;

/** `curtain`: { valance: [y0, y1], tie, rod (the back windows'), top, sideWall, sideSill } (m, the room's space). */
export const curtainGlsl = (
  CU,
) => /* glsl */ `// The curtains, in the room's own space (where they hang: CU, their label), and the valances over the back windows (windKind.x
// 1). Each swings as a spring (a pendulum about its length: in, a little past, and back). A back
// window's sheer is held at the rod and tied back at the tie: above the tie it bellies into the
// room; below it the tail swings in, and along the window as the wind blows, its hem lifting.
// The side window's hangs loose on the right wall (x = room.x1), on the lee side: it bellies and
// swings in from its rod, less. Ripples run down the folds, and the cloth flutters at the top of a
// strong push. All times the Curtains slider.
#if WIND_CURTAIN
vec3 windCurtain(vec3 p, vec3 w, float gain) {
  float k = gain * windCurtains;
  if (k <= 0.0) return vec3(0.0);
  vec2 sp = windSpring(w.xz, 0.15, ${f(springOf(C.hz))});
  float swing = windFloor(sp.x) * k;
  float stir = windStir(swing, sp.y * k);
  float t = windClock;
  float a = dot(p.xz, vec2(1.3, 1.1));
  if (windKind.x > 0.5) {
    // A valance: held along its top; its hem stirs into the room.
    float hem = clamp((${f(CU.valance[1])} - p.y) / ${f(CU.valance[1] - CU.valance[0] + 0.025)}, 0.0, 1.0);
    return vec3(0.0, 0.0, 1.0) * ${f(C.valance)} * hem * hem * (swing + 0.5 * stir * windNoise(${f(TAU * 0.6)} * t + a, 0.3));
  }
  float onSide = step(${f(CU.sideWall - 0.3)}, p.x);
  float top = mix(${f(CU.rod)}, ${f(CU.top + 0.05)}, onSide);
  float bottom = mix(0.05, ${f(CU.sideSill + 0.02)}, onSide);
  float hold = mix(${f(CU.tie)}, top, onSide); // the tail hangs from the tie-back, or the side window's rod
  // The belly: none at the rod and at the tie (the side window's: at the rod and the hem).
  float belly = sin(${f(Math.PI)} * clamp((top - p.y) / (top - mix(${f(CU.tie)}, bottom, onSide)), 0.0, 1.0));
  float tail = clamp((hold - p.y) / (hold - bottom), 0.0, 1.0);
  if (belly + tail <= 0.0) return vec3(0.0);
  vec2 wd2 = normalize(uWind);
  vec3 wd = normalize(windToLocal(modelMatrix, vec3(wd2.x, 0.0, wd2.y)));
  vec3 into = mix(vec3(0.0, 0.0, 1.0), vec3(-1.0, 0.0, 0.0), onSide);
  vec3 along = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), onSide);
  float reach = pow(tail, 1.3); // the tail curves: the hem swings most
  vec3 o = (into * (${f(C.billow)} * (0.6 + 0.4 * max(dot(wd, into), 0.0)) * reach + ${f(C.balloon)} * belly)
    + along * ${f(C.drift)} * dot(wd, along) * reach
    + vec3(0.0, ${f(C.lift)}, 0.0) * tail * tail) * swing;
  float now = windAt(w.xz, 0.0) * gain;
  float ripple = sin(${f(TAU / C.period)} * t - (top - p.y) * 2.5 + a);
  float flutter = smoothstep(${f(C.flutterFrom)}, 1.0, now) * (0.6 * sin(t * 31.0 + p.y * 9.0 + a * 7.0) + 0.4 * sin(t * 23.0 + p.x * 13.0 + p.z * 11.0));
  o += (into * ${f(C.ripple)} * stir * ripple + (into * 0.7 + along * 0.3) * ${f(C.flutter)} * windCurtains * flutter) * min(belly + tail, 1.0);
  return o * mix(1.0, ${f(C.side)}, onSide);
}
#endif
`;
