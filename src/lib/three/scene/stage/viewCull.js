// Draws what is outside the room only where the camera can see it (the user's ask, 2026-12-08:
// "where I look through the camera is what I want to render"): the far bank's plants, the garden
// and the house's outside. three.js already skips a mesh outside the camera's view; this also
// skips one the room's walls hide. From inside the room the outside shows only through the back
// window openings (PLAN.backWindows; the right wall's window counts as shut, SIDE_OPEN), so each
// opening, seen from the eye, makes a pyramid (a portal), and a mesh whose box reaches into none
// of them is taken off the drawn layer until the camera moves again. The test is on boxes, so it
// only ever keeps too much, never too little: nothing that would show is left out. The river's
// mirror keeps every plant (its own layer, untouched), as its camera stands outside the room.
// With the eye outside the room (walking out, the street views) every mesh stays drawn.
// After .claude/skills/threejs-performance (culling what the camera cannot see).

import * as THREE from 'three';
import { PLAN } from '../world/plan.js';
import { INK_LAYER } from '../shared/layers.js';

// Metres added round each opening (the frames' reveal, rounding) and, by default, round each
// mesh's box (the wind sways the crowns and the leaf cards face the camera, so their corners reach
// past the points the box is made from; the far trees' cards are up to about 1.5 m). Both only make
// the test keep more. A root may give its own box margin (the garden's cards are 0.2 m).
const OPENING_MARGIN = 0.05;
// The right wall's window (PLAN.sideWindow) has its curtain always drawn across (curtains.js), so
// nothing outside shows through it (the user, 2026-12-08: "window is closed by the curtain").
const SIDE_OPEN = false;
const BOX_MARGIN = 2;

/** The room's open windows as four world corners each, on the walls' inner faces. `side`: the right wall's too. */
export function roomOpenings(plan = PLAN, margin = OPENING_MARGIN, side = SIDE_OPEN) {
  const R = plan.room;
  const y1 = plan.window.y1 + margin;
  const back = plan.backWindows.map((w) => {
    const [x0, x1, y0] = [w.x0 - margin, w.x1 + margin, -margin];
    return [
      [x0, y0, R.z0],
      [x1, y0, R.z0],
      [x1, y1, R.z0],
      [x0, y1, R.z0],
    ];
  });
  const s = plan.sideWindow;
  const [z0, z1, y0] = [s.z0 - margin, s.z1 + margin, s.y0 - margin];
  const right = [
    [R.x1, y0, z0],
    [R.x1, y0, z1],
    [R.x1, y1, z1],
    [R.x1, y1, z0],
  ];
  return [...back, ...(side ? [right] : [])].map((q) => q.map((p) => new THREE.Vector3(...p)));
}

/** Whether `eye` is inside the room (inside its walls, floor and ceiling). */
export function insideRoom(eye, plan = PLAN) {
  const R = plan.room;
  return eye.x > R.x0 && eye.x < R.x1 && eye.z > R.z0 && eye.z < R.z1 && eye.y > 0 && eye.y < R.top;
}

/**
 * The pyramid an opening (four corners) makes from `eye`: its four sides through the eye and the
 * opening's plane itself, keeping what lies beyond it. A THREE.Frustum (the sixth plane repeats
 * the fifth), so its intersectsBox does the test.
 */
export function portalFrustum(eye, corners) {
  const mid = corners.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / corners.length);
  const beyond = mid.clone().addScaledVector(mid.clone().sub(eye).normalize(), 1); // a point just through the opening
  const planes = corners.map((a, i) => {
    const p = new THREE.Plane().setFromCoplanarPoints(eye, a, corners[(i + 1) % corners.length]);
    return p.distanceToPoint(beyond) < 0 ? p.negate() : p;
  });
  const face = new THREE.Plane().setFromCoplanarPoints(corners[0], corners[1], corners[2]);
  if (face.distanceToPoint(eye) > 0) face.negate();
  return new THREE.Frustum(...planes, face, face.clone());
}

/**
 * `roots`: the groups whose meshes are tested (they stand still: their boxes are measured once),
 * each a group or [group, box margin in metres].
 * Call update(camera, walls) each frame after the camera moves; it works only when the eye has moved or
 * turned. `walls` false: the room is not drawn yet (stage/outsideFirst.js), so nothing is hidden by it. Returns { update, stats, dispose }; stats: { meshes, hidden }.
 */
export function createViewCull({ roots, plan = PLAN }) {
  const meshes = [];
  // The meshes to test, measured (again after the plants are joined: rescan).
  const scan = () => {
    for (const { mesh } of meshes) mesh.layers.enable(INK_LAYER);
    meshes.length = 0;
    for (const entry of roots) {
      const [root, margin = BOX_MARGIN] = Array.isArray(entry) ? entry : [entry];
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        if (!(o.isMesh || o.isPoints) || !o.layers.isEnabled(INK_LAYER) || !o.geometry?.attributes.position) return;
        // an InstancedMesh: all its copies' box (its geometry's is one copy's, at its own origin)
        const local = o.isInstancedMesh
          ? (o.computeBoundingBox(), o.boundingBox)
          : (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
        meshes.push({ mesh: o, box: local.clone().applyMatrix4(o.matrixWorld).expandByScalar(margin) });
      });
    }
  };
  scan();
  const openings = roomOpenings(plan);
  const eye = new THREE.Vector3();
  const last = new THREE.Vector3(NaN, NaN, NaN);
  const stats = { meshes: meshes.length, hidden: 0 };
  // The portals depend on the eye only (not where it looks): three.js's own culling handles the
  // view's edges. So the test runs again only when the eye moves.
  let walled = true;
  function update(camera, walls = true) {
    eye.setFromMatrixPosition(camera.matrixWorld);
    if (eye.equals(last) && walls === walled) return;
    last.copy(eye);
    walled = walls;
    const inside = walls && insideRoom(eye, plan);
    const portals = inside ? openings.map((q) => portalFrustum(eye, q)) : [];
    stats.hidden = 0;
    for (const { mesh, box } of meshes) {
      const seen = !inside || portals.some((p) => p.intersectsBox(box));
      if (seen) mesh.layers.enable(INK_LAYER);
      else {
        mesh.layers.disable(INK_LAYER);
        stats.hidden++;
      }
    }
  }
  return {
    update,
    stats,
    /** Measures the meshes again (the plants joined into fewer: vegetation/joinMeshes.js); the next update tests them. */
    rescan() {
      scan();
      stats.meshes = meshes.length;
      last.set(NaN, NaN, NaN);
    },
    /** Puts every mesh back on the drawn layer. */
    dispose() {
      for (const { mesh } of meshes) mesh.layers.enable(INK_LAYER);
    },
  };
}
