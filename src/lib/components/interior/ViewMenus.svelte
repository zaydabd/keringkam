<script>
  // The view controls at the bottom right: the seat/window button, the list of every view and the
  // theme picker. A fabric's view shows its own panel instead (FabricPanel.svelte).
  import { FABRIC_VIEWS } from '../../three/scene/index.js';
  import { THEMES, THEME_NAME, DEFAULT_THEME } from '../../three/scene/themes/index.js';
  import { reloadWithOption } from '../../utils/urlOptions.js';

  let { shot, onshot } = $props();

  // The theme (?theme=, themes/index.js) is picked when the page loads: choosing another reloads
  // the page, since every texture and material is built at load.
  const pickTheme = (name) => reloadWithOption('theme', name === DEFAULT_THEME ? null : name);
</script>

<button class="shot" type="button" onclick={() => onshot(shot === 'seat' ? 'window' : 'seat')}>
  {shot === 'seat' ? 'Look out of the window' : 'Back to the seat'}
</button>

<!-- Every view: the seat, the window and the six fabrics. A native list, so it works with the keyboard. -->
<label class="shot fabrics">
  Fabrics
  <select value={shot} onchange={(e) => onshot(e.currentTarget.value)}>
    <option value="seat">Back to the seat</option>
    <option value="window">Look out of the window</option>
    <optgroup label="Fabrics">
      {#each FABRIC_VIEWS as v (v.shot)}
        <option value={v.shot}>{v.label}: {v.fabric}</option>
      {/each}
    </optgroup>
  </select>
</label>

<label class="shot theme">
  Theme
  <select value={THEME_NAME} onchange={(e) => pickTheme(e.currentTarget.value)}>
    {#each Object.entries(THEMES) as [name, theme] (name)}
      <option value={name}>{theme.label}</option>
    {/each}
  </select>
</label>

<style>
  .shot {
    position: absolute;
    right: 32px;
    bottom: 64px;
    padding: 10px 18px;
    border: 1px solid rgba(var(--cream-rgb), 0.7);
    border-radius: 999px;
    background: var(--panel);
    color: var(--cream);
    font: inherit;
    font-size: 13px;
    letter-spacing: 0.04em;
    cursor: pointer;
  }
  .shot:hover {
    background: var(--panel-hover);
  }
  .theme {
    bottom: 160px;
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .fabrics {
    bottom: 112px;
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .fabrics select {
    max-width: 16em;
  }
  .theme select,
  .fabrics select {
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .theme option,
  .fabrics option,
  .fabrics optgroup {
    color: var(--brown); /* the open list is drawn by the browser, on a light background */
  }
  .theme:focus-within,
  .fabrics:focus-within {
    outline: 2px solid var(--cream);
    outline-offset: 3px;
  }
  .shot:focus-visible {
    outline: 2px solid var(--cream);
    outline-offset: 3px;
  }
  /* Phones: the three in a short stack at the bottom right, beside the About button
     (Interior.svelte), smaller, and clear of the phone's own bar (safe-area). */
  @media (max-width: 700px) {
    .shot {
      right: var(--phone-edge);
      bottom: calc(var(--phone-edge) + env(safe-area-inset-bottom));
      padding: 10px 14px;
    }
    .fabrics {
      bottom: calc(var(--phone-edge) + var(--phone-row) + env(safe-area-inset-bottom));
    }
    .fabrics select {
      max-width: 9em;
    }
    .theme {
      bottom: calc(var(--phone-edge) + 2 * var(--phone-row) + env(safe-area-inset-bottom));
    }
  }
</style>
