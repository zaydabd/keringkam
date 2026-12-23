// The curtains and valances (house/curtains.js), from where they hang: their label (house/index.js).

import { W, f, TAU, springOf } from '../settings.js';

const C = W.curtain;

/**
 * `curtain`: { valance: [y0, y1], tie, rod (the back windows'), top, sideWall, sideSill, near: [x0, x1, y, room] }
 * (m, the room's space). `near`: from x0 to x1, up to y, something stands `room` m in front of the cloth.
 */
export const curtainGlsl = (
  CU,
) => /* glsl */ `// The curtains, in the room's own space (where they hang: CU, their label), and the valances over the back windows (windKind.x
// 1). Each swings as a spring (a pendulum about its length: in, a little past, and back). A back
// window's sheer is held at the rod and tied back at the tie: above the tie it bellies into the
// room; below it the tail swings in, and along the window as the wind blows, its hem lifting.
// The side window's hangs loose on the right wall (x = room.x1), on the lee side: it bellies and
// swings in from its rod, less. Ripples run down the folds, and the cloth flutters at the top of a
// strong push. All times the Curtains slider, but never so far that the cloth reaches what stands
// in the room: a swing past half the room it has eases up to that and no further.
#if WIND_CURTAIN
float windWithin(float d, float room) {
  float h = 0.5 * room;
  return abs(d) <= h ? d : sign(d) * (room - h * exp(-(abs(d) - h) / h));
}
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
  // The tie's band holds the cloth in it still.
  belly *= mix(smoothstep(0.045, 0.16, abs(p.y - ${f(CU.tie)})), 1.0, onSide);
  tail *= mix(smoothstep(0.045, 0.16, abs(p.y - ${f(CU.tie)})), 1.0, onSide);
  if (belly + tail <= 0.0) return vec3(0.0);
  vec2 wd2 = normalize(uWind);
  vec3 wd = normalize(windToLocal(modelMatrix, vec3(wd2.x, 0.0, wd2.y)));
  vec3 into = mix(vec3(0.0, 0.0, 1.0), vec3(-1.0, 0.0, 0.0), onSide);
  vec3 along = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), onSide);
  float reach = pow(tail, 1.3); // the tail curves: the hem swings most
  float goIn = (${f(C.billow)} * (0.6 + 0.4 * max(dot(wd, into), 0.0)) * reach + ${f(C.balloon)} * belly) * swing;
  float goAlong = ${f(C.drift)} * dot(wd, along) * reach * swing;
  float lift = ${f(C.lift)} * tail * tail * min(swing, 1.5);
  float now = windAt(w.xz, 0.0) * gain;
  float ripple = sin(${f(TAU / C.period)} * t - (top - p.y) * 2.5 + a);
  float flutter = smoothstep(${f(C.flutterFrom)}, 1.0, now) * (0.6 * sin(t * 31.0 + p.y * 9.0 + a * 7.0) + 0.4 * sin(t * 23.0 + p.x * 13.0 + p.z * 11.0));
  float loose = min(belly + tail, 1.0);
  goIn += (${f(C.ripple)} * stir * ripple + 0.7 * ${f(C.flutter)} * windCurtains * flutter) * loose;
  goAlong += 0.3 * ${f(C.flutter)} * windCurtains * flutter * loose;
  float near = smoothstep(${f(CU.near[0] - 0.25)}, ${f(CU.near[0] - 0.15)}, p.x) * (1.0 - smoothstep(${f(CU.near[1] + 0.15)}, ${f(CU.near[1] + 0.25)}, p.x))
    * (1.0 - smoothstep(${f(CU.near[2] + 0.1)}, ${f(CU.near[2] + 0.4)}, p.y));
  float room = mix(${f(C.most)}, ${f(CU.near[3])}, near);
  room = min(room, ${f(C.behindValance[0])} + ${f(C.behindValance[1])} * max(0.0, ${f(CU.valance[0] - 0.02)} - p.y));
  goIn = windWithin(goIn, mix(room, ${f(C.most)}, onSide));
  goAlong = windWithin(goAlong, ${f(C.mostAlong)});
  vec3 blown = (into * goIn + along * goAlong + vec3(0.0, lift, 0.0)) * mix(1.0, ${f(C.side)}, onSide);
  // The flood pouring in pushes the cloth before it, below the river's own height, and shakes it.
  float ft = windFlood.y;
  float rush = smoothstep(0.05, 0.5, windFlood.z - windFlood.x) * smoothstep(-0.25, 0.35, windFlood.z - w.y);
  if (rush > 0.0) {
    float shake = sin(ft * 8.5 - p.y * 7.0 + a * 5.0) + 0.6 * sin(ft * 13.7 + p.y * 4.0 + a * 9.0);
    blown += into * rush * windWithin(mix(0.1, 0.24, onSide) * reach * (1.0 + 0.16 * shake), room);
  }
  // In the flood: slow folds travel down the cloth, and its tail floats out into the room.
  float wet = windWet(w.y);
  if (wet <= 0.0) return blown;
  float roll = sin(ft * 0.75 - (top - p.y) * 2.6 + a * 1.4) + 0.5 * sin(ft * 0.47 - (top - p.y) * 4.1 + a * 3.0);
  vec3 afloat = into * windWithin((0.2 + 0.09 * roll) * reach + 0.03 * roll * belly, room)
    + along * 0.07 * sin(ft * 0.58 + p.y * 2.2 + a) * (reach + 0.3 * belly) + vec3(0.0, (0.1 + 0.035 * roll) * tail * tail, 0.0);
  return mix(blown, afloat, wet);
}
#endif
`;
