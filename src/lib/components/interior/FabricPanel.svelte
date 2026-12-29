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
  import PictureBox from './PictureBox.svelte';
  import LoadState from './LoadState.svelte';

  // `photo`: how far the cloth's sharp photo is ('loading', 'done' or 'failed': house/fabricLoader.js);
  // the soft one shows until it comes. `onretry` asks for it again.
  let { fabric, photo, onshot, onbox, onretry } = $props();

  const MAX_DETAIL_COLUMNS = 4;
  const count = FABRIC_SHOWCASE.length;
  const two = (n) => String(n).padStart(2, '0');
  // Phones: the cloth fills the screen and the cards fold down to the name; a tap on the name's
  // card (or "More about it") opens them, another tap closes them (the user, 2026-12-16: "make it
  // on phone open and close on tap").
  const PHONE = '(max-width: 700px)'; // the same width as the phone styles below
  let more = $state(false);
  const toggle = () => (more = !more);
  function tapCard(e) {
    if (matchMedia(PHONE).matches && !e.target.closest('button')) toggle();
  }
  // "Scroll for more" shows while the cards go on below what is in view (the user, 2026-12-16:
  // "the ui needs to have some form of showing that this is some what scroallble").
  let cards = $state();
  let below = $state(false);
  const SCROLL_END_PX = 4;
  const SCROLL_STEP = 0.8; // a tap on it scrolls this share of the view, so a little stays in sight
  const measure = () => cards && (below = cards.scrollTop + cards.clientHeight < cards.scrollHeight - SCROLL_END_PX);
  $effect(() => {
    if (!cards) return;
    more; // measure again once the cards open or close
    const watch = new ResizeObserver(measure);
    watch.observe(cards);
    for (const child of cards.children) watch.observe(child);
    measure();
    return () => watch.disconnect();
  });
  const go = (step) => onshot(FABRIC_SHOWCASE[(fabric.number - 1 + step + count) % count].shot);
  // Phones: a swipe across the cards steps to the next or last fabric (the tabs above them are the
  // other way). A swipe is mostly sideways and long enough not to be a tap or a scroll.
  const SWIPE_PX = 50;
  const SWIPE_SIDEWAYS = 1.5; // how much more sideways than up or down
  let touch = null;
  const touchStart = (e) => (touch = { x: e.touches[0].clientX, y: e.touches[0].clientY });
  function touchEnd(e) {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x,
      dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > SWIPE_SIDEWAYS * Math.abs(dy)) go(dx < 0 ? 1 : -1);
  }

  // Each photo's colours are read once, the first time its view opens.
  let found = $state({});
  $effect(() => {
    const { shot, photo } = fabric;
    if (photo && !found[shot])
      fabricColours(photo).then((c) => {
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

<div
  class="fabric"
  style="--card: {colours.card}; --accent: {colours.accent}; --photo: {fabric.photo ? `url(${fabric.photo})` : 'none'}"
  transition:fade={{ duration: 400 }}
>
  <div class="stage">
    <div class="float" bind:this={box} role="img" aria-label={fabric.title}></div>
    <div class="photo-state" role="status">
      {#if photo === 'loading' || photo === 'failed'}
        <div class="pill" class:late={photo === 'loading'}>
          <LoadState
            state={photo}
            loading="Loading sharper photo…"
            failed="Couldn’t load the sharper photo"
            {onretry}
          />
        </div>
      {/if}
    </div>
    <nav aria-label="Fabrics">
      <button class="round" type="button" aria-label="Previous fabric" onclick={() => go(-1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      </button>
      <span class="count">{two(fabric.number)} / {two(count)}</span>
      <button class="round" type="button" aria-label="Next fabric" onclick={() => go(1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
      </button>
      <button class="back" type="button" onclick={() => onshot('seat')}>
        <span class="narrow" aria-hidden="true">←&nbsp;</span>Back<span class="wide">&nbsp;to the room</span>
      </button>
    </nav>
  </div>

  <!-- Phones: the six cloths as tabs sewn onto the top of the cards, each cut from its own photo
       (the user, 2026-12-16: "5 IS GREATE BUT MAKE IT EASIER TO CLICK"): they fill the width, so
       each is about 60 px by 54 px, over the 44 px a finger needs. -->
  <div class="tabs" role="group" aria-label="Fabrics">
    {#each FABRIC_SHOWCASE as f (f.shot)}
      <button
        class="tab"
        class:on={f.shot === fabric.shot}
        type="button"
        aria-label={f.title}
        aria-current={f.shot === fabric.shot}
        onclick={() => f.shot !== fabric.shot && onshot(f.shot)}
      >
        {#if f.photo}<PictureBox src={f.photo} />{/if}
        <span class="tab-number">{two(f.number)}</span>
      </button>
    {/each}
  </div>

  {#key fabric.shot}
    <!-- the swipe is a shortcut on top of the tabs, which are the buttons -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="cards"
      ontouchstart={touchStart}
      ontouchend={touchEnd}
      class:more
      bind:this={cards}
      onscroll={measure}
      in:fly={{ y: 16, duration: 600 }}
    >
      <!-- a tap anywhere on it opens and closes the cards on a phone; the button is the keyboard's way -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <article class="card main" onclick={tapCard}>
        <i class="band" aria-hidden="true"></i>
        <i class="band low" aria-hidden="true"></i>
        <span class="grip" aria-hidden="true"></span>
        <div class="top">
          <span class="label">{fabric.label}</span>
          <span class="number">No. {two(fabric.number)}</span>
        </div>
        <h2>{fabric.title}</h2>
        {#if fabric.malay}<p class="malay">{fabric.malay}</p>{/if}
        <button class="more-toggle" type="button" aria-expanded={more} onclick={toggle}>
          {more ? 'Less' : 'More about it'}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={more ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'} /></svg>
        </button>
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
        <div class="pictures">
          <PictureStrip pictures={fabric.pictures} show={fabric.show} />
        </div>
      {/if}
      <button
        class="scroll-hint"
        class:shown={below}
        type="button"
        tabindex="-1"
        aria-hidden="true"
        onclick={() => cards.scrollBy({ top: cards.clientHeight * SCROLL_STEP, behavior: 'smooth' })}
      >
        Scroll for more
        <svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" /></svg>
      </button>
    </div>
  {/key}
</div>

<style>
  .fabric {
    --text: #f1e6d2;
    --line: color-mix(in srgb, var(--accent) 55%, transparent);
    --cards-width: min(500px, 36vw);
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
    top: 64px;
    bottom: 24px;
    left: var(--edge);
    right: calc(var(--cards-width) + 2 * var(--edge));
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 20px;
  }
  .float {
    flex: 1 1 auto;
    min-height: 0;
    width: min(620px, 100%);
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
  .pill,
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
    min-height: 44px;
    margin-left: 10px;
    padding: 10px 18px;
    border-radius: 999px;
    font: 500 13px var(--fabric-sans);
    letter-spacing: 0.04em;
    cursor: pointer;
  }
  /* How the cloth's sharp photo is coming, over the arrows: laid on top, so the cloth's box keeps its size */
  .photo-state {
    position: absolute;
    bottom: 58px;
    pointer-events: auto;
  }
  .pill {
    padding: 8px 16px;
    border-radius: 999px;
  }
  /* only when it takes a while */
  .late {
    animation: come 0.3s 0.5s both;
  }
  @keyframes come {
    from {
      opacity: 0;
    }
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
  }
  /* The cards are cut from the cloth itself: its photo under a see-through layer of the card's
     colour (both from the cloth: showcase/colours.js), the woven gold band of a songket along the
     name's card, top and bottom, in the cloth's thread colour (the user, 2026-12-16: "number 2b
     much better just ensuyre the colouirs follow the keringkam"). The layer is an inset shadow,
     so it is one flat colour over the photo and under the words. */
  .card {
    --photo-shade: color-mix(in srgb, var(--card) 76%, transparent);
    background-image: var(--photo);
    background-size: var(--photo-size, 360px);
    background-position: center;
    box-shadow:
      inset 0 0 0 100vmax var(--photo-shade),
      0 20px 50px rgba(0, 0, 0, 0.45);
  }
  .main {
    --band: 14px;
    flex: none; /* clipped for the bands, so it would shrink in the scrolling column */
    overflow: hidden;
  }
  .band {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: var(--band);
    background: var(--accent);
    --band-weave: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='14'%3E%3Cpath d='M0 13.5L9 2.5L18 13.5' fill='none' stroke='black' stroke-width='1.4'/%3E%3Cpath d='M4.5 14L9 8.5L13.5 14Z'/%3E%3Cpath d='M0 .6h18' stroke='black'/%3E%3Ccircle cx='0' cy='7' r='1.1'/%3E%3Ccircle cx='18' cy='7' r='1.1'/%3E%3C/svg%3E")
      left center / 18px var(--band) repeat-x;
    -webkit-mask: var(--band-weave);
    mask: var(--band-weave);
    border-bottom: 1px solid var(--line);
  }
  .band.low {
    top: auto;
    bottom: 0;
    transform: scaleY(-1);
  }
  .grip {
    display: none;
  }
  /* "Scroll for more": it sits at the foot of what is in view while more cards wait below */
  .scroll-hint {
    position: sticky;
    bottom: 6px;
    align-self: center;
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: -34px; /* over the last card's foot, not a gap of its own */
    padding: 6px 12px 6px 14px;
    border: 1px solid var(--accent);
    border-radius: 999px;
    background: var(--card);
    color: var(--accent);
    font: 600 10px var(--fabric-sans);
    letter-spacing: 0.16em;
    text-transform: uppercase;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.5);
    cursor: pointer;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.3s;
  }
  .scroll-hint.shown {
    opacity: 1;
    pointer-events: auto;
  }
  .scroll-hint svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    animation: nudge 1.6s ease-in-out infinite;
  }
  @keyframes nudge {
    50% {
      transform: translateY(3px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .scroll-hint svg {
      animation: none;
    }
  }
  .main {
    padding: calc(30px + var(--band)) 36px calc(32px + var(--band));
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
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
  /* the pictures stand alone, each in its own card (PictureStrip) */
  .pictures {
    color: var(--text);
  }

  .more-toggle,
  .tabs,
  .narrow {
    display: none;
  }

  /* Phones: the cloth fills the screen; under it the arrows, then the cards folded down to the
     name. "More about it" opens them over the lower half, and the cloth's box shrinks above them
     (the ResizeObserver tells the scene). The phone's own bars are kept clear (safe-area). */
  @media (max-width: 700px) {
    .fabric {
      --edge: var(--phone-edge);
      --cards-width: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
      box-sizing: border-box;
      padding: 60px var(--edge) calc(var(--edge) + env(safe-area-inset-bottom));
    }
    .stage {
      position: static;
      flex: 1 1 auto;
      min-height: 0;
      gap: 10px;
    }
    /* the cloth as wide as the screen, from under the header down behind the arrows. The scene fits
       it in this box, then grows it to the right (fabricFloat.js GROW); the box starts left of the
       screen by half that growth, so the grown cloth sits in the middle */
    .float {
      align-self: flex-start;
      width: calc(100% + 2 * var(--edge));
      margin: -8px 0 -64px calc(-1 * var(--edge) - 12%);
    }
    /* the tabs and a swipe take the arrows' place; Back goes up under the name */
    nav {
      position: absolute;
      top: 60px;
      left: var(--edge);
    }
    .photo-state {
      top: 60px;
      bottom: auto;
      right: var(--edge);
      max-width: calc(100% - 2 * var(--edge) - 90px); /* clear of Back */
    }
    .pill {
      border-radius: 22px;
    }
    .round,
    .count,
    .wide {
      display: none;
    }
    .narrow {
      display: inline;
    }
    .back {
      margin: 0;
      padding: 11px 16px;
      font-size: 13px;
    }
    .tabs {
      flex: none;
      display: flex;
      align-items: flex-end;
      gap: 5px;
      height: 72px;
      margin-bottom: -10px; /* sewn straight onto the cards: no gap */
      pointer-events: auto;
    }
    .tab {
      flex: 1;
      min-width: 0;
      height: 54px;
      position: relative;
      overflow: hidden;
      padding: 0;
      border: 1.5px solid color-mix(in srgb, var(--accent) 55%, transparent);
      border-bottom: none;
      border-radius: 10px 10px 0 0;
      --box-height: 100%;
      --picture-width: 140px;
      --picture-height: auto;
      --load-top: 26px; /* under the number */
      background: var(--card);
      color: var(--accent);
      box-shadow: 0 -4px 12px rgba(0, 0, 0, 0.35);
      cursor: pointer;
      transition: height 0.3s;
    }
    .tab::after {
      content: '';
      position: absolute;
      inset: 0;
      background: rgba(0, 0, 0, 0.3);
    }
    .tab.on {
      height: 72px;
      border-color: var(--accent);
    }
    .tab.on::after {
      content: none;
    }
    .tab-number {
      position: absolute;
      z-index: 1; /* over the shade */
      top: 6px;
      left: 50%;
      transform: translateX(-50%);
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(0, 0, 0, 0.55);
      color: var(--text);
      font: 600 12px var(--fabric-sans);
      letter-spacing: 0.06em;
    }
    .tab:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    .cards {
      position: static;
      flex: none;
      width: auto;
      max-height: 58dvh;
      overscroll-behavior: contain;
      gap: 10px;
    }
    .main {
      padding: calc(10px + var(--band)) 18px calc(8px + var(--band));
      border-top-left-radius: 0;
      border-top-right-radius: 0;
      cursor: pointer;
    }
    .grip {
      display: block;
      width: 36px;
      height: 4px;
      margin: 0 auto 8px;
      border-radius: 2px;
      background: color-mix(in srgb, var(--accent) 70%, transparent);
    }
    h2 {
      margin: 6px 0 2px;
      font-size: 26px;
    }
    .malay {
      font-size: 15px;
    }
    .more-toggle {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 6px 0 0 auto;
      padding: 8px 2px 4px;
      border: none;
      background: none;
      color: var(--accent);
      font: 600 11px var(--fabric-sans);
      letter-spacing: 0.16em;
      text-transform: uppercase;
      cursor: pointer;
    }
    .more-toggle svg {
      width: 16px;
      height: 16px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
    }
    /* open: Less sits top right, where the number was (the count under the cloth shows it) */
    .more .more-toggle {
      position: absolute;
      top: 8px;
      right: 16px;
      margin: 0;
    }
    .more .number {
      visibility: hidden;
    }
    .cards:not(.more) .rule,
    .cards:not(.more) .story,
    .cards:not(.more) .details,
    .cards:not(.more) .pictures {
      display: none;
    }
    .details {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
