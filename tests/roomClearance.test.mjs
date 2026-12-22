// Nothing in the room passes through anything else (the user, 2026-12-22: "ensure nothing is
// phasing"): the curtains, the furniture, the cloths on it, the pots and the plants. The table pot
// is left out: its plant is painted on a canvas, which Node has not got, and nothing stands near it.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crossings, trianglesOf } from '../scripts/measure/crossings.mjs';
import { Builder } from '../src/lib/three/scene/house/builder.js';
import { CURTAIN, buildCurtains } from '../src/lib/three/scene/house/curtains.js';
import { drape } from '../src/lib/three/scene/house/drape.js';
import { buildSeat, buildTable } from '../src/lib/three/scene/house/furniture.js';
import { roomPlantsProposal, windowHangingProposal } from '../src/lib/three/scene/house/garden/plants.js';
import { buildLattice } from '../src/lib/three/scene/house/lattice.js';
import { buildPots } from '../src/lib/three/scene/house/pots.js';
import { buildRoom } from '../src/lib/three/scene/house/room.js';
import { W } from '../src/lib/three/scene/wind/settings.js';
import { PLAN } from '../src/lib/three/scene/world/plan.js';
import { buildFloraStylised } from '../src/lib/three/vegetation/stylised.js';

/** What `make(builder)` builds, as triangles per material. */
function built(make) {
  const b = new Builder();
  make(b.as('test'));
  return Object.fromEntries([...b.parts].map(([key, list]) => [key, trianglesOf(mergeGeometries(list))]));
}
const all = (parts) => Object.values(parts).flat();

const entries = [...windowHangingProposal(PLAN, { skipMiddle: true }), ...roomPlantsProposal(PLAN)].filter(
  (e) => !/\(table\)|table pot/.test(e.group),
);
const curtains = built(buildCurtains);
const seats = [PLAN.settee, ...PLAN.chairs].map((s) => all(built((b) => buildSeat(b, s))));
const tables = PLAN.tables.map((t) => all(built((b) => buildTable(b, t))));
const pots = built((b) => buildPots(b, entries));
const room = built((b) => {
  buildRoom(b);
  buildLattice(b);
});
const cloths = PLAN.fabrics.map((place) => {
  const { cols, rows, position } = drape(place);
  const g = new THREE.PlaneGeometry(1, 1, cols - 1, rows - 1);
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  return { name: place.name, triangles: trianglesOf(g) };
});
const flora = buildFloraStylised(entries, {});
flora.group.updateMatrixWorld(true);
const plants = [];
flora.group.traverse((o) => {
  if (!o.isMesh) return;
  const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
  const corner = g.attributes.corner;
  if (!corner) return plants.push({ name: o.name, triangles: trianglesOf(g) });
  // Leaf cards turn to face the eye: as seen from the room's front.
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setXY(i, pos.getX(i) + corner.getX(i), pos.getY(i) + corner.getY(i));
  plants.push({ name: o.name, leaves: true, triangles: trianglesOf(g) });
});

/** Whether a triangle lies about level. */
const level = (t) => {
  const up = new THREE.Triangle(...t.map((p) => new THREE.Vector3(...p))).getNormal(new THREE.Vector3()).y;
  return Math.abs(up) > 0.9;
};

function clear(what, A, B) {
  const at = crossings(A, B);
  assert.equal(at.length, 0, `${what}: ${at.length} places, first at ${at[0]?.map((v) => v.toFixed(3))}`);
}

test('the cloths lie on the furniture, not in it', () => {
  const pieces = { settee: seats[0], armchair: seats[3], 'left-chair': seats[1], 'right-chair': seats[2] };
  for (const { name, triangles } of cloths) {
    clear(
      name,
      triangles,
      pieces[name] ?? (name === 'table' ? tables[1] : [...room.frame, ...room.lattice, ...all(pots)]),
    );
    clear(`${name} and the curtains`, triangles, [...curtains.sheer, ...curtains.ties]);
  }
});

test('the plants keep off the curtains, the furniture, the walls, the cloths and their pots', () => {
  assert.ok(plants.length >= 4);
  const round = {
    curtains: [...curtains.sheer, ...curtains.ties, ...curtains.valance],
    furniture: [...seats, ...tables].flat(),
    room: all(room),
    cloths: cloths.flatMap((c) => c.triangles),
    pots: [...pots.wood, ...pots.plain.filter((t) => !level(t))], // the stems stand in the soil, which lies level
  };
  for (const plant of plants)
    for (const [name, triangles] of Object.entries(round))
      clear(`${plant.name} and the ${name}`, plant.triangles, triangles);
});

test('the curtains hang clear, and swing clear of the settee and the plants', () => {
  clear('curtains and furniture', curtains.sheer, [...seats, ...tables].flat());
  clear('curtains and their ties', curtains.sheer, curtains.ties);
  clear('valances and the room', curtains.valance, all(room));
  // At their furthest (wind/shader/curtains.js): the back windows' tails, held at the tie.
  const near = CURTAIN.beforeSettee;
  const { settee, window: win } = PLAN;
  const back = curtains.sheer.filter((t) => t[0][2] < -3);
  for (const along of [-1, 0, 1]) {
    const swung = back.map((t) =>
      t.map(([x, y, z]) => {
        const tail = Math.min(1, Math.max(0, (win.tie - y - 0.03) / 0.5));
        const behind = Math.abs(x - settee.x) < settee.w / 2 + 0.15 && y < settee.back + 0.1;
        if (y > win.tie) {
          const [under, more] = W.curtain.behindValance;
          const belly = Math.min(1, (y - win.tie) / 0.16, (CURTAIN.rod - y) / 0.02);
          return [
            x,
            y,
            z + Math.max(0, belly) * Math.min(W.curtain.most, under + more * Math.max(0, win.valance[0] - 0.02 - y)),
          ];
        }
        return [x + along * W.curtain.mostAlong * tail ** 1.3, y, z + (behind ? near : W.curtain.most) * tail];
      }),
    );
    clear('swung curtains and furniture', swung, [...seats, ...tables].flat());
    clear('swung curtains and valances', swung, curtains.valance);
    clear('swung curtains and pots', swung, all(pots));
    for (const plant of plants) clear(`swung curtains and ${plant.name}`, swung, plant.triangles);
  }
});
