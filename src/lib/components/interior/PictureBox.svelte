<script>
  // A box that waits for its picture (LoadState.svelte), then fades it in. It fills its parent's
  // width; the parent sets its height and corners (--box-height, --box-radius), and the picture's own
  // size where it is not the box's (--picture-width, --picture-height), and --load-top to keep the spinner clear of words at the top.
  // `retry`: a failed picture says so, with "Try again"; else its box stays plain.
  import LoadState from './LoadState.svelte';

  let { src, alt = '', retry = false } = $props();
  let state = $state('loading');
</script>

<span class="box">
  {#if state !== 'failed'}
    <img
      {src}
      {alt}
      loading="lazy"
      class:shown={state === 'done'}
      onload={() => (state = 'done')}
      onerror={() => (state = 'failed')}
    />
  {/if}
  <!-- trying again puts a new picture in, which is asked for afresh -->
  <LoadState {state} onretry={retry ? () => (state = 'loading') : undefined} />
</span>

<style>
  .box {
    display: grid;
    grid-template: 100% / 100%;
    place-items: center;
    width: 100%;
    height: var(--box-height);
    border-radius: var(--box-radius);
    overflow: hidden;
    background: rgba(0, 0, 0, 0.25);
  }
  .box > :global(*) {
    grid-area: 1 / 1;
  }
  .box > :global(.load) {
    margin-top: var(--load-top, 0);
  }
  img {
    width: var(--picture-width, 100%);
    height: var(--picture-height, 100%);
    max-width: none;
    object-fit: cover;
    opacity: 0;
    transition: opacity 0.4s;
  }
  .shown {
    opacity: 1;
  }
</style>
