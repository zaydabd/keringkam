// Prints the Lightest preset with overrides as the graphics settings JSON (for LS=... in perf-run): node research/uhd620/ls.mjs key=value ...
const { PRESETS } = await import('file:///D:/Downloads/keringkam/src/lib/three/scene/settings/quality.js');
const { label, ...s } = PRESETS[process.env.PRESET ?? 'lightest'];
for (const kv of process.argv.slice(2)) { const [k, v] = kv.split('='); s[k] = isNaN(v) ? v : Number(v); }
console.log(JSON.stringify(s));
