<script>
  // The menu's Graphics tab (quality.js): the preset, each setting, and the FPS and Debug switches. The
  // Debug switch (quality.js LIVE_DEBUG) decides how a change applies (the user, 2026-12-18: "for
  // the debug... it is supposed to be the one deciding if there is save and reload or not"):
  //   - off: the changes are a draft until Save, which keeps them and loads the page again;
  //   - on: each applies at once, a live one while the page runs, any other by loading the page
  //     again (marked "reloads"); a slider that rebuilds or reloads applies when it is let go.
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
  import Choices from './Choices.svelte';

  let { quality, drawn, showFps, debug, onapply, ontogglefps, ondebug } = $props();
  // Debug off: the draft, the saved settings until a control changes it.
  let draft = $state(null);
  // Debug on: a slider being dragged that rebuilds or reloads, shown here until it is let go.
  let dragging = $state(null);
  const shown = $derived(draft ?? (dragging ? { ...quality, ...dragging } : quality));
  const preset = $derived(presetOf(shown));
  const changed = $derived(!!draft && Object.keys(draft).some((k) => draft[k] !== quality[k]));
  const presets = $derived(presetNames(preset).map((value) => ({ value, label: PRESETS[value].label })));
  const set = (next) => (debug ? onapply(next) : (draft = next));
  // A slider's value as it moves: straight in (Debug off: the draft; on: a live one), else held until let go.
  const slide = (key, s, v) => (!debug || s.live ? set({ ...shown, [key]: v }) : (dragging = { [key]: v }));
  const release = (key, s, v) => {
    if (!debug || s.live) return;
    dragging = null;
    set({ ...quality, [key]: v });
  };
</script>

<Choices
  legend={preset === 'custom' ? 'Preset: your own' : 'Preset'}
  options={presets}
  value={preset}
  onpick={(name) => set(presetSettings(name))}
/>
<label>
  Show FPS
  <input type="checkbox" checked={showFps} onchange={(e) => ontogglefps(e.currentTarget.checked)} />
</label>
<div class="folds">
  <!-- The settings in their sections (quality.js GROUPS), each with its note. -->
  {#each GROUPS as g (g.label)}
    <details>
      <summary>{g.label}</summary>
      <div class="rows">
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
      </div>
    </details>
  {/each}
  <details>
    <summary>Debug</summary>
    <div class="rows">
      <label>
        <span>Debug<small>changes apply at once; uses more memory</small></span>
        <input type="checkbox" checked={debug} onchange={(e) => ondebug(e.currentTarget.checked)} />
      </label>
      <p class="note">
        Switching Debug loads the page again. With it on, the settings marked "reloads" load the page again when
        changed.
      </p>
      {#if drawn}
        <p class="note">Drawing {drawn.width} × {drawn.height} for a {drawn.cssWidth} × {drawn.cssHeight} window.</p>
      {/if}
    </div>
  </details>
</div>
{#if !debug}
  <!-- In sight at the foot of the tab from the first change on. -->
  <div class="save" class:changed>
    <div class="buttons">
      <button type="button" class="main" disabled={!changed} onclick={() => onapply($state.snapshot(draft))}>
        Save and reload
      </button>
      <button type="button" disabled={!changed} onclick={() => (draft = null)}>Cancel</button>
    </div>
    <p class="note">Changes apply when you press Save, which loads the page again.</p>
  </div>
{/if}

<style>
  .save.changed {
    position: sticky;
    bottom: -16px; /* the page's own padding (MenuPanel.svelte) */
    margin: 0 -16px -16px;
    padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
    border-top: 1px solid rgba(var(--cream-rgb), 0.25);
    background: var(--brown);
  }
</style>
