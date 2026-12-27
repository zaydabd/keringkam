<script>
  import { onMount } from 'svelte';
  import { createScene } from '../three/scene/index.js';
  import { loadQuality, loadShowFps, saveShowFps, saveDebug, LIVE_DEBUG } from '../three/scene/settings/quality.js';
  import GraphicsPanel from './interior/GraphicsPanel.svelte';
  import MenuPanel from './interior/MenuPanel.svelte';
  import RoomPanel from './interior/RoomPanel.svelte';
  import TimePicker from './interior/TimePicker.svelte';
  import FabricPanel from './interior/FabricPanel.svelte';
  import { FABRIC_SHOWCASE } from '../showcase/index.js';
  import LookPanel from './interior/LookPanel.svelte';
  import { LOOK, pickTime, loadLook } from '../three/scene/settings/look.js';
  import { applySettings, settingsFromFile, SETTINGS_FILE } from '../three/scene/settings/profile.js';
  import { loadReadyMade } from '../three/loadReadyMade.js';
  import { splashStep, painted, finishSplash } from '../utils/splash.js';

  let canvas;
  let shot = $state('seat');
  // A fabric's view shows its panel (showcase/fabrics.js) in place of the buttons at the bottom.
  const fabric = $derived(FABRIC_SHOWCASE.find((f) => f.shot === shot));
  let scene;
  // Graphics settings (quality.js), kept in this browser. Each change shows at once: the live ones
  // while the page runs, the rest by loading the page again (applyQuality).
  const initialQuality = loadQuality();
  let quality = $state(initialQuality);
  let drawn = $state(null);
  // The frame-rate counter beside the Menu button: a switch in the panel, kept in this browser.
  let showFps = $state(loadShowFps());
  let frameRate = $state(null);
  function toggleFps(on) {
    showFps = on;
    saveShowFps(on);
    if (!on) frameRate = null;
  }
  // The Look panel (scene/settings/look.js): the outside's colour mix, shadows, bounce and tones, kept in this
  // browser. The mix changes colours once, at load, so it reloads.
  let look = $state(loadLook());
  // The menu (MenuPanel.svelte), and the tab it shows: the one last open, or Room from the Fabrics button.
  let menuOpen = $state(false);
  let tab = $state('room');
  function goTo(name) {
    menuOpen = false;
    scene?.setShot(name);
  }
  function changeSettings(change) {
    if (change.look) look = change.look;
    if (change.quality) quality = change.quality;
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

  // Export / Import (the Room tab's buttons): every Look and Graphics setting in one JSON file.
  // An imported file is read like the saved settings (look.js loadLook, quality.js normalise):
  // unknown or out-of-range values fall back to the defaults or the limits.
  const EXPORT_KEPT_MS = 60_000; // an iPhone asks before it saves the file
  function exportSettings() {
    const data = {
      ...SETTINGS_FILE,
      look: $state.snapshot(look),
      graphics: $state.snapshot(quality),
      showFps,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'keringkam-settings.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), EXPORT_KEPT_MS);
  }
  async function importSettings(file) {
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      data = null;
    }
    const change = settingsFromFile(data, { look, quality });
    if (!change) {
      alert('That file is not a Keringkam settings file.');
      return;
    }
    if (typeof data.showFps === 'boolean') toggleFps(data.showFps);
    changeSettings(change);
  }

  onMount(() => {
    let left = false;
    splashStep('Building the room…', 0.5, 6);
    // Building holds the page up, so the loading screen is drawn first.
    Promise.all([painted(), loadReadyMade()]).then(() => {
      if (left) return;
      scene = createScene(canvas, {
        quality: $state.snapshot(quality),
        lookSwitches: $state.snapshot(look),
        // The first frame holds even the loading bar still, so its words are drawn before it.
        onWarm() {
          splashStep('Drawing the first view…', 0.9, 0.2);
          return painted(200);
        },
        onReady() {
          finishSplash();
        },
        onShot: (name) => (shot = name),
        onResolution: (r) => (drawn = r),
        onFrameRate: (r) => showFps && (frameRate = r),
      });
      shot = scene.getShot();
      splashStep('Adding the light and fabrics…', 0.75, 5);
    });
    return () => {
      left = true;
      scene?.destroy();
    };
  });
</script>

{#snippet room()}
  <RoomPanel {shot} onshot={goTo} onexport={exportSettings} onimport={importSettings} />
{/snippet}
{#snippet lookTab()}
  <LookPanel {look} onchange={applyLook} />
{/snippet}
{#snippet graphics()}
  <GraphicsPanel
    {quality}
    {drawn}
    {showFps}
    debug={LIVE_DEBUG}
    onapply={applyQuality}
    ontogglefps={toggleFps}
    ondebug={(on) => (saveDebug(on), window.location.reload())}
  />
{/snippet}

<div class="interior">
  <canvas bind:this={canvas}></canvas>

  <header>
    <a class="mark" href="#/">Keringkam</a>
    <div class="tools">
      {#if showFps && frameRate}
        <span class="fps" aria-hidden="true">{frameRate.fps} fps · {frameRate.ms} ms</span>
      {/if}
      <button
        class="pill"
        type="button"
        aria-expanded={menuOpen}
        aria-controls="menu"
        onclick={() => (menuOpen = true)}
      >
        Menu
      </button>
    </div>
  </header>

  {#if fabric}
    <FabricPanel {fabric} onshot={(name) => scene?.setShot(name)} onbox={(rect) => scene?.setFloatBox(rect)} />
  {:else}
    <div class="dock" class:behind={menuOpen}>
      <button class="pill" type="button" onclick={() => ((tab = 'room'), (menuOpen = true))}>Fabrics</button>
      <!-- Out of the window: the time of day. -->
      {#if shot === 'window'}
        <div class="time">
          <TimePicker hour={look.hour} onpick={(name) => applyLook(pickTime(look, name), 'hour')} />
        </div>
      {/if}
      <button class="pill view" type="button" onclick={() => goTo(shot === 'seat' ? 'window' : 'seat')}>
        {shot === 'seat' ? 'Look out of the window' : 'Back to the seat'}
      </button>
    </div>
  {/if}

  <MenuPanel
    open={menuOpen}
    bind:tab
    tabs={[
      { id: 'room', label: 'Room', body: room },
      { id: 'look', label: 'Look', body: lookTab },
      { id: 'graphics', label: 'Graphics', body: graphics },
    ]}
    onclose={() => (menuOpen = false)}
  />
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
    touch-action: none; /* the picture stands still: no scroll or pinch on it */
  }
  header {
    position: absolute;
    top: var(--room-top);
    left: var(--room-left);
    right: var(--room-right);
    display: flex;
    justify-content: space-between;
    align-items: center;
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
  .fps {
    padding: 6px 12px;
    border-radius: 999px;
    background: var(--panel);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    text-shadow: none;
    white-space: nowrap;
  }
  .pill {
    min-height: max(40px, var(--touch));
    padding: 6px 18px;
    border: 1px solid rgba(var(--cream-rgb), 0.7);
    border-radius: 999px;
    background: var(--panel);
    color: var(--cream);
    font: inherit;
    font-size: 14px;
    letter-spacing: 0.04em;
    white-space: nowrap;
    cursor: pointer;
  }
  .pill:hover {
    background: var(--panel-hover);
  }
  .pill:focus-visible {
    outline: 2px solid var(--cream);
    outline-offset: 3px;
  }
  /* The buttons along the bottom: Fabrics at the left, the time of day in the middle, the view at the right. */
  .dock {
    position: absolute;
    left: var(--room-left);
    right: var(--room-right);
    bottom: var(--room-bottom);
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    gap: 12px;
    align-items: end;
    justify-items: start;
    pointer-events: none; /* the picture shows between them: a press there closes the menu */
  }
  .dock > * {
    pointer-events: auto;
  }
  .time {
    grid-column: 2;
  }
  .view {
    grid-column: 3;
    justify-self: end;
  }
  /* A narrow screen: the times in a row of their own above the two buttons. */
  @media (max-width: 760px) {
    .dock {
      grid-template-columns: auto 1fr;
    }
    .time {
      grid-area: 1 / 1 / 2 / 3;
      justify-self: stretch;
    }
    .view {
      grid-column: 2;
    }
  }
  /* The open menu reaches over them (MenuPanel.svelte). */
  @media (max-width: 1100px) {
    .behind {
      visibility: hidden;
    }
  }
</style>
