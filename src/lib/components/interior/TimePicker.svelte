<script>
  // The time of day, picked while looking out of the window (the user, 2026-12-22): look.js TIMES in a
  // row, each with a small sun as high and as warm as it is then (timeOfDay.js). Same change as the
  // Look panel's slider. A click, not a change: the time already picked puts its preset back too.
  import { fade } from 'svelte/transition';
  import { TIMES, timeNear } from '../../three/scene/settings/look.js';
  import { clock, kelvinColour, sunHeight, sunKelvin } from '../../three/scene/settings/timeOfDay.js';

  let { hour, onpick } = $props();
  const picked = $derived(timeNear(hour));
  const heights = Object.values(TIMES).map((t) => sunHeight(t.hour));
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  const RISE = 12; // px between the lowest sun and the highest
  const times = Object.entries(TIMES).map(([name, { label, hour: h }]) => ({
    name,
    label: `${label}, ${clock(h)}`,
    short: h === 12 ? 'Noon' : clock(h).replace(':00', ''),
    lift: Math.round(((sunHeight(h) - low) / (high - low)) * RISE),
    colour: `#${kelvinColour(sunKelvin(h)).getHexString()}`,
  }));
</script>

<fieldset style:--rise="{RISE}px" transition:fade={{ duration: 300 }}>
  <legend>Time of day</legend>
  {#each times as t (t.name)}
    <label>
      <input
        type="radio"
        name="time-of-day"
        value={t.name}
        checked={t.name === picked}
        aria-label={t.label}
        onclick={() => onpick(t.name)}
      />
      <i style:--lift="{t.lift}px" style:background={t.colour}></i>
      {t.short}
    </label>
  {/each}
</fieldset>

<style>
  fieldset {
    position: absolute;
    left: 50%;
    bottom: 64px;
    translate: -50% 0;
    display: flex;
    margin: 0;
    padding: 4px;
    border: 1px solid rgba(var(--cream-rgb), 0.7);
    border-radius: 18px;
    background: var(--panel);
    color: var(--cream);
    font-size: 13px;
    letter-spacing: 0.04em;
  }
  /* for screen readers only: the suns and hours say it to the eye */
  legend,
  input {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  label {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 6px;
    box-sizing: border-box;
    min-width: 72px;
    padding: 8px 8px 7px;
    border-radius: 13px;
    white-space: nowrap;
    cursor: pointer;
  }
  label:hover {
    background: var(--panel);
  }
  label:has(:checked) {
    background: var(--panel-hover);
    box-shadow: inset 0 0 0 1px var(--cream);
  }
  label:has(:focus-visible) {
    outline: 2px solid var(--cream);
    outline-offset: 2px;
  }
  i {
    width: 10px;
    height: 10px;
    margin-top: calc(var(--rise) - var(--lift));
    margin-bottom: var(--lift);
    border-radius: 50%;
    opacity: 0.75;
  }
  label:has(:checked) i {
    opacity: 1;
    box-shadow: 0 0 0 3px rgba(var(--cream-rgb), 0.3);
  }
  /* Narrower: above the view controls (ViewMenus.svelte), which reach the middle. */
  @media (max-width: 1100px) {
    fieldset {
      left: auto;
      right: 32px;
      bottom: 208px;
      translate: none;
    }
  }
  @media (max-width: 700px) {
    fieldset {
      left: var(--phone-edge);
      right: var(--phone-edge);
      bottom: calc(var(--phone-edge) + 3 * var(--phone-row) + env(safe-area-inset-bottom));
      font-size: 12px;
      letter-spacing: 0;
    }
    label {
      flex: 1 1 0;
      min-width: 0;
      padding-inline: 2px;
    }
  }
</style>
