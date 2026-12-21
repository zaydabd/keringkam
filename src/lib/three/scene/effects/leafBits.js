// Leaf bits (the user, 2026-12-05: "now for the particles on the leaves", "i want mine bit more
// subtle"): in a strong push a few tiny specks come off the plants, mostly the bougainvillea in front
// of the window, and drift away with the wind, left to right, with a small wobble and a slight drop,
// fading in and out over 2 to 4 s. In calm air there are none. Not whole leaves: small torn bits in
// the bush's own tones (dull greens, now and then a pink bract bit), a little dimmed so they do not
// pop. The way of guides the user picked: Ghost of Tsushima's wind specks (bits read the wind each
// frame, their wobble grows with it) moved like Godot's "Wind Driven Falling Particles" (a push
// with the wind, a light pull down, drag and a fade at the end of life). The Look panel's
// "Leaf bits" slider scales how many (0 = none). Every number is a design choice.

import * as THREE from 'three';
import { CEL_RAMP_GLSL } from '../../vegetation/celFoliage.js';
import { NO_INK_LAYER, coverInk } from '../shared/layers.js';

export const LEAF_BITS = {
  from: 0.6, // wind strength (0..1) where bits start to come off
  rate: 8, // bits a second at a full push with the slider at 1 (only half while the push eases back)
  most: 30, // never more than this many at once
  bush: 0.85, // share that comes from the bougainvillea's top across the window (the rest: anywhere on the nearby bushes)
  front: 0.45, // m into the bush from its side towards the window that those bits come from
  across: [-2, 1], // m along x from the window's middle that the window's bits come from (more upwind: they blow into view)
  reach: 12, // m from the window that a plant can lose bits
  size: [0.016, 0.03], // m across (about 3 to 6 px from the window seat)
  life: [2, 4], // s each one lasts
  lift: 0.7, // m/s up as it comes off (they rise a little over the bush top, where they show against the river)
  sink: 0.05, // m/s it settles down at
  speed: [0.4, 1.1], // m/s downwind, at the start .. a full push
  intoHouse: 0.1, // how much of the wind's push towards the house they follow (little: they cross the window)
  wobble: [0.12, 0.3], // m/s side to side and up and down, calm .. full push
  spin: [4, 10], // rad/s tumbling
  dim: 0.95, // their colour, times the bush's
  bract: 0.25, // share of bits off the bougainvillea that are pink bract bits
};
const F = LEAF_BITS;

/**
 * The leaf bits: `wind` is applyWind's result (strengthAt, way, window), `plants` the garden
 * (house.outsidePlants), read once for where bits can come from; `amount` the Look slider (0..1).
 * Returns { group, update(t, dt), setAmount(a), stats, dispose() } or null when there is no bougainvillea.
 */
export function createLeafBits({ wind, plants, amount = 0.5 }) {
  plants?.updateMatrixWorld(true);
  const win = wind.window;
  const sources = { bush: [], other: [] };
  let look = null; // the bougainvillea's card material: its tones and sun
  plants?.traverse((o) => {
    const g = o.geometry;
    if (!o.isMesh || !g?.attributes.centre) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const c = g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    const d = c.distanceTo(win);
    if (d > F.reach) return;
    if (/^bush \d+$/.test(o.name) && g.attributes.kind) {
      look ??= o.material;
      sources.bush.push({ mesh: o, d });
    } else sources.other.push({ mesh: o, d });
  });
  if (!look?.uniforms?.tone0) return null;
  sources.bush.sort((a, b) => a.d - b.d);
  const near = sources.bush[0].mesh; // the one in front of the window
  near.geometry.computeBoundingBox();
  const nearBox = near.geometry.boundingBox.clone().applyMatrix4(near.matrixWorld);
  // The cards on the top of that bush across the window: where most bits come off, in view.
  const across = [];
  {
    const c = near.geometry.attributes.centre;
    const p = new THREE.Vector3();
    const mid = nearBox.max.y - (nearBox.max.y - nearBox.min.y) * 0.3; // its top 30 %
    for (let i = 0; i < c.count; i++) {
      p.fromBufferAttribute(c, i).applyMatrix4(near.matrixWorld);
      // Only its outside, the side towards the window: bits from deep in the bush stayed hidden in it.
      if (p.y > mid && p.z > nearBox.max.z - F.front && p.x > win.x + F.across[0] && p.x < win.x + F.across[1])
        across.push(p.clone());
    }
  }

  const U = look.uniforms;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tone0: U.tone0,
      tone1: U.tone1,
      tone2: U.tone2,
      bract: U.bract1,
      dim: { value: F.dim },
    },
    // Each bit faces the camera and tumbles by narrowing (a flat bit turning over) and turning
    // in the view: a real flat bit seen edge-on was too thin to show at all.
    vertexShader: /* glsl */ `
      attribute vec4 bit; // x: 1 a bract bit; y: its fade; z: a seed for its shape; w: its tumble (cos, -1..1)
      attribute float turn; // its angle in the view
      varying vec2 vUv;
      varying vec4 vBit;
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        float size = length(m[0].xyz);
        vec2 c = position.xy * vec2(max(abs(bit.w), 0.25), 1.0);
        vec2 r = vec2(c.x * cos(turn) - c.y * sin(turn), c.x * sin(turn) + c.y * cos(turn));
        vec4 mid = viewMatrix * vec4(m[3].xyz, 1.0);
        gl_Position = projectionMatrix * (mid + vec4(r * size, 0.0, 0.0));
        vUv = uv - 0.5;
        vBit = bit;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 bract;
      uniform float dim;
      ${CEL_RAMP_GLSL}
      varying vec2 vUv;
      varying vec4 vBit;
      void main() {
        // A small torn bit: a lumpy round edge, each one its own (the seed).
        float ang = atan(vUv.y, vUv.x);
        float s = vBit.z * 43.0;
        float edge = 0.38 + 0.07 * sin(3.0 * ang + s) + 0.05 * sin(5.0 * ang + s * 1.7);
        float r = length(vUv * vec2(1.0, 1.35));
        float a = clamp((edge - r) / max(fwidth(r), 1e-4) + 0.5, 0.0, 1.0) * vBit.y;
        if (a < 0.004) discard;
        // The bush's bands: a tumbling bit turns from light to dark as it turns over.
        float shade = 0.3 + 0.6 * (0.5 + 0.5 * vBit.w);
        vec3 col = vBit.x > 0.5 ? bract * (0.55 + 0.45 * shade) : celRamp(shade);
        gl_FragColor = vec4(col * dim, a);
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  const geometry = new THREE.PlaneGeometry(1, 1);
  const bitAttr = new THREE.InstancedBufferAttribute(new Float32Array(F.most * 4), 4);
  const turnAttr = new THREE.InstancedBufferAttribute(new Float32Array(F.most), 1);
  for (const a of [bitAttr, turnAttr]) a.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('bit', bitAttr);
  geometry.setAttribute('turn', turnAttr);
  const mesh = new THREE.InstancedMesh(geometry, material, F.most);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.name = 'leaf bits';
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.layers.set(NO_INK_LAYER); // drawn without ink, like the bush's cards
  coverInk(mesh); // and hides the ink behind it (toon.js)
  mesh.userData.noAO = true;

  const bits = [];
  const v = new THREE.Vector3(),
    s = new THREE.Vector3(),
    m = new THREE.Matrix4();
  const wd = new THREE.Vector3(),
    side = new THREE.Vector3();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const wallZ = Math.min(win.z - 0.25, nearBox.max.z + 0.4); // the house's window wall (the wind blows a little towards it, +z)
  let owed = 0; // bits due but not yet made (the rate is a few a second)
  let lastHere = 0;

  /** A bit off the window's bush top (`src` null), or off a card of `src` anywhere. */
  function spawn(src, isBush) {
    const p = new THREE.Vector3();
    if (!src) p.copy(across[Math.floor(Math.random() * across.length)]);
    else
      p.fromBufferAttribute(
        src.geometry.attributes.centre,
        Math.floor(Math.random() * src.geometry.attributes.centre.count),
      ).applyMatrix4(src.matrixWorld);
    p.add(v.set(rnd(-0.03, 0.03), rnd(0, 0.03), rnd(-0.03, 0.03)));
    bits.push({
      p,
      age: 0,
      fade: 0,
      bract: isBush && Math.random() < F.bract ? 1 : 0,
      life: rnd(...F.life),
      vel: new THREE.Vector3(0, F.lift, 0),
      tumble: rnd(0, 6.3), // radians turned over
      turn: rnd(0, 6.3), // its angle in the view
      spin: rnd(...F.spin) * (Math.random() < 0.5 ? -1 : 1),
      twist: rnd(-1.5, 1.5), // rad/s it turns in the view
      phase: rnd(0, 6.3),
      seed: Math.random(),
      size: rnd(...F.size),
    });
  }

  const stats = { bushes: sources.bush.length, others: sources.other.length, across: across.length, made: 0 };
  return {
    group: mesh,
    stats,
    setAmount(a) {
      amount = THREE.MathUtils.clamp(a, 0, 1);
    },
    update(t, dt) {
      if (!dt) return;
      dt = Math.min(dt, 0.1);
      const way = wind.way(); // the wind's way, world x z
      wd.set(way.x, 0, way.y * F.intoHouse).normalize();
      side.set(-wd.z, 0, wd.x);
      // New bits: only in a strong push at the window, most while it builds.
      const here = wind.strengthAt(win.x, win.z);
      const building = here >= lastHere - 1e-4 ? 1 : 0.5;
      lastHere = here;
      owed += F.rate * amount * building * THREE.MathUtils.smoothstep(here, F.from, 1) * dt;
      while (owed >= 1) {
        owed -= 1;
        if (bits.length >= F.most) continue;
        const all = [...sources.bush, ...sources.other];
        const atWindow = across.length && Math.random() < F.bush;
        const pick = atWindow ? null : all[Math.floor(Math.random() * all.length)];
        spawn(pick?.mesh ?? null, atWindow || sources.bush.includes(pick));
        stats.made++;
      }
      for (let k = bits.length - 1; k >= 0; k--) {
        const B = bits[k];
        B.age += dt;
        const w = THREE.MathUtils.clamp(wind.strengthAt(B.p.x, B.p.z), 0, 1);
        const goal = THREE.MathUtils.lerp(F.speed[0], F.speed[1], w);
        const ease = 1 - Math.exp(-dt / 0.4);
        B.vel.x += (wd.x * goal - B.vel.x) * ease;
        B.vel.z += (wd.z * goal - B.vel.z) * ease;
        B.vel.y += (-F.sink - B.vel.y) * (1 - Math.exp(-dt / 0.8));
        const wob = THREE.MathUtils.lerp(F.wobble[0], F.wobble[1], w);
        v.copy(B.vel)
          .addScaledVector(side, wob * Math.cos(B.phase + B.age * 6.1))
          .add(s.set(0, wob * 0.6 * Math.sin(B.phase * 1.7 + B.age * 8.3), 0));
        B.p.addScaledVector(v, dt);
        B.tumble += B.spin * (0.4 + 0.6 * w) * dt;
        B.turn += B.twist * dt;
        // Comes in over 0.3 s, goes over its last 0.8 s (or at the house wall).
        B.fade =
          Math.min(1, B.age / 0.3) *
          THREE.MathUtils.clamp((B.life - B.age) / 0.8, 0, 1) *
          THREE.MathUtils.clamp((wallZ - B.p.z) / 0.3, 0, 1);
        if (B.age >= B.life || (B.fade <= 0 && B.age > 0.3)) bits.splice(k, 1);
      }
      bits.forEach((B, n) => {
        mesh.setMatrixAt(n, m.makeScale(B.size, B.size, B.size).setPosition(B.p));
        bitAttr.setXYZW(n, B.bract, B.fade, B.seed, Math.cos(B.tumble));
        turnAttr.setX(n, B.turn);
      });
      mesh.count = bits.length;
      mesh.instanceMatrix.needsUpdate = true;
      bitAttr.needsUpdate = turnAttr.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
