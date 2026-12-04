// In-between tones (the blend list's item 6, in a file of its own, with its own Look switch: the
// user, 2026-12-04). The bright lawn ran straight into dark crowns, so the trees looked cut out.
// A painter puts a middle step between them: the tops of the crowns catch the open sky, so leaves
// facing up are lifted to a tone between the crown's own mid and light greens, on the shaded side
// as well as the sunlit one. Each crown then reads light top, middle, dark underneath. Only a
// lift (never darker), in the crown's own greens (no new hue, nothing washed out), with a cel
// step rather than a gradient.
//
// Every outside plant whose cel ramp (vegetation/celFoliage.js celRamp, nipah.js toonRamp) runs on
// a view-space `vNormal` takes it: tree and bush crowns, their far blobs, the nipah. Not the far
// bank's grass blades (their normal is the bank's: the whole bank would lift), nor the
// bougainvillea (under the window nearly all its leaves face up, so it only went paler). Nothing
// in the room is touched. The values are design choices.

const TONES = {
  top: 0.5, // the tops' tone: this far from the crown's mid green (0) to its light green (1)
  up: [0.5, 0.6], // leaves facing up this much (normal·up) take it: a cel step, soft over this range
};

const RAMP = /vec3 (celRamp|toonRamp)\(float shade\) \{/;

/** Patches one material's ramp; false when it has none, or is grass. */
function lift(m, uniforms) {
  if (!m?.isShaderMaterial || m.userData.tones || m.uniforms?.paintMix || !m.uniforms?.tone2) return false;
  const name = m.fragmentShader.match(RAMP)?.[1];
  if (!name || !/varying vec3 vNormal;/.test(m.fragmentShader) || !m.fragmentShader.includes('void main() {') || m.fragmentShader.includes('bractRamp')) return false;
  m.userData.tones = true;
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    before?.call(m, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(RAMP, `vec3 ${name}Base(float shade) {`)
      .replace(
        'void main() {',
        /* glsl */ `uniform float tonesOn;
float tonesTop = 0.0;
vec3 ${name}(float shade) {
  vec3 col = ${name}Base(shade);
  return mix(col, max(col, mix(tone1, tone2, ${TONES.top.toFixed(3)})), tonesOn * tonesTop);
}
void main() {
  tonesTop = smoothstep(${TONES.up[0].toFixed(3)}, ${TONES.up[1].toFixed(3)}, dot(normalize(vNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));`,
      );
  };
  m.customProgramCacheKey = () => `${key.call(m)}|tones`;
  m.needsUpdate = true;
  return true;
}

/**
 * Adds the in-between tones to the plants under `roots` (the outside's), once, after the scene is
 * made (scene/index.js). Returns { stats, set(on), dispose() }: set switches them at once.
 */
export function applyTones({ roots, on }) {
  const uniforms = { tonesOn: { value: on ? 1 : 0 } };
  const seen = new Set();
  let lifted = 0;
  for (const root of roots) {
    root?.traverse((o) => {
      for (const m of [o.material].flat()) {
        if (!m || seen.has(m)) continue;
        seen.add(m);
        lifted += lift(m, uniforms) ? 1 : 0;
      }
    });
  }
  return {
    stats: { lifted },
    set: (v) => (uniforms.tonesOn.value = v ? 1 : 0),
    dispose() {},
  };
}
