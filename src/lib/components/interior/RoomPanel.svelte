<script>
  // The menu's Room tab: every view (the seat, the window and the fabrics), the theme, the settings
  // file and the words about the room.
  import { FABRIC_SHOWCASE } from '../../showcase/index.js';
  import { THEMES, THEME_NAME, saveTheme } from '../../three/scene/themes/index.js';
  import Choices from './Choices.svelte';

  let { shot, onshot, onexport, onimport } = $props();
  let file = $state(); // the hidden file input, opened by the Import button

  const VIEWS = [
    { value: 'seat', label: 'From the seat' },
    { value: 'window', label: 'Out of the window' },
  ];
  const themes = Object.entries(THEMES).map(([value, { label }]) => ({ value, label }));
  // The theme (themes/index.js) is picked when the page loads: choosing another keeps it and reloads
  // the page, since every texture and material is built at load.
  function pickTheme(name) {
    if (name === THEME_NAME) return;
    saveTheme(name);
    window.location.reload();
  }
</script>

<Choices legend="View" options={VIEWS} value={shot} onpick={onshot} />

<div role="group" aria-labelledby="fabrics-title">
  <h3 id="fabrics-title">Fabrics</h3>
  <div class="fabrics">
    {#each FABRIC_SHOWCASE as f (f.shot)}
      <button type="button" aria-pressed={f.shot === shot} onclick={() => onshot(f.shot)}>
        {#if f.photo}<img src={f.photo} alt="" loading="lazy" />{/if}
        {f.title}
      </button>
    {/each}
  </div>
</div>

<div>
  <Choices legend="Theme" options={themes} value={THEME_NAME} onpick={pickTheme} />
  <p class="note">Another theme loads the page again.</p>
</div>

<div>
  <h3>Your settings</h3>
  <div class="buttons">
    <button type="button" onclick={onexport}>Export</button>
    <button type="button" onclick={() => file.click()}>Import</button>
    <input
      bind:this={file}
      type="file"
      accept=".json,application/json"
      aria-label="Settings file"
      hidden
      onchange={(e) => (onimport(e.currentTarget.files?.[0]), (e.currentTarget.value = ''))}
    />
  </div>
  <p class="note">Export keeps the Look and Graphics settings in a file; Import loads one.</p>
</div>

<div>
  <h3>About</h3>
  <p class="about">
    A hand-drawn style rendition of a sitting room in a Sarawak Malay house, after a reference photo, with the Sarawak
    River, the Darul Hana Bridge and the State Legislative Assembly building outside. Sizes and positions are estimated;
    it is not a real viewpoint.
  </p>
</div>

<style>
  h3 {
    margin: 0 0 8px;
    font-size: inherit;
    font-weight: 500;
  }
  .fabrics {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .fabrics button {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    padding: 4px 4px 8px;
    border: 1px solid rgba(var(--cream-rgb), 0.4);
    border-radius: 10px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 12px;
    line-height: 1.25;
    overflow-wrap: anywhere;
    cursor: pointer;
  }
  .fabrics button:hover {
    background: rgba(var(--cream-rgb), 0.12);
  }
  .fabrics [aria-pressed='true'] {
    border-color: var(--cream);
    box-shadow: inset 0 0 0 1px var(--cream);
  }
  .fabrics button:focus-visible {
    outline: 2px solid var(--cream);
    outline-offset: 2px;
  }
  img {
    width: 100%;
    height: 60px;
    object-fit: cover;
    border-radius: 7px;
  }
  .about {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
  }
</style>
