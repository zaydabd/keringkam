// How the camera goes from one shot to another (stage/camera.js): how long, and how far along it is.

const VIEWS = ['seat', 'window'];
// To or from a fabric: quick off, easing to a stop.
const QUICK = { seconds: 2.2, along: (t) => 1 - (1 - t) ** 1.8 };
// Between the seat and the window: slow, and off as gently as it stops (the user, 2026-12-25: "make the
// transtition to window view no so fast").
const SLOW = { seconds: 4.5, along: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t) };

/** Whether both shots (names) are views of the room: the way between them is the one a visitor takes most. */
export const betweenViews = (from, to) => VIEWS.includes(from) && VIEWS.includes(to);
/** That way in legs, from the seat to the window: what shows is known for each (stage/seenParts.js). */
export const LEGS = ['leg1', 'leg2', 'leg3', 'leg4'];
/** The leg at a share 0..1 of the way from the seat to the window. */
export const legAt = (along) => LEGS[Math.min(LEGS.length - 1, Math.floor(along * LEGS.length))];

/** The move from one shot to another (names): { seconds, along(t) }, t and along 0..1. */
export const shotMove = (from, to) => (betweenViews(from, to) ? SLOW : QUICK);
