// The room's fabrics (house/fabricLoader.js): how far each point moves in a full push, from how
// it hangs (its label's hang, house/clothHang.js) and the cloth numbers (WIND_LOOK.cloth).

import * as THREE from 'three';
import { windLabelOf } from '../../windLabel.js';
import { W } from './settings.js';

const CL = W.cloth;

/**
 * Per vertex of a fabric's mesh: m it moves in a full push (WIND_LOOK.cloth), from how it hangs
 * (its label's `hang`, house/clothHang.js): nothing where it rests, then more the further along
 * the cloth it hangs from there. The songket over the window rail moves only on the room's side.
 */
function clothFreedom(geometry, { along, side }, onWindow) {
  const n = along.length;
  const free = new Float32Array(n);
  let most = 0;
  const { window: W8, room: R8 } = CL;
  for (let i = 0; i < n; i++) {
    free[i] = onWindow
      ? W8.move * Math.pow(Math.min(along[i] / W8.reach, 1), 1.3) * THREE.MathUtils.smoothstep(side[i], -0.03, 0)
      : Math.min(R8.swing * along[i], R8.most);
    most = Math.max(most, free[i]);
  }
  geometry.setAttribute('windFree', new THREE.BufferAttribute(free, 1));
  return most;
}

/**
 * The fabrics, once draped and before their shaders are compiled: each stirs where it hangs free.
 * `m`: gatherMovers' result; `overridesPatched`: the ink already has its codes. Returns { name: m at most }.
 */
export function addCloth(meshes, { seen, patch, movers, remember, code, stats }, overridesPatched) {
  const most = {};
  for (const mesh of meshes) {
    const own = windLabelOf(mesh.material);
    if (own?.kind !== 'cloth' || !mesh.geometry?.index) continue;
    most[own.name] = +clothFreedom(mesh.geometry, own.hang(), own.onWindow).toFixed(3);
    if (!seen.has(mesh.material)) patch(mesh.material, 'cloth');
    movers.add(mesh);
    remember(mesh);
    // The songket over the window rail moves the most: out of the room's AO; the rest stay in it.
    if (!own.onWindow) mesh.userData.noAO = false;
    if (overridesPatched) code(mesh);
  }
  stats.cloth = most;
  return most;
}
