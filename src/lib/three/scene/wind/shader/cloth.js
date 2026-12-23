// The room's fabrics (house/fabricLoader.js): windMove's branch for them.

import { W, f, TAU, springOf } from '../settings.js';

const CL = W.cloth;

export const clothGlsl = /* glsl */ `  #if WIND_CLOTH
  if (windMode > 7.5 && windMode < 8.5) {
    // A fabric in the room (house/fabrics.js): its free parts (windFree, m in a full push) move
    // into the room on the wind and lift a little, with a light flap to and fro, as a spring.
    if (windFree <= 0.0) return vec3(0.0);
    vec2 sp = windSpring(w.xz, 0.1, ${f(springOf(CL.hz))});
    float push = windFloor(sp.x) * gain * windCurtains;
    float flap = ${f(CL.flap)} * push * windStir(push, sp.y * gain) * windNoise(${f(TAU * CL.rate)} * t + dot(w, vec3(2.1, 1.3, 1.7)), 0.37);
    o = (windIntoRoom(wd3) * (push + flap) + vec3(0.0, ${f(CL.up)}, 0.0) * push) * windFree;
    // In the flood it lifts off and ripples slowly.
    float wet = windWet(w.y);
    if (wet > 0.0) {
      float ft = windFlood.y;
      float roll = sin(ft * 0.9 + dot(w, vec3(3.1, -4.2, 2.3)));
      vec3 afloat = (vec3(0.25 * sin(ft * 0.5 + w.y * 4.0), 0.75 + 0.45 * roll, 0.75) + 0.35 * roll * wd3) * windFree * 1.5;
      o = mix(o, afloat, wet);
    }
    return windToLocal(m, o);
  }
  #endif
`;
