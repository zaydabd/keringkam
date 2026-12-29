<script>
  // What a picture that comes later shows meanwhile: a spinner (with `loading`, its words), then, if
  // the download failed, `failed` and "Try again". Without `onretry` a failed one shows nothing.
  // `state`: 'loading', 'failed', or anything else for nothing. It takes the colour of its place.
  let { state, loading = '', failed = 'Couldn’t load', onretry } = $props();
</script>

{#if state === 'loading'}
  <span class="load"><i class="spinner" aria-hidden="true"></i>{loading}</span>
{:else if state === 'failed' && onretry}
  <span class="load">{failed}<button type="button" onclick={onretry}>Try again</button></span>
{/if}

<style>
  .load {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px 10px;
    font: 500 13px var(--fabric-sans);
  }
  .spinner {
    box-sizing: border-box;
    width: var(--spinner, 18px);
    height: var(--spinner, 18px);
    border: 2px solid color-mix(in srgb, currentColor 25%, transparent);
    border-top-color: currentColor;
    border-radius: 50%;
    animation: turn 0.9s linear infinite;
  }
  @keyframes turn {
    to {
      transform: rotate(1turn);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .spinner {
      animation-duration: 3s;
    }
  }
  button {
    min-height: var(--touch);
    padding: 0 14px;
    border: 1px solid currentColor;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
</style>
