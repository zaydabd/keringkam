// The interior's post-processing (scene/index.js): the scene, the sun rays' march, takram's clouds,
// ambient occlusion, the ink (which lays the occlusion on), the watercolour pigment, the glow, the
// finish (the sun rays and the glow added in, the tone map) and anti-aliasing, in that order.

import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { createOutline } from '../style/toon.js';
import { PIGMENT_SHADER, createPigmentField } from './watercolour.js';
import { createFinish } from './finish.js';
import { createAO, createShadePass, NO_SHADE } from './ao.js';
import { PicturePass } from './fullScreen.js';
import { AO, OUTLINES } from '../settings/quality.js';
import { EXPOSURE } from '../settings/exposure.js';
import * as THREE from 'three';
import { CARD_MASK_LAYER, SOFT_INK_LAYER } from '../shared/layers.js';
import { createAtlas, CELLS } from '../../vegetation/plants/bougainvillea/materials.js';
import { createSunRays, NO_BEAMS } from './sunRays.js';
import { createBloom, NO_GLOW } from './bloom.js';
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
 * Builds the pass chain. `quality`: the graphics settings (quality.js); `moving()`: whether the camera is on
 * its way to another shot.
 */
export function createPost(
  renderer,
  scene,
  camera,
  { theme, quality: Q, params, off, debug, clay, sun = null, sky = null, moving = () => false },
) {
  const { color: ink, lineWidth, ...inkLook } = theme.ink;
  // The bougainvillea's leaf and bract cards mask the ink behind them by their atlas (a copy of it).
  const cardAtlas = createAtlas();
  const solid = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); // SOFT_INK_LAYER: masks everywhere it is drawn
  solid.needsUpdate = true;
  // Ambient occlusion (ao.js): darkens under the furniture and in the corners.
  // The AO setting (quality.js AO): full is at most one AO pixel a CSS pixel, half is half that a
  // side, auto is half while the view moves and full when it holds still, still leaves it out on the
  // way between shots, off skips the pass.
  const aoScale = (moved = false) =>
    (moved ? (AO.moving[Q.ao] ?? AO.scale[Q.ao]) : AO.scale[Q.ao]) * Math.min(1, 1 / renderer.getPixelRatio());
  const aoView = debug === 'ao';
  const ao = off.has('ao')
    ? null
    : createAO(scene, camera, theme.light.ao, {
        view: aoView,
        bufferScale: aoScale,
        resting: Q.ao === 'still' ? moving : undefined,
      });
  if (ao) ao.enabled = Q.ao !== 'off';
  const shade = ao?.shade ?? NO_SHADE;
  const outline = createOutline(renderer, scene, camera, {
    shade,
    ink,
    lineWidth,
    mask: [
      { layer: CARD_MASK_LAYER, map: cardAtlas, cells: CELLS },
      { layer: SOFT_INK_LAYER, map: solid },
    ],
  });
  setUniforms(outline.material.uniforms, inkLook);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // The sun rays (sunRays.js): beams in the room's air, worked out from the scene's depth right
  // after it is drawn, added in by the finish. Not with the Sun rays setting off
  // (quality.js sunRays), in the clay theme or with off=rays.
  const rays = sun && Q.sunRays !== 'off' && !clay && !off.has('rays') ? createSunRays(composer, camera, sun) : null;
  if (rays) composer.addPass(rays.march);
  // Takram's clouds and their rays (takramClouds.js), over the painted sky (`sky`, the dome). Not in
  // the clay theme, without the painted sky or with off=clouds.
  const takram =
    sun && sky?.material?.map && !clay && !off.has('clouds')
      ? createTakramClouds(renderer, composer, camera, sun, Q.clouds, sky, params.has('t'))
      : null;
  if (takram) {
    composer.addPass(takram.pass);
    // The clouds hide the ink of what is behind them (toon.js): the same uniforms, so it reads them as laid.
    const u = outline.material.uniforms;
    [u.tClouds, u.tCloudOut, u.cloudFade] = [takram.inkCover.tClouds, takram.inkCover.tOut, takram.inkCover.fade];
  }
  if (ao && !aoView) composer.addPass(ao);
  // The ink reads the scene's depth. Rays and clouds already provide depth textures on most presets.
  const inkPass = !off.has('ink') && !clay;
  const inkDepths = [];
  if (inkPass) {
    for (const target of [composer.renderTarget1, composer.renderTarget2]) {
      if (!target.depthTexture) {
        target.depthTexture = new THREE.DepthTexture(target.width, target.height);
        inkDepths.push(target.depthTexture);
      }
    }
    composer.addPass(new PicturePass(outline.material));
  } else if (ao?.enabled) composer.addPass(createShadePass(shade));
  if (ao && aoView) composer.addPass(ao); // in the picture's place
  // Watercolour (watercolour.js): pigment in linear light.
  const pigment = new PicturePass(PIGMENT_SHADER);
  const { detail: paintDetail, ...paintLook } = theme.paint;
  setUniforms(pigment.uniforms, paintLook);
  const paintView = { 'paint-pigment': 1, 'paint-edge': 2, 'paint-bleed': 3 }[debug] ?? 0;
  pigment.uniforms.view.value = paintView;
  const pigmentField = createPigmentField(renderer, pigment.uniforms, { detail: paintDetail });
  if (!off.has('pigment') && !clay) composer.addPass(pigment);
  // The sun rays join after the pigment (the user: the beams "still look brown"; the pigment's warm
  // wash tinted them): the glow reads their light and the finish adds it.
  const beams = rays?.beams ?? NO_BEAMS;
  // Glow on the bright parts (bloom.js), in linear light before the tone map. Not in the clay
  // theme or with off=bloom.
  const bloom = clay || off.has('bloom') ? null : createBloom({ step: Q.glowSteps === 'quarters' ? 4 : 2, beams });
  if (bloom) composer.addPass(bloom.pass);
  const finish = createFinish({ beams, glow: bloom?.glow ?? NO_GLOW, fabricMask: debug === 'fabric-mask' });
  // The fabrics keep most of their photo (theme.fabric; their material marks them with alpha 0).
  outline.material.uniforms.fabricKeep.value = pigment.uniforms.fabricKeep.value = theme.fabric.keep;
  outline.material.uniforms.fabricInk.value = theme.fabric.ink;
  composer.addPass(finish);
  // Anti-aliasing (SMAA) on the finished, encoded image, where its edge thresholds were set: it
  // smooths the 1 px ink lines and geometry edges, which otherwise crawl as the view turns.
  // off=aa leaves it out. The anti-aliasing setting (quality.js): on, off, or auto: skipped at a
  // pixel ratio of 2 or more (setSize), where the lines are 2 device pixels wide and SMAA took 8%
  // of the sharpness (34% of the fine detail) at 2x, measured (research/INTERIOR-NOTES.md,
  // "Sharpness").
  const smaa = off.has('aa') ? null : new SMAAPass();
  if (smaa) {
    // Switched off, it keeps its two buffers (edges and blend weights) at one pixel instead of a
    // full screen each; setSize sets enabled before it sizes the passes.
    const setSize = smaa.setSize.bind(smaa);
    smaa.setSize = (w, h) => (smaa.enabled ? setSize(w, h) : setSize(1, 1));
    composer.addPass(smaa);
  }

  // The outlines setting. Outlines off also skips the edge buffer (a second draw of the room).
  const lines = OUTLINES[Q.outlines];
  outline.setLines(inkPass && !!lines);
  for (const k in lines) outline.material.uniforms[k].value *= lines[k]; // of the theme's ink

  return {
    composer,
    outline,
    ao,
    inkPass,
    rays,
    bloom,
    takram,
    setPixelRatio: (ratio) => composer.setPixelRatio(ratio),
    /** Sizes every pass for a canvas of w x h CSS pixels at the renderer's pixel ratio. */
    setSize(w, h) {
      const px = renderer.getPixelRatio();
      if (smaa) smaa.enabled = Q.aa === 'on' || (Q.aa === 'auto' && px < 2);
      composer.setSize(w, h);
      outline.setSize(w, h, px);
      pigment.uniforms.resolution.value.set(w * px, h * px);
      pigment.uniforms.scale.value = px;
    },
    // The ink and pigment passes work before the tone map: they need the exposure to judge what
    // counts as a dark or a mid tone.
    setExposure(value) {
      finish.uniforms.toneMappingExposure.value = value;
      outline.material.uniforms.exposure.value = value / EXPOSURE.tuned; // its thresholds were tuned at that exposure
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
      if (inkPass) {
        outline.material.uniforms.tSceneDepth.value = composer.readBuffer.depthTexture;
        outline.render();
      }
      composer.render(dt);
    },
    /** A pass's name for the timed run (shared/perf.js). */
    passName: (pass) =>
      pass === pigment
        ? 'pigment'
        : pass === finish
          ? 'finish'
          : pass === smaa
            ? 'aa'
            : pass === ao
              ? 'ao'
              : pass === rays?.march
                ? 'rays'
                : pass === bloom?.pass
                  ? 'glow'
                  : pass === takram?.pass
                    ? 'takram'
                    : pass instanceof RenderPass
                      ? 'scene'
                      : 'ink',
    dispose() {
      ao?.dispose(); // GTAOPass's own targets and materials
      rays?.dispose();
      bloom?.pass.dispose();
      takram?.dispose();
      outline.dispose();
      for (const depth of inkDepths) depth.dispose();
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
