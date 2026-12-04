<script>
  // The Look panel (scene/look.js LOOK): the switches that tie the outside into one painting.
  import { fade } from 'svelte/transition';
  import { LOOK } from '../../three/scene/look.js';

  let { open, look, onchange } = $props();
</script>

{#if open}
  <section id="look" class="settings" aria-label="Look settings" transition:fade={{ duration: 150 }}>
    {#each Object.entries(LOOK) as [key, o] (key)}
      <label>
        <span>
          {o.label}
          <small>{o.note}</small>
        </span>
        <input
          type="checkbox"
          checked={look[key]}
          onchange={(e) => onchange({ ...look, [key]: e.currentTarget.checked }, key)}
        />
      </label>
    {/each}
    <p class="note">Outside only (the wind also moves the curtains): the room keeps its own light. Colour mix reloads the page; the rest change at once. Kept in this browser.</p>
  </section>
{/if}

<style>
  /* The panel itself, its rows, checkboxes and note: app.css (.settings). */
  .settings label span {
    display: grid;
    gap: 2px;
  }
  .settings small {
    font-size: 11px;
    opacity: 0.8;
  }
</style>
