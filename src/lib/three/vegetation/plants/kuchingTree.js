// The far bank's trees, after the user's photos of Kuching trees (see treeStudies.js for the
// designs and sources): each copy is one of four designs, picked by its seed, so a row of trees
// mixes them. near: createTree (2 draw calls). far: the same limbs and a low-poly blob crown
// (farTree.js createFar, 2 draw calls).
// The seed → design order is a design choice: rain trees most often (they line Malaysian
// roads), then the kapoks and the trumpet tree.

import { createTree } from '../tree.js';
import { createFar } from '../farTree.js';
import { TREE_STUDIES } from './treeStudies.js';

export const DESIGN_BY_SEED = ['rainRoadside', 'kapokOld', 'tabebuia', 'rainRoadside', 'kapokTall'];

export const plant = {
  id: 'kuchingTree',
  label: 'Kuching tree (mixed)',
  // `leaves`: a factor on the near crown's leaf clumps (radius and card size). `variant`: force a design.
  // `lite`: the near tree with fewer triangles, for the river's reflection (tree.js LITE);
  // `detail` (0..1): the steps between (tree.js createTree, the Graphics panel's tree groups).
  // `branchPx`: the branches by their size on screen (tree.js BRANCH_PX, the panel's Branch detail).
  lite: true,
  branchPx: true,
  // `low`: the lower details' leaf rules (tree.js createTree `low`, the card sizes below and the far flecks).
  create: ({
    seed = 1,
    lod = 'near',
    leaves = 1,
    variant,
    lite = false,
    detail,
    branchPx,
    front = false,
    low = false,
    tight = 0,
  } = {}) => {
    const name = variant && TREE_STUDIES[variant] ? variant : DESIGN_BY_SEED[(seed - 1) % DESIGN_BY_SEED.length];
    const base = TREE_STUDIES[name];
    const F = base.foliage;
    // Below full detail in the view (the Graphics panel's groups) smaller clumps (0.65, the trees
    // round the stairs behind the stair trees) keep the design's card size: fewer cards, not finer
    // ones than the trees in front (the user, 2026-12-16: "i see the triangles at the back more
    // detailed than at the front switch it").
    // `front` (the kept trees by the stairs and our verge, in front of the rest): the design's card
    // size whatever their clumps, so they are the finer ones (the user: the trees behind looked "so detailed").
    // On every preset the front trees keep the design's card size (the user, 2026-12-16: on Medium and
    // High "the hero tree look low quality compared to behind"); the smaller clumps' finer cards only with `low`.
    const cardLeaves = !lite && detail !== undefined && (front || (low && detail < 1 && leaves < 1)) ? 1 : leaves;
    const species =
      leaves === 1 ? base : { ...base, foliage: { ...F, radius: F.radius * leaves, card: F.card * cardLeaves } };
    const tree =
      lod === 'far'
        ? createFar(seed, base, low ? leaves : 1)
        : createTree({ seed, kind: name, species, lite, detail, branchPx, low, tight });
    tree.group.name = `${name} (${lod})`;
    tree.stats.kind = name;
    tree.stats.lod = lod;
    return tree;
  },
  switchAt: 60, // guess
  target: [0, 7, 0],
  distance: 40,
  background: '#1d2a33',
};
