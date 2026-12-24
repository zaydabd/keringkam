// Which of windMove's branches a material's shader holds (#defines).

import { MODE } from '../settings.js';

/** Every mode: for a material that may draw any mover. */
export const EVERY_MODE = Object.values(MODE);

/**
 * Which of windMove's branches a shader holds: those of `modes`: its material's own, or, in the
 * ink's (which draw every object of a layer), its movers'. Each branch left out is less for the driver to compile:
 * with them all in every material, the first frame took 4.5 s longer to compile (D3D, 2026-12-05).
 */
export function windBranches(modes) {
  const has = (...some) => (some.some((m) => modes.includes(m)) ? 1 : 0);
  const M = MODE;
  return [
    `#define WIND_ANY ${modes.length ? 1 : 0}`,
    `#define WIND_CURTAIN ${has(M.curtain)}`,
    `#define WIND_CLOTH ${has(M.cloth)}`,
    `#define WIND_FLAG ${has(M.flag)}`,
    `#define WIND_BANNER ${has(M.banner)}`,
    `#define WIND_VINE ${has(M.vine)}`,
    `#define WIND_GRASS ${has(M.grass)}`,
    `#define WIND_PLANT ${has(M.wood, M.cards)}`,
  ].join('\n');
}
