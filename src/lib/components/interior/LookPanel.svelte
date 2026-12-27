<script>
  // The menu's Look tab (scene/settings/look.js LOOK): the switches and sliders, in groups that fold (the user,
  // 2026-12-05: "make the settings grouped, right now everything is in one line").
  import {
    LOOK,
    LEAN,
    CURTAINS,
    PUSH_EVERY,
    LULL,
    stopsOf,
    percentOf,
    TIMES,
    timeNear,
    withSetting,
    timeChanged,
    pickTime,
  } from '../../three/scene/settings/look.js';
  import { windRise, windGaps } from '../../three/scene/wind/index.js';
  import { clock, shortClock } from '../../three/scene/settings/timeOfDay.js';
  import Choices from './Choices.svelte';

  let { look, onchange } = $props();
  const GROUPS = [
    { id: 'light', title: 'Light', keys: ['mix', 'shadows', 'bounce', 'tones'] },
    { id: 'wind', title: 'Wind', keys: ['wind', 'sine'] },
    { id: 'sun', title: 'Sun and clouds', keys: [] },
  ];
  let shown = $state({ light: true, wind: false, sun: false });
  const pct = (v, what) => (v > 0 ? `${Math.round(v * 100)}%, ${what}` : 'None.');
  const gaps = (l) => {
    const [least, most] = windGaps(l.pushEvery, l.varyGap).map((s) => s.toFixed(0));
    return least === most ? `Every ${least} s.` : `From ${least} to ${most} s apart.`;
  };
  const set = (key, value) => onchange(withSetting(look, key, value), key);
  // The time of day: one of look.js TIMES, each with its own light sliders.
  const times = Object.entries(TIMES).map(([value, { hour }]) => ({ value, label: shortClock(hour) }));
  const time = $derived(timeNear(look.hour));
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

<!-- The time of day (timeOfDay.js): the sun's colour, orange early and late, white at midday. -->
<div>
  <Choices
    legend="Time of day: {TIMES[time].label.toLowerCase()}, {clock(look.hour)}"
    options={times}
    value={time}
    onpick={(name) => onchange(pickTime(look, name), 'hour')}
  />
  <p class="note">Each time has its own brightness, wind, clouds and sunlight.</p>
</div>
<div class="folds">
  {#each GROUPS as g (g.id)}
    <details open={shown[g.id]} ontoggle={(e) => (shown[g.id] = e.currentTarget.open)}>
      <summary>{g.title}</summary>
      <div class="rows">
        {#if g.id === 'light'}
          <!-- settings/exposure.js: stops on top of the scene's exposure. -->
          <label class="slider">
            <span>
              Brightness
              <small>{percentOf(look.brightness)}%</small>
            </span>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={percentOf(look.brightness)}
              oninput={(e) => set('brightness', stopsOf(Number(e.currentTarget.value)))}
            />
          </label>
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
          <!-- wind/: the strength (steady, or of the sine's pushes), the lean, the pick-up, the curtains, the leaf bits. -->
          {@render slider('windStrength', 'Wind strength', `${Math.round(look.windStrength * 100)}%`, {
            step: 0.01,
            off: !look.wind,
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
          {@render slider('pushEvery', 'Wind interval', gaps(look), {
            min: PUSH_EVERY.min,
            max: PUSH_EVERY.max,
            step: 0.5,
            off: !look.wind || !look.sine,
          })}
          {@render slider('lull', 'Between pushes', `${Math.round(look.lull * 100)}% of the push stays.`, {
            min: LULL.min,
            max: LULL.max,
            off: !look.wind || !look.sine,
          })}
          {@render slider(
            'vary',
            'Strength variation',
            `${Math.round(look.vary * 100)}%: some pushes softer than others.`,
            {
              off: !look.wind || !look.sine,
            },
          )}
          {@render slider(
            'varyGap',
            'Interval variation',
            `${Math.round(look.varyGap * 100)}%: some waits longer than others.`,
            {
              off: !look.wind || !look.sine,
            },
          )}
          {@render slider('curtains', 'Curtains', `${look.curtains.toFixed(1)} times; the fabrics follow.`, {
            min: CURTAINS.min,
            max: CURTAINS.max,
            step: 0.1,
            off: !look.wind,
          })}
          {@render slider(
            'leafBits',
            'Leaf bits',
            look.leafBits > 0 ? `${Math.round(look.leafBits * 100)}%, most in strong wind.` : 'None.',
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
          {@render slider('bloom', 'Glow', pct(look.bloom, 'the brightest parts shine.'))}
          {@render slider('cloudShade', 'Cloud shade', pct(look.cloudShade, 'a cloud over the sun dims it.'))}
        {/if}
      </div>
    </details>
  {/each}
</div>
<div>
  <!-- This time's own sliders, back to look.js TIMES. -->
  <div class="buttons">
    <button type="button" disabled={!timeChanged(look)} onclick={() => onchange(pickTime(look, time), 'hour')}>
      Reset {TIMES[time].label.toLowerCase()}
    </button>
  </div>
  <p class="note">
    Reset puts this time's brightness, wind and sunlight back. Colour mix loads the page again; the rest change at once.
  </p>
</div>
