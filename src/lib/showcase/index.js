// The fabric views as the page shows them: the settings (fabrics.js) with every picture name
// turned into its URL. A picture is a file in src/assets/showcase/ or a fabric photo's web copy
// (<name>.photo.webp, made by `npm run textures`). A name that matches neither is left out, with
// a warning in the console.

import { SHOWCASE, SHOW_DEFAULT } from './fabrics.js';
import { PLAN } from '../three/scene/world/plan.js';

const own = import.meta.glob('../../assets/showcase/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}', {
  query: '?url',
  import: 'default',
  eager: true,
});
const photos = import.meta.glob('../../assets/textures/fabrics-ktx2/*/*.photo.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});

const byFile = Object.fromEntries(Object.entries(own).map(([path, url]) => [path.split('/').pop(), url]));
const byPhoto = Object.fromEntries(
  Object.entries(photos).map(([path, url]) => [path.split('/').pop().replace('.photo.webp', ''), url]),
);

/** The URL of a picture named in the settings, or null. */
export function imageUrl(name) {
  const url = byFile[name] ?? byPhoto[name] ?? null;
  if (!url) console.warn(`[showcase] no picture "${name}": put it in src/assets/showcase/ or use a fabric photo name`);
  return url;
}

/** Every fabric view in the settings' order: { shot, place, number, cloth, photo, ...words, show, pictures }. */
export const FABRIC_SHOWCASE = SHOWCASE.filter((s) => PLAN.fabrics.some((f) => f.name === s.place)).map((s, i) => {
  const cloth = PLAN.fabrics.find((f) => f.name === s.place).fabric; // the settings' cloth (plan.js, cloth.js)
  return {
    ...s,
    shot: `fabric-${s.place}`,
    number: i + 1,
    cloth,
    photo: byPhoto[cloth] ?? null,
    details: s.details ?? [],
    show: Math.max(1, Math.round(s.show ?? SHOW_DEFAULT)),
    pictures: (s.pictures ?? []).map((p) => ({ ...p, url: imageUrl(p.image) })).filter((p) => p.url),
  };
});
