<script>
  // The Look panel (scene/blend.js LOOK): the switches that tie the outside into one painting.
  import { fade } from 'svelte/transition';
  import { LOOK } from '../../three/scene/blend.js';

  let { open, look, onchange } = $props();
</script>

{#if open}
  <section id="look" class="settings" aria-label="Look settings" transition:fade={{ duration: 150 }}>
    {#each Object.entries(LOOK) as [key, o] (key)}
      <label class:soon={o.ready === false}>
        <span>
          {o.label}
          <small>{o.note}</small>
        </span>
        <input
          type="checkbox"
          checked={look[key]}
          disabled={o.ready === false}
          onchange={(e) => onchange({ ...look, [key]: e.currentTarget.checked }, key)}
        />
      </label>
    {/each}
    <p class="note">Outside only: the room keeps its own light. Colour mix reloads the page; the rest change at once. Kept in this browser.</p>
  </section>
{/if}

<style>
  .settings {
    position: absolute;
    top: 72px;
    right: 32px;
    width: 280px;
    display: grid;
    gap: 10px;
    padding: 16px 18px;
    border: 1px solid rgba(var(--cream-rgb), 0.5);
    border-radius: 14px;
    background: rgba(var(--brown-rgb), 0.88);
    color: var(--cream);
    font-size: 13px;
  }
  .settings label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }
  .settings label.soon {
    opacity: 0.6;
  }
  .settings label span {
    display: grid;
    gap: 2px;
  }
  .settings small {
    font-size: 11px;
    opacity: 0.8;
  }
  .settings input[type='checkbox'] {
    flex: none;
    width: 16px;
    height: 16px;
    margin: 0;
    accent-color: var(--cream);
    cursor: pointer;
  }
  .settings input[type='checkbox']:disabled {
    cursor: default;
  }
  .settings input[type='checkbox']:focus-visible {
    outline: 2px solid var(--cream);
    outline-offset: 2px;
  }
  .settings .note {
    margin: 0;
    font-size: 11px;
    line-height: 1.4;
    opacity: 0.85;
  }
  @media (max-width: 700px) {
    .settings {
      top: 64px;
      left: 20px;
      right: 20px;
      width: auto;
    }
  }
</style>
