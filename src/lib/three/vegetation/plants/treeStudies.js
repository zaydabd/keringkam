// Branch studies for the far-bank trees, after reference photos of Kuching trees supplied by the
// user (not in the repo). Bare skeletons to pick from before any leaves are designed; the
// foliage here is only a placeholder. Preview: #/vegetation?plant=treeStudy&variant=kapokOld&bare
//
// Sourced shape facts:
//   - Kapok (Ceiba pentandra): straight erect trunk, plank buttresses up to 3(-8) m high, branches
//     horizontal in tiers, mostly whorls of 3 (4–5 in some sources), a pagoda-like crown.
//     https://nparks.gov.sg/gardens-parks-and-nature/heritage-trees/ht-2008-171
//     https://apps.worldagroforestry.org/treedb2/speciesprofile.php/docs/policydocument.pdf?Spid=501
//     Kuching's kapok on Padang Merdeka is a listed heritage tree:
//     https://www.lonelyplanet.com/malaysia/malaysian-borneo-sarawak/kuching/attractions/kapok-tree/a/poi-sig/1333763/356979
//   - Rain tree (Samanea saman): "relatively short trunk", "crown of long stout nearly horizontal
//     branches broader than tall", "bark gray, rough, thick, furrowed into long plates".
//     Little & Skolmen, Common Forest Trees of Hawaii (USDA Agriculture Handbook 679):
//     https://www3.ctahr.hawaii.edu/gsp/doc/Forestry/Little_Skolmen_CFT/CFT_Pithecellobium_saman.pdf
//     https://en.wikipedia.org/wiki/Samanea_saman
//   - Trumpet tree (Tabebuia rosea): broadly conical, crown sparse and irregular when young,
//     denser and rounded when mature; pink and white forms planted in Malaysia.
//     https://nparks.gov.sg/activities/family-time-with-nature/recommended-activities/know-10-trees/9-trumpet-tree
//     https://www.frim.gov.my/quicklinks/pink-blossoms-of-tabebuia-pentaphylla/
// Every number below is a design choice (guess), set by eye against the user's photos.

import * as THREE from 'three';
import { createTree } from '../tree.js';

const barkOf = (light, dark, base = 0.4) => {
  const L = new THREE.Color(light);
  const D = new THREE.Color(dark);
  const out = new THREE.Color();
  return (v, u, t, level) => {
    const drift = 0.5 + 0.5 * Math.sin(v * 0.8 + level * 1.3) * Math.sin(v * 0.33 + 2.1);
    out.copy(D).lerp(L, 0.6 + 0.3 * drift);
    if (level === 0) out.lerp(D, base * Math.max(0, 1 - v / 2));
    return out;
  };
};

// Leaf clumps per tree (tree.js foliage format). Tones are guesses from the user's photos:
// kapok a light fresh green; rain tree a dark olive to shiny green; trumpet tree in pink
// bloom as in the user's photo 5 (pink and white forms are planted in Malaysia, FRIM, above).
// Densities about 0.7× the first version: the same clumps with fewer leaves (user's request).
const LEAVES = { merge: 1.1, density: 1.0, mask: { curve: 0.04 } };
// The far bank's crowns (the user's revamp, 2026-12-23): flat pads of leaf sprays in layers, lit on top and
// shaded under, so each tree keeps its own outline in the row. After the waterfront's own trees
// (Commons "Kuching, Sarawak, Malaysia 03.jpg").
const PADS = { merge: 1, density: 1.4, card: 0.9, flat: 0.5, lift: 0.4, tuft: true };
const KAPOK_LEAVES = { ...PADS, radius: 2.0, tones: ['#447238', '#76aa4a', '#bcd97a'] };
const CROWN_LEAVES = { ...PADS, radius: 1.8, tones: ['#3a6a35', '#62994a', '#a2ca6a'] };
export const RAIN_LEAVES = {
  ...LEAVES,
  radius: 1.5,
  card: 0.4,
  density: 0.8,
  tones: ['#223b1f', '#4c7a33', '#a8c962'],
};
const TABEBUIA_LEAVES = { ...LEAVES, radius: 1.1, card: 0.32, density: 0.85, tones: ['#7a2d58', '#cf6a9f', '#f6bcd8'] };

export const TREE_STUDIES = {
  // Photo 1: the old kapok, huge pale trunk on wide plank buttresses, a few long horizontal tiers.
  kapokOld: {
    bark: barkOf('#c9c2b3', '#7c7466', 0.5),
    barkPattern: 'flakes',
    levels: [
      {
        length: [17, 18],
        radius: 0.85,
        tip: 0.22,
        sections: 18,
        radial: 40,
        gnarl: 0.015,
        up: 0.05,
        lean: 0.02,
        base: { flare: 0.45, height: 4.0, lobes: 6, lobe: 1.8, sharp: 4 },
      },
      {
        count: 15,
        whorl: 3,
        emerge: [0.38, 0.97],
        angle: [1.35, 1.5],
        length: [0.5, 0.62],
        radius: 0.5,
        tip: 0.03,
        sections: 12,
        radial: 9,
        gnarl: 0.04,
        up: 0.025,
        shorten: 0.5,
        kink: 0.18,
        kinkRate: 0.25,
        flare: 0.5,
      },
      {
        count: 5,
        emerge: [0.35, 1],
        angle: [0.6, 1.0],
        length: [0.3, 0.42],
        radius: 0.55,
        tip: 0.015,
        sections: 5,
        radial: 5,
        gnarl: 0.12,
        up: 0.1,
        shorten: 0.3,
      },
      {
        count: 4,
        emerge: [0.3, 1],
        angle: [0.6, 1.0],
        length: [0.4, 0.6],
        radius: 0.6,
        tip: 0.005,
        sections: 3,
        radial: 3,
        gnarl: 0.2,
        up: 0.05,
        shorten: 0.3,
      },
    ],
    foliage: KAPOK_LEAVES,
  },
  // Photo 2/3: a taller kapok, tiers closer together, limbs turning up a little at their ends.
  kapokTall: {
    bark: barkOf('#c2bcae', '#6f685c', 0.5),
    barkPattern: 'flakes',
    levels: [
      {
        length: [19, 20],
        radius: 0.7,
        tip: 0.18,
        sections: 20,
        radial: 36,
        gnarl: 0.02,
        up: 0.05,
        lean: 0.03,
        base: { flare: 0.4, height: 3.0, lobes: 5, lobe: 1.3, sharp: 4 },
      },
      {
        count: 18,
        whorl: 3,
        emerge: [0.45, 0.97],
        angle: [1.25, 1.45],
        length: [0.36, 0.48],
        radius: 0.48,
        tip: 0.03,
        sections: 10,
        radial: 8,
        gnarl: 0.05,
        up: 0.06,
        shorten: 0.45,
        kink: 0.22,
        kinkRate: 0.3,
        flare: 0.5,
        elbow: 0.15,
      },
      {
        count: 6,
        emerge: [0.2, 1],
        angle: [0.5, 0.9],
        length: [0.3, 0.45],
        radius: 0.5,
        tip: 0.015,
        sections: 5,
        radial: 4,
        gnarl: 0.12,
        up: 0.08,
        shorten: 0.3,
      },
      {
        count: 4,
        emerge: [0.3, 1],
        angle: [0.6, 1.0],
        length: [0.4, 0.6],
        radius: 0.6,
        tip: 0.005,
        sections: 3,
        radial: 3,
        gnarl: 0.2,
        up: 0.05,
        shorten: 0.3,
      },
    ],
    foliage: KAPOK_LEAVES,
  },
  // Photo 4: roadside rain trees, a leaning trunk forking into a few crooked leaders that arch out into a
  // wide, low umbrella.
  rainRoadside: {
    bark: barkOf('#6e675d', '#38332d', 0.3),
    barkPattern: 'plates',
    levels: [
      {
        length: [4.4, 5],
        radius: 0.46,
        tip: 0.32,
        sections: 7,
        radial: 10,
        gnarl: 0.04,
        up: 0.02,
        lean: 0.08,
        base: { flare: 0.4, height: 1.0, lobes: 4, lobe: 0.2 },
        dome: true,
      },
      {
        count: 6,
        whorl: 3,
        emerge: [0.75, 1],
        angle: [0.85, 1.15],
        length: [1.5, 1.8],
        radius: 0.62,
        tip: 0.08,
        sections: 8,
        radial: 5,
        gnarl: 0.05,
        up: -0.02,
        shorten: 0.1,
        kink: 0.2,
        kinkRate: 0.3,
        flare: 0.45,
      },
      {
        count: 7,
        emerge: [0.25, 1],
        angle: [0.6, 1.0],
        length: [0.4, 0.55],
        radius: 0.55,
        tip: 0.02,
        sections: 7,
        radial: 5,
        gnarl: 0.1,
        up: 0.05,
        shorten: 0.4,
        kink: 0.3,
        kinkRate: 0.3,
      },
      {
        count: 5,
        emerge: [0.25, 1],
        angle: [0.6, 1.0],
        length: [0.35, 0.55],
        radius: 0.6,
        tip: 0.006,
        sections: 4,
        radial: 3,
        gnarl: 0.25,
        up: 0.04,
        shorten: 0.3,
      },
    ],
    trunkLevels: 1, // its limbs stay on the far copies, whose crowns stand clear of the trunk
    foliage: CROWN_LEAVES,
  },
  // Photo 5: trumpet tree, a clear slender trunk, then several slim limbs rising at a steep angle
  // into a tall rounded crown of fine twigs (form after NParks, above). The limbs are about half
  // the trunk's thickness or less, so they do not read as fat stubs. Sizes are guesses by eye.
  tabebuia: {
    bark: barkOf('#8a7f70', '#4e463c', 0.3),
    barkPattern: 'ridges',
    levels: [
      {
        length: [5.4, 5.8],
        radius: 0.28,
        tip: 0.1,
        sections: 10,
        radial: 12,
        gnarl: 0.03,
        up: 0.05,
        lean: 0.05,
        base: { flare: 0.3, height: 0.6, lobes: 0, lobe: 0 },
        dome: true,
      },
      {
        count: 7,
        emerge: [0.6, 1],
        angle: [0.65, 1.0],
        length: [1.05, 1.25],
        radius: 0.45,
        tip: 0.03,
        sections: 12,
        radial: 7,
        gnarl: 0.06,
        up: 0.025,
        shorten: 0.3,
        kink: 0.15,
        kinkRate: 0.3,
        flare: 0.35,
      },
      {
        count: 6,
        emerge: [0.3, 1],
        angle: [0.5, 0.85],
        length: [0.38, 0.5],
        radius: 0.5,
        tip: 0.012,
        sections: 6,
        radial: 5,
        gnarl: 0.08,
        up: 0.05,
        shorten: 0.4,
        kink: 0.15,
        kinkRate: 0.3,
      },
      {
        count: 5,
        emerge: [0.3, 1],
        angle: [0.45, 0.85],
        length: [0.4, 0.55],
        radius: 0.55,
        tip: 0.005,
        sections: 4,
        radial: 3,
        gnarl: 0.12,
        up: 0.06,
        shorten: 0.35,
      },
      {
        count: 4,
        emerge: [0.3, 1],
        angle: [0.5, 0.9],
        length: [0.4, 0.6],
        radius: 0.6,
        tip: 0.003,
        sections: 3,
        radial: 3,
        gnarl: 0.2,
        up: 0.06,
        shorten: 0.3,
      },
    ],
    // Leonardo's rule for the limb thickness (tree.js pipeRadii): thick, then medium, then thin.
    pipe: { twig: 0.012, end: 0.45, hold: 1.6, exponent: 2 },
    foliage: TABEBUIA_LEAVES,
  },
};
// The trumpet tree with a crown like the rain tree's (its clumps' size, cards and density, in its
// own pink): far off, its own small clumps thin out to a few pixels and the pink is lost; the rain
// trees' big dense clumps hold (the user, 2026-12-09: "emulate the green trees").
// Since 2026-12-23 in the garden pair's flowers and pinks (tabebuiaNear below).

// The two pink trees by the window (scene/riverside/index.js LEFT_PINK), seen from a few metres: the
// same limbs, clumps and fullness as the dense one, each card a round bunch of trumpet flowers
// (trumpetBunch.js), the bunches from deep to pale pink, on warmer, rounder wood (the user's revamp,
// 2026-12-23). Flowers and pinks sit between the dense tree's flat ones and a first, finely drawn
// version (the user, 2026-12-23: "bit too realistic", "in between the old one and the new one").
// A bunch fills more of its card than one petal did, so fewer, bigger cards cover as much.
TREE_STUDIES.tabebuiaNear = {
  ...TREE_STUDIES.tabebuia,
  bark: barkOf('#a58d74', '#5a4636', 0.3),
  levels: TREE_STUDIES.tabebuia.levels.map((l, i) =>
    i === 0
      ? { ...l, radial: 20, base: { flare: 0.55, height: 0.9, lobes: 5, lobe: 0.22 } }
      : i === 1
        ? { ...l, radial: 11, flare: 0.6 }
        : l,
  ),
  foliage: {
    ...RAIN_LEAVES,
    card: 0.6,
    density: 0.72,
    bunch: true,
    tones: ['#b0527f', '#e07fb0', '#f9c8df'],
    shades: [
      [0.82, 0.62, 0.78],
      [0.95, 0.85, 0.92],
      [1.05, 1.1, 1.03],
      [1.12, 1.45, 1.2],
    ],
  },
};

TREE_STUDIES.tabebuiaDense = {
  ...TREE_STUDIES.tabebuiaNear,
  foliage: {
    ...TREE_STUDIES.tabebuiaNear.foliage,
    radius: 1.6,
    card: 0.95,
    density: 1,
    flat: 0.7,
    lift: 0.4,
    tones: ['#c06a97', '#e58fbb', '#fad0e2'],
  },
};
// The rain tree in a fresher, yellower green, so neighbours in the row part from each other.
TREE_STUDIES.rainFresh = {
  ...TREE_STUDIES.rainRoadside,
  foliage: { ...CROWN_LEAVES, tones: ['#47702f', '#7ba645', '#b9d36f'] },
};

export const plant = {
  id: 'treeStudy',
  label: 'Tree study (branches)',
  create: ({ seed = 1, variant = 'kapokOld' } = {}) => {
    const species = TREE_STUDIES[variant] ?? TREE_STUDIES.kapokOld;
    const tree = createTree({ seed, kind: `study ${variant}`, species });
    tree.stats.lod = 'near';
    return tree;
  },
  target: [0, 7, 0],
  distance: 40,
  background: '#9fb6c8',
};
