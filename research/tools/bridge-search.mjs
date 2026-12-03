// Searches the bridge's placement (site.js SITE.bridge) for one further from the window: our-side
// ramp foot on our bank, the far ramp foot on the far bank, both tower piers in the river and at
// least `clear` m from either bank; ranks by the nearest pier's distance from the window's eye.
import { BRIDGE, bridgePoint, inRiver } from '../../src/lib/three/scene/riverside/bridgePlace.js';
import { SITE } from '../../src/lib/three/scene/world/site.js';
const eye = [-0.475, -4.62], clear = Number(process.argv[2] ?? 15);
const farZ = (x) => { const L = SITE.farLine; for (let i = 1; i < L.length; i++) if (x <= L[i][0]) return L[i - 1][1] + ((L[i][1] - L[i - 1][1]) * (x - L[i - 1][0])) / (L[i][0] - L[i - 1][0]); return L.at(-1)[1]; };
const best = [];
for (let x = -150; x <= 60; x += 4) for (let z = -220; z <= -40; z += 4) for (let yaw = 0; yaw < 360; yaw += 5) for (const mirror of [-1, 1]) {
  const place = { x, z, yaw, mirror };
  const ends = BRIDGE.model.ends.map((p) => bridgePoint(p, place));
  const piers = BRIDGE.model.piers.map((p) => bridgePoint(p, place));
  const near = ends.find(([ex, ez]) => ez > SITE.near.waterline && ez < -5 && ex > -155 && ex < 155);
  const far = ends.find(([ex, ez]) => ez < farZ(ex) - 3 && Math.hypot(ex - SITE.assembly.x, ez - SITE.assembly.z) > 70);
  if (!near || !far || near === far) continue;
  if (!piers.every((p) => inRiver(p) && p[1] < SITE.near.waterline - clear && p[1] > farZ(p[0]) + clear)) continue;
  const d = piers.map(([px, pz]) => Math.hypot(px - eye[0], pz - eye[1]));
  const b = piers.map(([px, pz]) => (Math.atan2(px - eye[0], eye[1] - pz) * 180) / Math.PI);
  // a pier in the window's view (bearing -17..58), the nearer one as far as can be
  const [b0, b1] = (process.argv[3] ?? '-17,40').split(',').map(Number);
  if (!b.some((v) => v > b0 && v < b1)) continue;
  const seen = d.filter((_, i) => b[i] > -30);
  best.push({ place, nearest: Math.min(...seen), d: d.map(Math.round), b: b.map(Math.round), ends: ends.map((e) => e.map(Math.round)) });
}
best.sort((a, b) => b.nearest - a.nearest);
for (const r of best.slice(0, 12)) console.log(JSON.stringify(r));
