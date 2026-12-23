// The water coming in: sheets over the sills, jets through the lattice and the joints of the
// boards, and the drops, splashes and bubbles they throw. Drawn over the finished water
// (waterPass.js), bending what is behind them. Nothing is kept from frame to frame: every stream's
// arc is worked out in the shader from the two water heights, as water under that much head would
// fly, and its ripples ride down it with the water (they hang on when each bit of it left the gap).

import * as THREE from 'three';
import { mulberry32 } from '../../../utils/rng.js';
import { SUN_LIT_GLSL } from '../post/sunRays.js';

const G = 9.81;
// The share of its full speed (Torricelli's) that water keeps through each kind of gap, and the
// head past which it gains no more (m).
const KEEP = { wall: 0.56, floor: 0.6, sill: 0.62 };
const MOST = { wall: 1.1, floor: 0.75, sill: 0.42 };

const f = (n) => n.toFixed(4);
const NOISE = /* glsl */ `
  float hash1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), g = fract(p);
    g = g * g * (3.0 - 2.0 * g);
    return mix(mix(hash1(i), hash1(i + vec2(1.0, 0.0)), g.x), mix(hash1(i + vec2(0.0, 1.0)), hash1(i + 1.0), g.x), g.y);
  }`;

const FLIGHT = /* glsl */ `
  uniform float level, outside, time;
  attribute vec3 from, along, dir;
  attribute vec4 shape; // kind (leaks.js), size, its own number, gain
  float still() { return max(level, 0.0); }
  // Where a stream leaves its gap and how fast; on: 0 shut .. 1 running.
  void spring(vec3 at, out vec3 o, out vec3 v, out float on) {
    float s = still(), lead = outside - s;
    o = at;
    if (shape.x > 1.5) {
      float h = outside - at.y;
      o.y = max(at.y + min(h * 0.68, shape.y), s + min(0.5 * lead, shape.y));
      v = dir * (0.35 + ${f(KEEP.sill)} * sqrt(${f(2 * G)} * clamp(h, 0.0, ${f(MOST.sill)})));
      on = smoothstep(0.01, 0.09, h) * smoothstep(0.02, 0.14, lead);
    } else if (shape.x > 0.5) {
      float push = lead - 1.4 * s;
      o.y = s;
      v = dir * ${f(KEEP.floor)} * sqrt(${f(2 * G)} * clamp(push, 0.0, ${f(MOST.floor)}));
      on = smoothstep(0.02, 0.16, push);
    } else {
      float h = outside - at.y;
      v = dir * ${f(KEEP.wall)} * sqrt(${f(2 * G)} * clamp(h, 0.0, ${f(MOST.wall)}));
      on = smoothstep(0.01, 0.1, h) * smoothstep(-0.01, 0.06, at.y - s);
    }
    v *= shape.w * (0.94 + 0.06 * sin(time * 5.0 + shape.z * 40.0));
  }
  // s until it is down at the water, or the floor.
  float landing(vec3 o, vec3 v) { return (v.y + sqrt(max(v.y * v.y + ${f(2 * G)} * (o.y - still()), 0.0))) / ${f(G)}; }
  vec3 flown(vec3 o, vec3 v, float t) { return o + v * t - vec3(0.0, ${f(G / 2)} * t * t, 0.0); }
`;

const LOOK = /* glsl */ `
  precision highp float;
  precision highp sampler2DShadow;
  uniform sampler2D tDepth, seen;
  uniform vec2 lens;
  uniform vec3 day, sunColour, glow, tint; // glow, tint: the water's own colour (waterPass.js)
  uniform float foamy;
  varying vec4 vClip;
  varying vec3 vP;
  varying float vFar, vOn;
  uniform float level;
  ${SUN_LIT_GLSL}
  ${NOISE}
  float metres(float d) { return lens.x * lens.y / (lens.y - d * (lens.y - lens.x)); }
  vec2 here() { return vClip.xy / vClip.w * 0.5 + 0.5; }
  // How far (m) what stands here is behind this water; gone if it is in front.
  float clear(vec2 uv) {
    float past = metres(texture2D(tDepth, uv).x) - vFar;
    if (past < 0.0) discard;
    return past;
  }
  vec3 white(float sun) { return dot(day, vec3(0.3333)) * vec3(0.36, 0.385, 0.39) + sunColour * 0.25 * sun; }
`;

const SHEET_VERTEX = /* glsl */ `
  ${FLIGHT}
  ${NOISE}
  varying vec4 vClip;
  varying vec3 vP;
  varying float vFar, vOn, vAcross, vBorn, vDown, vHalf;
  void main() {
    vec3 o, v;
    spring(from, o, v, vOn);
    float T = landing(o, v);
    float t = mix(-0.2, T, position.y);
    float fall = max(t, 0.0);
    vHalf = length(along);
    vAcross = position.x * vHalf;
    vBorn = time - t;
    vDown = fall / max(T, 1e-3);
    vec3 p = flown(o, v, fall) + v * min(t, 0.0) + along * position.x * (1.0 - 0.13 * vDown);
    // Upstream of the sill it draws down from the river's own height.
    float before = smoothstep(0.03, -0.2, t);
    p.y += clamp(outside - o.y, 0.0, 0.2) * before;
    vec3 vel = v - vec3(0.0, ${f(G)} * fall + 1.2 * before, 0.0);
    vec3 out_ = normalize(cross(along, vel));
    out_ *= sign(dot(out_, dir) + 1e-4);
    float loose = smoothstep(0.0, 0.2, fall);
    float bump = (noise(vec2(vAcross * 5.0 + shape.z * 9.0, vBorn * 4.5)) - 0.5) * 0.09 + (noise(vec2(vAcross * 15.0, vBorn * 10.0)) - 0.5) * 0.035;
    p += out_ * bump * (0.25 + 0.75 * loose);
    if (vOn <= 0.0 || cameraPosition.y < level + 0.02) p = vec3(0.0, -99.0, 0.0);
    vP = p;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vFar = -mv.z;
    vClip = gl_Position = projectionMatrix * mv;
  }`;

const SHEET = /* glsl */ `
  ${LOOK}
  varying float vAcross, vBorn, vDown, vHalf;
  void main() {
    vec2 uv = here();
    float past = clear(uv);
    vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
    vec3 look = normalize(vP - cameraPosition);
    if (dot(n, look) > 0.0) n = -n;
    // Its skin, drawn out along the fall.
    // (Each at a slant to the last, so the threads cross and nothing lines up in rows.)
    vec2 q = vec2(vAcross * 21.0 + vBorn * 1.7, vBorn * 4.0 - vAcross * 2.0), q2 = vec2(vAcross * 63.0 - vBorn * 3.1, vBorn * 9.0 + vAcross * 5.0);
    float a1 = noise(q), a2 = noise(q + vec2(0.7, 0.2));
    float b1 = noise(q2), b2 = noise(q2 + vec2(0.7, 0.2));
    vec3 side = normalize(vec3(-look.z, 0.0, look.x));
    float ridge = (a1 - a2) + 0.6 * (b1 - b2);
    n = normalize(n + side * ridge * 0.9);
    vec2 bend = (viewMatrix * vec4(n, 0.0)).xy;
    vec3 col = texture2D(seen, clamp(uv + bend * 0.04 / (1.0 + 0.4 * vFar), 0.002, 0.998)).rgb;
    float sun = sunLit(vP);
    // Thick and green at the sill, thin and full of air by the foot.
    col = col * mix(tint, mix(tint, vec3(1.0), 0.72), vDown) + day * glow * 0.23 * (1.0 - 0.6 * vDown);
    float edge = 1.0 - max(-dot(n, look), 0.0);
    col += day * (0.05 + 0.3 * pow(edge, 3.0)) * (0.5 + 0.5 * a1);
    col += (day * 0.35 + sunColour * 0.5 * sun) * pow(max(ridge * 1.5, 0.0), 2.0);
    float air = a1 * 0.55 + b1 * 0.45 + 0.42 * vDown + 0.12 * (1.0 - vOn);
    col = mix(col, white(sun) * (0.75 + 0.5 * b1), smoothstep(0.55, 1.05, air) * min(0.85 * foamy, 1.0));
    // Ragged at its ends, torn open as it falls.
    float rag = noise(vec2(vBorn * 7.0, vAcross > 0.0 ? 3.0 : 8.0)) * 0.6 + b1 * 0.4;
    float a = smoothstep(0.0, 0.05, vHalf - abs(vAcross) - rag * mix(0.02, 0.16, vDown));
    float torn = noise(vec2(vAcross * 9.0 + 4.0, vBorn * 3.4)) * 0.65 + a2 * 0.35;
    a *= smoothstep(mix(1.0, 0.56, smoothstep(0.25, 1.0, vDown)) + 0.05, mix(0.98, 0.5, smoothstep(0.25, 1.0, vDown)) - 0.05, torn);
    a *= smoothstep(0.0, 0.25, vOn - (1.0 - vOn) * a1) * smoothstep(0.0, 0.03, past);
    gl_FragColor = vec4(col, 1.0) * a;
  }`;

const JET_VERTEX = /* glsl */ `
  ${FLIGHT}
  ${NOISE}
  varying vec4 vClip;
  varying vec3 vP;
  varying vec2 vSide;
  varying float vFar, vOn, vAcross, vBorn, vDown, vSeed;
  void main() {
    vec3 o, v;
    spring(from, o, v, vOn);
    float T = landing(o, v);
    float t = position.y * T;
    vBorn = time - t;
    vDown = position.y;
    vSeed = shape.z;
    vAcross = position.x;
    vec3 p = flown(o, v, t);
    // It shakes, more the further it has flown.
    p += (vec3(noise(vec2(vBorn * 6.0, vSeed * 71.0)), noise(vec2(vBorn * 7.0, vSeed * 37.0)), noise(vec2(vBorn * 5.0, vSeed * 53.0))) - 0.5) * 0.16 * t;
    vec3 vel = v - vec3(0.0, ${f(G)} * t, 0.0);
    vec3 side = normalize(cross(vel, cameraPosition - p) + vec3(1e-5));
    float wide = shape.y * (0.55 + 0.45 * vOn) * (0.8 + 1.5 * vDown);
    p += side * position.x * wide;
    if (vOn <= 0.0 || cameraPosition.y < level + 0.02) p = vec3(0.0, -99.0, 0.0);
    vP = p;
    vSide = (viewMatrix * vec4(side, 0.0)).xy;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vFar = -mv.z;
    vClip = gl_Position = projectionMatrix * mv;
  }`;

const JET = /* glsl */ `
  ${LOOK}
  varying vec2 vSide;
  varying float vAcross, vBorn, vDown, vSeed;
  void main() {
    vec2 uv = here();
    float past = clear(uv);
    float n = noise(vec2(vBorn * 34.0, vSeed * 57.0 + vAcross * 0.8)) * 0.6 + noise(vec2(vBorn * 90.0, vSeed * 31.0 + vAcross * 1.6)) * 0.4;
    float r = abs(vAcross) * (1.0 + 0.7 * vDown * (1.0 - n));
    if (r > 1.0) discard;
    vec3 col = texture2D(seen, clamp(uv - vSide * vAcross * 0.03 / (0.5 + 0.4 * vFar), 0.002, 0.998)).rgb;
    float sun = sunLit(vP);
    // A round rod of water: dark at its rims, a bright line down it, white where it breaks up.
    col *= mix(1.05, 0.6, smoothstep(0.5, 1.0, r));
    vec3 bright = white(sun);
    col += bright * (1.1 * smoothstep(0.3, 0.0, abs(vAcross + 0.32)) * (0.35 + 0.65 * n) + 0.35 * smoothstep(0.22, 0.0, abs(vAcross - 0.55)) + 0.05);
    col = mix(col, bright * 1.25, clamp(0.5 * vDown * n + 0.55 * smoothstep(0.55, 0.8, n), 0.0, 0.8));
    float whole = smoothstep(vDown * 0.62 - 0.12, vDown * 0.62 + 0.06, n + 0.08);
    float a = smoothstep(1.0, 0.7, r) * whole * vOn * smoothstep(0.0, 0.01, past);
    gl_FragColor = vec4(col, 1.0) * a;
  }`;

const DROP_VERTEX = /* glsl */ `
  ${FLIGHT}
  attribute vec4 roll;
  attribute float sort; // 0 spray off a stream, 1 a splash where it lands, 2 bubbles under it, 3 mist
  uniform float height;
  varying vec4 vClip;
  varying vec3 vP;
  varying vec2 vAt;
  varying float vFar, vOn, vSort, vThin;
  vec4 four(float n) { return fract(sin(vec4(n, n + 1.7, n + 3.1, n + 5.3) * vec4(12.9898, 78.233, 37.719, 93.989)) * 43758.5453); }
  void main() {
    vec3 o, v;
    float on;
    spring(from + along * (roll.x * 2.0 - 1.0) * 0.92, o, v, on);
    float period = sort > 2.5 ? 1.5 + roll.y : sort > 1.5 ? 1.1 + 0.8 * roll.y : 0.5 + 0.4 * roll.y;
    float turn = time / period + roll.z * 17.0;
    float t = fract(turn) * period, k = fract(turn);
    vec4 r = four(mod(floor(turn), 311.0) + roll.w * 91.0);
    vec3 p, vel;
    float size, show = step(r.x * 0.98, on) * step(0.02, on);
    bool under = cameraPosition.y < level;
    float T = landing(o, v);
    vec3 down = flown(o, v, T);
    float hard = clamp(length(v - vec3(0.0, ${f(G)} * T, 0.0)) / 4.0, 0.15, 1.2);
    if (sort < 0.5) {
      vel = v * (0.72 + 0.5 * r.y) + (vec3(r.z, r.w, fract(r.y * 7.0)) - 0.5) * (0.35 + 0.28 * length(v));
      p = flown(o, vel, t);
      vel.y -= ${f(G)} * t;
      size = mix(0.0016, 0.0052, r.w * r.w);
      show *= step(still(), p.y) * float(!under);
      vThin = 0.85;
    } else if (sort < 1.5) {
      vel = vec3((r.y - 0.5) * 2.2, 0.5 + 2.3 * r.z * r.z, (r.w - 0.5) * 2.2) * hard + vec3(v.x, 0.0, v.z) * 0.22;
      p = flown(vec3(down.x, still(), down.z) + vec3(r.w - 0.5, 0.0, r.y - 0.5) * 0.14, vel, t);
      vel.y -= ${f(G)} * t;
      size = mix(0.0018, 0.006, r.x * r.x);
      show *= step(still(), p.y) * float(!under);
      vThin = 0.85;
    } else if (sort < 2.5) {
      float deep = min(0.25 + 0.75 * hard * r.y, max(level, 0.0));
      vel = vec3(0.0);
      p = down + vec3(v.x, 0.0, v.z) * 0.3 * k + vec3(r.z - 0.5, 0.0, r.w - 0.5) * (0.12 + 0.5 * k);
      p.y = level - deep * sin(3.14159 * pow(k, 0.6)) - 0.02;
      size = mix(0.004, 0.02, r.w * r.w);
      show *= float(under) * step(0.02, p.y) * (1.0 - k);
      vThin = 0.5;
    } else {
      vel = vec3(0.0);
      p = down + vec3(r.y - 0.5, 0.0, r.z - 0.5) * 0.3 + vec3(v.x * 0.2, 0.22 * hard, v.z * 0.2) * k;
      p.y += 0.05;
      size = mix(0.08, 0.2, r.w) * (0.6 + k);
      show *= hard;
      vThin = 0.07 * smoothstep(0.0, 0.2, k) * (1.0 - k);
      if (under) {
        // The cloud of air a pour drives down with it.
        p = down + vec3(v.x, 0.0, v.z) * 0.35 * k + vec3(r.y - 0.5, 0.0, r.z - 0.5) * 0.3;
        p.y = level - (0.1 + 0.6 * hard * r.x) * sin(3.14159 * pow(k, 0.7));
        vThin *= 4.5;
      }
    }
    vOn = show;
    vSort = sort;
    vP = p;
    vAt = position.xy;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vec3 across = mat3(viewMatrix) * vel;
    float pace = length(across.xy);
    vec2 d = pace > 1e-3 ? across.xy / pace : vec2(0.0, 1.0);
    // Never thinner than a pixel: fainter instead.
    float least = -mv.z * 1.3 / (projectionMatrix[1][1] * height);
    vThin *= min(1.0, size / least);
    size = max(size, least);
    mv.xy += d * position.y * (size + pace * 0.007) + vec2(-d.y, d.x) * position.x * size;
    vFar = -mv.z;
    vClip = gl_Position = show > 0.0 && vFar > 0.12 ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0);
  }`;

const DROP = /* glsl */ `
  ${LOOK}
  varying vec2 vAt;
  varying float vSort, vThin;
  void main() {
    float r = dot(vAt, vAt);
    if (r > 1.0) discard;
    float past = clear(here());
    float sun = sunLit(vP);
    vec3 col = white(sun) * (vSort > 1.5 ? 1.0 : 1.2 + 0.9 * smoothstep(0.5, 0.0, length(vAt - vec2(-0.2, 0.35))));
    if (vSort > 2.5) col = mix(col, day * tint * 0.39, step(vP.y, level - 0.02));
    else if (vSort > 1.5) col = day * tint * 0.197 * (0.4 + smoothstep(0.3, 1.0, r));
    float a = vThin * vOn * (vSort > 2.5 ? (1.0 - r) * (1.0 - r) * smoothstep(0.0, 0.2, past) : smoothstep(1.0, 0.4, r));
    gl_FragColor = vec4(col, 1.0) * a;
  }`;

/** An instanced shape: `plan` its grid, and one instance per item with the leak it belongs to. */
function instanced(plan, items, more = {}) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = plan.index;
  g.setAttribute('position', plan.attributes.position);
  g.instanceCount = items.length;
  const put = (name, size, of) =>
    g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap(of)), size));
  put('from', 3, (i) => i.from);
  put('along', 3, (i) => i.along);
  put('dir', 3, (i) => i.dir);
  put('shape', 4, (i) => [i.kind, i.size, i.seed, i.gain]);
  for (const [name, [size, of]] of Object.entries(more)) put(name, size, of);
  return g;
}

/** A flat grid: x -1 .. 1, y 0 .. 1 (or -1 .. 1 with `centred`). */
function grid(nx, ny, centred = false) {
  const g = new THREE.PlaneGeometry(2, centred ? 2 : 1, nx, ny);
  return centred ? g : g.translate(0, 0.5, 0);
}

/**
 * `uniforms`: the water pass's (waterPass.js), with `seen` the picture so far; the rest from leaks.js. Returns { wells,
 * landings(level, outside, put), draw(renderer, camera, height), dispose() }: `landings` calls
 * put(k, x, z, half x, half z, strength) with where the k-th pour comes down.
 */
export function createPour(uniforms, { pours, jets, wells }) {
  const rand = mulberry32(5);
  for (const leak of [...pours, ...jets]) leak.seed = rand();
  const drops = [];
  const throwOff = (leak, counts) =>
    counts.forEach((n, sort) => {
      for (let i = 0; i < n; i++) drops.push({ ...leak, sort, roll: [rand(), rand(), rand(), rand()] });
    });
  for (const p of pours) {
    const m = Math.hypot(...p.along) / 0.5; // for a sill 1 m long
    throwOff(
      p,
      [190, 260, 260, 26].map((n) => Math.round(n * m)),
    );
  }
  for (const j of jets) throwOff(j, [3, 3, 1, 0]);

  const U = { height: { value: 1 } };
  for (const k of ['level', 'outside', 'time', 'tDepth', 'seen', 'lens', 'day', 'sunColour', 'glow', 'tint', 'foamy', 'sunShadow', 'sunMatrix', 'sunBias'])
    U[k] = uniforms[k]; // prettier-ignore
  const scene = new THREE.Scene();
  const add = (geometry, vertexShader, fragmentShader, order) => {
    const material = new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      transparent: true,
      blending: THREE.CustomBlending, // over, with the colour already times its alpha; the picture's own alpha stays
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  };
  add(instanced(grid(36, 30), pours), SHEET_VERTEX, SHEET, 0);
  add(instanced(grid(2, 18), jets), JET_VERTEX, JET, 1);
  // In no order, so that any share of them is spread over every stream (setSpray).
  for (let i = drops.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [drops[i], drops[j]] = [drops[j], drops[i]];
  }
  const flecks = add(
    instanced(grid(1, 1, true), drops, { roll: [4, (d) => d.roll], sort: [1, (d) => d.sort] }),
    DROP_VERTEX,
    DROP,
    2,
  );
  return {
    wells,
    scene,
    /** The share of the drops and bubbles drawn, 0 .. 1 (the Effects panel's Foam and spray). */
    setSpray: (share) => (flecks.geometry.instanceCount = Math.round(drops.length * Math.min(share, 1))),
    landings(level, outside, put) {
      // As spring() and landing() above, for the sills.
      const s = Math.max(level, 0),
        lead = outside - s;
      pours.forEach((p, k) => {
        const h = outside - p.from[1];
        const y = Math.max(p.from[1] + Math.min(h * 0.68, p.size), s + Math.min(0.5 * lead, p.size));
        const v = p.gain * (0.35 + KEEP.sill * Math.sqrt(2 * G * THREE.MathUtils.clamp(h, 0, MOST.sill)));
        const far = v * Math.sqrt((2 * Math.max(y - s, 0)) / G);
        const on = THREE.MathUtils.smoothstep(h, 0.01, 0.09) * THREE.MathUtils.smoothstep(lead, 0.02, 0.14);
        put(k, p.from[0] + p.dir[0] * far, p.from[2] + p.dir[2] * far, Math.abs(p.along[0]), Math.abs(p.along[2]), on);
      });
    },
    draw(renderer, camera, height) {
      U.height.value = height;
      const [auto, mask] = [renderer.autoClear, camera.layers.mask];
      renderer.autoClear = false;
      camera.layers.enable(0);
      renderer.render(scene, camera);
      camera.layers.mask = mask;
      renderer.autoClear = auto;
    },
    dispose() {
      for (const m of scene.children) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
