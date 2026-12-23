<script>
  // The Effects panel (scene/settings/effects.js): the theme and the river at the top, then their
  // sliders and the room light's, one section open at a time. Everything changes while you look (the user, 2026-12-23: "for this we
  // need a ui to change things"). On a phone it is a sheet over the lower half, so the room shows.
  import { fade } from 'svelte/transition';
  import {
    FLOOD_SET,
    PAINT_SET,
    ROOM_SET,
    STYLE_SET,
    WATER_COLOURS,
    effectChanged,
  } from '../../three/scene/settings/effects.js';
  import { THEMES, switchesLive } from '../../three/scene/themes/index.js';

  let { open, effects, theme, flooded, lit, onchange, onreset, ontheme, onflood, onclose } = $props();
  const style = $derived(THEMES[theme].style ?? null);
  const names = Object.keys(THEMES);
  // The arrows beside the list go round the themes that change at once.
  function turn(by) {
    const live = names.filter((n) => switchesLive(theme, n));
    if (live.length) ontheme(live[(live.indexOf(theme) + by + live.length) % live.length]);
  }
</script>

{#snippet rows(part, set, values)}
  {#each Object.entries(set) as [key, s] (key)}
    {#if typeof s.start === 'boolean'}
      <label>
        <span>{s.label}<small>{s.note}</small></span>
        <input type="checkbox" checked={values[key]} onchange={(e) => onchange(part, key, e.currentTarget.checked)} />
      </label>
    {:else}
      <label class="slider">
        <span>{s.label}<small>{s.note(values[key])}</small></span>
        <input
          type="range"
          min={s.min}
          max={s.max}
          step={s.step}
          value={values[key]}
          oninput={(e) => onchange(part, key, Number(e.currentTarget.value))}
        />
      </label>
    {/if}
  {/each}
{/snippet}

{#snippet reset(part, what)}
  <button type="button" class="wide" disabled={!effectChanged(effects, part)} onclick={() => onreset(part)}>
    Reset {what}
  </button>
{/snippet}

{#if open}
  <section id="effects" class="settings sheet" aria-label="Effects" transition:fade={{ duration: 150 }}>
    <div class="top">
      <div class="pick">
        <button type="button" aria-label="The theme before" onclick={() => turn(-1)}>‹</button>
        <select aria-label="Theme" value={theme} onchange={(e) => ontheme(e.currentTarget.value)}>
          {#each names as name (name)}
            <option value={name}>{THEMES[name].label}{switchesLive(theme, name) ? '' : ' (reloads)'}</option>
          {/each}
        </select>
        <button type="button" aria-label="The next theme" onclick={() => turn(1)}>›</button>
      </div>
      <button type="button" class="wide" aria-pressed={flooded} onclick={onflood}>
        {flooded ? 'Let the river out' : 'Let the river in'}
      </button>
      <button type="button" class="close" onclick={onclose}>Close</button>
    </div>

    <details class="group" name="effects" open={!style}>
      <summary>River in the room</summary>
      <div class="rows">
        <fieldset>
          <legend>Water <small>{WATER_COLOURS[effects.flood.colour].label}</small></legend>
          <div class="chips">
            {#each Object.entries(WATER_COLOURS) as [name, c] (name)}
              <label class="chip" title={c.label}>
                <input
                  type="radio"
                  name="water"
                  value={name}
                  checked={effects.flood.colour === name}
                  aria-label={c.label}
                  onchange={() => onchange('flood', 'colour', name)}
                />
                <i style:background={c.chip}></i>
              </label>
            {/each}
          </div>
        </fieldset>
        {@render rows('flood', FLOOD_SET, effects.flood)}
        {@render reset('flood', 'the river')}
      </div>
    </details>

    <details class="group" name="effects" open={!!style}>
      <summary>{style ? `Shader: ${THEMES[theme].label}` : 'Ink and wash'}</summary>
      <div class="rows">
        {#if style}
          {@render rows(style, STYLE_SET[style], effects.styles[style])}
          {@render reset(style, 'this shader')}
        {/if}
        {@render rows('paint', PAINT_SET, effects.paint)}
        {@render reset('paint', 'ink and wash')}
      </div>
    </details>

    <details class="group" name="effects">
      <summary>Room light</summary>
      <div class="rows">
        {#if !lit}
          <p class="note">These show with Room light on Full and Floor reflection on (Graphics).</p>
        {/if}
        {@render rows('room', ROOM_SET, effects.room)}
        {@render reset('room', 'the light')}
      </div>
    </details>
    <p class="note">Everything here changes at once and is kept in this browser.</p>
  </section>
{/if}

<style>
  /* The panel itself, its rows, checkboxes and note: app.css (.settings). */
  .settings label > span {
    display: grid;
    gap: 2px;
  }
  .settings small {
    font-size: 11px;
    font-weight: 400;
    opacity: 0.8;
  }
  .slider input {
    flex: none;
    width: clamp(96px, 38%, 150px);
    margin: 0;
    accent-color: var(--cream);
    cursor: pointer;
  }
  .group summary {
    cursor: pointer;
    font-weight: 600;
    padding: 2px 0;
  }
  .group {
    border-top: 1px solid rgba(var(--cream-rgb), 0.25);
    padding-top: 8px;
  }
  .group .rows {
    display: grid;
    gap: 10px;
    padding: 8px 0 4px;
  }
  button {
    padding: 6px 12px;
    border: 1px solid rgba(var(--cream-rgb), 0.6);
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  button:hover:enabled {
    background: rgba(var(--cream-rgb), 0.15);
  }
  button[aria-pressed='true'],
  button[aria-pressed='true']:hover:enabled {
    background: rgba(var(--cream-rgb), 0.9);
    color: var(--brown);
  }
  button:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--cream);
    outline-offset: 2px;
  }
  .top,
  .pick {
    display: flex;
    gap: 8px;
  }
  .top {
    flex-wrap: wrap;
  }
  .pick {
    flex: 1 0 100%;
  }
  .wide {
    flex: 1;
  }
  .close {
    display: none;
  }
  .pick select {
    flex: 1;
    min-width: 0;
    padding: 5px 8px;
    border: 1px solid rgba(var(--cream-rgb), 0.5);
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .pick option {
    color: var(--brown); /* the open list is drawn by the browser, on a light background */
  }
  fieldset {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    float: left;
    display: grid;
    gap: 2px;
    padding: 0;
  }
  .chips {
    display: flex;
    gap: 6px;
  }
  .settings .chip {
    position: relative;
    display: block;
    cursor: pointer;
  }
  .chip input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .chip i {
    display: block;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid rgba(var(--cream-rgb), 0.35);
    box-sizing: border-box;
  }
  .chip input:checked + i {
    border-color: var(--cream);
    box-shadow: 0 0 0 2px rgba(var(--cream-rgb), 0.45);
  }
  .chip input:focus-visible + i {
    outline: 2px solid var(--cream);
    outline-offset: 3px;
  }
  @media (max-width: 700px) {
    /* Over the lower part only: what is changed stays in sight above it. */
    .sheet {
      top: auto;
      bottom: calc(12px + env(safe-area-inset-bottom));
      max-height: 46dvh;
    }
    .close {
      display: block;
    }
    .top {
      position: sticky;
      top: -16px;
      z-index: 1;
      margin: -16px -18px 0;
      padding: 12px 18px;
      background: rgb(var(--brown-rgb));
    }
    .chip i {
      width: 28px;
      height: 28px;
    }
  }
</style>
