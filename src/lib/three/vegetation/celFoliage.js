// Shared cel shading for foliage, after the Substack anime-foliage pipeline
// (research/CREDITS.md, "Stylised foliage method"): diffuse N·L → a 3-tone colour ramp
// (their Shader to RGB → Color Ramp), multiplied by AO. No translucency. Not tone mapped.
// The ramp step positions and the sun direction are design choices.

import * as THREE from 'three';

import { labelWind } from '../windLabel.js';
/** Sun direction for the ramp (matches the preview's key light; a design choice). */
export const FOLIAGE_SUN = new THREE.Vector3(1.5, 3, 2.5).normalize();

/**
 * Lights every foliage material under `root` (each material with a `sunDir` uniform: leaves,
 * bark, grass) from `dir`, the direction towards the sun in world space, in place of
 * FOLIAGE_SUN. The scene calls it so the plants outside share the scene's sun.
 */
export function setFoliageSun(root, dir) {
  const d = Math.abs(dir.lengthSq() - 1) < 1e-6 ? dir : dir.clone().normalize(); // a unit one kept: it may follow the sun
  root.traverse((o) => {
    for (const m of [o.material].flat()) if (m?.uniforms?.sunDir) m.uniforms.sunDir.value = d;
  });
}

/** GLSL: `vec3 celRamp(float shade)`, needs uniforms tone0..tone2. */
export const CEL_RAMP_GLSL = /* glsl */ `
  uniform vec3 tone0;
  uniform vec3 tone1;
  uniform vec3 tone2;
  vec3 celRamp(float shade) {
    float w = 0.04;
    vec3 col = mix(tone0, tone1, smoothstep(0.22 - w, 0.22 + w, shade));
    return mix(col, tone2, smoothstep(0.6 - w, 0.6 + w, shade));
  }`;

export function toneUniforms(tones) {
  const [t0, t1, t2] = tones.map((c) => new THREE.Color(c));
  return { sunDir: { value: FOLIAGE_SUN }, tone0: { value: t0 }, tone1: { value: t1 }, tone2: { value: t2 } };
}

/**
 * Cel material for real leaf meshes drawn as an InstancedMesh (the vines). The guide gives no
 * vine method, so this is our own adaptation of its tree shading: the leaf's own normal is
 * blended with a per-instance proxy normal (`proxyNormal`, from the leaf mass the leaf sits in),
 * the way the guide transfers a smooth normal onto its cards. `instanceAo` darkens deep leaves.
 * Vertex colours (the leaf paint, relative to `paintRef`, the blade colour) and the instance
 * colour scale the ramp's result.
 * `proxyWeight` (0..1) is a design choice.
 */
export function createCelLeafMaterial({ tones, paintRef, proxyWeight = 0.6 }) {
  // Vertex colours are linear in the shader; the reference must be too.
  const ref = new THREE.Color(paintRef);
  return labelWind(
    new THREE.ShaderMaterial({
      uniforms: { ...toneUniforms(tones), proxyWeight: { value: proxyWeight }, paintRef: { value: ref } },
      vertexColors: true,
      vertexShader: /* glsl */ `
      attribute vec3 proxyNormal;
      attribute float instanceAo;
      uniform float proxyWeight;
      uniform vec3 paintRef;
      varying vec3 vNormal;
      varying vec3 vPaint;
      varying float vAo;
      void main() {
        vec3 leafN = mat3(instanceMatrix) * normal;
        vec3 n = normalize(mix(normalize(leafN), proxyNormal, proxyWeight));
        vNormal = normalize(normalMatrix * n);
        // Paint relative to the blade colour, halved, so veins and edges stay as soft marks.
        vPaint = mix(vec3(1.0), clamp(color.rgb / paintRef, 0.0, 1.6), 0.5) * instanceColor;
        vAo = instanceAo;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
      fragmentShader: /* glsl */ `
      uniform vec3 sunDir;
      ${CEL_RAMP_GLSL}
      varying vec3 vNormal;
      varying vec3 vPaint;
      varying float vAo;
      void main() {
        // Not flipped on back faces: the normal is mostly the leaf mass's, so both sides of a
        // leaf shade with its mass, as the tree cards do.
        vec3 N = normalize(vNormal);
        vec3 L = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz);
        float shade = max(dot(N, L), 0.0) * vAo;
        gl_FragColor = vec4(celRamp(shade) * vPaint, 1.0);
        #include <colorspace_fragment>
      }`,
      side: THREE.DoubleSide,
    }),
    'vineLeaf',
  );
}

/**
 * Per-instance attributes for createCelLeafMaterial. Each leaf gives `proxy` (unit normal of the
 * leaf mass it sits in) and `depth` (0 deep inside the mass .. 1 on its outside). AO uses the same
 * formula as the tree clumps: deep leaves and the side away from the sun are darker.
 */
export function setCelLeafAttributes(geometry, leaves) {
  const proxy = new Float32Array(leaves.length * 3);
  const ao = new Float32Array(leaves.length);
  leaves.forEach((leaf, i) => {
    const n = leaf.proxy;
    proxy.set([n.x, n.y, n.z], i * 3);
    const away = n.dot(FOLIAGE_SUN) * 0.5 + 0.5;
    ao[i] = 0.6 + 0.25 * leaf.depth + 0.15 * away;
  });
  geometry.setAttribute('proxyNormal', new THREE.InstancedBufferAttribute(proxy, 3));
  geometry.setAttribute('instanceAo', new THREE.InstancedBufferAttribute(ao, 1));
}

/**
 * The wind's branch data per leaf instance (scene/wind/): `windLimb`, the [x, y, z, length] of
 * the strand each leaf hangs on (`leaf.limb`), or zeros for a leaf on no strand.
 */
export function setLeafJoints(geometry, leaves) {
  const limbs = new Float32Array(leaves.length * 4);
  leaves.forEach((leaf, i) => leaf.limb && limbs.set(leaf.limb, i * 4));
  geometry.setAttribute('windLimb', new THREE.InstancedBufferAttribute(limbs, 4));
}

/**
 * Cel material for grass blades drawn as an InstancedMesh (the far bank's fur, fur.js). Our own
 * adaptation of the guide's foliage shading to grass (the guide has no grass method): the bank
 * stands in for the crown, so each blade's normal is blended with a per-instance `proxyNormal`
 * (the ground's normal, tilted by a slow noise; grassBlades.js `grassProxy`) by `proxyWeight`, and the
 * whole bank shades in broad patches through the same 3-tone ramp as the trees. The blade's
 * vertex colour (dark root .. light tip, bladeGeometry) scales the shade, as AO does on the
 * trees, times `shadeScale` (so a flat sunlit bank sits on the mid/light step and the tilt
 * decides which side of it a patch falls). The instance colour, relative to `paintRef` and softened by `paintMix`, tints the
 * result. Fogged like the scene's other materials. `proxyWeight` and `paintMix` are design choices.
 */
export function createCelGrassMaterial({ tones, paintRef, proxyWeight = 0.7, paintMix = 0.5, shadeScale = 1 }) {
  const ref = new THREE.Color(paintRef);
  return labelWind(
    new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        toneUniforms(tones),
        {
          proxyWeight: { value: proxyWeight },
          paintRef: { value: ref },
          paintMix: { value: paintMix },
          shadeScale: { value: shadeScale },
        },
      ]),
      vertexColors: true,
      fog: true,
      vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec3 proxyNormal;
      uniform float proxyWeight;
      uniform vec3 paintRef;
      uniform float paintMix;
      uniform float shadeScale;
      varying vec3 vNormal;
      varying vec3 vPaint;
      varying float vAo;
      void main() {
        vec3 bladeN = normalize(mat3(instanceMatrix) * normal);
        vec3 n = normalize(mix(bladeN, proxyNormal, proxyWeight));
        vNormal = normalize(normalMatrix * n);
        vPaint = mix(vec3(1.0), clamp(instanceColor / paintRef, 0.0, 1.8), paintMix);
        vAo = color.r * shadeScale;
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
      fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform vec3 sunDir;
      ${CEL_RAMP_GLSL}
      varying vec3 vNormal;
      varying vec3 vPaint;
      varying float vAo;
      void main() {
        vec3 L = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz);
        float shade = max(dot(normalize(vNormal), L), 0.0) * vAo;
        gl_FragColor = vec4(celRamp(shade) * vPaint, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
      side: THREE.DoubleSide,
    }),
    'grass',
  );
}
