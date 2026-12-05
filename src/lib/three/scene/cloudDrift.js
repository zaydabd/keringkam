// The clouds drift with the wind, and the sun goes behind them (the user, 2026-12-05: "make the god
// rays inline with the clouds and also with the wind", then "go").
// The painted sky (riverside/sky.js; its map wraps round the dome) slides round the dome the way
// the wind blows across the view: slowly in a calm, faster in a full push. The far rays and the
// clouds' lit edges read the same map (post/farRays.js), so their gaps travel with the clouds.
// The cover over the sun is read from the painted map too (on the CPU, from a small copy of its
// canvas). The painted deck is unbroken at the sun's height, so the cover there is how thick the
// cloud is: its grey, shaded parts cover, its bright white parts (lit through) and blue gaps do
// not. When a thick cloud drifts over the sun, the sun's light dims by up to the Look panel's
// "Cloud shade" slider, so its beams, patches, glow and bounce dim with it, and come back as the
// cloud passes. Every number is a design choice.

import * as THREE from 'three';

export const CLOUD_DRIFT = {
  speed: [0.00025, 0.0022], // the map's turn a second (a share of the way round), calm .. full push
  follow: 3, // s: how quickly the drift takes up a change in the wind
  cloud: [0.3, 0.6], // whiteness that counts as cloud (as FAR_RAYS.cloud)
  thick: [0.58, 0.7], // a cloud's brightness (linear): thick and grey below the first, thin and lit above the second
  sun: 0.012, // the sun's size on the map (a share of the width) the cover is averaged over
  copy: 256, // px: the CPU copy's width
  follow2: 1.2, // s: how quickly the sun's dimming follows the cover
};

/**
 * The drift for the sky dome `sky` (its material's map) under the wind `wind` (wind.js), seen by
 * `camera`, and the cover over the direction `toSun` (world, unit). Returns { update(t, dt),
 * cover() (0 clear .. 1 behind a cloud, eased) }.
 */
export function createCloudDrift({ sky, wind, camera, toSun }) {
  const D = CLOUD_DRIFT;
  const map = sky.material.map;
  // A small linear copy of the painted canvas, for the cover over the sun.
  const W = D.copy;
  const H = W / 2;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(map.image, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const thickAt = (x, y) => {
    const i = (((y % H) + H) % H) * W + (((x % W) + W) % W);
    const r = lin(px[i * 4]);
    const gr = lin(px[i * 4 + 1]);
    const b = lin(px[i * 4 + 2]);
    const w = Math.min(r, gr, b) / Math.max(r, gr, b, 1e-4);
    const lum = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
    return THREE.MathUtils.smoothstep(w, D.cloud[0], D.cloud[1]) * (1 - THREE.MathUtils.smoothstep(lum, D.thick[0], D.thick[1]));
  };
  const rot = new THREE.Matrix4();
  const toLocal = new THREE.Matrix4();
  const l = new THREE.Vector3();
  const f = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const azimuth = (v) => Math.atan2(v.z, -v.x); // the dome's u, times 2 pi (riverside SphereGeometry)
  let speed = 0;
  let cover = 0;

  function coverNow() {
    l.copy(toSun).applyMatrix4(toLocal).normalize();
    const u = ((((azimuth(l) / (2 * Math.PI)) % 1) + 1) % 1) + map.offset.x;
    const v = 1 - Math.acos(THREE.MathUtils.clamp(l.y, -1, 1)) / Math.PI;
    const x = u * W;
    const y = (1 - v) * H; // the canvas's top is the map's v = 1 (flipY)
    const r = D.sun * W;
    let sum = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) sum += thickAt(Math.round(x + i * r), Math.round(y + j * r * 0.5));
    return sum / 9;
  }

  return {
    update(t, dt) {
      if (!(dt > 0)) { // the first frame (and the timer can start a little behind the frame time)
        cover = coverNow();
        return;
      }
      dt = Math.min(dt, 0.1);
      sky.updateMatrixWorld();
      rot.extractRotation(sky.matrixWorld);
      toLocal.copy(rot).invert();
      // The way across the view the wind blows: along the dome's turn where the camera looks.
      camera.getWorldDirection(f).applyMatrix4(toLocal);
      const phi = azimuth(f);
      tangent.set(Math.sin(phi), 0, Math.cos(phi)).applyMatrix4(rot); // the way u grows, in the world
      const way = wind?.way();
      const along = way ? (way.x * tangent.x + way.y * tangent.z) / (Math.hypot(way.x, way.y) || 1) : 1;
      const push = wind ? THREE.MathUtils.clamp(wind.strengthAt(wind.window.x, wind.window.z), 0, 1) : 0;
      const target = THREE.MathUtils.lerp(D.speed[0], D.speed[1], push) * Math.sign(along || 1);
      speed += (target - speed) * (1 - Math.exp(-dt / D.follow));
      // A growing offset moves the painted clouds toward a smaller u: so the offset runs against the wind.
      map.offset.x = (map.offset.x - speed * dt) % 1;
      cover += (coverNow() - cover) * (1 - Math.exp(-dt / D.follow2));
    },
    cover: () => cover,
  };
}
