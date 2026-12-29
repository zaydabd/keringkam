// Ambient occlusion for the room: three.js GTAOPass (ground-truth ambient occlusion), worked out
// again only when the view changes. It darkens where surfaces close in on each other: under the
// seats and tables, round the legs' feet, in the corners. The pass only works it out: the ink's, the
// next over the whole picture, lays it on (`shade`), so it costs no reading and writing of its own.
//
// The room never moves, so the AO of one view stays right until the camera moves or the screen
// changes size: between those the pass does nothing. This is the step before baking it. The AO
// setting auto works it out at a smaller size while the view moves (quality.js AO.moving); still
// (Medium) leaves it out on the way between shots: the last one fades away as the camera sets off, too
// slowly at first to show it out of place, and the new view's fades in.
//
// Meshes with userData.noAO are left out of the AO's own depth and normal render: cut-outs
// (the lattice, the carving) and sheer cloth would read as solid panels there.
//
// That render is one-sided (its override material), so a two-sided mesh seen from its back went
// missing from it, and the AO of what lies behind showed through: the chair's rails and spindles
// as dark bands on the cloth over its back. A mesh labelled userData.aoBothSides (one that does
// not change shape) gets a twin, its triangles and normals turned over, drawn only in that render.

import * as THREE from 'three';
import { AO } from '../settings/quality.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { VIEW_FIELD, setViewField } from '../style/toon.js';
import { PicturePass, fullScreenMaterial } from './fullScreen.js';

const PD_RADIUS = AO.denoiseRadius; // in drawing-buffer pixels

/** The back faces of a two-sided mesh, for the AO's own render: a child shown only there. */
function backTwin(mesh) {
  const g = mesh.geometry;
  const back = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(g.attributes))
    if (name !== 'normal') back.setAttribute(name, attribute);
  const normal = g.attributes.normal.clone();
  for (let i = 0; i < normal.array.length; i++) normal.array[i] = -normal.array[i];
  back.setAttribute('normal', normal);
  const index = g.index.array.slice();
  for (let k = 0; k < index.length; k += 3) [index[k + 1], index[k + 2]] = [index[k + 2], index[k + 1]];
  back.setIndex(new THREE.BufferAttribute(index, 1));
  back.boundingSphere = g.boundingSphere;
  g.addEventListener('dispose', () => back.dispose());
  const twin = new THREE.Mesh(back, mesh.material);
  twin.name = `${mesh.name}-ao-back`;
  twin.visible = false;
  mesh.add(twin);
  mesh.userData.aoTwin = twin;
  return twin;
}

// The AO laid on the picture. Only where the scene shows what the AO's own render saw: the noAO
// meshes (the sheer curtains, the lattice) are left out of that render, so where one hangs in front,
// the AO is of the wall behind it: the wall's plank seams showed as dark lines on the curtain (the
// user, 2026-12-21, circled on a screenshot with the outlines off). Where the scene is nearer than
// the AO's depth by more than 1-3%, no AO.
const SHADE = /* glsl */ `
  uniform sampler2D tAO, tAODepth;
  uniform float aoIntensity; // 0: none
  uniform vec2 aoNearFar;
  // The light the corners keep at a pixel whose scene is \`away\` m from the eye (0: not known, the AO as it is).
  vec3 shade(vec2 uv, float away) {
    if (aoIntensity == 0.0) return vec3(1.0);
    float saw = -perspectiveDepthToViewZ(texture2D(tAODepth, uv).x, aoNearFar.x, aoNearFar.y);
    float seen = away > 0.0 ? 1.0 - smoothstep(0.01, 0.03, (saw - away) / max(away, 1e-3)) : 1.0;
    return mix(vec3(1.0), texture2D(tAO, uv).rgb, aoIntensity * seen);
  }`;
/** In place of the pass's `shade` where there is no AO. */
export const NO_SHADE = { glsl: 'vec3 shade(vec2 uv, float away) { return vec3(1.0); }', uniforms: {} };

class StillAOPass extends GTAOPass {
  constructor(scene, camera, look, { bufferScale, view, resting } = {}) {
    super(scene, camera, 1, 1);
    // Works the AO out and draws nothing, but for `view`: the AO alone in the picture's place.
    this.output = view ? GTAOPass.OUTPUT.Denoise : GTAOPass.OUTPUT.Off;
    this.needsSwap = !!view;
    this.shade = {
      glsl: SHADE,
      uniforms: {
        tAO: { value: this.pdRenderTarget.texture },
        tAODepth: { value: this.depthTexture },
        aoIntensity: { value: 0 }, // until the pass has run
        aoNearFar: { value: new THREE.Vector2() },
      },
    };
    const { samples } = AO;
    this.bufferScale = bufferScale; // (moving) => the AO buffer's size relative to the drawing buffer, while the view moves or holds still
    this.resting = resting; // () => whether to leave the AO out now
    this.strength = 1; // of the AO laid on: 0 once it has faded away
    this.size = [1, 1]; // the drawing buffer's
    this.scale = null; // the AO buffer's, now
    this.computes = 0; // times the AO was worked out (for tests)
    const { intensity, radius, distanceExponent, thickness, scale } = look;
    this.updateGtaoMaterial({ radius, distanceExponent, thickness, scale, samples });
    this.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: PD_RADIUS, rings: 3, samples });
    this.lookIntensity = view ? 0 : intensity;
    this.seen = { view: new THREE.Matrix4(), projection: new THREE.Matrix4(), fresh: false };
    this.shown = []; // the back twins shown for the AO's own render (userData.aoBothSides)
    // Both the AO and its denoiser turn their samples by a small noise texture tiled over the
    // screen, so the AO's dither stayed put while the room moved under it, and re-dithered on
    // every turn. Here each pixel reads the noise at its direction in the world (toon.js
    // VIEW_FIELD), at whole texels, so a point in the room keeps its dither as the view turns.
    for (const material of [this.gtaoMaterial, this.pdMaterial]) {
      const from = 'vec2 noiseUv = vUv * resolution / noiseResolution;';
      if (!material.fragmentShader.includes(from)) {
        console.warn('ao: the GTAO noise lookup has changed (three.js update?); the AO stays screen-dithered');
        continue;
      }
      material.uniforms.viewRotation = { value: new THREE.Matrix3() };
      material.uniforms.focal = { value: 1000 };
      material.fragmentShader = material.fragmentShader
        .replace(
          'uniform vec2 resolution;',
          `uniform vec2 resolution;\nuniform mat3 viewRotation;\nuniform float focal;\n${VIEW_FIELD}`,
        )
        .replace(
          from,
          'vec2 noiseUv = (floor(viewField(vUv * resolution, resolution, viewRotation, focal)) + 0.5) / noiseResolution;',
        );
      material.needsUpdate = true;
    }
  }

  setSize(width, height) {
    this.size = [width, height];
    this._scaleTo(this.bufferScale?.(false) ?? 1);
  }

  /** Sizes the AO buffers at k times the drawing buffer; the AO is worked out again on the next frame. */
  _scaleTo(k) {
    // The AO is soft shading: it is worked out at CSS-pixel resolution (half the buffer on a 2x
    // screen, as drawn on the design view at 1x) and the blend reads it back filtered.
    this.scale = k;
    const [width, height] = this.size;
    super.setSize(Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k)));
    // The denoiser's radius is in its own buffer's pixels: scaled so it covers the same part of the screen.
    this.pdMaterial.uniforms.radius.value = PD_RADIUS * k;
    this.seen.fresh = false;
  }

  /** Works the AO out again on the next frame: for something that moved while the view held still. */
  refresh() {
    this.seen.fresh = false;
  }

  _overrideVisibility() {
    super._overrideVisibility();
    this.scene.traverse((o) => {
      if (o.userData.noAO && o.visible) {
        o.visible = false;
        this._visibilityCache.push(o);
      } else if (o.isMesh && o.userData.aoBothSides && o.visible) {
        const twin = o.userData.aoTwin ?? backTwin(o);
        twin.visible = true;
        this.shown.push(twin);
      }
    });
  }

  _restoreVisibility() {
    for (const o of this.shown) o.visible = false;
    this.shown.length = 0;
    super._restoreVisibility();
  }

  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    const { seen, camera } = this;
    camera.updateMatrixWorld();
    const rests = !!this.resting?.();
    this.strength = THREE.MathUtils.clamp(this.strength + ((rests ? -1 : 1) * deltaTime) / AO.fade, 0, 1);
    this.shade.uniforms.aoIntensity.value = this.lookIntensity * this.strength;
    if (rests) return;
    this.shade.uniforms.aoNearFar.value.set(camera.near, camera.far);
    const moved = !seen.view.equals(camera.matrixWorld) || !seen.projection.equals(camera.projectionMatrix);
    // The AO setting auto (quality.js AO): smaller buffers on frames where the view moves, the full
    // ones from the first frame it holds still (worked out once more there, then kept).
    const k = this.bufferScale?.(moved) ?? 1;
    if (k !== this.scale) this._scaleTo(k);
    if (!moved && seen.fresh && this.output === GTAOPass.OUTPUT.Off) return;
    seen.view.copy(camera.matrixWorld);
    seen.projection.copy(camera.projectionMatrix);
    seen.fresh = true;
    this.computes++;
    for (const material of [this.gtaoMaterial, this.pdMaterial]) {
      if (material.uniforms.viewRotation) setViewField(material.uniforms, camera, material.uniforms.resolution.value.y);
    }
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}

/**
 * The AO pass for the room, with the theme's look (themes/interior.js light.ao). `view`: shows the AO
 * alone. Its `shade` ({ glsl, uniforms }) goes to the pass that lays it on (style/toon.js createOutline).
 */
export const createAO = (scene, camera, look, options) => new StillAOPass(scene, camera, look, options);

/** Lays the AO on in a pass of its own: for a picture without the ink's (the clay theme, off=ink). */
export const createShadePass = (shade) =>
  new PicturePass(
    fullScreenMaterial(
      /* glsl */ `
      #include <packing>
      uniform sampler2D tDiffuse;
      varying vec2 vUv;
      ${shade.glsl}
      void main() {
        gl_FragColor = texture2D(tDiffuse, vUv);
        gl_FragColor.rgb *= shade(vUv, 0.0);
      }`,
      { tDiffuse: { value: null }, ...shade.uniforms },
    ),
  );
