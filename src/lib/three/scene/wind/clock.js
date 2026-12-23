// The wind's strength over time: the sine (its push builds over the Pick-up slider's rise and
// eases back), or the slider's strength, eased; the springs that follow it; and windTex, the
// history the shaders read (row 0 the strength, then each spring's lean and speed). Also what
// the leaf bits ask (strengthAt, way) and the window the slider's push starts from.

import * as THREE from 'three';
import { W, windRise, TAU, HIST, SP, HZ, ROWS } from './settings.js';

/**
 * `river`: the water's wind uniforms (uWind, uWindStrength), shared so both move as one;
 * `setRiver(strength)`, which the strength drives; `on`; `control` (applyWind's); `curtains`: the
 * window's (where the slider's push starts). Returns { shared (the uniforms every wind shader
 * reads), update(t), set(on), strengthAt(x, z), way(), window, setControl(control), dispose() }.
 */
export function createWindClock({ river, setRiver, on, control, curtains }) {
  const P = W.pickup;
  const pickup = { follow: P.follow[0], rise: P.rise[0], table: null }; // table: the rise the sine's table was worked out for
  // The wind over time, for the shaders (windTex): row 0 the strength, then each spring's lean and speed.
  const data = new Float32Array(HIST * ROWS * 4);
  const tex = new THREE.DataTexture(data, HIST, ROWS, THREE.RGBAFormat, THREE.FloatType);
  const springs = HZ.map((hz) => ({ w: TAU * hz, x: control.strength, v: 0 }));
  const shared = {
    windOn: { value: on ? 1 : 0 },
    windClock: { value: 0 },
    uWind: river.uWind,
    uWindStrength: river.uWindStrength,
    windSine: { value: control.sine ? 1 : 0 },
    windLean: { value: control.lean ?? 1 },
    windLagScale: { value: 1 },
    windFrom: { value: 0 },
    windHistFrac: { value: 0 },
    windTex: { value: tex },
    windCurtains: { value: control.curtains ?? 1 },
  };
  const texel = (row, i) => (row * HIST + i) * 4;
  // A spring's step towards strength u (semi-implicit Euler: steady at these small steps).
  const step = (sp, u, dt) => {
    sp.v += (sp.w * sp.w * (u - sp.x) - 2 * SP.damping * sp.w * sp.v) * dt;
    sp.x += sp.v * dt;
  };
  // The slider's: the strength and the springs now, in texel 0.
  const live = (u) => {
    data.set([u, 0, 0, 1], texel(0, 0));
    springs.forEach((sp, k) => data.set([sp.x, sp.v, 0, 1], texel(1 + k, 0)));
    tex.needsUpdate = true;
  };
  // At rest at strength u: every texel, and the springs.
  const settle = (u) => {
    for (const sp of springs) {
      sp.x = u;
      sp.v = 0;
    }
    for (let row = 0; row < ROWS; row++) for (let i = 0; i < HIST; i++) data.set([u, 0, 0, 1], texel(row, i));
    tex.needsUpdate = true;
    pickup.table = null;
  };
  // The sine's push at a share `ph` of its period: it builds up over `rise` s and eases back over
  // the rest of the period (at half the period, the plain sine).
  const push = (ph, rise) => {
    const r = THREE.MathUtils.clamp(rise / W.breeze.period, 0.02, 0.98);
    const x = ph < r ? ph / r : 1 - (ph - r) / (1 - r);
    return W.breeze.base + (1 - W.breeze.base) * (0.5 - 0.5 * Math.cos(Math.PI * x));
  };
  // The sine's one period: its push, and each spring once it keeps time with the beat (after 4 periods).
  const sineTable = (rise) => {
    const sub = 8;
    const steps = HIST * sub;
    const dt = W.breeze.period / steps;
    for (let i = 0; i < HIST; i++) data.set([push(i / HIST, rise), 0, 0, 1], texel(0, i));
    springs.forEach((s, k) => {
      const sp = { w: s.w, x: W.breeze.base, v: 0 };
      for (let n = 0; n < steps * 5; n++) {
        const i = n - steps * 4;
        if (i >= 0 && i % sub === 0) data.set([sp.x, sp.v, 0, 1], texel(1 + k, i / sub));
        step(sp, push((n % steps) / steps, rise), dt);
      }
    });
    tex.needsUpdate = true;
    pickup.table = rise;
  };
  // The slider: its strength (`target`), the strength the wind has reached (`now`), and the window (the
  // push reaches it at once). With the sine the strength sets how hard its pushes are, through the
  // river's (settings.js gain; the user, 2026-12-23: the time of day changes the sine's wind too).
  const slide = {
    target: control.strength,
    now: control.strength,
    last: null,
    kept: null,
    river: true,
  };
  curtains?.updateWorldMatrix(true, false);
  const atWindow = curtains
    ? new THREE.Box3().setFromObject(curtains).getCenter(new THREE.Vector3())
    : new THREE.Vector3();
  const setControl = ({ sine, strength, lean, pickup: p, curtains: c }) => {
    if (typeof lean === 'number') shared.windLean.value = lean;
    if (typeof c === 'number') shared.windCurtains.value = Math.max(0, c);
    if (typeof p === 'number') {
      pickup.rise = windRise(p);
      shared.windLagScale.value = THREE.MathUtils.lerp(P.lag[0], P.lag[1], p);
      pickup.follow = THREE.MathUtils.lerp(P.follow[0], P.follow[1], p);
    }
    if (typeof strength === 'number') slide.target = THREE.MathUtils.clamp(strength, 0, 1);
    const wasSine = shared.windSine.value > 0.5;
    shared.windSine.value = sine ? 1 : 0;
    if (!sine && wasSine) {
      slide.now = slide.target;
      slide.river = true;
      settle(slide.now);
    }
    if (sine && pickup.table !== pickup.rise) sineTable(pickup.rise);
  };
  settle(control.strength);
  setControl({ sine: control.sine, pickup: control.pickup ?? 0 });

  return {
    shared,
    update(t) {
      shared.windClock.value = t;
      const S = W.slider;
      const dt = slide.last == null ? 0 : THREE.MathUtils.clamp(t - slide.last, 0, 0.1);
      slide.last = t;
      const before = slide.now;
      slide.now +=
        (slide.target - slide.now) * (1 - Math.exp(-dt / (slide.target > slide.now ? pickup.follow : S.fall)));
      if (slide.river || Math.abs(slide.now - before) > 1e-5) setRiver?.(slide.now);
      slide.river = false;
      if (shared.windSine.value > 0.5) return; // its pushes and springs are in the table
      // The springs follow the strength, in steps of at most 1/240 s.
      const n = Math.ceil(dt * 240);
      for (let k = 1; k <= n; k++) for (const sp of springs) step(sp, before + ((slide.now - before) * k) / n, dt / n);
      // Keep the strength and the springs `rate` times a second (each row moves one texel along),
      // and the newest in texel 0 every frame.
      if (slide.kept == null || t - slide.kept > 1) slide.kept = t; // the first frame, or after a pause
      while (t - slide.kept >= 1 / S.rate) {
        slide.kept += 1 / S.rate;
        for (let row = 0; row < ROWS; row++) data.copyWithin(texel(row, 1), texel(row, 0), texel(row, HIST - 1));
      }
      live(slide.now);
      shared.windHistFrac.value = (t - slide.kept) * S.rate;
      const wd = river.uWind.value;
      shared.windFrom.value = (atWindow.x * wd.x + atWindow.z * wd.y) / Math.hypot(wd.x, wd.y) - S.near;
    },
    set: (v) => (shared.windOn.value = v ? 1 : 0),
    /** The wind's strength now at world (x, z), as the plants there feel it (0 calm .. 1 a full push; 0 with the wind off). */
    strengthAt(x, z) {
      if (!shared.windOn.value) return 0;
      if (shared.windSine.value < 0.5) return slide.now;
      const wd = river.uWind.value;
      const t = shared.windClock.value - (x * wd.x + z * wd.y) / Math.hypot(wd.x, wd.y) / W.speed;
      const ph = (((t / W.breeze.period) % 1) + 1) % 1;
      return push(ph, pickup.rise) * (W.gain[0] + W.gain[1] * river.uWindStrength.value);
    },
    /** The way the wind blows (world x, z; a Vector2, live). */
    way: () => river.uWind.value,
    /** The window (the middle of its curtains, world space). */
    window: atWindow,
    /** The Look panel's wind control: { sine } (the breeze comes and goes by itself), the { strength } (0..1) of it or of the steady wind, the { lean } and the { pickup }. */
    setControl,
    dispose: () => tex.dispose(),
  };
}
