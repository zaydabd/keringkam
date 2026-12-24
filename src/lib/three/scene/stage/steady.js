// A steady pace (the user, 2026-12-24: "we aim for smooth 30fps with barely any 1% lows"). A device that
// cannot hold 60 frames a second is held at an even 30: that looks smoother than a rate that jumps between.
// And it watches for dips below that, so the next visit can start on a lighter preset (settings/device.js).

const EVEN = 1000 / 30 - 7; // ms between drawn frames once held: on every screen's rate an even count of its frames, 30 to 37 a second
const LATE = 22; // ms: a frame of 60 a second missed
const WINDOW = 90; // frames looked at together
const LATE_SHARE = 0.25; // of a window: two such windows in a row are held at 30
const AGAIN = 30000; // ms held before every frame is tried again for a window; twice as long after each try
const DIP = 45; // ms: clearly under 30 a second
const DIP_FRAMES = 600; // frames looked at together for dips
const DIP_SHARE = 0.01; // the slowest hundredth
const HIDDEN = 1000; // ms: a hidden tab, not a pace

/**
 * Returns { draws(now), held }: draws() once for every frame the browser offers, whether to draw it. `watching()`:
 * whether the frames count yet (not while loading); `onDips()`: once, when more than the slowest hundredth dips.
 */
export function createSteady({ watching, onDips }) {
  let held = false;
  let last = null;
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
      const ms = last === null ? 0 : now - last;
      if (held && last !== null && ms < EVEN) return false;
      last = now;
      if (!ms || ms > HIDDEN || !watching()) return true;
      // The slowness may have passed (a driver still busy, another program): one late window holds it again.
      if (held && now - since > again) {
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
