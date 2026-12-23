// How light behaves in the room (the user, 2026-12-23: "better graphics and more advanced shader",
// the style and the things in the room unchanged). The lamps of stage/lights.js light each surface
// on its own; this adds what the room does with that light:
//   1. bounce    a grid of light probes fills the room (three.js LightProbeGridWebGL). Each sees the
//                room round it, windows and lit boards and cloth, as a tiny cube picture kept as
//                spherical harmonics; drawn twice, so light that has bounced once bounces again.
//                Every surface reads the light that reaches it from all round out of the grid, in
//                place of the one even bounce light (stage/lights.js hemi): brighter by the
//                windows, dim in the far corners, warm over the boards.
//   2. shine     the room pictured once from its middle, without its furniture. Varnished wood,
//                glaze and cloth mirror it, each as blurred as it is rough, the picture fitted to
//                the walls (box projection), so the windows gleam along an arm or a leg; and the sun
//                gleams where it strikes (GGX).
//   3. grain     each painted texture is also its own relief, so the wood's grain and the cloth's
//                weave catch the light.
//   4. thread    metal thread (the photo's gold parts) mirrors the room in its own colour, and the
//                cloth's nap lightens towards its edges.
//   5. plants    lit by the room where they stand.
// Everything is worked out when the fabrics are in, and again when the sun moves; between those it
// costs a few texture reads a pixel. The room's own paint, inks and washes work on top, unchanged.
// Used with the Graphics panel's Room light setting (quality.js roomLight). Numbers are design choices.

import * as THREE from 'three';
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js';
import { PLAN } from '../world/plan.js';
import { chainCompile } from '../shared/shaderPatch.js';
import { kelvinColour, onSun, sunKelvin, TIME_OF_DAY } from '../settings/timeOfDay.js';

export const ROOM_LIGHT = {
  probes: [7, 4, 8], // across, up, deep: one each 0.8 m or so
  probeSize: 16, // px a side of each face a probe sees
  aFrame: 8, // probes drawn a frame after the sun moves
  atLoad: 48, // and while the page loads
  bounce: 1.5, // the bounced light's strength
  depth: 0.8, // how much the sky's lamp follows the light at each place (0: the same everywhere)
  tint: 0.55, // how much of its colour the bounced light keeps (0: white)
  cloth: 1.6, // the fabrics' own bounce, times that: dark cloth keeps its folds
  clothTint: 0.2, // and on the fabrics, which should keep their photos' colours
  even: 0.75, // the bounced light (irradiance) at which that lamp is as designed
  window: 1.6, // the daylight in the windows as the probes see it, times the sky's
  picture: 256, // px a side of the room's picture
  shine: 1.1,
  sunShine: 0.5,
  plants: 0.7, // how much the plants follow the light where they stand
};

/**
 * Each material by its mesh's name (house/index.js): how rough (0 a mirror, 1 matt), how much of
 * the shine it takes, and how deep its painted texture's relief is.
 */
const SURFACES = {
  floor: { rough: 0.42, shine: 0, bump: 1.2 }, // its mirror: house/floorMirror.js, or glossBoards
  wall: { rough: 0.62, shine: 0.7, bump: 1.6 },
  ceiling: { rough: 0.75, shine: 0.5, bump: 1.6 },
  frame: { rough: 0.36, shine: 1, bump: 1 },
  wood: { rough: 0.27, shine: 1.35, bump: 0.9 },
  top: { rough: 0.3, shine: 0.6, bump: 0.7 },
  lattice: { rough: 0.45, shine: 0.9, bump: 0.8 },
  plain: { rough: 0.2, shine: 1.4, bump: 0 },
  ties: { rough: 0.6, shine: 0.5, bump: 0 },
  decor: { rough: 0.4, shine: 0.7, bump: 0 },
  weave: { rough: 0.55, shine: 0.8, bump: 1 },
  sheer: { rough: 0.9, shine: 0, bump: 0.6 },
  valance: { rough: 0.8, shine: 0.2, bump: 0.8 },
  cloth: { rough: 0.5, shine: 0.1, bump: 1.4, thread: 1 },
};

const READ = /* glsl */ `
  uniform highp sampler3D roomProbes;
  uniform vec3 roomMin;
  uniform vec3 roomMax;
  uniform vec3 roomGrid;
  // The light from all round at p on a surface facing n: rgb, and in a the light there whichever way it faces.
  vec4 roomLightAt(vec3 p, vec3 n) {
    vec3 size = roomMax - roomMin;
    vec3 at = clamp((p + n * 0.5 * size / roomGrid - roomMin) / size, 0.5 / roomGrid, 1.0 - 0.5 / roomGrid);
    float slices = roomGrid.z + 2.0;
    float z = at.z * roomGrid.z + 1.0;
    vec4 a = texture(roomProbes, vec3(at.xy, z / (7.0 * slices)));
    vec4 b = texture(roomProbes, vec3(at.xy, (z + slices) / (7.0 * slices)));
    vec4 c = texture(roomProbes, vec3(at.xy, (z + 2.0 * slices) / (7.0 * slices)));
    vec3 all = a.rgb * 0.886227;
    vec3 e = all + 0.85 * 1.023328 * (vec3(a.w, b.xy) * n.y + vec3(b.zw, c.x) * n.z + c.yzw * n.x);
    return vec4(max(e, 0.15 * all), dot(all, vec3(0.2126, 0.7152, 0.0722)));
  }`;

const SHINE = /* glsl */ `
  uniform samplerCube roomPicture;
  uniform vec3 roomEye;
  uniform vec4 roomSet; // bounce, depth, 1 / even, shine
  uniform float roomSun;
  uniform float roomReady;
  varying vec3 vRoomAt;
  // The room mirrored from p along r, as blurred as a surface this rough shows it.
  vec3 roomSeen(vec3 p, vec3 r, float rough) {
    vec3 far = max((roomMax - p) / r, (roomMin - p) / r);
    vec3 hit = p + r * max(min(far.x, min(far.y, far.z)), 0.0) - roomEye;
    return textureLod(roomPicture, hit, log2(1.0 + ${(ROOM_LIGHT.picture * 1.2).toFixed(1)} * rough * rough)).rgb;
  }
  float roomFresnel(float c, float rough) { return 0.04 + max(0.96 - rough, 0.0) * pow(1.0 - c, 5.0); }
  float roomGleam(vec3 n, vec3 v, vec3 l, float rough) {
    vec3 h = normalize(l + v);
    float a = rough * rough, a2 = a * a;
    float nh = max(dot(n, h), 0.0), nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 1e-3);
    float d = nh * nh * (a2 - 1.0) + 1.0;
    float vis = 0.5 / max(mix(2.0 * nl * nv, nl + nv, a), 1e-3);
    return min(a2 / (PI * d * d) * vis * nl, 2.5) * (0.04 + 0.96 * pow(1.0 - max(dot(v, h), 0.0), 5.0));
  }`;

const f = (x) => x.toFixed(3);

/** three's light loop with the sun's gleam kept and the sky's lamp following the place's own light. */
function lightLoop(source) {
  const text = source.includes('#include <lights_fragment_begin>')
    ? source.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin)
    : source;
  const from = text.indexOf('#if ( NUM_DIR_LIGHTS > 0 )');
  const call = text.indexOf('RE_Direct(', from);
  if (from < 0 || call < 0) {
    console.warn('roomLight: the light loop has changed (three.js update?); the room keeps its plain light');
    return null;
  }
  return `${text.slice(0, call)}
    #if UNROLLED_LOOP_INDEX == 0
      roomGlint += directLight.color * roomSun * roomGleam(geometryNormal, geometryViewDir, directLight.direction, roomRough);
    #elif UNROLLED_LOOP_INDEX == 1
      directLight.color *= roomSky;
    #endif
    ${text.slice(call)}`;
}

/**
 * The room's light. `outside`: the groups the probes do not draw (the river, the garden, the
 * shell: the windows show plain daylight to them), `furniture`: what the room's picture leaves out.
 * Returns { add(mesh, name) (a lit room mesh, by its SURFACES name), addPlants(root), redraw(),
 * update(), settings (ROOM_LIGHT's uniforms, for tuning), dispose() }.
 */
export function createRoomLight({ renderer, scene, sun, sky, outside = [], furniture = () => [] }) {
  const R = PLAN.room;
  const S = ROOM_LIGHT;
  const min = new THREE.Vector3(R.x0, 0, R.z0);
  const max = new THREE.Vector3(R.x1, R.top, R.z1);
  const size = max.clone().sub(min);
  const eye = new THREE.Vector3((R.x0 + R.x1) / 2, 1.35, (R.z0 + R.z1) / 2 - 0.6);
  const grids = [0, 1, 2].map(() => {
    const g = new LightProbeGridWebGL(size.x, size.y, size.z, ...S.probes);
    g.position.copy(min).add(max).multiplyScalar(0.5);
    return g;
  });
  const picture = new THREE.WebGLCubeRenderTarget(S.picture, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const camera = new THREE.CubeCamera(0.05, 60, picture);
  camera.position.copy(eye);
  const uniforms = {
    roomProbes: { value: null },
    roomMin: { value: min },
    roomMax: { value: max },
    roomGrid: { value: new THREE.Vector3(...S.probes) },
    roomPicture: { value: null },
    roomEye: { value: eye },
    roomSet: { value: new THREE.Vector4(S.bounce, S.depth, 1 / S.even, S.shine) },
    roomSun: { value: S.sunShine },
    roomReady: { value: 0 }, // 0 until the probes are drawn: the plain even light
    roomPlants: { value: S.plants },
  };
  const seen = new WeakSet();
  const relief = []; // [material, its bumpScale as designed]
  let reliefShare = 1;

  function add(mesh, name = mesh?.name) {
    const look = SURFACES[name];
    const m = mesh?.material;
    if (!look || !m?.isMeshToonMaterial || seen.has(m)) return;
    seen.add(m);
    if (look.bump && m.map) {
      m.bumpMap = m.map;
      m.bumpScale = look.bump * reliefShare;
      relief.push([m, look.bump]);
    }
    chainCompile(m, `room-light-${name}`, (shader) => {
      const loop = lightLoop(shader.fragmentShader);
      if (!loop) return;
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRoomAt;')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
  {
    vec4 at = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      at = instanceMatrix * at;
    #endif
    vRoomAt = (modelMatrix * at).xyz;
  }`,
        );
      shader.fragmentShader = loop
        .replace('#include <common>', `#include <common>\n${READ}\n${SHINE}`)
        .replace(
          '#include <lights_toon_fragment>',
          `#include <lights_toon_fragment>
  const float roomRough = ${f(look.rough)};
  vec3 roomGlint = vec3(0.0);
  vec3 roomN = inverseTransformDirection(normal, viewMatrix);
  vec4 roomRound = roomLightAt(vRoomAt, roomN);
  roomRound.rgb = mix(vec3(dot(roomRound.rgb, vec3(0.2126, 0.7152, 0.0722))), roomRound.rgb, ${f(look.thread ? S.clothTint : S.tint)});
  ${look.thread ? 'roomRound.rgb = mix(roomRound.rgb, vec3(roomRound.a), 0.4); // its loose weave takes light from all round' : ''}
  float roomSky = mix(1.0, clamp(roomRound.a * roomSet.z, 0.3, 1.5), roomSet.y * roomReady);`,
        )
        .replace(
          '#include <lights_fragment_end>',
          `irradiance = mix(irradiance, roomRound.rgb * roomSet.x * ${f(look.thread ? S.cloth : 1)}, roomReady);\n#include <lights_fragment_end>`,
        )
        .replace(
          '#include <opaque_fragment>',
          `{
    vec3 v = normalize(cameraPosition - vRoomAt);
    float c = clamp(dot(roomN, v), 0.0, 1.0);
    vec3 r = reflect(-v, roomN);
    float seenHere = clamp(roomRound.a * roomSet.z, 0.25, 1.0); // under a seat the windows are hidden
    vec3 room = min(roomSeen(vRoomAt, r, roomRough), vec3(2.0)) * seenHere * roomSet.w;
    // Seen through the stain in the varnish: a little of the wood's own colour.
    room *= mix(vec3(1.0), diffuseColor.rgb / (max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) + 1e-3), 0.4);
    outgoingLight += (room * roomFresnel(c, roomRough) + roomGlint) * ${f(look.shine)};
    ${
      look.thread
        ? `// Metal thread: the photo's bright yellow parts, a mirror in their own colour, more along the light.
    vec3 dye = diffuseColor.rgb;
    float top = max(dye.r, max(dye.g, dye.b)) + 1e-4;
    float gold = smoothstep(0.12, 0.45, (min(dye.r, dye.g) - dye.b * 0.62) / top) * smoothstep(0.05, 0.35, top);
    vec3 thread = roomSeen(vRoomAt, r, 0.38) * seenHere * roomSet.w + roomGlint * 8.0;
    outgoingLight += dye * thread * gold * ${f(0.3 * look.thread)};
    // The nap: fine fibres standing off the cloth catch the light at its edges.
    outgoingLight += 0.5 * dye * roomRound.rgb * pow(1.0 - c, 3.0);`
        : ''
    }
  }
  #include <opaque_fragment>`,
        );
    });
  }

  /** The plants (their own cel shader, vegetation/): as bright and as tinted as the light where they stand. */
  function addPlants(root) {
    root?.traverse((o) => {
      for (const m of [o.material].flat()) {
        if (!m?.isShaderMaterial || seen.has(m) || !m.fragmentShader.includes('#include <colorspace_fragment>'))
          continue;
        seen.add(m);
        chainCompile(m, 'room-light-plants', (shader) => {
          Object.assign(shader.uniforms, uniforms);
          const end = shader.vertexShader.lastIndexOf('}');
          shader.vertexShader = `varying vec3 vRoomAt;\n${shader.vertexShader.slice(0, end)}
        vec4 roomAt = inverse(projectionMatrix * viewMatrix) * gl_Position;
        vRoomAt = roomAt.xyz / roomAt.w;
      }`;
          shader.fragmentShader = shader.fragmentShader
            .replace(
              /void main\(\)/,
              `varying vec3 vRoomAt;\nuniform vec4 roomSet;\nuniform float roomPlants;\nuniform float roomReady;\n${READ}\nvoid main()`,
            )
            .replace(
              '#include <colorspace_fragment>',
              `vec4 roomRound = roomLightAt(vRoomAt, vec3(0.0, 0.3, 0.0));
        vec3 roomTint = clamp(roomRound.rgb * roomSet.z, 0.35, 1.5);
        gl_FragColor.rgb *= mix(vec3(1.0), roomTint, roomPlants * roomReady);
        #include <colorspace_fragment>`,
            );
        });
      }
    });
  }

  // --- Drawing the probes and the picture -------------------------------------------------------------
  const total = S.probes[0] * S.probes[1] * S.probes[2];
  let shown = 0; // which of grids 1 and 2 the room reads
  let job = null; // { pass, start }
  const daylight = scene.background?.isColor ? scene.background.clone() : new THREE.Color(1, 1, 1);
  const noon = kelvinColour(sunKelvin(12) + TIME_OF_DAY.sky); // the sky's light the windows' daylight was chosen under
  const day = new THREE.Color();

  /**
   * Runs `draw` with the windows showing plain daylight and the meshes `hide` out of the way. The
   * shadows stay as last drawn: with those meshes gone they would lose the leaves' shadows.
   */
  function indoors(hide, draw) {
    const hidden = hide.filter((o) => o?.visible);
    const was = { background: scene.background, set: uniforms.roomSet.value.w, sun: uniforms.roomSun.value };
    for (const o of hidden) o.visible = false;
    const drawShadows = renderer.shadowMap.render;
    renderer.shadowMap.render = () => {};
    day.copy(daylight).multiplyScalar(S.window);
    day.setRGB((day.r * sky.color.r) / noon.r, (day.g * sky.color.g) / noon.g, (day.b * sky.color.b) / noon.b);
    scene.background = day;
    uniforms.roomSet.value.w = 0;
    uniforms.roomSun.value = 0;
    draw();
    uniforms.roomSet.value.w = was.set;
    uniforms.roomSun.value = was.sun;
    scene.background = was.background;
    renderer.shadowMap.render = drawShadows;
    renderer.shadowMap.needsUpdate = false; // set by the probes
    for (const o of hidden) o.visible = true;
  }

  function step(count) {
    const next = 1 + (shown % 2); // the grid not being read (1 or 2)
    const into = job.pass === 0 ? grids[0] : grids[next];
    const reads = uniforms.roomProbes.value;
    const n = Math.min(count, total - job.start);
    // The first pass sees only what the lamps light; the second reads the first.
    const ready = uniforms.roomReady.value;
    uniforms.roomProbes.value = job.pass === 0 ? null : grids[0].texture;
    uniforms.roomReady.value = job.pass; // the first: no light but the lamps'
    indoors(outside, () =>
      into.bake(renderer, scene, { cubemapSize: S.probeSize, near: 0.03, far: 40, start: job.start, count: n }),
    );
    uniforms.roomProbes.value = reads;
    uniforms.roomReady.value = ready;
    job.start += n;
    if (job.start < total) return;
    if (job.pass === 0) {
      job = { pass: 1, start: 0 };
      return;
    }
    uniforms.roomProbes.value = into.texture;
    uniforms.roomReady.value = 1;
    shown = next;
    job = null;
    indoors([...outside, ...furniture()], () => {
      const reads = uniforms.roomPicture.value;
      uniforms.roomPicture.value = null;
      camera.update(renderer, scene);
      // The first time, once more: a new picture lost its first clear, and its windows were black
      // (Chrome on Direct3D, seen 2026-12-23).
      if (!reads) camera.update(renderer, scene);
      uniforms.roomPicture.value = reads ?? picture.texture;
    });
  }

  const redraw = () => (job = { pass: 0, start: 0 });
  const stopListening = onSun(sun, ({ moved }) => moved && uniforms.roomReady.value && redraw());
  return {
    add,
    addPlants,
    /** Works the light out again (the first time: once the fabrics are in the room). */
    redraw,
    /** Whether the light has still to be worked out for the first time. */
    get pending() {
      return !uniforms.roomReady.value;
    },
    /** Call after the frame's own drawing, so the shadows are this hour's. */
    update() {
      if (job) step(uniforms.roomReady.value ? S.aFrame : S.atLoad);
    },
    uniforms,
    /** The Effects panel's sliders (settings/effects.js ROOM_SET): 1 is as designed. */
    set({ bounce, shine, gleam, relief: share }) {
      uniforms.roomSet.value.x = S.bounce * bounce;
      uniforms.roomSet.value.w = S.shine * shine;
      uniforms.roomSun.value = S.sunShine * gleam;
      reliefShare = share;
      for (const [m, designed] of relief) m.bumpScale = designed * share;
    },
    picture,
    dispose() {
      stopListening();
      for (const g of grids) g.dispose();
      picture.dispose();
    },
  };
}
