// Fetches the ready-made files (readyMade.js) from the page's first moment. The browser unpacks them
// beside the page's own work, so they hold up nothing but their own download.

import { putReady, unpack } from './readyMade.js';
import { DEFAULT_THEME, THEME_NAME } from './scene/themes/index.js';
import { DEFAULT_PRESET, loadQuality, presetOf } from './scene/settings/quality.js';
import { sceneOptions } from '../utils/urlOptions.js';

const urls = import.meta.glob('../../assets/readymade/*', { eager: true, query: '?url', import: 'default' });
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
  const url = urlOf(file);
  if (!url) return;
  const res = await fetch(url);
  if (res.ok) putReady(name, await READ[kind](res));
}

// The browser keeps the shaders it has built, and then starting them all first only holds the room up
// (a return visit 4.5 s with the list, 3.4 s without). So the list is for a visit with new shaders or a
// new browser version: this browser remembers the last one it built, by preset.
const BUILT = 'keringkam.shaders';
const builtMark = (file) => `${urlOf(file)} ${navigator.userAgent}`;
let building = null; // the list this load builds from

function builtBefore(file) {
  building = file;
  try {
    return localStorage.getItem(`${BUILT}.${file}`) === builtMark(file);
  } catch {
    return false; // storage blocked
  }
}

/** Call once the first picture is shown: its shaders are built and kept by the browser. */
export function rememberShaders() {
  if (!building) return;
  try {
    localStorage.setItem(`${BUILT}.${building}`, builtMark(building));
  } catch {
    // storage blocked: the list is used again next time
  }
}

/** Starts the downloads. Resolves once all are in place, or have failed, or PATIENCE has passed. */
export function loadReadyMade() {
  if (sceneOptions().get('ready') === 'off') return Promise.resolve();
  const preset = presetOf(loadQuality());
  const wanted = [
    ['pot-plant', 'pot-plant.png', 'picture'],
    ['pot-plant-leaves', 'pot-plant-leaves.png', 'picture'],
    ['grass', 'grass.bin', 'numbers'],
    ['fabrics', 'fabrics.bin', 'numbers'],
  ];
  // The shaders differ by preset; settings of the user's own are nearest the default's.
  const shaders = `shaders-${preset === 'custom' ? DEFAULT_PRESET : preset}.bin`;
  if (THEME_NAME === DEFAULT_THEME && !builtBefore(shaders)) wanted.push(['shaders', shaders, 'text']);
  const all = Promise.allSettled(wanted.map((w) => fetchReady(...w)));
  return Promise.race([all, new Promise((resolve) => setTimeout(resolve, PATIENCE))]);
}
