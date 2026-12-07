<script>
  // A fabric's view (showcase/fabrics.js): on the left the cloth itself floats out of the room
  // into an empty box (the scene lays it there: house/fabricFloat.js, told by `onbox`), with the
  // arrows to the other fabrics below; on the right small cards over the house: its name and
  // story, its details, and the pictures at the bottom (PictureStrip). The cards take their
  // colours from the cloth's photo (showcase/colours.js), or from `colours` in the settings.
  import { fade, fly } from 'svelte/transition';
  import { FABRIC_SHOWCASE } from '../../showcase/index.js';
  import { fabricColours, DEFAULT_COLOURS } from '../../showcase/colours.js';
  import PictureStrip from './PictureStrip.svelte';

  let { fabric, onshot, onbox } = $props();

  const MAX_DETAIL_COLUMNS = 4;
  const count = FABRIC_SHOWCASE.length;
  const two = (n) => String(n).padStart(2, '0');
  const go = (step) => onshot(FABRIC_SHOWCASE[(fabric.number - 1 + step + count) % count].shot);

  // Each photo's colours are read once, the first time its view opens.
  let found = $state({});
  $effect(() => {
    const { shot, photo } = fabric;
    if (photo && !found[shot]) fabricColours(photo).then((c) => {
        found[shot] = c;
      });
  });
  const colours = $derived({ ...DEFAULT_COLOURS, ...found[fabric.shot], ...fabric.colours });

  // The floating cloth's room, told to the scene whenever its size changes.
  let box;
  const tell = () => box && onbox?.(box.getBoundingClientRect());
  $effect(() => {
    const watch = new ResizeObserver(tell);
    watch.observe(box);
    return () => watch.disconnect();
  });
</script>

<svelte:window onresize={tell} />

<div class="fabric" style="--card: {colours.card}; --accent: {colours.accent}" transition:fade={{ duration: 400 }}>
  <div class="stage">
    <div class="float" bind:this={box} role="img" aria-label={fabric.title}></div>
    <nav aria-label="Fabrics">
      <button class="round" type="button" aria-label="Previous fabric" onclick={() => go(-1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      </button>
      <span class="count">{two(fabric.number)} / {two(count)}</span>
      <button class="round" type="button" aria-label="Next fabric" onclick={() => go(1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
      </button>
      <button class="back" type="button" onclick={() => onshot('seat')}>Back to the room</button>
    </nav>
  </div>

  {#key fabric.shot}
    <div class="cards" in:fly={{ y: 16, duration: 600 }}>
      <article class="card main">
        <div class="top">
          <span class="label">{fabric.label}</span>
          <span class="number">No. {two(fabric.number)}</span>
        </div>
        <h2>{fabric.title}</h2>
        {#if fabric.malay}<p class="malay">{fabric.malay}</p>{/if}
        <div class="rule" aria-hidden="true"><i></i><b>✦</b><i></i></div>
        <p class="story">{fabric.story}</p>
      </article>

      {#if fabric.details.length}
        <dl class="details" style="--columns: {Math.min(MAX_DETAIL_COLUMNS, fabric.details.length)}">
          {#each fabric.details as [label, value], i (i)}
            <div class="card cell">
              <dt class="label">{label}</dt>
              <dd>{value}</dd>
            </div>
          {/each}
        </dl>
      {/if}

      {#if fabric.pictures.length}
        <div class="card pictures">
          <PictureStrip pictures={fabric.pictures} show={fabric.show} />
        </div>
      {/if}
    </div>
  {/key}
</div>

<style>
  .fabric {
    --text: #f1e6d2;
    --line: color-mix(in srgb, var(--accent) 55%, transparent);
    --cards-width: min(560px, 42vw);
    --edge: 40px;
    position: absolute;
    inset: 0;
    pointer-events: none; /* the room stays reachable around the cards */
    font-family: var(--fabric-sans);
    color: var(--text);
  }

  /* The left: the photo floats out, the arrows below it */
  .stage {
    position: absolute;
    top: 84px;
    bottom: 28px;
    left: var(--edge);
    right: calc(var(--cards-width) + 2 * var(--edge));
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 28px;
  }
  .float {
    flex: 1 1 auto;
    min-height: 0;
    width: min(380px, 100%);
  }
  nav {
    display: flex;
    align-items: center;
    gap: 14px;
    pointer-events: auto;
  }
  .round,
  .count,
  .back,
  .card {
    border: 1px solid var(--line);
    background: color-mix(in srgb, var(--card) 90%, transparent);
    color: var(--accent);
    transition:
      background 0.6s,
      border-color 0.6s,
      color 0.6s;
  }
  .round {
    width: 46px;
    height: 46px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    cursor: pointer;
  }
  .round svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
  }
  .count {
    padding: 10px 18px;
    border-radius: 999px;
    font: 500 13px var(--fabric-serif);
    letter-spacing: 0.06em;
    font-variant-numeric: tabular-nums;
  }
  .back {
    margin-left: 10px;
    padding: 10px 18px;
    border-radius: 999px;
    font: 500 13px var(--fabric-sans);
    letter-spacing: 0.04em;
    cursor: pointer;
  }
  .round:hover,
  .back:hover {
    background: var(--card);
    border-color: var(--accent);
  }
  .round:focus-visible,
  .back:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
  }

  /* The right: small cards, the house clear between them */
  .cards {
    position: absolute;
    top: 84px;
    right: var(--edge);
    width: var(--cards-width);
    max-height: calc(100% - 84px - 24px);
    overflow-y: auto;
    scrollbar-width: none;
    display: flex;
    flex-direction: column;
    gap: 12px;
    pointer-events: auto;
  }
  .card {
    position: relative;
    box-sizing: border-box;
    border-radius: 6px;
    color: var(--text);
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
  }
  /* the gold stitches in two corners */
  .main::before,
  .main::after,
  .pictures::before,
  .pictures::after {
    content: '✦';
    position: absolute;
    color: var(--accent);
    font-size: 11px;
    line-height: 1;
  }
  .main::before,
  .pictures::before {
    top: 8px;
    left: 9px;
  }
  .main::after,
  .pictures::after {
    bottom: 8px;
    right: 9px;
  }
  .main {
    padding: 30px 36px 32px;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
  }
  .label {
    font: 600 11px var(--fabric-sans);
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: var(--accent);
  }
  .number {
    font: italic 400 15px var(--fabric-serif);
    color: var(--accent);
  }
  h2 {
    margin: 14px 0 4px;
    font: 500 clamp(32px, 3.5vw, 50px) / 1.02 var(--fabric-serif);
    font-variation-settings: 'opsz' 144;
    letter-spacing: -0.01em;
    color: color-mix(in srgb, var(--text) 85%, white);
  }
  .malay {
    margin: 0;
    font: italic 400 19px var(--fabric-serif);
    opacity: 0.8;
  }
  .rule {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 18px 0 16px;
    color: var(--accent);
    font-size: 13px;
  }
  .rule i {
    flex: 1;
    height: 1px;
    background: linear-gradient(90deg, transparent, var(--accent), transparent);
  }
  .rule b {
    font-weight: 400;
  }
  .story {
    margin: 0;
    font-size: 15px;
    line-height: 1.65;
    color: color-mix(in srgb, var(--text) 88%, transparent);
  }
  .details {
    display: grid;
    grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
    gap: 10px;
    margin: 0;
  }
  .cell {
    padding: 12px 14px;
  }
  .cell .label {
    font-size: 10px;
  }
  dd {
    margin: 5px 0 0;
    font: 500 17px var(--fabric-serif);
    overflow-wrap: anywhere;
  }
  .pictures {
    padding: 10px 10px 14px;
  }

  /* Phones: the photo and arrows at the top, the cards in a sheet below */
  @media (max-width: 700px) {
    .fabric {
      --edge: 12px;
      --cards-width: auto;
    }
    .stage {
      top: 60px;
      right: var(--edge);
      bottom: auto;
      height: calc(42% - 60px);
      gap: 12px;
    }
    .float {
      width: 70%;
    }
    nav {
      gap: 8px;
    }
    .round {
      width: 38px;
      height: 38px;
    }
    .count,
    .back {
      padding: 8px 12px;
      font-size: 12px;
    }
    .back {
      margin-left: 4px;
    }
    .cards {
      top: auto;
      left: var(--edge);
      bottom: var(--edge);
      width: auto;
      max-height: 56%;
    }
    .main {
      padding: 20px 22px 22px;
    }
    .details {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
