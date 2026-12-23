// The polished floor's reflection: the room drawn once more a frame from under the floor (a camera
// mirrored in y = 0) into a half-size picture, which the boards read back at each fragment
// (surfaces.js glossBoards `mirror`). The picture keeps its depth, so the reflection is sharp
// where a leg meets the boards and softer the further up the mirrored thing is, as on real
// varnish. Only what is on FLOOR_MIRROR_LAYER is drawn: the room, its fabrics and plants, not the
// view outside; the windows show the sky's plain daylight (the scene's background).
// Used with the Graphics panel's Floor reflection setting (quality.js floorMirror).

import * as THREE from 'three';
import { FLOOR_MIRROR_LAYER } from '../shared/layers.js';
import { PLAN } from '../world/plan.js';

const SIZE = 0.5; // of the screen's pixels
// What lies on the ground, and would hide the room from an eye under it.
const UNDER = new Set(['floor', 'mat']);

/** Returns { uniforms (for glossBoards), cut (a clipping plane for what goes through the boards), edge (a mesh for the scene), add(root), render(renderer, scene, camera), dispose() }. */
export function createFloorMirror() {
  const target = new THREE.WebGLRenderTarget(16, 16, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    depthTexture: new THREE.DepthTexture(16, 16),
  });
  const eye = new THREE.PerspectiveCamera();
  eye.layers.set(FLOOR_MIRROR_LAYER);
  // Cuts what stands in the boards (the skirting, the beams under them) off at their top, in this
  // picture only: so it is seen from the front, not from underneath. Out of the way otherwise.
  const cut = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1000);
  const uniforms = {
    floorPicture: { value: target.texture },
    floorDepth: { value: target.depthTexture },
    floorMatrix: { value: new THREE.Matrix4() },
    floorShine: { value: 1 }, // its share (setShine, setDry)
    floorLens: { value: new THREE.Vector4() }, // near, far, the picture's height in px, its shape (w / h)
  };
  const { x0, x1, z0, z1 } = PLAN.room;
  const boards = new THREE.Box3(new THREE.Vector3(x0, -0.02, z0), new THREE.Vector3(x1, 0, z1));
  // Below the boards' edge, all round: dark wood, or the blur there would pick up the daylight that
  // an eye under the floor sees past the foot of the walls. Drawn in this picture only.
  const foot = new THREE.BoxGeometry(x1 - x0, 4, z1 - z0);
  foot.setIndex([...foot.index.array].filter((_, i) => i < 12 || i >= 24)); // the four sides
  foot.clearGroups();
  const edge = new THREE.Mesh(
    foot,
    new THREE.MeshBasicMaterial({ color: '#4a2a1c', side: THREE.BackSide, fog: false }),
  );
  edge.name = 'floor-mirror-edge';
  edge.position.set((x0 + x1) / 2, -2, (z0 + z1) / 2);
  edge.layers.set(FLOOR_MIRROR_LAYER);
  const frustum = new THREE.Frustum();
  const m = new THREE.Matrix4();
  const size = new THREE.Vector2();
  const [at, way, up] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let [shine, dry] = [1, 1];
  const share = () => (uniforms.floorShine.value = shine * dry);
  return {
    uniforms,
    cut,
    /** How strongly the boards mirror the room: the Effects panel's slider (settings/effects.js), 1 as designed. */
    setShine: (v) => ((shine = v), share()),
    /** 1 dry .. 0 under water (scene/flood/): the flood hides it. */
    setDry: (v) => ((dry = v), share()),
    /** What only this picture draws: goes in the scene. */
    edge,
    /** Everything under `root` is seen in the floor, but the floor itself. */
    add(root) {
      root?.traverse((o) => {
        if ((o.isMesh || o.isLight) && !UNDER.has(o.name)) o.layers.enable(FLOOR_MIRROR_LAYER);
      });
    },
    render(renderer, scene, camera) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (!frustum.intersectsBox(boards)) return; // no floor in view
      renderer.getDrawingBufferSize(size).multiplyScalar(SIZE).floor();
      if (target.width !== size.x || target.height !== size.y) target.setSize(Math.max(1, size.x), Math.max(1, size.y));
      // The camera mirrored in the floor.
      at.setFromMatrixPosition(camera.matrixWorld);
      way.set(0, 0, -1).transformDirection(camera.matrixWorld);
      up.set(0, 1, 0).transformDirection(camera.matrixWorld);
      eye.position.set(at.x, -at.y, at.z);
      eye.up.set(up.x, -up.y, up.z);
      eye.lookAt(at.x + way.x, -at.y - way.y, at.z + way.z);
      eye.near = camera.near;
      eye.far = 30;
      eye.fov = camera.fov;
      eye.aspect = camera.aspect;
      eye.updateProjectionMatrix();
      eye.updateMatrixWorld();
      uniforms.floorMatrix.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      uniforms.floorLens.value.set(eye.near, eye.far, size.y, size.x / size.y);
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.clear();
      cut.constant = -0.001;
      renderer.render(scene, eye);
      cut.constant = 1000;
      renderer.setRenderTarget(was);
    },
    dispose() {
      foot.dispose();
      edge.material.dispose();
      target.depthTexture.dispose();
      target.dispose();
    },
  };
}

/**
 * GLSL: floorSeen(p, lean) is what the boards mirror at the world point p, shifted by `lean` (of the
 * picture) where a board is not quite level. Twelve taps over a disc as wide as the reflection is blurred, taller than
 * wide, each read from a mip level that fills the gaps between them.
 */
export const FLOOR_MIRROR_GLSL = /* glsl */ `
    uniform sampler2D floorPicture;
    uniform sampler2D floorDepth;
    uniform mat4 floorMatrix;
    uniform vec4 floorLens;
    uniform float floorShine;
    float floorFar(vec2 uv) {
      float z = texture2D(floorDepth, uv).x * 2.0 - 1.0;
      return 2.0 * floorLens.x * floorLens.y / (floorLens.y + floorLens.x - z * (floorLens.y - floorLens.x));
    }
    vec3 floorSeen(vec3 p, vec2 lean) {
      vec4 c = floorMatrix * vec4(p, 1.0);
      vec2 uv = c.xy / c.w * 0.5 + 0.5 + lean;
      // How far past the boards the mirrored thing is, averaged round the spot so its edges blur too.
      float past = 0.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 2.39996;
        past += clamp(floorFar(uv + vec2(cos(a) / floorLens.w, sin(a) * 1.6) * 0.004 * sqrt(float(i) + 0.5)) - c.w, 0.0, 4.0);
      }
      past /= 8.0;
      float r = 0.0012 + 0.014 * past / (0.5 + 0.2 * past); // of the picture's height
      float lod = max(0.0, log2(r * floorLens.z * 0.75));
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 12; i++) {
        float a = float(i) * 2.39996;
        float k = sqrt((float(i) + 0.5) / 12.0);
        vec2 o = vec2(cos(a) / floorLens.w, sin(a) * 2.4) * k * r;
        sum += min(textureLod(floorPicture, uv + o, lod).rgb, vec3(4.0));
      }
      return sum / 12.0;
    }
`;
