// The falling snow (the user, 2026-12-25: "snow overhaul"), with the Look panel's Snow switch. Flakes fill
// a box of air in front of the back windows, from the house's wall out over the river; a flake that
// leaves one side of it comes in at the other, so it snows for ever with a fixed number of flakes. They
// ride the wind the plants move in (wind.way, strengthAt), slow in calm air and slanting in a push.
// The graphics card moves them: the page only adds up how far the wind has carried them.
// Drawn like the leaf bits (leafBits.js): no ink, and they hide the ink behind them by as much as
// they hide the rest. Every number is a design choice.

import * as THREE from 'three';
import { PLAN } from '../world/plan.js';
import { NO_INK_LAYER, coverInk } from '../shared/layers.js';

export const SNOWFALL = {
  most: 14000, // flakes at the slider's 1
  weak: 0.5, // times that on the lower presets
  // m: the air they fall in, x and y round the window; out from the wall, half of them within `near` of it
  box: { x: [-26, 24], y: [-5, 15], out: [1.4, 42], near: 14 },
  size: [0.018, 0.036], // m across
  grow: 0.0045, // times its distance: the least width, or the far ones are under a pixel
  fall: [0.7, 1.3], // m/s down
  drift: [0.25, 3.2], // m/s with the wind, calm .. a full push
  intoHouse: 0.25, // how much of the wind towards the house they follow
  sway: [0.1, 0.35], // m side to side
  colour: '#f3f7ff',
  alpha: 1,
};
const S = SNOWFALL;

/**
 * `wind`: applyWind's result or null (then they fall straight); `amount`: the Snowfall slider (0..1);
 * `weak`: a lower preset. Returns { group, update(t, dt), set({ on, amount }), dispose() }. Nothing is
 * drawn, and no shader built, until the snow is first on.
 */
export function createSnowfall({ wind, weak = false, on = false, amount = 0.5 }) {
  const wall = PLAN.room.z0; // the window wall's inside: outside is -z
  const { x, y, out, near } = S.box;
  const most = Math.round(S.most * (weak ? S.weak : 1));
  const seeds = new Float32Array(most * 4);
  const depth = new Float32Array(most);
  for (let i = 0; i < most; i++) {
    for (let k = 0; k < 4; k++) seeds[i * 4 + k] = Math.random();
    // every other one near, so any share of them is spread alike
    depth[i] = i % 2 ? out[0] + Math.random() * (near - out[0]) : near + Math.random() * (out[1] - near);
  }
  const geometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.setAttribute('away', new THREE.InstancedBufferAttribute(depth, 1));
  const gone = new THREE.Vector3(); // m the wind and the fall have carried them
  const material = new THREE.ShaderMaterial({
    uniforms: {
      gone: { value: gone },
      time: { value: 0 },
      colour: { value: new THREE.Color(S.colour) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 seed; // where in the box (x, y), its pace and its sway
      attribute float away; // m out from the wall
      uniform vec3 gone;
      uniform float time;
      varying vec2 vAt;
      varying float vAlpha;
      const vec2 LOW = vec2(${x[0].toFixed(1)}, ${y[0].toFixed(1)});
      const vec2 SPAN = vec2(${(x[1] - x[0]).toFixed(1)}, ${(y[1] - y[0]).toFixed(1)});
      void main() {
        float pace = mix(${S.fall[0].toFixed(2)}, ${S.fall[1].toFixed(2)}, seed.z);
        vec2 at = seed.xy * SPAN + vec2(gone.x * (0.75 + 0.5 * seed.w), gone.y * pace);
        // out from the wall and back: folded, so none crosses into the room
        float span = away < ${near.toFixed(1)} ? ${(near - out[0]).toFixed(1)} : ${(out[1] - near).toFixed(1)};
        float from = away < ${near.toFixed(1)} ? ${out[0].toFixed(1)} : ${near.toFixed(1)};
        float d = from + mod(away - from - gone.z, span);
        float sway = mix(${S.sway[0].toFixed(2)}, ${S.sway[1].toFixed(2)}, seed.w);
        at.x += sway * sin(time * (0.7 + seed.z) + seed.w * 40.0);
        d += sway * 0.6 * (1.0 + sin(time * (0.5 + seed.w) + seed.z * 40.0));
        vec2 inBox = mod(at, SPAN);
        // comes and goes softly at the ends of its run
        vec2 rim = min(inBox, SPAN - inBox);
        float run = min(d - from, from + span - d);
        vAlpha = smoothstep(0.0, 1.0, min(rim.x, rim.y)) * smoothstep(0.0, 0.5, run);
        vec4 mid = viewMatrix * vec4(inBox + LOW, ${wall.toFixed(2)} - d, 1.0);
        float size = max(mix(${S.size[0].toFixed(3)}, ${S.size[1].toFixed(3)}, seed.z * seed.w), -mid.z * ${S.grow.toFixed(5)});
        gl_Position = projectionMatrix * (mid + vec4(position.xy * size * vAlpha, 0.0, 0.0));
        vAt = position.xy * 2.0;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 colour;
      varying vec2 vAt;
      varying float vAlpha;
      void main() {
        float a = (1.0 - smoothstep(0.55, 1.0, length(vAt))) * ${S.alpha.toFixed(2)};
        if (a * vAlpha < 0.03) discard;
        gl_FragColor = vec4(colour, a);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: true, // or the live clouds are laid over them (post/takramClouds.js)
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'snowfall';
  mesh.frustumCulled = false;
  mesh.layers.set(NO_INK_LAYER);
  mesh.userData.noAO = true;
  coverInk(mesh);
  const group = new THREE.Group();
  const set = (l) => {
    on = !!l.on;
    amount = THREE.MathUtils.clamp(l.amount, 0, 1);
    geometry.instanceCount = Math.round(most * amount);
    mesh.visible = on && geometry.instanceCount > 0;
    if (mesh.visible && !mesh.parent) group.add(mesh);
  };
  set({ on, amount });
  return {
    group,
    set,
    update(t, dt) {
      if (!mesh.visible) return;
      material.uniforms.time.value = t;
      const way = wind?.way();
      const push = wind ? THREE.MathUtils.clamp(wind.strengthAt(wind.window.x, wind.window.z), 0, 1) : 0;
      const speed = way ? THREE.MathUtils.lerp(...S.drift, push) / (Math.hypot(way.x, way.y) || 1) : 0;
      gone.x += (way?.x ?? 0) * speed * dt;
      gone.z += (way?.y ?? 0) * speed * S.intoHouse * dt;
      gone.y -= dt;
    },
    dispose() {
      quad.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
