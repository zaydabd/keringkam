// The forecourt's flags (from their own size: their label, riverside/index.js) and the bridge's
// banners: windMove's branches for them.

import { W, f, TAU, springOf } from '../settings.js';

const FL = W.flag;
const BN = W.banner;

/** `flag`: { length, height, droop } (m; droop a share of its length). */
export const flagGlsl = (FG) => /* glsl */ `  #if WIND_FLAG
  if (windMode > 8.5 && windMode < 9.5) {
    // A flag (riverside/forecourt.js; uv: 2 x the flag's number + s, s from the pole 0 .. its free
    // end 1; t from its top 0 .. its foot 1). It rests drooping downwind, its foot drawn in to
    // (1 - droop) of its length: the wind lifts it out level and sends waves along it, bigger at
    // the free end.
    float s = uv.x - 2.0 * floor(uv.x * 0.5);
    if (s <= 0.0) return vec3(0.0);
    float ft = uv.y;
    vec2 sp = windSpring(w.xz, 0.0, ${f(springOf(FL.hz))});
    float push = windFloor(sp.x) * gain;
    float fly = smoothstep(0.05, ${f(FL.flyAt)}, push);
    float ph = fract(floor(uv.x * 0.5) * 0.37); // each flag its own
    // A calm wave and a fast one, mixed by the push (a rate that changed with the push would make
    // the wave race as it changed: its phase is the rate times all the time so far).
    float along = ${f(TAU * FL.waves)} * s + ph * ${f(TAU)} + ft * 0.8;
    float wave = mix(sin(along - ${f(TAU * FL.rate)} * t), sin(along - ${f(TAU * (FL.rate + FL.faster))} * t + 1.3), smoothstep(0.0, 1.0, push));
    o = wd3 * ${f(FG.length * FG.droop)} * s * ft * fly // out to its full length
      + side * ${f(FL.wave * FG.length)} * s * (0.3 + 0.7 * push) * wave
      + vec3(0.0, ${f(0.25 * FG.height)}, 0.0) * ft * s * fly; // its foot lifts as it flies out
    return windToLocal(m, o);
  }
  #endif
`;

export const bannerGlsl = /* glsl */ `  #if WIND_BANNER
  if (windMode > 9.5 && windMode < 10.5) {
    // A banner on the bridge's railing (bridge.js; uv: s across 0 .. 1, t from its top 0 .. its
    // hem 1): tied along the top, its hem bellies out with the wind across it and flutters.
    float ft = uv.y;
    if (ft <= 0.0) return vec3(0.0);
    vec3 n = (m * vec4(normal, 0.0)).xyz; // its face (it is two-sided: either way round)
    n = normalize(vec3(n.x, 0.0, n.z) + vec3(1e-4, 0.0, 0.0));
    float now = windAt(w.xz, 0.0) * gain;
    float ph = windHash(floor(w * 0.8));
    float flutter = windNoise(${f(TAU * BN.rate)} * t * (0.8 + 0.4 * ph) + uv.x * 2.0, ph);
    o = n * (${f(BN.belly)} * dot(wd3, n) * now + ${f(BN.flutter)} * (0.3 + 0.7 * now) * flutter) * ft * ft;
    return windToLocal(m, o);
  }
  #endif
`;
