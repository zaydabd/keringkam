<script>
  import Interior from './lib/components/Interior.svelte';

  // #/vegetation  procedural plant preview (query: plant, seed, lod, az, el, d, clean)
  // every other route is the kampung house interior (including #/ and #/interior).
  const read = () => location.hash.replace(/^#\/?/, '');
  let route = $state(read());
</script>

<svelte:window onhashchange={() => (route = read())} />

{#if route.split('?')[0] === 'vegetation'}
  {#await import('./lib/components/VegetationPreview.svelte')}
    <p class="preview-status" role="status">Loading plant preview…</p>
  {:then { default: VegetationPreview }}
    {#key route}
      <VegetationPreview />
    {/key}
  {:catch}
    <p class="preview-status" role="alert">Couldn’t load the plant preview. <a href="#/">Return to the gallery</a>.</p>
  {/await}
{:else}
  <Interior />
{/if}

<style>
  .preview-status {
    margin: 1rem;
    color: var(--cream);
  }
  .preview-status a {
    color: inherit;
  }
</style>
