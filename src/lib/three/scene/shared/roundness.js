// How finely round things are modelled (quality.js MODELS `roundness`: 1 as designed, less for weaker cards).

const LEAST = 5; // sides: fewer no longer reads as round

/** Gives the number of segments to use for a shape designed with `n`, at this roundness. */
export const segmentsAt = (roundness) => (n) => (roundness >= 1 ? n : Math.max(LEAST, Math.round(n * roundness)));
