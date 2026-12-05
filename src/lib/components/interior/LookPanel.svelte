<script>
  // The Look panel (scene/look.js LOOK): the switches that tie the outside into one painting.
  import { fade } from 'svelte/transition';
  import { LOOK, LEAN, CURTAINS } from '../../three/scene/look.js';
  import { windRise } from '../../three/scene/wind.js';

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
      {#if key === 'wind'}
        <!-- The wind slider (wind.js WIND_LOOK.slider): the wind's strength, unless the sine sets it. -->
        <label class="slider" class:off={!look.wind || look.sine}>
          <span>
            Wind strength
            <small>Up pushes, down eases back.</small>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={look.windStrength}
            disabled={!look.wind || look.sine}
            oninput={(e) => onchange({ ...look, windStrength: Number(e.currentTarget.value) }, 'windStrength')}
          />
        </label>
        <!-- How far the plants lean in a full push (wind.js windLean), with the sine or the slider. -->
        <label class="slider" class:off={!look.wind}>
          <span>
            Lean
            <small>{look.lean.toFixed(1)} times the first lean.</small>
          </span>
          <input
            type="range"
            min={LEAN.min}
            max={LEAN.max}
            step="0.1"
            value={look.lean}
            disabled={!look.wind}
            oninput={(e) => onchange({ ...look, lean: Number(e.currentTarget.value) }, 'lean')}
          />
        </label>
        <!-- How quickly the push builds up (wind.js WIND_LOOK.pickup), with the sine or the slider. -->
        <label class="slider" class:off={!look.wind}>
          <span>
            Pick-up
            <small>The push builds in {windRise(look.pickup).toFixed(1)} s.</small>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={look.pickup}
            disabled={!look.wind}
            oninput={(e) => onchange({ ...look, pickup: Number(e.currentTarget.value) }, 'pickup')}
          />
        </label>
        <!-- How much the curtains and the room's fabrics move (wind.js windCurtains). -->
        <label class="slider" class:off={!look.wind}>
          <span>
            Curtains
            <small>{look.curtains.toFixed(1)} times; the fabrics follow.</small>
          </span>
          <input
            type="range"
            min={CURTAINS.min}
            max={CURTAINS.max}
            step="0.1"
            value={look.curtains}
            disabled={!look.wind}
            oninput={(e) => onchange({ ...look, curtains: Number(e.currentTarget.value) }, 'curtains')}
          />
        </label>
        <!-- How many leaf bits come off the plants in a strong push (leafBits.js). -->
        <label class="slider" class:off={!look.wind}>
          <span>
            Leaf bits
            <small>{look.leafBits > 0 ? `${Math.round(look.leafBits * 100)}%, in strong pushes.` : 'None.'}</small>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={look.leafBits}
            disabled={!look.wind}
            oninput={(e) => onchange({ ...look, leafBits: Number(e.currentTarget.value) }, 'leafBits')}
          />
        </label>
      {/if}
    {/each}
    <!-- The sun's beams in the room's air (post/sunRays.js): their strength, 0 none. -->
    <label class="slider">
      <span>
        Sun rays
        <small>{look.rays > 0 ? `${Math.round(look.rays * 100)}%, beams from the windows.` : 'None.'}</small>
      </span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={look.rays}
        oninput={(e) => onchange({ ...look, rays: Number(e.currentTarget.value) }, 'rays')}
      />
    </label>
    <!-- The sun through the curtains and valances (curtainGlow.js): how much, 0 none. -->
    <label class="slider">
      <span>
        Curtain glow
        <small>{look.curtainGlow > 0 ? `${Math.round(look.curtainGlow * 100)}%, the sun through the cloth.` : 'None.'}</small>
      </span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={look.curtainGlow}
        oninput={(e) => onchange({ ...look, curtainGlow: Number(e.currentTarget.value) }, 'curtainGlow')}
      />
    </label>
    <!-- The sun patches' light thrown back into the room (sunBounce.js): how much, 0 none. -->
    <label class="slider">
      <span>
        Sun bounce
        <small>{look.sunBounce > 0 ? `${Math.round(look.sunBounce * 100)}%, the sun patches light the room.` : 'None.'}</small>
      </span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={look.sunBounce}
        oninput={(e) => onchange({ ...look, sunBounce: Number(e.currentTarget.value) }, 'sunBounce')}
      />
    </label>
    <!-- The glow on the bright parts (post/bloom.js): how much, 0 none. -->
    <label class="slider">
      <span>
        Glow
        <small>{look.bloom > 0 ? `${Math.round(look.bloom * 100)}%, the brightest parts shine.` : 'None.'}</small>
      </span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={look.bloom}
        oninput={(e) => onchange({ ...look, bloom: Number(e.currentTarget.value) }, 'bloom')}
      />
    </label>
    <!-- Shafts in the far air outside, and the clouds' lit edges (post/farRays.js): how much, 0 none. -->
    <label class="slider">
      <span>
        Far rays
        <small>{look.farRays > 0 ? `${Math.round(look.farRays * 100)}%, sun through the clouds outside.` : 'None.'}</small>
      </span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={look.farRays}
        oninput={(e) => onchange({ ...look, farRays: Number(e.currentTarget.value) }, 'farRays')}
      />
    </label>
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
  .settings small {
    font-size: 11px;
    opacity: 0.8;
  }
</style>
