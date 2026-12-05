<script>
  // The Look panel (scene/look.js LOOK): the switches and sliders, in groups that fold (the user,
  // 2026-12-05: "make the settings grouped, right now everything is in one line").
  import { fade } from 'svelte/transition';
  import { LOOK, LEAN, CURTAINS, FAR_STYLES } from '../../three/scene/look.js';
  import { windRise } from '../../three/scene/wind.js';
  import { TIME_OF_DAY, clock } from '../../three/scene/timeOfDay.js';

  let { open, look, onchange } = $props();
  const GROUPS = [
    { id: 'light', title: 'Time & light', keys: ['mix', 'shadows', 'bounce', 'tones'] },
    { id: 'wind', title: 'Wind', keys: ['wind', 'sine'] },
    { id: 'sun', title: 'Sun & god rays', keys: [] },
  ];
  let shown = $state({ light: true, wind: false, sun: false });
  const pct = (v, what) => (v > 0 ? `${Math.round(v * 100)}%, ${what}` : 'None.');
  const set = (key, value) => onchange({ ...look, [key]: value }, key);
</script>

{#snippet slider(key, label, note, { min = 0, max = 1, step = 0.05, off = false } = {})}
  <label class="slider" class:off>
    <span>
      {label}
      <small>{note}</small>
    </span>
    <input type="range" {min} {max} {step} value={look[key]} disabled={off} oninput={(e) => set(key, Number(e.currentTarget.value))} />
  </label>
{/snippet}

{#if open}
  <section id="look" class="settings" aria-label="Look settings" transition:fade={{ duration: 150 }}>
    {#each GROUPS as g (g.id)}
      <details class="group" open={shown[g.id]} ontoggle={(e) => (shown[g.id] = e.currentTarget.open)}>
        <summary>{g.title}</summary>
        <div class="rows">
          {#if g.id === 'light'}
            <!-- The time of day (timeOfDay.js): the sun's colour, orange early and late, white at midday. -->
            {@render slider('hour', 'Time of day', `${clock(look.hour)}: the sun's colour.`, { min: TIME_OF_DAY.from, max: TIME_OF_DAY.to, step: 0.25 })}
          {/if}
          {#each g.keys as key (key)}
            <label>
              <span>
                {LOOK[key].label}
                <small>{LOOK[key].note}</small>
              </span>
              <input type="checkbox" checked={look[key]} onchange={(e) => set(key, e.currentTarget.checked)} />
            </label>
          {/each}
          {#if g.id === 'wind'}
            <!-- wind.js: the strength (unless the sine sets it), the lean, the pick-up, the curtains, the leaf bits. -->
            {@render slider('windStrength', 'Wind strength', 'Up pushes, down eases back.', { step: 0.01, off: !look.wind || look.sine })}
            {@render slider('lean', 'Lean', `${look.lean.toFixed(1)} times the first lean.`, { min: LEAN.min, max: LEAN.max, step: 0.1, off: !look.wind })}
            {@render slider('pickup', 'Pick-up', `The push builds in ${windRise(look.pickup).toFixed(1)} s.`, { off: !look.wind })}
            {@render slider('curtains', 'Curtains', `${look.curtains.toFixed(1)} times; the fabrics follow.`, { min: CURTAINS.min, max: CURTAINS.max, step: 0.1, off: !look.wind })}
            {@render slider('leafBits', 'Leaf bits', look.leafBits > 0 ? `${Math.round(look.leafBits * 100)}%, in strong pushes.` : 'None.', { off: !look.wind })}
          {/if}
          {#if g.id === 'sun'}
            <!-- Each one 0 for none: post/sunRays.js, curtainGlow.js, sunBounce.js, post/bloom.js, post/farRays.js. -->
            {@render slider('clouds', 'Clouds', look.clouds > 0 ? `${Math.round(look.clouds * 100)}% of the sky's clouds; fewer, fewer rays.` : 'A clear sky.', { off: look.farStyle !== 'clouds' })}
            {@render slider('rays', 'Sun rays', pct(look.rays, 'beams from the windows.'))}
            {@render slider('curtainGlow', 'Curtain glow', pct(look.curtainGlow, 'the sun through the cloth.'))}
            {@render slider('sunBounce', 'Sun bounce', pct(look.sunBounce, 'the sun patches light the room.'))}
            {@render slider('bloom', 'Glow', pct(look.bloom, 'the brightest parts shine.'))}
            {@render slider('cloudShade', 'Cloud shade', pct(look.cloudShade, 'a cloud over the sun dims it.'))}
            {@render slider('farRays', 'Far rays', pct(look.farRays, 'sun through the clouds outside.'))}
            {@render slider('raySpacing', 'Ray spacing', look.raySpacing < 0.34 ? 'Close together.' : look.raySpacing < 0.67 ? 'Apart.' : 'Far apart.', { off: look.farRays === 0 || look.farStyle !== 'soft' })}
            <label class:off={look.farRays === 0}>
              <span>
                Far rays style
                <small>{{ clouds: 'Sun and shadow between the clouds, in the far air.', soft: 'Painted sky: fewer, further apart, white.', heavenly: 'Painted sky: many, close, warm.' }[look.farStyle]}</small>
              </span>
              <select value={look.farStyle} onchange={(e) => set('farStyle', e.currentTarget.value)}>
                {#each Object.entries(FAR_STYLES) as [value, name] (value)}
                  <option {value}>{name}</option>
                {/each}
              </select>
            </label>
          {/if}
        </div>
      </details>
    {/each}
    <p class="note">Colour mix reloads the page; the rest change at once.</p>
  </section>
{/if}

<style>
  /* The panel itself, its rows, checkboxes and note: app.css (.settings). */
  .settings label span {
    display: grid;
    gap: 2px;
  }
  .slider input {
    flex: none;
    width: 96px;
    margin: 0;
    accent-color: var(--cream);
    cursor: pointer;
  }
  .slider.off {
    opacity: 0.5;
  }
  #look {
    max-height: calc(100vh - 140px);
    overflow-y: auto;
  }
  .group summary {
    cursor: pointer;
    font-weight: 600;
    padding: 2px 0;
  }
  .group .rows {
    display: grid;
    gap: 10px;
    padding: 8px 0 4px;
  }
  .group + .group {
    border-top: 1px solid rgba(var(--cream-rgb), 0.25);
    padding-top: 8px;
  }
  select {
    flex: none;
    width: 96px;
    background: transparent;
    color: var(--cream);
    border: 1px solid rgba(var(--cream-rgb), 0.5);
    border-radius: 6px;
    font: inherit;
  }
  select option {
    color: initial;
  }
  label.off {
    opacity: 0.5;
  }
  .settings small {
    font-size: 11px;
    opacity: 0.8;
  }
</style>
