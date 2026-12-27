<script>
  // The menu's Graphics tab (quality.js): the preset, each setting, and the FPS switch. The changes are a
  // draft until Save, which keeps them and loads the page again.
  import {
    GROUPS,
    OPTIONS,
    PRESETS,
    SLIDERS,
    changesOf,
    presetNames,
    presetSettings,
  } from '../../three/scene/settings/quality.js';
  import Choices from './Choices.svelte';

  let { quality, showFps, onapply, ontogglefps } = $props();
  let draft = $state(null); // the saved settings until a control changes it
  const shown = $derived(draft ?? quality);
  const own = $derived(Object.keys(changesOf(shown)).length > 0); // some settings are not the preset's
  const changed = $derived(!!draft && Object.keys(draft).some((k) => draft[k] !== quality[k]));
  const presets = $derived(presetNames(shown.preset).map((value) => ({ value, label: PRESETS[value].label })));
  const set = (key, value) => (draft = { ...shown, [key]: value });
</script>

<Choices
  legend={own ? `Preset: ${PRESETS[shown.preset].label}, changed` : 'Preset'}
  options={presets}
  value={shown.preset}
  onpick={(name) => (draft = presetSettings(name))}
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
              <span>{OPTIONS[key].label}</span>
              <select value={shown[key]} onchange={(e) => set(key, e.currentTarget.value)}>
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
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={shown[key]}
                oninput={(e) => set(key, Number(e.currentTarget.value))}
              />
            </label>
          {/if}
        {/each}
        <p class="note">{g.note}</p>
      </div>
    </details>
  {/each}
</div>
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
