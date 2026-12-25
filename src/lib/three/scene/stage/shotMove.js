// How the camera goes from one shot to another (stage/camera.js): how long, and how far along it is.

const VIEWS = ['seat', 'window'];
// To or from a fabric: quick off, easing to a stop.
const QUICK = { seconds: 2.2, along: (t) => 1 - (1 - t) ** 1.8 };
// Between the seat and the window: slow, and off as gently as it stops (the user, 2026-12-25: "make the
// transtition to window view no so fast").
const SLOW = { seconds: 4.5, along: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t) };

/** The move from one shot to another (names): { seconds, along(t) }, t and along 0..1. */
export const shotMove = (from, to) => (VIEWS.includes(from) && VIEWS.includes(to) ? SLOW : QUICK);
