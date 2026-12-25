// Downloads the ready-made skies (scene/post/bakedSkies.js): the one asked for at once, the other times
// of day after it, so that picking one shows it straight away.

import skies from '../../assets/readymade/skies.json';
import { DEFAULT_THEME, THEME_NAME } from './scene/themes/index.js';
import { sceneOptions } from '../utils/urlOptions.js';

const urls = import.meta.glob('../../assets/readymade/sky-*.webp', { eager: true, query: '?url', import: 'default' });
const asked = new Map(); // name -> { sky } once it is in: null when it could not be had

/** Whether this page may use them: they are the default theme's, with the sky turned as designed. */
const usable = () => {
  const options = sceneOptions();
  return options.get('ready') !== 'off' && !options.has('seed') && THEME_NAME === DEFAULT_THEME;
};

async function download(name) {
  const res = await fetch(urls[`../../assets/readymade/sky-${name}.webp`]);
  if (!res.ok) throw new Error(`sky-${name}: ${res.status}`);
  const picture = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' });
  return { picture, top: skies[name].top };
}

/**
 * The sky of a time of day: { picture (an ImageBitmap), top }, `undefined` while it is on its way, or null
 * when there is none, and it must be painted here. The first call starts the download.
 */
export function readySky(name) {
  if (!name || !skies[name] || !usable()) return null;
  if (!asked.has(name)) {
    const entry = { sky: undefined };
    asked.set(name, entry);
    download(name).then(
      (sky) => (entry.sky = sky),
      (error) => {
        entry.sky = null;
        console.warn('[sky]', error.message);
      },
    );
  }
  return asked.get(name).sky;
}

/** Starts the downloads of all the others. */
export const otherSkies = () => Object.keys(skies).forEach(readySky);
