<script>
  // The Graphics panel (quality.js): the preset, each setting, and the FPS switch. The settings are
  // changed here as a draft and applied by Save, which keeps them and loads the page again (the
  // user, 2026-12-15: "settings should only be on save then you apply then reload the page"): the
  // scene keeps nothing to change them while it runs.
  import { fade } from 'svelte/transition';
  import { GROUPS, OPTIONS, PRESETS, SLIDERS, presetOf, presetSettings } from '../../three/scene/settings/quality.js';

  let { open, quality, drawn, showFps, onapply, ontogglefps } = $props();
  // The draft: the saved settings until a control changes it.
  let draft = $state(null);
  const shown = $derived(draft ?? quality);
  const preset = $derived(presetOf(shown));
  const changed = $derived(!!draft && Object.keys(draft).some((k) => draft[k] !== quality[k]));
  const set = (next) => (draft = next);
</script>

{#if open}
  <section id="graphics" class="settings" aria-label="Graphics settings" transition:fade={{ duration: 150 }}>
    <label>
      Preset
      <select value={preset} onchange={(e) => set(presetSettings(e.currentTarget.value))}>
        {#each Object.entries(PRESETS) as [name, p] (name)}
          <option value={name}>{p.label}</option>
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
              {OPTIONS[key].label}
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
                <small>{s.note(shown[key])}</small>
              </span>
              <input type="range" min={s.min} max={s.max} step={s.step} value={shown[key]} oninput={(e) => set({ ...shown, [key]: Number(e.currentTarget.value) })} />
            </label>
          {/if}
        {/each}
        <p class="note">{g.note}</p>
      </details>
    {/each}
    <div class="actions">
      <button type="button" disabled={!changed} onclick={() => onapply($state.snapshot(draft))}>Save and reload</button>
      <button type="button" disabled={!changed} onclick={() => (draft = null)}>Cancel</button>
    </div>
    <label>
      Show FPS
      <input type="checkbox" checked={showFps} onchange={(e) => ontogglefps(e.currentTarget.checked)} />
    </label>
    {#if drawn}
      <p class="note">Drawing {drawn.width} × {drawn.height} for a {drawn.cssWidth} × {drawn.cssHeight} window.</p>
    {/if}
    <p class="note">Changes apply when you press Save, which reloads the page. FPS: frames a second, and the time between frames.</p>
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
