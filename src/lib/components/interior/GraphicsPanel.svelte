<script>
  // The Graphics panel (quality.js): the preset, each setting, and the FPS and Debug switches. The
  // Debug switch (quality.js LIVE_DEBUG) decides how a change applies (the user, 2026-12-18: "for
  // the debug... it is supposed to be the one deciding if there is save and reload or not"):
  //   - off: the changes are a draft until Save, which keeps them and loads the page again;
  //   - on: each applies at once, a live one while the page runs, any other by loading the page
  //     again (marked "reloads"); a slider that rebuilds or reloads applies when it is let go.
  import { fade } from 'svelte/transition';
  import {
    GROUPS,
    OPTIONS,
    PRESETS,
    SLIDERS,
    isLive,
    presetNames,
    presetOf,
    presetSettings,
  } from '../../three/scene/settings/quality.js';

  let { open, quality, drawn, showFps, debug, onapply, ontogglefps, ondebug } = $props();
  // Debug off: the draft, the saved settings until a control changes it.
  let draft = $state(null);
  // Debug on: a slider being dragged that rebuilds or reloads, shown here until it is let go.
  let dragging = $state(null);
  const shown = $derived(draft ?? (dragging ? { ...quality, ...dragging } : quality));
  const preset = $derived(presetOf(shown));
  const changed = $derived(!!draft && Object.keys(draft).some((k) => draft[k] !== quality[k]));
  const set = (next) => (debug ? onapply(next) : (draft = next));
  // A slider's value as it moves: straight in (Debug off: the draft; on: a live one), else held until let go.
  const slide = (key, s, v) => (!debug || s.live ? set({ ...shown, [key]: v }) : (dragging = { [key]: v }));
  const release = (key, s, v) => {
    if (!debug || s.live) return;
    dragging = null;
    set({ ...quality, [key]: v });
  };
</script>

{#if open}
  <section id="graphics" class="settings" aria-label="Graphics settings" transition:fade={{ duration: 150 }}>
    <label>
      Preset
      <select value={preset} onchange={(e) => set(presetSettings(e.currentTarget.value))}>
        {#each presetNames(preset) as name (name)}
          <option value={name}>{PRESETS[name].label}</option>
        {/each}
        {#if preset === 'custom'}<option value="custom" disabled>Custom</option>{/if}
      </select>
    </label>
    <!-- The settings in their sections (quality.js GROUPS), each with its note. -->
    {#each GROUPS as g (g.label)}
      <details class="group" open>
        <summary>{g.label}</summary>
        {#each g.keys as key (key)}
          {#if OPTIONS[key]}
            <label>
              <span>
                {OPTIONS[key].label}{#if debug && !isLive(key)}<small>reloads</small>{/if}
              </span>
              <select value={shown[key]} onchange={(e) => set({ ...shown, [key]: e.currentTarget.value })}>
                {#each Object.entries(OPTIONS[key].values) as [value, text] (value)}
                  <option {value}>{text}</option>
                {/each}
              </select>
            </label>
          {:else}
            {@const s = SLIDERS[key]}
            <label class="slider">
              <span>
                {s.label}
                <small>
                  {s.note(shown[key])}{#if debug && !isLive(key)}
                    · reloads{/if}
                </small>
              </span>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={shown[key]}
                oninput={(e) => slide(key, s, Number(e.currentTarget.value))}
                onchange={(e) => release(key, s, Number(e.currentTarget.value))}
              />
            </label>
          {/if}
        {/each}
        <p class="note">{g.note}</p>
      </details>
    {/each}
    {#if !debug}
      <div class="actions">
        <button type="button" disabled={!changed} onclick={() => onapply($state.snapshot(draft))}>
          Save and reload
        </button>
        <button type="button" disabled={!changed} onclick={() => (draft = null)}>Cancel</button>
      </div>
    {/if}
    <label>
      Show FPS
      <input type="checkbox" checked={showFps} onchange={(e) => ontogglefps(e.currentTarget.checked)} />
    </label>
    {#if drawn}
      <p class="note">Drawing {drawn.width} × {drawn.height} for a {drawn.cssWidth} × {drawn.cssHeight} window.</p>
    {/if}
    <label>
      <span>Debug<small>changes apply at once; uses more memory</small></span>
      <input type="checkbox" checked={debug} onchange={(e) => ondebug(e.currentTarget.checked)} />
    </label>
    <p class="note">
      {debug
        ? 'Debug: changes apply at once; the ones marked "reloads" load the page again.'
        : 'Changes apply when you press Save, which reloads the page.'} FPS: frames a second, and the time between frames.
      Switching Debug reloads the page.
    </p>
  </section>
{/if}

<style>
  /* The panel itself, its rows, checkboxes and note: app.css (.settings). */
  .settings select {
    min-width: 7.5em;
    padding: 4px 6px;
    border: 1px solid rgba(var(--cream-rgb), 0.5);
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .settings select:focus-visible {
    outline: 2px solid var(--cream);
    outline-offset: 2px;
  }
  .settings label span {
    display: grid;
    gap: 2px;
  }
  .slider input {
    flex: none;
    width: clamp(96px, 38%, 150px);
    margin: 0;
    accent-color: var(--cream);
    cursor: pointer;
  }
  .group {
    display: grid;
    gap: inherit;
    padding-top: 6px;
    border-top: 1px solid rgba(var(--cream-rgb), 0.25);
  }
  .group summary {
    font-weight: 600;
    cursor: pointer;
  }
  .actions {
    display: flex;
    gap: 8px;
  }
  .actions button {
    flex: 1;
    padding: 6px 8px;
    border: 1px solid rgba(var(--cream-rgb), 0.5);
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .actions button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .settings option {
    color: var(--brown);
  }
</style>
