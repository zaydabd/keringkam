// The wind's strength over time: the sine (its push builds over the Pick-up slider's rise and
// eases back), or the slider's strength, eased; the springs that follow it; and windTex, the
// history the shaders read (row 0 the strength, then each spring's lean and speed). Also what
// the leaf bits ask (strengthAt, way) and the window the slider's push starts from.

import * as THREE from 'three';
import { W, windRise, TAU, HIST, SP, HZ, ROWS } from './settings.js';

/**
 * `river`: the water's wind uniforms (uWind, uWindStrength; `run`: how fast its wind runs, 0..1), shared so both move as one;
 * `setRiver(strength)`, which the strength drives; `on`; `control` (applyWind's); `curtains`: the
 * window's (where the slider's push starts). Returns { shared (the uniforms every wind shader
 * reads), update(t), set(on), strengthAt(x, z), way(), window, setControl(control), dispose() }.
 */
export function createWindClock({ river, setRiver, on, control, curtains }) {
  const P = W.pickup;
  const pickup = { follow: P.follow[0], rise: P.rise[0] };
  // The sine's pushes: about one every `period` s, built up in `rise` s, down to `base` between them,
  // told apart by `vary` and `varyGap`. The
  // time of day changes them (settings/look.js): the old pushes blend into the new over `blend` s.
  const B = W.breeze;
  const ROUND = B.round.gap.length; // pushes in a round, which the table holds
  const pushes = {
    period: B.period,
    base: B.base,
    vary: B.vary,
    varyGap: B.varyGap,
    blend: 2,
    made: null,
    change: null,
    alone: false, // the opening's one push blows, and the rest wait
  };
  // How much of the wind there is, 0..1: none from gust() until the time runs again, then all of it over the push's rise.
  const air = { on, share: 1 };
  const blow = () => {
    const share = air.share * air.share * (3 - 2 * air.share);
    shared.windOn.value = air.on ? share : 0;
    if (river.run) river.run.value = share; // the river's patches and swells wait with it
  };
  let phase = null; // which share of the round the wind is at, counted on so a new period never jumps
  // The wind over time, for the shaders (windTex): row 0 the strength, then each spring's lean and speed.
  const data = new Float32Array(HIST * ROWS * 4);
  const tex = new THREE.DataTexture(data, HIST, ROWS, THREE.RGBAFormat, THREE.FloatType);
  const springs = HZ.map((hz) => ({ w: TAU * hz, x: control.strength, v: 0 }));
  const shared = {
    windOn: { value: on ? 1 : 0 },
    windClock: { value: 0 },
    windPhase: { value: 0 },
    windPeriod: { value: pushes.period * ROUND },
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
    pushes.made = null;
  };
  // The sine's strength `s` seconds into its round.
  const push = (s, { period, rise, fall, base, vary, varyGap }) => {
    let i = 0;
    const gap = () => period * (1 + varyGap * (B.round.gap[i] - 1));
    while (i < ROUND - 1 && s >= gap()) {
      s -= gap();
      i++;
    }
    const up = Math.min(rise, 0.5 * gap());
    const down = Math.min(fall * up, gap() - up);
    const x = s < up ? s / up : Math.max(0, 1 - (s - up) / down);
    const full = Math.max(base, 1 + vary * (B.round.strength[i] - 1));
    return base + (full - base) * (0.5 - 0.5 * Math.cos(Math.PI * x));
  };
  // The sine's one round: its strength, and each spring once it keeps time with it (after a round).
  const sineTable = (sine) => {
    const table = new Float32Array(data.length);
    const sub = 8;
    const steps = HIST * sub;
    const round = sine.period * ROUND;
    const dt = round / steps;
    for (let i = 0; i < HIST; i++) table.set([push((i / HIST) * round, sine), 0, 0, 1], texel(0, i));
    springs.forEach((s, k) => {
      const sp = { w: s.w, x: sine.base, v: 0 };
      for (let n = 0; n < steps * 2; n++) {
        const i = n - steps;
        if (i >= 0 && i % sub === 0) table.set([sp.x, sp.v, 0, 1], texel(1 + k, i / sub));
        step(sp, push((n % steps) * dt, sine), dt);
      }
    });
    return table;
  };
  // Aims the sine at the pushes asked for: at once when it starts, else blended in (update).
  const aimSine = () => {
    if (pushes.alone) return; // until breeze()
    const to = {
      period: pushes.period,
      rise: pickup.rise,
      fall: B.fall,
      base: pushes.base,
      vary: pushes.vary,
      varyGap: pushes.varyGap,
    };
    const was = pushes.made;
    if (was && Object.keys(to).every((k) => was[k] === to[k])) return;
    pushes.made = to;
    const table = sineTable(to);
    if (was) pushes.change = { from: data.slice(), table, period: shared.windPeriod.value, k: 0 };
    else {
      pushes.change = null;
      data.set(table);
      shared.windPeriod.value = to.period * ROUND;
      tex.needsUpdate = true;
    }
  };
  const blendSine = (dt) => {
    const c = pushes.change;
    if (!c) return;
    c.k = Math.min(1, c.k + dt / pushes.blend);
    const k = c.k * c.k * (3 - 2 * c.k);
    for (let i = 0; i < data.length; i++) data[i] = c.from[i] + (c.table[i] - c.from[i]) * k;
    shared.windPeriod.value = THREE.MathUtils.lerp(c.period, pushes.made.period * ROUND, k);
    tex.needsUpdate = true;
    if (c.k === 1) pushes.change = null;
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
  const setControl = ({ sine, strength, lean, pickup: p, curtains: c, period, lull, vary, varyGap }) => {
    if (typeof period === 'number') pushes.period = period;
    if (typeof lull === 'number') pushes.base = lull;
    if (typeof vary === 'number') pushes.vary = vary;
    if (typeof varyGap === 'number') pushes.varyGap = varyGap;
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
    if (sine) aimSine();
  };
  settle(control.strength);
  setControl({
    sine: control.sine,
    pickup: control.pickup ?? 0,
    period: control.period,
    lull: control.lull,
    vary: control.vary,
    varyGap: control.varyGap,
  });

  return {
    shared,
    update(t) {
      shared.windClock.value = t;
      phase = phase == null ? t / shared.windPeriod.value : phase + (t - slide.last) / shared.windPeriod.value;
      shared.windPhase.value = ((phase % 1) + 1) % 1;
      const S = W.slider;
      const dt = slide.last == null ? 0 : THREE.MathUtils.clamp(t - slide.last, 0, 0.1);
      slide.last = t;
      if (dt && air.share < 1) {
        air.share = Math.min(1, air.share + dt / W.opening.rise);
        blow();
      }
      const before = slide.now;
      // The sine's strength changes slowly, so a new time of day does not come as a push of its own.
      const follow = shared.windSine.value > 0.5 ? pushes.blend : slide.target > slide.now ? pickup.follow : S.fall;
      slide.now += (slide.target - slide.now) * (1 - Math.exp(-dt / follow));
      if (slide.river || Math.abs(slide.now - before) > 1e-5) setRiver?.(slide.now);
      slide.river = false;
      if (shared.windSine.value > 0.5) return blendSine(dt); // its pushes and springs are in the table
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
    set(v) {
      air.on = v;
      blow();
    },
    /** The wind's strength now at world (x, z), as the plants there feel it (0 calm .. 1 a full push; 0 with the wind off). */
    strengthAt(x, z) {
      if (!shared.windOn.value) return 0;
      if (shared.windSine.value < 0.5) return slide.now * shared.windOn.value;
      const wd = river.uWind.value;
      const late = (x * wd.x + z * wd.y) / Math.hypot(wd.x, wd.y) / W.speed;
      const ph = (((shared.windPhase.value - late / shared.windPeriod.value) % 1) + 1) % 1;
      const i = Math.floor(ph * HIST) % HIST;
      const now = THREE.MathUtils.lerp(data[texel(0, i)], data[texel(0, (i + 1) % HIST)], ph * HIST - i);
      return now * (W.gain[0] + W.gain[1] * river.uWindStrength.value) * shared.windOn.value;
    },
    /**
     * One push alone starts at the window now, out of a calm and back into it (W.opening; the opening:
     * stage/windowFirst.js), until breeze(). A steady wind has none. Until the time runs on (update) there is no
     * wind anywhere (the user, 2026-12-25: "when the items are fading in wind should be zero").
     */
    gust() {
      air.share = 0;
      blow();
      if (shared.windSine.value < 0.5) return;
      pushes.alone = true;
      pushes.made = { ...W.opening, vary: 0, varyGap: 0 };
      pushes.change = null;
      data.set(sineTable(pushes.made));
      shared.windPeriod.value = pushes.made.period * ROUND;
      tex.needsUpdate = true;
      const wd = river.uWind.value;
      const late = (atWindow.x * wd.x + atWindow.z * wd.y) / Math.hypot(wd.x, wd.y) / W.speed;
      phase = late / shared.windPeriod.value;
    },
    /** The time of day's own pushes again, blended in after gust(). */
    breeze() {
      if (!pushes.alone) return;
      pushes.alone = false;
      if (shared.windSine.value > 0.5) aimSine();
    },
    /** The way the wind blows (world x, z; a Vector2, live). */
    way: () => river.uWind.value,
    /** The window (the middle of its curtains, world space). */
    window: atWindow,
    /** The Look panel's wind control: { sine } (the breeze comes and goes by itself), the { strength } (0..1) of it or of the steady wind, the { lean }, the { pickup }, and the sine's { period } (s), { lull } (what is left between pushes, a share of a push) { vary } and { varyGap } (how much their strengths, and the times between them, differ). */
    setControl,
    dispose: () => tex.dispose(),
  };
}
