<script>
  // The menu: one panel with every control in three tabs. A card at the right on a computer, a tablet
  // or a phone on its side; a sheet over the lower part of a phone held upright, so the picture shows
  // above it while a setting changes. Its tabs and Close button stay in place while the rest scrolls.
  // Closed, it stays on the page, hidden: the Graphics panel keeps the changes not saved yet.
  /** @type {{ open: boolean, tab: string, tabs: { id: string, label: string, body: import('svelte').Snippet }[], onclose: () => void }} */
  let { open, tab = $bindable(), tabs, onclose } = $props();
  let panel = $state();
  let close = $state();

  // Opened: the keyboard starts at the Close button. Closed: back to the button that opened it.
  $effect(() => {
    if (!open) return;
    const opener = document.activeElement;
    close.focus({ preventScroll: true });
    return () => opener?.isConnected && opener.focus({ preventScroll: true });
  });

  const STEPS = { ArrowRight: 1, ArrowLeft: -1 };
  function onTabKey(e) {
    const step = STEPS[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (tabs.findIndex((t) => t.id === tab) + step + tabs.length) % tabs.length;
    tab = tabs[next].id;
    document.getElementById(`tab-${tab}`).focus();
  }
</script>

<!-- A press on the picture, or anything else outside the menu, closes it too. -->
<svelte:window
  onkeydown={(e) => open && e.key === 'Escape' && onclose()}
  onpointerdown={(e) => open && !panel.contains(e.target) && onclose()}
/>

<section id="menu" class="menu-panel" aria-label="Menu" hidden={!open} bind:this={panel}>
  <div class="bar">
    <div class="tabs" role="tablist" aria-label="Menu">
      {#each tabs as t (t.id)}
        <button
          id="tab-{t.id}"
          type="button"
          role="tab"
          aria-selected={t.id === tab}
          aria-controls={t.id}
          tabindex={t.id === tab ? 0 : -1}
          onkeydown={onTabKey}
          onclick={() => (tab = t.id)}
        >
          {t.label}
        </button>
      {/each}
    </div>
    <button class="close" type="button" aria-label="Close the menu" bind:this={close} onclick={onclose}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
  </div>
  {#each tabs as t (t.id)}
    <div id={t.id} class="page" role="tabpanel" aria-labelledby="tab-{t.id}" hidden={t.id !== tab}>
      {@render t.body()}
    </div>
  {/each}
</section>

<style>
  /* The controls inside: app.css (.menu-panel). */
  section {
    position: absolute;
    z-index: 2;
    top: var(--room-top);
    right: var(--room-right);
    box-sizing: border-box;
    width: min(380px, 100vw - var(--room-left) - var(--room-right));
    max-height: calc(100dvh - var(--room-top) - var(--room-bottom));
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid rgba(var(--cream-rgb), 0.4);
    border-radius: 16px;
    background: var(--brown);
    color: var(--cream);
    font-size: 14px;
    animation: arrive 180ms ease-out;
  }
  section[hidden],
  .page[hidden] {
    display: none;
  }
  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
  }
  .bar {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px;
    border-bottom: 1px solid rgba(var(--cream-rgb), 0.25);
  }
  .tabs {
    flex: 1;
    display: flex;
    gap: 4px;
  }
  .bar button {
    min-height: 44px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .bar button:hover {
    background: rgba(var(--cream-rgb), 0.12);
  }
  .bar button:focus-visible {
    outline: 2px solid var(--cream);
    outline-offset: -2px;
  }
  .tabs button {
    flex: 1;
    padding: 0 8px;
  }
  .tabs [aria-selected='true'] {
    background: rgba(var(--cream-rgb), 0.18);
    font-weight: 500;
  }
  .close {
    flex: none;
    width: 44px;
    display: grid;
    place-items: center;
  }
  .close svg {
    width: 22px;
    height: 22px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }
  .page {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    display: grid;
    align-content: start;
    gap: 16px;
    padding: 16px;
  }
  /* A phone held upright. One height, so the tabs do not move from page to page. */
  @media (max-width: 700px) and (min-height: 501px) {
    section {
      top: auto;
      left: 0;
      right: 0;
      bottom: 0;
      width: auto;
      height: 62dvh;
      max-height: none;
      border-width: 1px 0 0;
      border-radius: 18px 18px 0 0;
    }
    .page {
      padding-bottom: calc(16px + env(safe-area-inset-bottom));
    }
  }
  @media (prefers-reduced-motion: reduce) {
    section {
      animation: none;
    }
  }
</style>
