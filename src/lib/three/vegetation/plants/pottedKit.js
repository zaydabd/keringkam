// For the potted plants (schismatoglottis.js): value noise, the colour
// helpers, painting a texture from a function, laying UVs into an atlas region, the leaf
// placement and the pot with its soil.

import * as THREE from 'three';
import { takeReady } from '../../readyMade.js';

export { sinHash as hash2, valueFbm as fbm } from '../../../utils/noise.js'; // the shared noise
export const sstep = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** A hex colour as linear [r, g, b]. */
export const hex = (h) => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};

const makeCanvas = (w, h) =>
  typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(w, h)
    : Object.assign(document.createElement('canvas'), { width: w, height: h });
const toSrgb = (x) => {
  x = Math.min(1, Math.max(0, x));
  return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
};

/** The colour texture of paintTextures alone, from its ready-made picture `ready` when that is there. */
export function paintColour(w, h, fn, ready) {
  const picture = takeReady(ready);
  if (!picture) return paintTextures(w, h, fn).map;
  const canvas = makeCanvas(w, h);
  canvas.getContext('2d').drawImage(picture, 0, 0);
  picture.close();
  return colourTexture(canvas);
}

function colourTexture(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** The pixels paintTextures paints, as RGBA bytes into `data`, and its heights into `heights` (optional). */
export function paintPixels(w, h, fn, data, heights) {
  for (let y = 0; y < h; y++) {
    const v = 1 - (y + 0.5) / h;
    for (let x = 0; x < w; x++) {
      const [r, g, b, height] = fn((x + 0.5) / w, v);
      const i = (y * w + x) * 4;
      data[i] = toSrgb(r);
      data[i + 1] = toSrgb(g);
      data[i + 2] = toSrgb(b);
      data[i + 3] = 255;
      if (heights) {
        const hb = Math.min(255, Math.max(0, height * 255));
        heights[i] = heights[i + 1] = heights[i + 2] = hb;
        heights[i + 3] = 255;
      }
    }
  }
}

/**
 * Paints a w x h colour texture from fn(u, v) -> [r, g, b, height] (linear 0..1, v up). With
 * `bump`, the fourth value also makes a linear bump texture. Returns { map, bump }.
 */
export function paintTextures(w, h, fn, { bump: withBump = false } = {}) {
  const colorCanvas = makeCanvas(w, h);
  const cctx = colorCanvas.getContext('2d');
  const cimg = cctx.createImageData(w, h);
  const bumpCanvas = withBump ? makeCanvas(w, h) : null;
  const bctx = bumpCanvas?.getContext('2d');
  const bimg = bctx?.createImageData(w, h);
  paintPixels(w, h, fn, cimg.data, bimg?.data);
  cctx.putImageData(cimg, 0, 0);
  bctx?.putImageData(bimg, 0, 0);
  return { map: colourTexture(colorCanvas), bump: bumpCanvas ? new THREE.CanvasTexture(bumpCanvas) : null };
}

/** Each point's share of the profile's length (0 at the first point, 1 at the last). */
export function arcShares(profile) {
  const d = [0];
  for (let i = 1; i < profile.length; i++)
    d.push(d[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  return d.map((x) => x / d[d.length - 1]);
}

/** Moves the UVs of vertices [from, to) of a mesh writer into an atlas region [u0, v0, u1, v1], through fn. */
export function toRegion(w, from, to, region, fn = (u, v) => [u, v]) {
  const [u0, v0, u1, v1] = region;
  for (let i = from; i < to; i++) {
    const [u, v] = fn(w.uvs[i * 2], w.uvs[i * 2 + 1]);
    w.uvs[i * 2] = u0 + (u1 - u0) * THREE.MathUtils.clamp(u, 0, 1);
    w.uvs[i * 2 + 1] = v0 + (v1 - v0) * THREE.MathUtils.clamp(v, 0, 1);
  }
}

// The pot, the soil and the leaf placement both potted plants build the same way.
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * A leaf's placement: its blade base `l.blade`, pointing along `l.fwd`, turned by `l.roll` round
 * the up axis, at `scale`. Returns a shared matrix: use it before the next call.
 */
export function leafMatrix(l, scale) {
  _y.copy(l.fwd);
  _x.crossVectors(_y, UP).normalize();
  _z.crossVectors(_x, _y).normalize();
  _m.makeBasis(_x, _y, _z);
  _q.setFromRotationMatrix(_m).multiply(_r.setFromAxisAngle(UP, l.roll));
  return _m.compose(l.blade, _q, _s.set(scale, scale, scale));
}

/**
 * Writes a lathed pot and a slightly domed soil disc into mesh writer `w`, with `radial` sides.
 * pot: { profile: [[r, y], ...], arc: arcShares(profile), soilY, soilR, dome (m the soil rises in
 * the middle), potRegion, soilRegion (atlas regions) }. Returns the triangle count.
 */
export function addPotAndSoil(w, radial, { profile, arc, soilY, soilR, dome, potRegion, soilRegion }) {
  const lathe = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    radial,
  );
  const off = w.vertexCount;
  const pos = lathe.attributes.position;
  const nrm = lathe.attributes.normal;
  const uv = lathe.attributes.uv;
  // Lathe v runs by point index; re-space it by arc length so the texture rows match.
  const nPts = profile.length;
  for (let i = 0; i < pos.count; i++) {
    w.positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    w.normals.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
    w.uvs.push(uv.getX(i), arc[Math.round(uv.getY(i) * (nPts - 1))]);
    w.colors.push(1, 1, 1);
  }
  const idx = lathe.index.array;
  for (let i = 0; i < idx.length; i++) w.indices.push(idx[i] + off);
  toRegion(w, off, w.vertexCount, potRegion);
  lathe.dispose();
  let tris = idx.length / 3;

  // Soil: a slightly domed disc.
  const soilOff = w.vertexCount;
  const rings = radial > 12 ? 4 : 1;
  w.positions.push(0, soilY + dome, 0);
  w.normals.push(0, 1, 0);
  w.uvs.push(0.5, 0.5);
  w.colors.push(1, 1, 1);
  for (let r = 1; r <= rings; r++) {
    const f = r / rings;
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      w.positions.push(Math.cos(a) * f * soilR, soilY + dome * (1 - f * f), Math.sin(a) * f * soilR);
      w.normals.push(0, 1, 0);
      w.uvs.push(0.5 + 0.5 * Math.cos(a) * f, 0.5 + 0.5 * Math.sin(a) * f);
      w.colors.push(1, 1, 1);
    }
  }
  const ring = radial + 1;
  for (let k = 0; k < radial; k++) {
    w.indices.push(soilOff, soilOff + 2 + k, soilOff + 1 + k);
    tris++;
  }
  for (let r = 1; r < rings; r++) {
    for (let k = 0; k < radial; k++) {
      const a = soilOff + 1 + (r - 1) * ring + k;
      const b = a + ring;
      w.indices.push(a, a + 1, b, a + 1, b + 1, b);
      tris += 2;
    }
  }
  toRegion(w, soilOff, w.vertexCount, soilRegion);
  return tris;
}
