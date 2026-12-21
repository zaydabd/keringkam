<script>
  // The Look panel (scene/settings/look.js LOOK): the switches and sliders, in groups that fold (the user,
  // 2026-12-05: "make the settings grouped, right now everything is in one line").
  import { fade } from 'svelte/transition';
  import { LOOK, LEAN, CURTAINS, BRIGHTNESS } from '../../three/scene/settings/look.js';
  import { windRise } from '../../three/scene/wind/index.js';
  import { TIME_OF_DAY, clock } from '../../three/scene/settings/timeOfDay.js';

  // `hours`: the only times of day offered (baked clouds, quality.js BAKED_HOURS), or null for any.
  let { open, look, hours = null, onchange, onexport, onimport } = $props();
  let file = $state(); // the hidden file input (bind:this), opened by the Import button
  const stops = (v) =>
    v === 0 ? 'As set.' : `${v > 0 ? '+' : ''}${v.toFixed(1)} stops ${v > 0 ? 'brighter' : 'darker'}.`;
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
    <input
      type="range"
      {min}
      {max}
      {step}
      value={look[key]}
      disabled={off}
      oninput={(e) => set(key, Number(e.currentTarget.value))}
    />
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
            {#if hours}
              <!-- Baked clouds: a few times of day, each one baked into the sky when picked. -->
              <label class="slider">
                <span>
                  Time of day
                  <small>{clock(look.hour)}: one of {hours.length}, the clouds baked for each.</small>
                </span>
                <input
                  type="range"
                  min="0"
                  max={hours.length - 1}
                  step="1"
                  value={Math.max(0, hours.indexOf(look.hour))}
                  onchange={(e) => set('hour', hours[Number(e.currentTarget.value)])}
                />
              </label>
            {:else}
              {@render slider('hour', 'Time of day', `${clock(look.hour)}: the sun's colour.`, {
                min: TIME_OF_DAY.from,
                max: TIME_OF_DAY.to,
                step: 0.25,
              })}
            {/if}
            <!-- settings/exposure.js: stops on top of the scene's exposure. -->
            {@render slider('brightness', 'Brightness', stops(look.brightness), {
              min: BRIGHTNESS.min,
              max: BRIGHTNESS.max,
              step: 0.1,
            })}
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
            <!-- wind/: the strength (unless the sine sets it), the lean, the pick-up, the curtains, the leaf bits. -->
            {@render slider('windStrength', 'Wind strength', 'Up pushes, down eases back.', {
              step: 0.01,
              off: !look.wind || look.sine,
            })}
            {@render slider('lean', 'Lean', `${look.lean.toFixed(1)} times the first lean.`, {
              min: LEAN.min,
              max: LEAN.max,
              step: 0.1,
              off: !look.wind,
            })}
            {@render slider('pickup', 'Pick-up', `The push builds in ${windRise(look.pickup).toFixed(1)} s.`, {
              off: !look.wind,
            })}
            {@render slider('curtains', 'Curtains', `${look.curtains.toFixed(1)} times; the fabrics follow.`, {
              min: CURTAINS.min,
              max: CURTAINS.max,
              step: 0.1,
              off: !look.wind,
            })}
            {@render slider(
              'leafBits',
              'Leaf bits',
              look.leafBits > 0 ? `${Math.round(look.leafBits * 100)}%, in strong pushes.` : 'None.',
              { off: !look.wind },
            )}
          {/if}
          {#if g.id === 'sun'}
            <!-- Each one 0 for none: post/takramClouds.js, post/sunRays.js, curtainGlow.js, sunBounce.js, post/bloom.js. -->
            {@render slider(
              'clouds',
              'Clouds',
              look.clouds > 0 ? `${Math.round(look.clouds * 100)}% cloud cover; fewer, fewer rays.` : 'A clear sky.',
            )}
            {@render slider('rays', 'Sun rays', pct(look.rays, 'beams from the windows.'))}
            {@render slider('curtainGlow', 'Curtain glow', pct(look.curtainGlow, 'the sun through the cloth.'))}
            {@render slider('sunBounce', 'Sun bounce', pct(look.sunBounce, 'the sun patches light the room.'))}
            {@render slider('inkThrough', 'Ink through', pct(look.inkThrough, 'lines fade harder than their object behind clouds, spray and leaves.'))}
            {@render slider('bloom', 'Glow', pct(look.bloom, 'the brightest parts shine.'))}
            {@render slider('cloudShade', 'Cloud shade', pct(look.cloudShade, 'a cloud over the sun dims it.'))}
          {/if}
        </div>
      </details>
    {/each}
    <div class="file">
      <button type="button" onclick={onexport}>Export settings</button>
      <button type="button" onclick={() => file.click()}>Import settings</button>
      <input
        bind:this={file}
        type="file"
        accept=".json,application/json"
        hidden
        onchange={(e) => (onimport(e.currentTarget.files?.[0]), (e.currentTarget.value = ''))}
      />
    </div>
    <p class="note">
      Colour mix reloads the page; the rest change at once. Export saves the Look and Graphics settings to a file;
      Import loads one.
    </p>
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
    width: clamp(96px, 38%, 150px);
    margin: 0;
    accent-color: var(--cream);
    cursor: pointer;
  }
  .slider.off {
    opacity: 0.5;
  }
  .file {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .file button {
    flex: 1 1 auto;
    padding: 6px 12px;
    border: 1px solid rgba(var(--cream-rgb), 0.6);
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .file button:hover {
    background: rgba(var(--cream-rgb), 0.15);
  }
  .file button:focus-visible {
    outline: 2px solid var(--cream);
    outline-offset: 2px;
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
  label.off {
    opacity: 0.5;
  }
  .settings small {
    font-size: 11px;
    opacity: 0.8;
  }
</style>
