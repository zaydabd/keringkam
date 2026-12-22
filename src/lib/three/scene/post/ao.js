// Ambient occlusion for the room: three.js GTAOPass (ground-truth ambient occlusion), worked out
// again only when the view changes. It darkens where surfaces close in on each other: under the
// seats and tables, round the legs' feet, in the corners. It multiplies the lit scene, before ink.
//
// The room never moves, so the AO of one view stays right until the camera moves or the screen
// changes size: between those it only blends the AO it already has (two full-screen draws instead
// of a second scene render, the AO and the denoise). This is the step before baking it. The AO
// setting auto works it out at a smaller size while the view moves (quality.js AO.moving).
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

const PD_RADIUS = AO.denoiseRadius; // in drawing-buffer pixels

/** The back faces of a two-sided mesh, for the AO's own render: a child shown only there. */
function backTwin(mesh) {
  const g = mesh.geometry;
  const back = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(g.attributes))
    if (name !== 'normal') back.setAttribute(name, attribute);
  const normals = g.attributes.normal.array.slice();
  for (let i = 0; i < normals.length; i++) normals[i] = -normals[i];
  back.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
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

class StillAOPass extends GTAOPass {
  constructor(scene, camera, look, { bufferScale, samples } = {}) {
    super(scene, camera, 1, 1);
    samples ||= AO.samples; // also when the caller passes null (no ?aosamples)
    this.bufferScale = bufferScale; // (moving) => the AO buffer's size relative to the drawing buffer, while the view moves or holds still
    this.size = [1, 1]; // the drawing buffer's
    this.scale = null; // the AO buffer's, now
    this.computes = 0; // times the AO was worked out (for tests)
    const { intensity, radius, distanceExponent, thickness, scale } = look;
    this.updateGtaoMaterial({ radius, distanceExponent, thickness, scale, samples });
    this.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: PD_RADIUS, rings: 3, samples });
    this.blendIntensity = intensity;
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

  /**
   * The scene's distance from the eye, copied out of its depth texture: that one is bound to the
   * buffer the AO writes to, so the blend cannot read it. Half floats: 0.1%, the test is 1-3%.
   */
  _copyDistance(renderer, depth) {
    const { width, height } = depth.image;
    this.distance ??= new THREE.WebGLRenderTarget(width, height, {
      format: THREE.RedFormat,
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    });
    this.distance.setSize(width, height); // nothing when it is that size
    this.distanceMaterial ??= new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: null }, nearFar: { value: new THREE.Vector2() } },
      vertexShader: this.blendMaterial.vertexShader,
      fragmentShader: /* glsl */ `
        #include <packing>
        uniform sampler2D tDepth;
        uniform vec2 nearFar;
        varying vec2 vUv;
        void main() {
          gl_FragColor = vec4(-perspectiveDepthToViewZ(texture2D(tDepth, vUv).x, nearFar.x, nearFar.y), 0.0, 0.0, 1.0);
        }`,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.distanceMaterial.uniforms.tDepth.value = depth;
    this.distanceMaterial.uniforms.nearFar.value.set(this.camera.near, this.camera.far);
    this._renderPass(renderer, this.distanceMaterial, this.distance);
  }

  dispose() {
    this.distance?.dispose();
    this.distanceMaterial?.dispose();
    super.dispose();
  }

  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    const { seen, camera } = this;
    camera.updateMatrixWorld();
    // Only on what the AO saw (createAO keepToSeen): the scene's depth against the AO's own.
    const keep = this.blendMaterial.uniforms;
    const sceneDepth = this.sceneDepth?.() ?? null;
    if (sceneDepth) this._copyDistance(renderer, sceneDepth);
    keep.tSceneDistance.value = sceneDepth ? this.distance.texture : null;
    keep.tAODepth.value = this.depthTexture;
    keep.nearFar.value.set(camera.near, sceneDepth ? camera.far : 0);
    const moved = !seen.view.equals(camera.matrixWorld) || !seen.projection.equals(camera.projectionMatrix);
    // The AO setting auto (quality.js AO): smaller buffers on frames where the view moves, the full
    // ones from the first frame it holds still (worked out once more there, then blended).
    const k = this.bufferScale?.(moved) ?? 1;
    if (k !== this.scale) this._scaleTo(k);
    if (moved || !seen.fresh || this.output !== GTAOPass.OUTPUT.Default) {
      seen.view.copy(camera.matrixWorld);
      seen.projection.copy(camera.projectionMatrix);
      seen.fresh = true;
      this.computes++;
      for (const material of [this.gtaoMaterial, this.pdMaterial]) {
        if (material.uniforms.viewRotation)
          setViewField(material.uniforms, camera, material.uniforms.resolution.value.y);
      }
      super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
      return;
    }
    // The view has not changed: blend the AO already worked out (GTAOPass's own Default output).
    const target = this.renderToScreen ? null : writeBuffer;
    this.copyMaterial.uniforms.tDiffuse.value = readBuffer.texture;
    this.copyMaterial.blending = THREE.NoBlending;
    this._renderPass(renderer, this.copyMaterial, target);
    this.blendMaterial.uniforms.intensity.value = this.blendIntensity;
    this.blendMaterial.uniforms.tDiffuse.value = this.pdRenderTarget.texture;
    this._renderPass(renderer, this.blendMaterial, target);
  }
}

/**
 * The AO only where the scene shows what the AO's own render saw. The noAO meshes (the sheer
 * curtains, the lattice) are left out of that render, so where one hangs in front, the AO is of the
 * wall behind it: the wall's plank seams showed as dark lines on the curtain (the user, 2026-12-21,
 * circled on a screenshot with the outlines off). Where the scene is nearer than the AO's depth
 * by more than 1-3%, no AO. post.js gives the pass sceneDepth() (the scene's depth texture).
 */
function keepToSeen(material) {
  Object.assign(material.uniforms, {
    tSceneDistance: { value: null },
    tAODepth: { value: null },
    nearFar: { value: new THREE.Vector2(0.05, 0) }, // far 0: no scene depth, the AO everywhere
  });
  material.fragmentShader = /* glsl */ `
    #include <packing>
    uniform float intensity;
    uniform sampler2D tDiffuse, tSceneDistance, tAODepth;
    uniform vec2 nearFar;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      float seen = 1.0;
      if (nearFar.y > 0.0) {
        float s = texture2D(tSceneDistance, vUv).x;
        float a = -perspectiveDepthToViewZ(texture2D(tAODepth, vUv).x, nearFar.x, nearFar.y);
        seen = 1.0 - smoothstep(0.01, 0.03, (a - s) / max(s, 1e-3));
      }
      gl_FragColor = vec4(mix(vec3(1.0), texel.rgb, intensity * seen), texel.a);
    }`;
  material.needsUpdate = true;
}

/** The AO pass for the room, with the theme's look (themes/interior.js light.ao). view 'ao' shows the AO alone. */
export function createAO(scene, camera, look, { view = false, bufferScale, samples } = {}) {
  const pass = new StillAOPass(scene, camera, look, { bufferScale, samples });
  if (view) pass.output = GTAOPass.OUTPUT.Denoise;
  keepToSeen(pass.blendMaterial);
  return pass;
}
