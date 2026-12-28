// Fetches the ready-made files (readyMade.js) from the page's first moment. The browser unpacks them
// beside the page's own work, so they hold up nothing but their own download.

import { putReady, unpack } from './readyMade.js';
import { DEFAULT_THEME, THEME_NAME } from './scene/themes/index.js';
import { loadQuality, sameMirror, sameScene } from './scene/settings/quality.js';
import { loadLook } from './scene/settings/look.js';
import { sunAt } from './scene/settings/timeOfDay.js';
import { skyAt } from './scene/post/bakedSkies.js';
import { readySky } from './loadSkies.js';
import { testOptions } from '../utils/testOptions.js';

const urls = import.meta.glob('../../assets/readymade/*.{bin,png}', { eager: true, query: '?url', import: 'default' });
const urlOf = (file) => urls[`../../assets/readymade/${file}`];

// ms the room waits for files still on their way before it does their work itself: about what they save.
const PATIENCE = 2000;

const unzipped = (res) => new Response(res.body.pipeThrough(new DecompressionStream('gzip')));
const READ = {
  picture: async (res) => createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' }),
  numbers: async (res) => unpack(await unzipped(res).arrayBuffer()),
  text: (res) => unzipped(res).json(),
};

async function fetchReady(name, file, kind) {
  const res = await fetch(urlOf(file));
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  putReady(name, await READ[kind](res));
}

/** Starts the downloads. Resolves once all are in place, or have failed, or PATIENCE has passed. */
export function loadReadyMade() {
  const quality = loadQuality();
  // Baked clouds: the sky of the time the page opens at (nobody waits for it here: loadSkies.js).
  if (quality.clouds === 'baked') {
    const { hour, clouds } = loadLook();
    readySky(skyAt(sunAt(hour), clouds));
  }
  const asked = testOptions();
  if (asked.has('ready')) return Promise.resolve();
  const wanted = [
    ['pot-plant', 'pot-plant.png', 'picture'],
    ['pot-plant-leaves', 'pot-plant-leaves.png', 'picture'],
    ['grass', 'grass.bin', 'numbers'],
    ['fabrics', 'fabrics.bin', 'numbers'],
  ];
  if (THEME_NAME === DEFAULT_THEME) {
    wanted.push(['shaders', `shaders-${quality.preset}.bin`, 'text']); // they differ by preset
    const scene = sameScene(quality);
    const freeCamera = ['eye', 'yaw', 'pitch', 'fov'].some((k) => asked.has(k)); // it sees what no shot does
    if (scene && !freeCamera) wanted.push(['seen', `seen-${scene}.bin`, 'numbers']);
    if (sameMirror(quality) && !freeCamera) wanted.push(['mirror', `mirror-${scene}.bin`, 'numbers']);
  }
  const patience = new Promise((resolve) => setTimeout(resolve, PATIENCE));
  return Promise.race([Promise.allSettled(wanted.map((file) => fetchReady(...file))), patience]);
}
