// Fetches the ready-made files (readyMade.js) from the page's first moment. The browser unpacks them
// beside the page's own work, so they hold up nothing but their own download.

import { putReady, unpack } from './readyMade.js';
import { keepShaderTime, shaderWay } from './shaderVisits.js';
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
  const res = await fetch(urlOf(file));
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  putReady(name, await READ[kind](res));
}

let timing = null; // this visit, for keepShaderTime: { file, version, way, from }

/** Call once the first picture is shown. A page that was hidden meanwhile says nothing about the time. */
export function rememberShaders() {
  if (!timing || timing.hidden) return;
  keepShaderTime(timing.file, timing.version, timing.way, performance.now() - timing.from);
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
  const version = `${urlOf(shaders)} ${navigator.userAgent}`;
  const way = THEME_NAME === DEFAULT_THEME ? shaderWay(shaders, version) : null;
  let listHere = false;
  const downloads = wanted.map((w) => fetchReady(...w));
  if (way === 'first') downloads.push(fetchReady('shaders', shaders, 'text').then(() => (listHere = true)));
  const patience = new Promise((resolve) => setTimeout(resolve, PATIENCE));
  return Promise.race([Promise.allSettled(downloads), patience]).then(() => {
    if (!way || (way === 'first' && !listHere)) return; // a list that came too late was not used
    timing = { file: shaders, version, way, from: performance.now(), hidden: document.hidden };
    document.addEventListener('visibilitychange', () => (timing.hidden = true), { once: true });
  });
}
