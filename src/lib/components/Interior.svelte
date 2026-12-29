<script>
  import { onMount } from 'svelte';
  import { createScene } from '../three/scene/index.js';
  import { loadQuality, loadShowFps, saveShowFps } from '../three/scene/settings/quality.js';
  import GraphicsPanel from './interior/GraphicsPanel.svelte';
  import MenuPanel from './interior/MenuPanel.svelte';
  import RoomPanel from './interior/RoomPanel.svelte';
  import TimePicker from './interior/TimePicker.svelte';
  import FabricPanel from './interior/FabricPanel.svelte';
  import { FABRIC_SHOWCASE } from '../showcase/index.js';
  import LookPanel from './interior/LookPanel.svelte';
  import { LOOK, pickTime, loadLook } from '../three/scene/settings/look.js';
  import { applySettings, settingsFile, settingsFromFile } from '../three/scene/settings/profile.js';
  import { loadReadyMade } from '../three/loadReadyMade.js';
  import { splashStep, painted, finishSplash } from '../utils/splash.js';

  let canvas;
  let shot = $state('seat');
  let ready = $state(false); // the loading screen goes: the buttons fade in with the window
  // A fabric's view shows its panel (showcase/fabrics.js) in place of the buttons at the bottom.
  const fabric = $derived(FABRIC_SHOWCASE.find((f) => f.shot === shot));
  let photos = $state({}); // how far each fabric's sharp photo is, by its place (house/fabricLoader.js onPhoto)
  let scene;
  // Graphics settings (quality.js), kept in this browser: a change loads the page again.
  let quality = $state(loadQuality());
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
    applySettings(change, { scene });
  }
  function applyLook(next, key) {
    changeSettings({ look: next, reloadMix: LOOK[key]?.reload });
  }

  // Export / Import (the Room tab's buttons): every Look and Graphics setting in one JSON file.
  // An imported file is read like the saved settings (look.js loadLook, quality.js normalise):
  // unknown or out-of-range values fall back to the defaults or the limits.
  const EXPORT_KEPT_MS = 60_000; // an iPhone asks before it saves the file
  function exportSettings() {
    const data = settingsFile({ look: $state.snapshot(look), quality: $state.snapshot(quality), showFps });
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
    // The loading screen is drawn first: building the room keeps the page busy.
    Promise.all([painted(), loadReadyMade()]).then(async () => {
      if (left) return;
      const made = await createScene(canvas, {
        quality: $state.snapshot(quality),
        lookSwitches: $state.snapshot(look),
        // The first frame holds even the loading bar still, so its words are drawn before it.
        onWarm() {
          splashStep('Drawing the first view…', 0.9, 0.2);
          return painted(200);
        },
        onReady() {
          ready = true;
          finishSplash();
        },
        onShot: (name) => (shot = name),
        onFabricPhoto: (place, state) => (photos[place] = state),
        onFrameRate: (r) => showFps && (frameRate = r),
      });
      if (left) return made.destroy();
      scene = made;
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
  <GraphicsPanel {quality} {showFps} onapply={(next) => changeSettings({ quality: next })} ontogglefps={toggleFps} />
{/snippet}

<div class="interior" class:ready>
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
    <FabricPanel
      {fabric}
      photo={photos[fabric.place]}
      onshot={(name) => scene?.setShot(name)}
      onbox={(rect) => scene?.setFloatBox(rect)}
      onretry={() => scene?.loadFabricPhoto(fabric.place)}
    />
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
  /* In with the window, once the view has stood empty (scene/stage/windowFirst.js BEFORE, FADE). */
  header,
  .dock {
    opacity: 0;
  }
  .ready > :is(header, .dock) {
    opacity: 1;
    transition: opacity 1.3s ease 0.8s;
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
