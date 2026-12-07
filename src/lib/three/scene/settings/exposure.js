// The scene's exposure, set by hand the way a film camera's is (Blender: Render > Color
// Management > Exposure): one number for the whole scene, a multiplier on the linear picture
// before the finish pass's tone map (post/watercolour.js). Nothing measures the picture to pick it
// (the user, 2026-12-07: "we should know based on our implementation").
//
// What sets how bright things look, all written down here or next to it:
//   - EXPOSURE.base: the camera, the same in every view and at every hour. A weaker sun (7 am,
//     6 pm) shows as a darker scene, as it would on film (the user: "should be darker.. for now").
//   - a shot's `ev` (stage/shots.js): stops on top of it for that framing only (the window view's
//     full daylight). Other views get none: a dim corner looks dim (the user: "go for honest").
//   - the Brightness slider (look.js BRIGHTNESS): the viewer's stops on top of everything.
//   - OUTSIDE: how bright the view outside is against the room. The room is exposed for its shade,
//     so the sunlit paint and the sky outside are keyed down by this, as a painter would, to keep
//     their colour (themes/outside.js air.key, air.skyKey).
// ?exposure=n sets the exposure outright (no shot or slider stops), for comparing pictures.
// ?debug=meter prints what an automatic meter would pick for each view (post/meter.js); it sets nothing.

export const EXPOSURE = {
  // The seat's exposure: what the old meter picked there at midday (1.48; 1.5 to 1.7 by the hour, 2026-12-07).
  base: 1.48,
  // The exposure the ink and pigment passes' tone thresholds were tuned at (style/toon.js
  // outline, post/watercolour.js pigment): they judge exposed values against it.
  tuned: 1.85,
  // How quickly the exposure eases to a new value (a change of view, the Brightness slider): 1/s.
  ease: 3,
};

/** The outside's light against the room's: 0.3, about 1.7 stops under. */
export const OUTSIDE = 0.3;

/** The exposure for a shot's `ev` plus `stops` more (the Brightness slider). */
export function exposureFor(ev = 0, stops = 0) {
  return EXPOSURE.base * 2 ** (ev + stops);
}

/**
 * The exposure in use (scene/index.js): `fixed` (?exposure=n) or the shot's and the slider's,
 * easing to each new target. Returns { aim(ev, stops), step(dt, snap), value, target }: aim sets
 * the target; step eases toward it once a frame (`snap`: go there at once).
 */
export function createExposure({ fixed = null, ev = 0, stops = 0 } = {}) {
  let target = fixed ?? exposureFor(ev, stops);
  let value = target;
  return {
    aim(ev, stops) {
      target = fixed ?? exposureFor(ev, stops);
    },
    step(dt, snap = false) {
      if (value === target) return;
      value += (target - value) * (1 - Math.exp(-dt * EXPOSURE.ease));
      if (Math.abs(value - target) < 0.002 || snap) value = target;
    },
    get value() {
      return value;
    },
    get target() {
      return target;
    },
  };
}
