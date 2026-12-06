// The interior's post-processing (scene/index.js): the scene, the sun rays' march, ambient
// occlusion, the ink, the sun rays added in, the watercolour pigment, the finish (tone map and
// grade) and anti-aliasing, in that order.

import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { createOutline } from '../toon.js';
import { PIGMENT_SHADER, FINISH_SHADER, createPigmentField } from './watercolour.js';
import { createAO } from './ao.js';
import { AO, OUTLINES } from '../quality.js';
import { REFERENCE_EXPOSURE } from './meter.js';
import * as THREE from 'three';
import { INK_MASK_LAYER, CARD_MASK_LAYER, SOFT_INK_LAYER } from '../layers.js';
import { createAtlas, CELLS } from '../../vegetation/plants/bougainvillea/materials.js';
import { OUTSIDE_ALPHA } from '../mix.js';
import { createSunRays } from './sunRays.js';
import { createBloom } from './bloom.js';
import { createFarRays } from './farRays.js';
import { createCloudRays } from './cloudRays.js';
import { createTakramClouds } from './takramClouds.js';

/** Sets a pass's uniforms from a theme section: colours take a hex, vectors an array, the rest a number. */
function setUniforms(uniforms, values) {
  for (const [k, v] of Object.entries(values)) {
    if (uniforms[k].value?.isColor) uniforms[k].value.set(v);
    else if (uniforms[k].value?.isVector3) uniforms[k].value.fromArray(v);
    else uniforms[k].value = v;
  }
}

/**
 * Builds the pass chain. `quality` is the live settings object (quality.js; setQuality changes it
 * in place); `inkMask` is the lattice texture that masks the ink of the view behind it.
 */
export function createPost(renderer, scene, camera, { theme, outsideGrade = null, quality: Q, params, off, debug, clay, stage, seed, inkMask, sun = null, sky = null, clouds = null }) {
  const num = (k) => (params.has(k) ? Number(params.get(k)) || 0 : null);

  const { color: ink, lineWidth, ...inkLook } = theme.ink;
  // The bougainvillea's leaf and bract cards mask the ink behind them by their atlas (a copy of it).
  const cardAtlas = createAtlas();
  const solid = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); // SOFT_INK_LAYER: masks everywhere it is drawn
  solid.needsUpdate = true;
  const outline = createOutline(renderer, scene, camera, { ink, lineWidth, mask: [{ layer: INK_MASK_LAYER, map: inkMask }, { layer: CARD_MASK_LAYER, map: cardAtlas, cells: CELLS }, { layer: SOFT_INK_LAYER, map: solid }] });
  setUniforms(outline.material.uniforms, inkLook);
  // The theme's ink, which the outlines setting (quality.js OUTLINES) scales.
  const inkBase = Object.fromEntries(Object.keys(OUTLINES.full).map((k) => [k, outline.material.uniforms[k].value]));
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // The sun rays (sunRays.js): beams in the room's air, worked out from the scene's depth right
  // after it is drawn, added in after the watercolour's pigment. Not in the clay theme, the stage or ?off=rays.
  const rays = sun && !clay && !stage && !off.has('rays') ? createSunRays(composer, camera, sun) : null;
  if (rays) composer.addPass(rays.march);
  // The far rays (farRays.js): shafts in the far air outside, through the painted clouds' gaps; also
  // from the scene's depth. Not in the clay theme, the stage or ?off=farrays; only with the painted sky.
  // ?farview shows the rays alone, ?farlit the lit share of the air before the contrast step.
  const far = sun && sky?.material?.map && !clay && !stage && !off.has('farrays') ? createFarRays(composer, camera, sun, sky, params.has('farlit') ? 'lit' : params.has('farview') ? 'rays' : null) : null;
  if (far) composer.addPass(far.march);
  // The cloud cards' shadows on the land and the beams under the clouds in view (cloudRays.js), for the
  // sky as layers (riverside/cloudLayers.js). ?cloudview shows the beams alone (=ground the clouds'
  // shadows on the far land, =shadow the shadow map). Not in the clay theme, the stage or ?off=farrays.
  // Takram's clouds and rays (takramClouds.js), in place of the cards' rays: ?takram=a (its
  // atmosphere and haze) or ?takram (=b: no haze).
  const takram = sun && clouds && !clay && !stage && params.has('takram') ? createTakramClouds(renderer, composer, camera, sun, params.get('takram') === 'a' ? 'a' : 'b', params.has('takramview')) : null;
  if (takram) composer.addPass(takram.pass);
  const cloudRays = !takram && sun && clouds && !clay && !stage && !off.has('farrays') ? createCloudRays(composer, scene, camera, sun, clouds, ['ground', 'shadow'].includes(params.get('cloudview')) ? params.get('cloudview') : params.has('cloudview')) : null;
  if (cloudRays) composer.addPass(cloudRays.march);
  // Ambient occlusion (ao.js): darkens under the furniture and in the corners; before the ink.
  // The AO setting (quality.js AO): full is at most one AO pixel a CSS pixel, half is half that a
  // side, auto is half while the view moves and full when it holds still, off skips the pass.
  // ?aores=k: the AO buffer at k times the drawing buffer; ?aosamples=n (debug,
  // research/INTERIOR-NOTES.md, passes p1 and p2).
  const aoRes = num('aores');
  const aoScale = (moving = false) => aoRes ?? (moving ? (AO.moving[Q.ao] ?? AO.scale[Q.ao]) : AO.scale[Q.ao]) * Math.min(1, 1 / renderer.getPixelRatio());
  const ao = off.has('ao') || stage ? null : createAO(scene, camera, theme.light.ao, { view: debug === 'ao', bufferScale: aoScale, samples: num('aosamples') });
  if (ao) composer.addPass(ao);
  const inkPass = !off.has('ink') && !clay;
  if (inkPass) composer.addPass(new ShaderPass(outline.material));
  if (far) composer.addPass(far.add);
  // Watercolour (watercolour.js): pigment in linear light, then the finish pass.
  const pigment = new ShaderPass(PIGMENT_SHADER);
  const finish = new ShaderPass(FINISH_SHADER);
  finish.material.toneMapped = false; // the shader tone-maps itself
  const { detail: paintDetail, ...paintLook } = theme.paint;
  setUniforms(pigment.uniforms, paintLook);
  setUniforms(finish.uniforms, theme.grade);
  // The outside's own grade (themes/outside.js grade): on outside pixels only, while the colour
  // mix is on (outsideGrade is null when it is off).
  finish.uniforms.outsideOn.value = outsideGrade && !clay ? 1 : 0;
  finish.uniforms.outsideAlpha.value = OUTSIDE_ALPHA;
  for (const [k, v] of Object.entries(outsideGrade ?? {})) {
    const u = finish.uniforms[`o${k[0].toUpperCase()}${k.slice(1)}`];
    if (u.value?.isColor) u.value.set(v);
    else u.value = v;
  }
  const paintView = { 'paint-pigment': 1, 'paint-edge': 2, 'paint-bleed': 3 }[debug] ?? 0;
  pigment.uniforms.view.value = paintView;
  const pigmentField = createPigmentField(renderer, pigment.uniforms, { detail: paintDetail });
  pigmentField.update(seed);
  if (!off.has('pigment') && !clay) composer.addPass(pigment);
  // The room's sun rays join after the pigment (the user: the beams "still look brown"; the
  // pigment's warm wash tinted them), before the glow and the tone map.
  if (rays) composer.addPass(rays.add);
  if (cloudRays) composer.addPass(cloudRays.add); // the god rays outside, likewise
  // Glow on the bright parts (bloom.js), in linear light before the tone map. Not in the clay
  // theme, the stage or ?off=bloom.
  const bloom = clay || stage || off.has('bloom') ? null : createBloom();
  if (bloom) composer.addPass(bloom.pass);
  // No grade over the screen for now (the user, 2026-12-03: "i dont want a blanket grade on the
  // entire screen"): tone map and encode only. ?grade=on brings back the room's grade and the
  // outside's own (themes/outside.js grade).
  const gradeOn = params.get('grade') === 'on' && !off.has('grade');
  finish.uniforms.view.value = debug === 'fabric-mask' ? 2 : !gradeOn || paintView || clay ? 1 : 0; // 1: tone map and encode only, no grade; 2: the fabric mask
  // The fabrics keep most of their photo (theme.fabric; their material marks them with alpha 0).
  outline.material.uniforms.fabricKeep.value = pigment.uniforms.fabricKeep.value = finish.uniforms.fabricKeep.value = theme.fabric.keep;
  outline.material.uniforms.fabricInk.value = theme.fabric.ink;
  composer.addPass(finish);
  // ?set=pass.uniform:value,... (debug): overrides a post uniform, e.g. set=pigment.bleed:0 or set=ink.wobble:0.
  const overrides = [];
  for (const kv of (params.get('set') ?? '').split(',').filter(Boolean)) {
    const [path, v] = kv.split(':');
    const [pass, name] = path.split('.');
    const u = { ink: outline.material.uniforms, pigment: pigment.uniforms, finish: finish.uniforms }[pass]?.[name];
    if (u && typeof u.value === 'number') overrides.push([u, Number(v)]);
  }
  // Anti-aliasing (SMAA) on the finished, encoded image, where its edge thresholds were set: it
  // smooths the 1 px ink lines and geometry edges, which otherwise crawl as the view turns.
  // ?off=aa leaves it out. The anti-aliasing setting (quality.js): on, off, or auto: skipped at a
  // pixel ratio of 2 or more (setSize), where the lines are 2 device pixels wide and SMAA took 8%
  // of the sharpness (34% of the fine detail) at 2x, measured (research/INTERIOR-NOTES.md,
  // "Sharpness"). ?aa=1 keeps it at any ratio.
  const smaa = off.has('aa') ? null : new SMAAPass();
  if (smaa) {
    // Switched off, it keeps its two buffers (edges and blend weights) at one pixel instead of a
    // full screen each; setSize sets enabled before it sizes the passes.
    const setSize = smaa.setSize.bind(smaa);
    smaa.setSize = (w, h) => (smaa.enabled ? setSize(w, h) : setSize(1, 1));
    composer.addPass(smaa);
  }

  /**
   * The outlines and AO settings, then the ?set overrides over them. Outlines off also skips the
   * edge buffer (a second draw of the room).
   */
  function applyQuality() {
    const f = OUTLINES[Q.outlines];
    outline.setLines(inkPass && !!f);
    if (f) for (const k in f) outline.material.uniforms[k].value = inkBase[k] * f[k];
    for (const [u, v] of overrides) u.value = v;
    if (ao) ao.enabled = Q.ao !== 'off' || aoRes !== null;
  }
  applyQuality();

  return {
    composer, outline, ao, inkPass, rays, bloom, far, cloudRays, takram,
    applyQuality,
    setPixelRatio: (ratio) => composer.setPixelRatio(ratio),
    /** Sizes every pass for a canvas of w x h CSS pixels at the renderer's pixel ratio. */
    setSize(w, h) {
      const px = renderer.getPixelRatio();
      if (smaa) smaa.enabled = params.get('aa') === '1' || Q.aa === 'on' || (Q.aa === 'auto' && px < 2);
      composer.setSize(w, h);
      outline.setSize(w, h, px);
      pigment.uniforms.resolution.value.set(w * px, h * px);
      pigment.uniforms.scale.value = px;
      finish.uniforms.texel.value.set(1 / w, 1 / h);
    },
    // The ink and pigment passes work before the tone map: they need the exposure to judge what
    // counts as a dark or a mid tone.
    setExposure(value) {
      finish.uniforms.toneMappingExposure.value = value;
      outline.material.uniforms.exposure.value = value / REFERENCE_EXPOSURE; // its thresholds were tuned at that exposure
      pigment.uniforms.exposure.value = value;
      bloom?.setExposure(value);
      renderer.toneMappingExposure = value;
    },
    /** The ink's hand and the wash stay on the room when the view turns (toon.js VIEW_FIELD). */
    setView() {
      outline.setView();
      pigmentField.setView(camera);
    },
    render(dt) {
      if (inkPass) outline.render();
      composer.render(dt);
    },
    /** A pass's name for the ?perf timings. */
    passName: (pass) => (pass === pigment ? 'pigment' : pass === finish ? 'finish' : pass === smaa ? 'aa' : pass === ao ? 'ao' : pass === rays?.march ? 'rays' : pass === rays?.add ? 'rays-add' : pass === bloom?.pass ? 'glow' : pass === far?.march ? 'far-rays' : pass === takram?.pass ? 'takram' : pass === cloudRays?.march ? 'cloud-rays' : pass === far?.add ? 'far-rays-add' : pass instanceof RenderPass ? 'scene' : 'ink'),
    dispose() {
      ao?.dispose(); // GTAOPass's own targets and materials
      rays?.dispose();
      bloom?.pass.dispose();
      far?.dispose();
      cloudRays?.dispose();
      takram?.dispose();
      outline.dispose();
      cardAtlas.dispose();
      solid.dispose();
      pigment.dispose();
      pigmentField.dispose();
      finish.dispose();
      smaa?.dispose();
      composer.dispose();
    },
  };
}
