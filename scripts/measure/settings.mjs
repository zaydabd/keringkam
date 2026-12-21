// Prints the Lightest preset with overrides as the graphics settings JSON (for LS=... in gpu-times.cjs, window-shot.mjs): node scripts/measure/settings.mjs key=value ...
const { PRESETS } = await import(new URL('../../src/lib/three/scene/settings/quality.js', import.meta.url));
const { label, ...s } = PRESETS[process.env.PRESET ?? 'lightest'];
for (const kv of process.argv.slice(2)) {
  const [k, v] = kv.split('=');
  s[k] = isNaN(v) ? v : Number(v);
}
console.log(JSON.stringify(s));
