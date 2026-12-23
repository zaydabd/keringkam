<script>
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { createScene } from '../three/scene/index.js';
  import {
    loadQuality,
    loadShowFps,
    saveShowFps,
    loadWalk,
    saveWalk,
    saveDebug,
    LIVE_DEBUG,
  } from '../three/scene/settings/quality.js';
  import GraphicsPanel from './interior/GraphicsPanel.svelte';
  import ViewMenus from './interior/ViewMenus.svelte';
  import TimePicker from './interior/TimePicker.svelte';
  import FabricPanel from './interior/FabricPanel.svelte';
  import { FABRIC_SHOWCASE } from '../showcase/index.js';
  import LookPanel from './interior/LookPanel.svelte';
  import { LOOK, pickTime, loadLook } from '../three/scene/settings/look.js';
  import { applySettings, settingsFromFile, SETTINGS_FILE } from '../three/scene/settings/profile.js';
  import EffectsPanel from './interior/EffectsPanel.svelte';
  import { loadEffects, resetEffect, withEffect } from '../three/scene/settings/effects.js';
  import { THEME_NAME, DEFAULT_THEME } from '../three/scene/themes/index.js';
  import { keepOption, reloadWithOption } from '../utils/urlOptions.js';

  let canvas;
  let ready = $state(false);
  let shot = $state('seat');
  // A fabric's view shows its panel (showcase/fabrics.js) in place of the view menus and the credit.
  const fabric = $derived(FABRIC_SHOWCASE.find((f) => f.shot === shot));
  let scene;
  // Graphics settings (quality.js), kept in this browser. Each change shows at once: the live ones
  // while the page runs, the rest by loading the page again (applyQuality).
  const initialQuality = loadQuality();
  let quality = $state(initialQuality);
  let settingsOpen = $state(false);
  let drawn = $state(null);
  // The frame-rate counter beside the Graphics button: a switch in the panel, kept in this browser.
  let showFps = $state(loadShowFps());
  let frameRate = $state(null);
  function toggleFps(on) {
    showFps = on;
    saveShowFps(on);
    if (!on) frameRate = null;
  }
  // Walking with WASD and the arrow keys: the Walk button beside Graphics, kept in this browser.
  let walking = $state(loadWalk());
  function toggleWalk() {
    walking = !walking;
    saveWalk(walking);
    scene?.setWalk(walking);
  }
  // The river comes in (scene/flood/): always starts off.
  let flooded = $state(false);
  function toggleFlood() {
    flooded = !flooded;
    scene?.setFlood(flooded);
  }
  // The Look panel (scene/settings/look.js): the outside's colour mix, shadows, bounce and tones, kept in this
  // browser. The mix changes colours once, at load, so it reloads (dropping any ?mix= in the address).
  let look = $state(loadLook());
  let lookOpen = $state(false);
  // The Effects panel (scene/settings/effects.js): the flood, the theme's shader and the room's light,
  // all changed while the page runs and kept in this browser.
  let effects = $state.raw(loadEffects());
  let effectsOpen = $state(false);
  // The theme (?theme=, themes/index.js) changes while the page runs too, but for the clay one.
  let theme = $state(THEME_NAME);
  function pickTheme(name) {
    const option = name === DEFAULT_THEME ? null : name;
    if (!scene || scene.setTheme(name).reload) return reloadWithOption('theme', option);
    theme = name;
    keepOption('theme', option);
  }
  // One panel at a time.
  function openPanel(name) {
    [lookOpen, effectsOpen, settingsOpen] = [
      name === 'look' && !lookOpen,
      name === 'effects' && !effectsOpen,
      name === 'graphics' && !settingsOpen,
    ];
    menuOpen = false;
  }
  // Phones: Walk, Look, Effects and Graphics fold into one Menu button, so the top keeps clear.
  let menuOpen = $state(false);
  // Phones: the words about the room fold into an "About" button.
  let aboutOpen = $state(false);
  function changeSettings(change) {
    if (change.look) look = change.look;
    if (change.quality) quality = change.quality;
    if (change.effects) effects = change.effects;
    applySettings(change, { scene, liveDebug: LIVE_DEBUG });
  }
  function applyLook(next, key) {
    changeSettings({ look: next, reloadMix: LOOK[key]?.reload });
  }
  // A Graphics panel change. With the Debug switch on (quality.js LIVE_DEBUG) it is shown at once:
  // the scene changes the live settings itself, and for any other the page loads again with them.
  // Off, this is the panel's Save and reload: kept, and the page loads again with them.
  function applyQuality(next) {
    changeSettings({ quality: next });
  }

  // Export / Import (the Look panel's buttons): every Look and Graphics setting in one JSON file.
  // An imported file is read like the saved settings (look.js loadLook, quality.js normalise):
  // unknown or out-of-range values fall back to the defaults or the limits.
  function exportSettings() {
    const data = {
      ...SETTINGS_FILE,
      look: $state.snapshot(look),
      graphics: $state.snapshot(quality),
      effects,
      showFps,
      walk: walking,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'keringkam-settings.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importSettings(file) {
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      data = null;
    }
    const change = settingsFromFile(data, { look, quality, effects });
    if (!change) {
      alert('That file is not a Keringkam settings file.');
      return;
    }
    if (typeof data.showFps === 'boolean') toggleFps(data.showFps);
    if (typeof data.walk === 'boolean' && data.walk !== walking) toggleWalk();
    changeSettings(change);
  }

  onMount(() => {
    scene = createScene(canvas, {
      quality: $state.snapshot(quality),
      lookSwitches: $state.snapshot(look),
      effectSettings: effects,
      onReady: () => (ready = true),
      onFlood: (on) => (flooded = on),
      onShot: (name) => (shot = name),
      onResolution: (r) => (drawn = r),
      onFrameRate: (r) => showFps && (frameRate = r),
    });
    shot = scene.getShot();
    scene.setWalk(walking);
    return () => scene.destroy();
  });
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && openPanel(null)} />

<div class="interior">
  <canvas bind:this={canvas}></canvas>

  <header>
    <a class="mark" href="#/">Keringkam</a>
    <button
      class="settings-toggle menu"
      type="button"
      aria-expanded={menuOpen}
      aria-controls="tools"
      onclick={() => (menuOpen = !menuOpen)}
    >
      {menuOpen ? 'Close' : 'Menu'}
    </button>
    <div class="tools" id="tools" class:open={menuOpen}>
      {#if showFps && frameRate}
        <span class="fps" aria-hidden="true">{frameRate.fps} fps · {frameRate.ms} ms</span>
      {/if}
      <button
        class="settings-toggle walk"
        type="button"
        aria-pressed={flooded}
        title="The Sarawak River rises through the windows and fills the room"
        onclick={toggleFlood}
      >
        {flooded ? 'Let the river out' : 'Let the river in'}
      </button>
      <button
        class="settings-toggle walk"
        type="button"
        aria-pressed={walking}
        title="Move with W A S D or the arrow keys; Shift is faster"
        onclick={toggleWalk}
      >
        Walk: {walking ? 'on' : 'off'}
      </button>
      <button
        class="settings-toggle"
        type="button"
        aria-expanded={lookOpen}
        aria-controls="look"
        onclick={() => openPanel('look')}
      >
        Look
      </button>
      <button
        class="settings-toggle"
        type="button"
        aria-expanded={effectsOpen}
        aria-controls="effects"
        onclick={() => openPanel('effects')}
      >
        Effects
      </button>
      <button
        class="settings-toggle"
        type="button"
        aria-expanded={settingsOpen}
        aria-controls="graphics"
        onclick={() => openPanel('graphics')}
      >
        Graphics
      </button>
    </div>
  </header>

  <LookPanel open={lookOpen} {look} onchange={applyLook} onexport={exportSettings} onimport={importSettings} />

  <EffectsPanel
    open={effectsOpen}
    {effects}
    {theme}
    {flooded}
    lit={initialQuality.roomLight === 'on' && initialQuality.floorMirror === 'on'}
    onchange={(part, key, value) => changeSettings({ effects: withEffect(effects, part, key, value) })}
    onreset={(part) => changeSettings({ effects: resetEffect(effects, part) })}
    ontheme={pickTheme}
    onflood={toggleFlood}
    onclose={() => openPanel(null)}
  />

  <GraphicsPanel
    open={settingsOpen}
    {quality}
    {drawn}
    {showFps}
    debug={LIVE_DEBUG}
    onapply={applyQuality}
    ontogglefps={toggleFps}
    ondebug={(on) => (saveDebug(on), reloadWithOption('live', null))}
  />

  {#if fabric}
    <FabricPanel {fabric} onshot={(name) => scene?.setShot(name)} onbox={(rect) => scene?.setFloatBox(rect)} />
  {:else}
    <ViewMenus {shot} {theme} onshot={(name) => scene?.setShot(name)} ontheme={pickTheme} />
    <!-- Out of the window: the time of day. On phones the open About card takes its place. -->
    {#if shot === 'window' && !aboutOpen}
      <TimePicker hour={look.hour} onpick={(name) => applyLook(pickTime(look, name), 'hour')} />
    {/if}

    <button
      class="settings-toggle about"
      type="button"
      aria-expanded={aboutOpen}
      aria-controls="credit"
      onclick={() => (aboutOpen = !aboutOpen)}
    >
      {aboutOpen ? 'Close' : 'About'}
    </button>
    <p class="credit" id="credit" class:open={aboutOpen}>
      A hand-drawn style rendition of a sitting room in a Sarawak Malay house, after a reference photo, with the Sarawak
      River, the Darul Hana Bridge and the State Legislative Assembly building outside. Sizes and positions are
      estimated; it is not a real viewpoint.
    </p>
  {/if}

  {#if !ready}
    <div class="veil" out:fade={{ duration: 1200 }}><span>Keringkam</span></div>
  {/if}
</div>

<style>
  .interior {
    position: fixed;
    inset: 0;
    background: var(--paper);
    color: var(--brown);
    font-family: var(--soft);
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }
  header {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 24px 32px;
    /* cream on the dark roof */
    color: var(--cream);
    text-shadow: 0 1px 6px rgba(40, 22, 12, 0.7);
  }
  a {
    color: inherit;
    text-decoration: none;
  }
  a:focus-visible {
    outline: 1px solid currentColor;
    outline-offset: 4px;
  }
  .mark {
    font-family: var(--serif);
    font-size: 26px;
  }
  .tools {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .walk[aria-pressed='true'] {
    background: rgba(var(--cream-rgb), 0.9);
    color: var(--brown);
  }
  .fps {
    padding: 6px 12px;
    border-radius: 999px;
    background: var(--panel);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    text-shadow: none;
    white-space: nowrap;
  }
  .settings-toggle {
    padding: 6px 14px;
    border: 1px solid rgba(var(--cream-rgb), 0.7);
    border-radius: 999px;
    background: var(--panel);
    color: inherit;
    font: inherit;
    font-size: 13px;
    letter-spacing: 0.04em;
    text-shadow: none;
    cursor: pointer;
  }
  .walk[aria-pressed='true']:hover {
    background: var(--cream);
  }
  .settings-toggle:not([aria-pressed='true']):hover,
  .settings-toggle[aria-expanded='true'] {
    background: var(--panel-hover);
  }
  .settings-toggle:focus-visible {
    outline: 2px solid var(--cream);
    outline-offset: 3px;
  }
  .credit {
    position: absolute;
    left: 32px;
    right: 32px;
    bottom: 20px;
    margin: 0;
    font-size: 11px;
    color: var(--cream);
    text-shadow: 0 1px 4px rgba(40, 22, 12, 0.85);
    opacity: 0.9;
  }
  .menu,
  .about {
    display: none;
  }
  .veil {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: var(--paper);
  }
  .veil span {
    font-family: var(--serif);
    font-size: clamp(36px, 6vw, 72px);
  }
  @media (max-width: 700px) {
    header {
      padding: 14px 12px;
      align-items: center;
    }
    .mark {
      font-size: 22px;
    }
    .tools {
      gap: 6px;
    }
    .settings-toggle {
      padding: 6px 10px;
    }
    .fps {
      display: none;
    }
    .menu {
      display: block;
    }
    /* the buttons open below Menu, one under another */
    .tools {
      position: absolute;
      top: 58px;
      right: var(--phone-edge);
      flex-direction: column;
      align-items: stretch;
      gap: 8px;
    }
    .tools:not(.open) {
      display: none;
    }
    .tools .settings-toggle {
      padding: 10px 18px;
      background: var(--panel-hover);
      font-size: 14px;
    }
    .settings-toggle.about {
      display: block;
      color: var(--cream);
      border-color: rgba(var(--cream-rgb), 0.7);
      position: absolute;
      left: var(--phone-edge);
      bottom: calc(var(--phone-edge) + env(safe-area-inset-bottom));
    }
    .credit {
      left: var(--phone-edge);
      right: var(--phone-edge);
      bottom: calc(
        var(--phone-edge) + 3 * var(--phone-row) + env(safe-area-inset-bottom)
      ); /* above the view buttons (ViewMenus.svelte) */
      padding: 12px 14px;
      border-radius: 12px;
      background: var(--panel-hover);
      font-size: 12px;
      line-height: 1.45;
      text-shadow: none;
    }
    .credit:not(.open) {
      display: none;
    }
  }
</style>
