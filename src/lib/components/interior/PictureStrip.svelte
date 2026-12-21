<script>
  // The pictures at the bottom of a fabric's view (showcase/fabrics.js): `show` of them side by
  // side. With more pictures than that, a carousel: the arrows slide it one picture at a time,
  // the dots show where you are. Each picture sits in its own thin-edged card, its caption in a
  // small card below it; the two slide together.
  let { pictures, show } = $props();

  const GAP_PX = 10; // between pictures (also in the CSS below)
  const per = $derived(Math.min(show, pictures.length));
  const carousel = $derived(pictures.length > show);
  const last = $derived(pictures.length - per); // the furthest the strip can slide
  let start = $state(0);
  const step = (d) => (start = Math.max(0, Math.min(last, start + d)));
</script>

<div class="strip" style="--per: {per}; --start: {start}; --gap: {GAP_PX}px">
  <div class="window">
    <ul class="track">
      {#each pictures as p, i (p.url + i)}
        <li aria-hidden={carousel && (i < start || i >= start + per)}>
          <div class="photo"><img src={p.url} alt={p.caption ?? ''} loading="lazy" class:tall={per === 1} /></div>
          {#if p.caption}<p class="caption">{p.caption}</p>{/if}
        </li>
      {/each}
    </ul>
    {#if carousel}
      <button
        class="arrow prev"
        type="button"
        aria-label="Previous picture"
        disabled={start === 0}
        onclick={() => step(-1)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      </button>
      <button
        class="arrow next"
        type="button"
        aria-label="Next picture"
        disabled={start === last}
        onclick={() => step(1)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
      </button>
    {/if}
  </div>
  {#if carousel}
    <div class="dots" aria-hidden="true">
      {#each { length: last + 1 } as _, i (i)}
        <span class:on={i === start}></span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .window {
    position: relative;
    overflow: hidden;
  }
  .track {
    display: flex;
    gap: var(--gap);
    margin: 0;
    padding: 0;
    list-style: none;
    /* one picture and its gap is (the strip's width + one gap) / per */
    transform: translateX(calc(-1 * var(--start) * (100% + var(--gap)) / var(--per)));
    transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
  }
  li {
    flex: 0 0 calc((100% - (var(--per) - 1) * var(--gap)) / var(--per));
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  /* the picture's card: the edge hugs the photo */
  .photo,
  .caption {
    box-sizing: border-box;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: color-mix(in srgb, var(--card) 90%, transparent);
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.4);
  }
  .photo {
    padding: 5px;
  }
  img {
    width: 100%;
    height: 150px;
    object-fit: cover;
    border-radius: 3px;
    display: block;
    background: rgba(0, 0, 0, 0.25);
  }
  img.tall {
    height: 210px;
  }
  .caption {
    margin: 0;
    padding: 9px 14px 10px;
    font: italic 400 15px/1.35 var(--fabric-serif);
    color: color-mix(in srgb, var(--text) 78%, transparent);
  }
  .arrow {
    position: absolute;
    top: 50%;
    width: 36px;
    height: 36px;
    margin-top: -36px; /* centred on the picture, above its caption */
    display: grid;
    place-items: center;
    border: 1px solid color-mix(in srgb, var(--accent) 60%, transparent);
    border-radius: 50%;
    background: color-mix(in srgb, var(--card) 85%, transparent);
    color: var(--accent);
    cursor: pointer;
  }
  .arrow svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
  }
  .arrow:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .arrow:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .prev {
    left: 8px;
  }
  .next {
    right: 8px;
  }
  .dots {
    display: flex;
    justify-content: center;
    gap: 6px;
    padding-top: 10px;
  }
  .dots span {
    width: 6px;
    height: 6px;
    border-radius: 3px;
    background: color-mix(in srgb, var(--accent) 35%, transparent);
    transition: width 0.3s;
  }
  .dots span.on {
    width: 18px;
    background: var(--accent);
  }
</style>
