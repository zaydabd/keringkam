// A steady pace (the user, 2026-12-24: "we aim for smooth 30fps with barely any 1% lows"). A device that
// cannot hold 60 frames a second is held at an even 30: that looks smoother than a rate that jumps between.
// Never faster than its limit (the user, 2026-12-27: "lock the fps to 30 for phone? and 60 for web"): 30 on a
// phone or tablet, 60 on a computer, or the nearest the screen shows evenly (72 at 144 Hz).
// And it watches for dips below that, so the next visit can start on a lighter preset (settings/device.js).

const HELD = 30; // frames a second once held
const OFFERED = 60; // offered frames looked at together for the screen's own rate
const QUICKEST = 2.5; // ms: no screen is quicker, a shorter gap is a clock's slip
const LATE = 22; // ms: a frame of 60 a second missed
const WINDOW = 90; // frames looked at together
const LATE_SHARE = 0.25; // of a window: two such windows in a row are held at 30
const AGAIN = 30000; // ms held before every frame is tried again for a window; twice as long after each try
const DIP = 45; // ms: clearly under 30 a second
const DIP_FRAMES = 600; // frames looked at together for dips
const DIP_SHARE = 0.01; // the slowest hundredth
const HIDDEN = 1000; // ms: a hidden tab, not a pace

/**
 * The least ms between drawn frames for about `fps` a second on a screen with a frame every `period` ms: a
 * whole number of its frames, the nearest in time (of two as near, the faster), less half a frame for uneven clocks.
 */
const spacing = (fps, period) => {
  const target = 1000 / fps;
  return (Math.max(1, Math.round(target / period - 0.15)) - 0.5) * period;
};

/**
 * Returns { draws(now), held }: draws() once for every frame the browser offers, whether to draw it. `limit`: the
 * most frames a second (30: held from the start, for good); `watching()`: whether the frames count yet (not while
 * loading); `onDips()`: once, when more than the slowest hundredth dips.
 */
export function createSteady({ limit, watching, onDips }) {
  let held = limit <= HELD;
  let last = null;
  let offered = null; // the last frame offered, drawn or not
  // ms between the screen's own frames: taken as 120 a second on a phone or tablet and 60 on a computer until a
  // quicker screen shows. Never longer again: slow frames stretch every gap, and the limit would then let the
  // next quick ones through.
  let period = 1000 / (held ? 120 : 60);
  const gaps = [];
  let lateWindows = 0;
  let since = 0; // when it was last held
  let again = AGAIN;
  let told = false;
  const pace = { frames: 0, late: 0 };
  const dips = { frames: 0, late: 0 };
  return {
    get held() {
      return held;
    },
    draws(now) {
      // The screen's rate: the mean of the gaps near the third shortest, as a busy device shows few of them.
      if (offered !== null) gaps.push(now - offered);
      offered = now;
      if (gaps.length === OFFERED) {
        const quick = gaps.sort((a, b) => a - b)[2];
        const near = gaps.filter((gap) => gap > quick * 0.6 && gap < quick * 1.4);
        const mean = near.reduce((sum, gap) => sum + gap, 0) / near.length;
        if (mean > QUICKEST && mean < period) period = mean;
        gaps.length = 0;
      }
      const ms = last === null ? 0 : now - last;
      if (last !== null && ms < spacing(held ? HELD : limit, period)) return false;
      last = now;
      if (!ms || ms > HIDDEN || !watching()) return true;
      // The slowness may have passed (a driver still busy, another program): one late window holds it again.
      if (held && limit > HELD && now - since > again) {
        held = false;
        lateWindows = 1;
        again *= 2;
      }
      if (!held) {
        pace.frames++;
        if (ms > LATE) pace.late++;
        if (pace.frames === WINDOW) {
          lateWindows = pace.late > WINDOW * LATE_SHARE ? lateWindows + 1 : 0;
          held = lateWindows === 2;
          since = now;
          pace.frames = pace.late = 0;
        }
      }
      dips.frames++;
      if (ms > DIP) dips.late++;
      if (dips.frames === DIP_FRAMES) {
        if (dips.late > DIP_FRAMES * DIP_SHARE && !told) {
          told = true;
          onDips();
        }
        dips.frames = dips.late = 0;
      }
      return true;
    },
  };
}
