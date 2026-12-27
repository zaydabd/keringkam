// The time of day (the user, 2026-12-05: "currently this looks like it is almost the evening...
// cause the colours are orange.. make a colour spectrum based on the time.. make that a slide").
// The sun's colour follows its height, the way daylight does (the sun itself does not change: the
// air it crosses does, and it crosses more of it low down): orange near sunrise and sunset, gold
// in the hours after and before, near white around midday. The numbers are colour temperatures
// (kelvin), turned into colours with Tanner Helland's fit to the blackbody curve; the ends after
// Wikipedia's "Color temperature" (golden hours warmer) and Gran Turismo's Scapes notes (midday
// sun about 5,500 K), tuned by eye.
// The sky's light through the windows is the same, a little cooler (the sky is bluer than the
// sun). The sun is a little dimmer low down, and the scene with it: the
// exposure is fixed (settings/exposure.js), so early and late hours look darker.
// The sun moves too (the user, 2026-12-06: the rays "through the gaps" as in the photos, where the
// sun is low and in view): early and late it sinks into the window view, to the upper right in the
// morning and the upper left in the late afternoon, and it stands high above the window's frame
// at noon (where it was placed by design: the patches on the floor then are as they were). Its
// way is a few points (path) joined by straight lines; the room's patches of sun follow it.
// Everything the sun lights reads its colour from the light (the beams, the dust, the curtains'
// glow, the floor's bounce, the sun's disc and takram's clouds); sunTint() gives the change from the theme's own sun
// colour, for those whose colours were designed against it. Every number is a design choice.

import * as THREE from 'three';

export const TIME_OF_DAY = {
  from: 7, // h: the slider's ends
  to: 18,
  start: 12, // h: where it starts (noon: the user, 2026-12-05: "we consider this to be around 12 o'clock noon")
  rise: 6.25, // h: sunrise and sunset (Kuching, near the equator: about 6:15 and 18:45 all year)
  set: 18.75,
  kelvin: [2900, 5800], // the sun at the horizon .. high
  warm: [0.05, 0.8], // the sun's height (sine) over which it goes from the first to the second
  sky: 900, // K: how much cooler the sky's light is than the sun's
  dim: 0.7, // the sun's strength at the horizon, times its own (1 high up)
  // The sun's way: [hour, degrees to the right of straight out of the back windows (-z), degrees
  // above the horizon]. Noon: the room's designed sun (stage/lights.js). Early and late it is in
  // the window view (which looks a little left of straight out): its upper right at 7:30, its
  // upper left at 5 pm.
  path: [
    [7, 18, 11],
    [7.5, 14, 18],
    [9, 6, 32],
    [10.5, -6, 42],
    [12, -16.7, 46.5],
    [13.5, -15, 42],
    [15, -12, 33],
    [17, -10, 21],
    [18, -9, 12],
  ],
};

/** The direction to the sun (world, unit) at `hour`, into `out`. */
export function sunAt(hour, out = new THREE.Vector3()) {
  const P = TIME_OF_DAY.path;
  const h = THREE.MathUtils.clamp(hour, P[0][0], P[P.length - 1][0]);
  let i = 0;
  while (i < P.length - 2 && h > P[i + 1][0]) i++;
  const [h0, a0, e0] = P[i];
  const [h1, a1, e1] = P[i + 1];
  const t = (h - h0) / (h1 - h0);
  const a = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(a0, a1, t));
  const e = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(e0, e1, t));
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

/** The colour of a blackbody at `k` kelvin (Tanner Helland's fit), brightest channel 1, into `out`. */
export function kelvinColour(k, out = new THREE.Color()) {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = [r, g, b].map((v) => THREE.MathUtils.clamp(v, 0, 255) / 255);
  const top = Math.max(...c);
  return out.setRGB(c[0] / top, c[1] / top, c[2] / top, THREE.SRGBColorSpace);
}

/** The sun's height (sine of its elevation, 0 at sunrise and sunset, 1 overhead) at `hour`. */
export function sunHeight(hour) {
  const T = TIME_OF_DAY;
  return Math.max(0, Math.sin((Math.PI * (hour - T.rise)) / (T.set - T.rise)));
}

/** The sun's colour temperature at `hour`. */
export function sunKelvin(hour) {
  const T = TIME_OF_DAY;
  return THREE.MathUtils.lerp(
    T.kelvin[0],
    T.kelvin[1],
    THREE.MathUtils.smoothstep(sunHeight(hour), T.warm[0], T.warm[1]),
  );
}

/** `hour` (7.5) as a clock time ("7:30 am"). */
export function clock(hour) {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** The same, short, for a button ("8 am", "2:30 pm", "Noon"). */
export const shortClock = (hour) => (hour === 12 ? 'Noon' : clock(hour).replace(':00', ''));

/** How the sun's colour now differs from the theme's own (each channel's ratio), into `out`. */
export function sunTint(sun, out = new THREE.Color()) {
  const r = sun.userData.reference ?? sun.color;
  return out.setRGB(sun.color.r / r.r, sun.color.g / r.g, sun.color.b / r.b);
}

/**
 * Listens for the sun changing (`sun`: the light from stage/lights.js): fn({ moved }) runs after
 * each change, with `moved` true when it went somewhere else (the hour) and false when only its
 * light changed (a cloud over it). Whatever the sun lights listens for itself (the shadows, the
 * painted shadows outside, the beams, the dust, the curtains' glow, the floor's bounce), so a new
 * part that follows the sun needs nothing added where the hour is set. Returns a function that
 * stops listening.
 */
export function onSun(sun, fn) {
  const list = (sun.userData.sunListeners ??= new Set());
  list.add(fn);
  return () => list.delete(fn);
}

const sunChanged = (sun, moved) => {
  for (const fn of sun.userData.sunListeners ?? []) fn({ moved });
};

/**
 * The time of day for the room's lights (stage/lights.js: the sun and the sky's two lights). The
 * sun moves along its way (sunAt); everything that follows it reads
 * sun.userData.toSun (the direction to it, unit, changed in place) and hears of each change
 * through onSun. Returns { set(hour), setShade(s), shade() }.
 */
export function createTimeOfDay({ sun, sky, side }) {
  const T = TIME_OF_DAY;
  const base = { sun: sun.intensity };
  const reach = sun.position.distanceTo(sun.target.position);
  let level = 1;
  let shade = 1;
  const apply = () => (sun.intensity = base.sun * level * shade);
  return {
    set(hour) {
      const k = sunKelvin(hour);
      sunAt(hour, sun.userData.toSun);
      sun.position.copy(sun.target.position).addScaledVector(sun.userData.toSun, reach);
      kelvinColour(k, sun.color);
      level = THREE.MathUtils.lerp(T.dim, 1, THREE.MathUtils.smoothstep(sunHeight(hour), 0.1, 0.6));
      for (const l of [sky, side]) kelvinColour(k + T.sky, l.color);
      apply();
      sunChanged(sun, true);
    },
    /** A cloud over the sun (post/takramClouds.js cover, scene/index.js): the share of its light left (1 clear). */
    setShade(s) {
      shade = s;
      apply();
      sunChanged(sun, false);
    },
    shade: () => shade,
  };
}
