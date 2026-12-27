<script>
  // One choice of a few, as a row of buttons that wraps on a narrow screen. A click, not a change:
  // the one already picked is picked again too (a time of day puts its preset back).
  /** @type {{ legend: string, options: { value: string, label: string }[], value: string, onpick: (value: string) => void }} */
  let { legend, options, value, onpick } = $props();
  const name = $props.id();
</script>

<fieldset>
  <legend>{legend}</legend>
  <div class="choices">
    {#each options as o (o.value)}
      <label>
        <input type="radio" {name} value={o.value} checked={o.value === value} onclick={() => onpick(o.value)} />
        {o.label}
      </label>
    {/each}
  </div>
</fieldset>

<style>
  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: none;
  }
  legend {
    margin-bottom: 8px;
    padding: 0;
    font-weight: 500;
  }
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .choices label {
    position: relative;
    flex: 1 1 auto;
    display: flex;
    justify-content: center;
    align-items: center;
    box-sizing: border-box;
    min-height: var(--touch);
    padding: 4px 8px;
    border: 1px solid rgba(var(--cream-rgb), 0.4);
    border-radius: 10px;
    text-align: center;
    cursor: pointer;
  }
  .choices label:hover {
    background: rgba(var(--cream-rgb), 0.12);
  }
  .choices label:has(:checked) {
    border-color: var(--cream);
    background: var(--cream);
    color: var(--brown);
  }
  .choices label:has(:focus-visible) {
    outline: 2px solid var(--cream);
    outline-offset: 2px;
  }
  /* over its whole button but unseen: the button's look says it */
  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
</style>
