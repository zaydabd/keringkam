// Which of windMove's branches a material's shader holds (#defines).

import { MODE } from '../settings.js';

/**
 * Which of windMove's branches a material's shader holds: only its own `mode`'s, or every one
 * (the ink's, which draws every object). Each branch left out is less for the driver to compile:
 * with them all in every material, the first frame took 4.5 s longer to compile (D3D, 2026-12-05).
 */
export function windBranches(perObject, mode) {
  const has = (...modes) => (perObject || modes.includes(mode) ? 1 : 0);
  const M = MODE;
  return [
    `#define WIND_CURTAIN ${has(M.curtain)}`,
    `#define WIND_CLOTH ${has(M.cloth)}`,
    `#define WIND_FLAG ${has(M.flag)}`,
    `#define WIND_BANNER ${has(M.banner)}`,
    `#define WIND_VINE ${has(M.vine)}`,
    `#define WIND_GRASS ${has(M.grass)}`,
    `#define WIND_PLANT ${has(M.wood, M.cards, M.crown, M.palm)}`,
  ].join('\n');
}

