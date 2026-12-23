// The interior's post-processing (scene/index.js): the scene, the sun rays' march, takram's clouds,
// the ink, ambient occlusion, the watercolour pigment, the sun rays added in, the glow, the finish
// (tone map and grade) and anti-aliasing, in that order.

import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { createOutline } from '../style/toon.js';
import { PIGMENT_SHADER, FINISH_SHADER, createPigmentField } from './watercolour.js';
import { createAO } from './ao.js';
import { AO, LIVE_DEBUG, OUTLINES } from '../settings/quality.js';
import { EXPOSURE } from '../settings/exposure.js';
import { normaliseEffects } from '../settings/effects.js';
import * as THREE from 'three';
import { CARD_MASK_LAYER, SOFT_INK_LAYER } from '../shared/layers.js';
import { createAtlas, CELLS } from '../../vegetation/plants/bougainvillea/materials.js';
import { OUTSIDE_ALPHA } from '../style/mix.js';
import { RestylePass } from './restyle.js';
import { compileAhead } from '../shared/compileAhead.js';
import { createSunRays } from './sunRays.js';
import { createBloom } from './bloom.js';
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
 * in place).
 */
export function createPost(
  renderer,
  scene,
  camera,
  {
    theme,
    style = null,
    effects = null,
    outsideGrade = null,
    quality: Q,
    params,
    off,
    debug,
    clay,
    stage,
    seed,
    sun = null,
    sky = null,
  },
) {
  const num = (k) => (params.has(k) ? Number(params.get(k)) || 0 : null);

  const { color: ink, lineWidth, ...inkLook } = theme.ink;
  // The bougainvillea's leaf and bract cards mask the ink behind them by their atlas (a copy of it).
  const cardAtlas = createAtlas();
  const solid = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); // SOFT_INK_LAYER: masks everywhere it is drawn
  solid.needsUpdate = true;
  const outline = createOutline(renderer, scene, camera, {
    ink,
    lineWidth,
    mask: [
      { layer: CARD_MASK_LAYER, map: cardAtlas, cells: CELLS },
      { layer: SOFT_INK_LAYER, map: solid },
    ],
  });
  // The theme's ink, which the outlines setting (quality.js OUTLINES) scales. A theme's ink names only
  // what it changes, so another theme's starts from the shader's own numbers again.
  const inkOwn = Object.fromEntries(
    [...Object.keys(OUTLINES.full), 'split', 'strength', 'inkShade', 'splitTint'].map((k) => {
      const v = outline.material.uniforms[k].value;
      return [k, v?.toArray ? v.toArray() : v];
    }),
  );
  let inkBase = {};
  let [inkStrength, inkWidth] = [1, lineWidth];
  function setInk({ color, lineWidth: width, ...look }) {
    const u = outline.material.uniforms;
    u.ink.value.set(color);
    setUniforms(u, { ...inkOwn, ...look });
    inkBase = Object.fromEntries(Object.keys(OUTLINES.full).map((k) => [k, u[k].value]));
    [inkStrength, inkWidth] = [u.strength.value, width];
  }
  setInk({ color: ink, lineWidth, ...inkLook });
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // The sun rays (sunRays.js): beams in the room's air, worked out from the scene's depth right
  // after it is drawn, added in after the watercolour's pigment. Not with the Sun rays setting off
  // (quality.js sunRays), in the clay theme, the stage or with ?off=rays.
  // With LIVE_DEBUG (quality.js) they are made even when off, so the setting switches them live.
  const sunRays =
    sun && (LIVE_DEBUG || Q.sunRays !== 'off') && !clay && !stage && !off.has('rays')
      ? createSunRays(composer, camera, sun)
      : null;
  let raysAmount = 1; // the Look panel's Sun rays slider (effects/index.js)
  const showRays = () => sunRays?.setAmount(Q.sunRays === 'off' ? 0 : raysAmount);
  const rays = sunRays && { ...sunRays, setAmount: (a) => ((raysAmount = a), showRays()) };
  if (rays) composer.addPass(rays.march);
  // Takram's clouds and their rays (takramClouds.js), over the painted sky (`sky`, the dome). Not in
  // the clay theme, the stage, without the painted sky or with ?off=clouds. ?takramview=rays shows
  // the rays alone, ?takramview the clouds' shadow length.
  const takram =
    sun && sky?.material?.map && !clay && !stage && !off.has('clouds')
      ? createTakramClouds(renderer, composer, camera, sun, params.get('takramview'), Q.clouds, sky)
      : null;
  if (takram) {
    composer.addPass(takram.pass);
    // The clouds hide the ink of what is behind them (toon.js): the same uniforms, so it reads them as laid.
    const u = outline.material.uniforms;
    [u.tClouds, u.tCloudOut, u.cloudFade] = [takram.inkCover.tClouds, takram.inkCover.tOut, takram.inkCover.fade];
  }
  // Read the original scene depth before AO swaps the composer's colour buffers.
  // Rays and clouds already provide depth textures on most presets.
  const inkPass = !off.has('ink') && !clay;
  const inkDepths = [];
  if (inkPass) {
    for (const target of [composer.renderTarget1, composer.renderTarget2]) {
      if (!target.depthTexture) {
        target.depthTexture = new THREE.DepthTexture(target.width, target.height);
        inkDepths.push(target.depthTexture);
      }
    }
    composer.addPass(new ShaderPass(outline.material));
  }
  // Ambient occlusion (ao.js): darkens under the furniture and in the corners.
  // The AO setting (quality.js AO): full is at most one AO pixel a CSS pixel, half is half that a
  // side, auto is half while the view moves and full when it holds still, off skips the pass.
  // ?aores=k: the AO buffer at k times the drawing buffer; ?aosamples=n (debug,
  // research/INTERIOR-NOTES.md, passes p1 and p2).
  const aoRes = num('aores');
  const aoScale = (moving = false) =>
    aoRes ??
    (moving ? (AO.moving[Q.ao] ?? AO.scale[Q.ao]) : AO.scale[Q.ao]) * Math.min(1, 1 / renderer.getPixelRatio());
  const ao =
    off.has('ao') || stage
      ? null
      : createAO(scene, camera, theme.light.ao, {
          view: debug === 'ao',
          bufferScale: aoScale,
          samples: num('aosamples'),
        });
  if (ao) {
    composer.addPass(ao);
    // ao.js keepToSeen: the scene's own depth, so it is the same with the Outlines setting off.
    ao.sceneDepth = () => (inkPass ? outline.material.uniforms.tSceneDepth.value : null);
  }
  // Watercolour (watercolour.js): pigment in linear light, then the finish pass.
  const pigment = new ShaderPass(PIGMENT_SHADER);
  const finish = new ShaderPass(FINISH_SHADER);
  finish.material.toneMapped = false; // the shader tone-maps itself
  let { detail: paintDetail, ...paintLook } = theme.paint;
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
  let pigmentField = createPigmentField(renderer, pigment.uniforms, { detail: paintDetail });
  pigmentField.update(seed);
  if (!off.has('pigment') && !clay) composer.addPass(pigment);
  // The room's sun rays join after the pigment (the user: the beams "still look brown"; the
  // pigment's warm wash tinted them), before the glow and the tone map.
  if (rays) composer.addPass(rays.add);
  // Glow on the bright parts (bloom.js), in linear light before the tone map. Not in the clay
  // theme, the stage or ?off=bloom.
  // With LIVE_DEBUG (quality.js) both glows are made and the Glow setting picks one, live.
  const glowOf = (steps) => createBloom({ step: steps === 'quarters' ? 4 : 2 });
  const blooms =
    clay || stage || off.has('bloom')
      ? null
      : LIVE_DEBUG
        ? { halves: glowOf('halves'), quarters: glowOf('quarters') }
        : { [Q.glowSteps]: glowOf(Q.glowSteps) };
  for (const b of Object.values(blooms ?? {})) composer.addPass(b.pass);
  let glowAmount = 1; // the Look panel's Glow slider (effects/index.js)
  const showGlow = () => {
    for (const [k, b] of Object.entries(blooms ?? {})) b.setAmount(k === Q.glowSteps ? glowAmount : 0);
  };
  const bloom = blooms && {
    get pass() {
      return blooms[Q.glowSteps] ? blooms[Q.glowSteps].pass : Object.values(blooms)[0].pass;
    },
    setAmount: (a) => ((glowAmount = a), showGlow()),
    setExposure: (e) => Object.values(blooms).forEach((b) => b.setExposure(e)),
  };
  // No grade over the screen for now (the user, 2026-12-03: "i dont want a blanket grade on the
  // entire screen"): tone map and encode only. ?grade=on brings back the room's grade and the
  // outside's own (themes/outside.js grade).
  const gradeOn = params.get('grade') === 'on' && !off.has('grade');
  finish.uniforms.view.value = debug === 'fabric-mask' ? 2 : !gradeOn || paintView || clay ? 1 : 0; // 1: tone map and encode only, no grade; 2: the fabric mask
  // The fabrics keep most of their photo (theme.fabric; their material marks them with alpha 0).
  const setFabric = ({ keep, ink: share }) => {
    for (const u of [outline.material.uniforms, pigment.uniforms, finish.uniforms]) u.fabricKeep.value = keep;
    outline.material.uniforms.fabricInk.value = share;
  };
  setFabric(theme.fabric);
  composer.addPass(finish);
  // The style that repaints the finished picture (themes/styles.js), or null. Each is made when its
  // theme is first shown and kept, its buffers shrunk, so going back to it is at once.
  const restyles = new Map();
  let restyle = null;
  function styleOf(name) {
    if (!name || debug || off.has('restyle')) return null;
    if (!restyles.has(name)) restyles.set(name, new RestylePass(name));
    return restyles.get(name);
  }
  function setStyle(name) {
    const next = styleOf(name);
    if (next === restyle) return;
    if (restyle) {
      composer.removePass(restyle);
      restyle.rest();
    }
    restyle = next;
    finish.uniforms.keepMask.value = next ? 1 : 0;
    if (!next) return;
    next.set(sliders.styles[name]);
    next.setPixelRatio(renderer.getPixelRatio());
    composer.insertPass(next, composer.passes.indexOf(finish) + 1); // sized as it goes in
  }
  let sliders = effects ?? normaliseEffects(); // the Effects panel's (settings/effects.js)
  setStyle(style);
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
    outline.setLines(inkPass && (!!f || restyle?.guides)); // some styles read its buffers (craftLooks.js)
    if (f) for (const k in f) outline.material.uniforms[k].value = inkBase[k] * f[k];
    for (const [u, v] of overrides) u.value = v;
    if (ao) ao.enabled = Q.ao !== 'off' || aoRes !== null;
    showRays(); // Sun rays
    showGlow(); // Glow
    takram?.setMode(Q.clouds); // Clouds, between Every frame and Kept (Baked is made at load)
  }
  applyQuality();

  // The Effects panel's Ink lines and Watercolour wash, over the theme's own.
  function applyPaint() {
    const { lines, wash } = sliders.paint;
    outline.material.uniforms.strength.value = Math.min(1, inkStrength * lines);
    outline.setWidth(inkWidth * (1 + 0.9 * Math.max(lines - 1, 0)));
    for (const k of ['washVariation', 'granulation', 'edgeDarkening', 'bleed', 'shadowTintAmount'])
      pigment.uniforms[k].value = Math.min(1, (paintLook[k] ?? 0) * wash);
  }
  applyPaint();

  // The flood (flood/): joined only once it is switched on, before the glow so its light glows too.
  let water = null;
  const waterDepths = [];
  function addWater(pass) {
    water = pass;
    for (const target of [composer.renderTarget1, composer.renderTarget2]) {
      if (target.depthTexture) continue;
      target.depthTexture = new THREE.DepthTexture(target.width, target.height);
      waterDepths.push(target.depthTexture);
      target.dispose(); // made again, with it
    }
    const next = [...Object.values(blooms ?? {}).map((b) => b.pass), finish].map((q) => composer.passes.indexOf(q));
    composer.insertPass(pass, Math.min(...next.filter((i) => i >= 0)));
    composer.insertPass(pass.depth, 1); // right after the scene: later passes clear the buffer it is in
  }

  return {
    addWater,
    /** Compiles a theme's style (themes/index.js) in the background, before setTheme shows it. */
    async prepareStyle(name) {
      const next = styleOf(name);
      if (next && next !== restyle) {
        const { look, ...rest } = next.materials;
        await Promise.all([
          compileAhead(renderer, camera, Object.values(rest)),
          compileAhead(renderer, camera, [look], { screen: !smaa?.enabled }),
        ]);
        if (next.guides && inkPass) await outline.warm();
      }
    },
    /** Shows another theme's ink, wash, grade and style, while the page runs. */
    setTheme(next, name) {
      setInk(next.ink);
      setFabric(next.fabric);
      setUniforms(finish.uniforms, next.grade);
      ({ detail: paintDetail, ...paintLook } = next.paint);
      setUniforms(pigment.uniforms, paintLook);
      pigmentField = createPigmentField(renderer, pigment.uniforms, { detail: paintDetail });
      pigmentField.update(seed);
      setStyle(name);
      applyPaint();
      applyQuality();
    },
    /** The Effects panel's sliders (settings/effects.js): every style's, and the ink and wash. */
    setEffects(next) {
      sliders = next;
      for (const [name, pass] of restyles) if (pass === restyle) pass.set(next.styles[name]);
      applyPaint();
    },
    composer,
    outline,
    ao,
    inkPass,
    rays,
    bloom,
    takram,
    /** Whether the Sun rays setting is on (the dust in the beams goes with them: effects/index.js). */
    raysOn: () => Q.sunRays !== 'off',
    applyQuality,
    setPixelRatio: (ratio) => composer.setPixelRatio(ratio),
    /** Sizes every pass for a canvas of w x h CSS pixels at the renderer's pixel ratio. */
    setSize(w, h) {
      const px = renderer.getPixelRatio();
      if (smaa) smaa.enabled = params.get('aa') === '1' || Q.aa === 'on' || (Q.aa === 'auto' && px < 2);
      restyle?.setPixelRatio(px);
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
      outline.material.uniforms.exposure.value = value / EXPOSURE.tuned; // its thresholds were tuned at that exposure
      pigment.uniforms.exposure.value = value;
      bloom?.setExposure(value);
      renderer.toneMappingExposure = value;
    },
    /** The ink's hand and the wash stay on the room when the view turns (toon.js VIEW_FIELD). */
    setView() {
      outline.setView();
      pigmentField.setView(camera);
      restyle?.setView(camera);
    },
    render(dt) {
      if (inkPass) {
        outline.material.uniforms.tSceneDepth.value = composer.readBuffer.depthTexture;
        outline.render();
        const u = outline.material.uniforms;
        if (restyle?.guides) restyle.setGuides(u.tEdge.value, u.tDepth.value);
      }
      composer.render(dt);
    },
    /** A pass's name for the ?perf timings. */
    passName: (pass) =>
      pass === pigment
        ? 'pigment'
        : pass === finish
          ? 'finish'
          : pass === smaa
            ? 'aa'
            : pass === restyle
              ? 'restyle'
              : pass === water || pass === water?.depth
                ? 'flood'
                : pass === ao
                  ? 'ao'
                  : pass === rays?.march
                    ? 'rays'
                    : pass === rays?.add
                      ? 'rays-add'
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
      for (const b of Object.values(blooms ?? {})) b.pass.dispose();
      takram?.dispose();
      outline.dispose();
      for (const depth of [...inkDepths, ...waterDepths]) depth.dispose();
      cardAtlas.dispose();
      solid.dispose();
      pigment.dispose();
      pigmentField.dispose();
      finish.dispose();
      for (const pass of restyles.values()) pass.dispose();
      smaa?.dispose();
      composer.dispose();
    },
  };
}
