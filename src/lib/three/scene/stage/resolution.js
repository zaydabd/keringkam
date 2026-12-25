// The resolution the scene draws at, and its size on the page (scene/index.js).
//
// The graphics setting (quality.js RESOLUTIONS) gives the device's own pixels up to the setting's
// pixel count, like a game's render resolution. A 1080p screen is drawn at its own pixels at the
// 1080p setting; a 2x laptop or a 4K monitor at about 1920 x 1080 pixels, stretched to fill it
// (the user's choice, 2026-11-18): MDN's "rendering to a smaller back buffer, and upscaling the
// result" (WebGL best practices). Pixels go with the ratio squared, so the ratio is
// sqrt(budget / CSS pixels). ?maxpx=n sets the budget (0: none), ?dpr=n fixes the ratio.
//
// Steps the resolution down while frames come too slowly. Measured only on frames where the view
// moved (the AO is worked out again then: the dearest frames), after the first frame is ready:
// PACE.frames such frames with a median interval over PACE.slowMs (24 ms: under about 40 a second)
// step the device ratio down once, then it measures again. ?dpr=n fixes the ratio; a timed ?perf
// run keeps it too. It never goes below 2: a 3x phone may step to 2, a 2x laptop keeps 2 (at 1.5
// the picture lost a quarter of its sharpness, measured; the user asked not to lower the
// resolution). Never once the visitor has saved graphics settings: those are drawn as chosen (the user, 2026-12-26). The resolution setting still caps the pixels drawn.

import * as THREE from 'three';
import { hasSavedQuality, RESOLUTIONS, MAX_PIXEL_RATIO, MIN_PIXEL_RATIO, PACE } from '../settings/quality.js';

/**
 * The resolution of `renderer` drawing into `canvas`, for the graphics settings `quality` (read
 * each time: setQuality changes it in place). `onSize(width, height, ratio)` runs when the canvas's
 * size or the ratio changes, before anything is drawn at it. Returns { resize(force?), asChosen(force?), pace(now,
 * moved, ready, held), width, height, ratio, dispose() }: resize() sizes again if the canvas changed
 * (force: whatever it is, after a settings change); pace() once a frame.
 */
export function createResolution({ canvas, renderer, quality, params, onSize }) {
  const num = (k) => (params.has(k) ? Number(params.get(k)) || 0 : null);
  const fixed = num('dpr');
  let deviceRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
  const budget = () => (params.has('maxpx') ? num('maxpx') : RESOLUTIONS[quality.resolution].pixels);
  const ratioFor = (w, h) => {
    const max = budget();
    if (fixed) return fixed;
    return !max || !w || !h ? deviceRatio : Math.max(MIN_PIXEL_RATIO, Math.min(deviceRatio, Math.sqrt(max / (w * h))));
  };
  // The canvas at its size before the first shader is started: changing it later waits for all of them.
  renderer.setPixelRatio(ratioFor(canvas.clientWidth, canvas.clientHeight));
  if (canvas.clientWidth && canvas.clientHeight) renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);

  const size = { width: 0, height: 0, ratio: renderer.getPixelRatio() };
  function resize(force = false) {
    if (force) size.width = 0;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || (w === size.width && h === size.height)) return;
    size.width = w;
    size.height = h;
    size.ratio = ratioFor(w, h);
    onSize(w, h, size.ratio);
  }
  const observer = new ResizeObserver(() => resize());
  observer.observe(canvas);

  const pace = {
    steps: fixed || params.has('perf') || hasSavedQuality() ? [] : PACE.steps.filter((r) => r < deviceRatio),
    last: 0,
    samples: [],
  };
  /** Once a frame: `moved`, whether the view moved; `ready`, whether the first frame is ready; `held`: at 30 a second. */
  function paceFrame(now, moved, ready, held) {
    const interval = now - pace.last;
    pace.last = now;
    if (!ready || !pace.steps.length || !moved || interval > PACE.hiddenMs) return; // a hidden tab, not a pace
    pace.samples.push(interval);
    if (pace.samples.length < PACE.frames) return;
    const median = pace.samples.sort((a, b) => a - b)[PACE.frames >> 1];
    pace.samples = [];
    if (median <= (held ? PACE.heldSlowMs : PACE.slowMs)) return;
    deviceRatio = pace.steps.shift();
    resize(true); // every pass again at the new ratio
    console.info(`interior: frames took ${median.toFixed(1)} ms while moving; drawing at pixel ratio ${size.ratio}`);
  }

  return {
    resize,
    /** The visitor set the graphics: drawn as they say from here on, never stepped down (`force`: sized again anyway). */
    asChosen(force) {
      const full = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
      const lowered = deviceRatio !== full;
      pace.steps = [];
      deviceRatio = full;
      if (force || lowered) resize(true);
    },
    pace: paceFrame,
    get width() {
      return size.width;
    },
    get height() {
      return size.height;
    },
    get ratio() {
      return size.ratio;
    },
    dispose: () => observer.disconnect(),
  };
}

/** Whether a camera moved since the last call (its world matrix), for pace(). */
export function movementOf(camera) {
  const seen = new THREE.Matrix4();
  return () => {
    const moved = !seen.equals(camera.matrixWorld);
    seen.copy(camera.matrixWorld);
    return moved;
  };
}
