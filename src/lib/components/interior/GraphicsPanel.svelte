<script>
  // The Graphics panel (quality.js): the preset, each setting, and the FPS switch.
  import { fade } from 'svelte/transition';
  import { OPTIONS, PRESETS, presetOf, presetSettings } from '../../three/scene/settings/quality.js';

  let { open, quality, drawn, showFps, onapply, ontogglefps } = $props();
  const preset = $derived(presetOf(quality));
</script>

{#if open}
  <section id="graphics" class="settings" aria-label="Graphics settings" transition:fade={{ duration: 150 }}>
    <label>
      Preset
      <select value={preset} onchange={(e) => onapply(presetSettings(e.currentTarget.value))}>
        {#each Object.entries(PRESETS) as [name, p] (name)}
          <option value={name}>{p.label}</option>
        {/each}
        {#if preset === 'custom'}<option value="custom" disabled>Custom</option>{/if}
      </select>
    </label>
    {#each Object.entries(OPTIONS) as [key, o] (key)}
      <label>
        {o.label}
        <select value={quality[key]} onchange={(e) => onapply({ ...quality, [key]: e.currentTarget.value })}>
          {#each Object.entries(o.values) as [value, text] (value)}
            <option {value}>{text}</option>
          {/each}
        </select>
      </label>
    {/each}
    <label>
      Show FPS
      <input type="checkbox" checked={showFps} onchange={(e) => ontogglefps(e.currentTarget.checked)} />
    </label>
    {#if drawn}
      <p class="note">Drawing {drawn.width} × {drawn.height} for a {drawn.cssWidth} × {drawn.cssHeight} window.</p>
    {/if}
    <p class="note">Resolution: the most pixels drawn; a bigger screen is stretched. Ambient occlusion Auto: half while the view moves, full when it stops. Outlines Light: no lines on the view outside, lighter creases. Anti-aliasing auto: off at 2× and above. Texture detail reloads the page. FPS: frames a second, and the time between frames.</p>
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
  .settings option {
    color: var(--brown);
  }
</style>
