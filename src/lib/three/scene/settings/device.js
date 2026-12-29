// The preset a new visitor starts on (the user, 2026-12-24: "loading screen should also try to detect the
// device capability", "we aim for smooth 30fps with barely any 1% lows"). By the graphics card: one whose
// name says enough gets its preset at once, any other draws a short test. A phone gets Medium
// (the user, 2026-12-26) without the test, unless its name says weak: its speed changes as it warms and in Low
// Power Mode, and one busy moment made the test pick the lowest for good. The device picks only where a visitor starts: a preset is the same on all of them. Kept in this browser; the visitor's own Graphics settings always win (quality.js loadQuality).

const ORDER = ['low', 'medium', 'high', 'veryHigh'];
const STORE = 'keringkam.device';
const VERSION = 3; // of the test and the presets' names: a pick from an earlier one is made again

// Clearly weak and clearly strong. Firefox gives a family ("..., or similar"): that says too little.
const WEAK =
  /swiftshader|llvmpipe|basic render|intel.*\b(u?hd) graphics|mali-[4t]|adreno \(tm\) [2-5]\d\d|powervr|geforce (gt|mx) ?\d/i;
const STRONG =
  /\brtx [2-9]0[5-9]0|\brtx [a-z]?\d{4}|\bgtx 1(0[78]0|66)|radeon (rx|pro w) ?(5[67]|6[6-9]|7[6-9]|90)\d\d/i;

/** The preset a card's name gives, or null when only a test can say. */
export function presetForCard(name, phone = false) {
  if (phone) return WEAK.test(name) ? 'low' : 'medium';
  if (!name || /or similar/i.test(name)) return null;
  if (WEAK.test(name)) return 'low';
  return STRONG.test(name) ? 'veryHigh' : null;
}

// The test's time a draw on the PC the presets were measured on (an RX 9070), and how many times slower a
// card may be and still draw each preset at about 40 frames a second (25 ms over PERFORMANCE.md's frame
// times there): room above 30 for the wind and the camera's moves. An estimate, until weaker cards are tried.
export const TEST_MS = 0.135;
const SLOWER = { veryHigh: 3.8, high: 5.5, medium: 13 };

/** The best preset for a card that takes `ms` a draw of the test. */
export const presetForTest = (ms) => Object.keys(SLOWER).find((p) => ms <= TEST_MS * SLOWER[p]) ?? 'low';

/** A device worked mainly by touch: a phone or a tablet, not a laptop with a touch screen. */
const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** A touch screen under 600 CSS pixels across its short side: a phone, not a tablet. */
const isPhone = () => isTouch() && Math.min(window.screen.width, window.screen.height) < 600;

/** The most frames a second (stage/steady.js), on every preset. */
export const fpsLimit = () => (isTouch() ? 30 : 60);

const SIZE = 1024; // px a side
const LONG = 12; // ms a measured round takes at least, so the clock's steps do not matter
const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float;
out vec4 colour;
void main() {
  vec3 p = vec3(gl_FragCoord.xy * 0.01, 1.0);
  for (int i = 0; i < 48; i++) p = fract(p.yzx * 1.7 + sin(p * 3.1) * 0.5);
  colour = vec4(p * 0.5, 0.5);
}`;

/** ms the card behind `gl` takes for one draw of the test. A fast one is through in about 50 ms. */
export function drawingTest(gl) {
  const program = gl.createProgram();
  for (const [type, text] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.viewport(0, 0, SIZE, SIZE);
  // Each draw is mixed with the one before. Without it a phone's card, which sorts a whole frame before
  // it paints, may paint only the last of them, and the test then finds it many times too fast.
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.SRC_ALPHA);
  const pixel = new Uint8Array(4);
  const round = (draws) => {
    const from = performance.now();
    for (let i = 0; i < draws; i++) gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // waits for the draws
    return performance.now() - from;
  };
  round(1); // the shader is built
  // the better of two: a card at rest wakes up first, and a driver may still be getting ready
  const best = (draws) => Math.min(round(draws), round(draws));
  let draws = 1;
  let ms = best(draws);
  while (ms < LONG && draws < 4096) ms = best((draws *= 2));
  return ms / draws;
}

/** The card's name as the browser gives it. */
export function cardName(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '';
}

const read = () => {
  try {
    const kept = JSON.parse(localStorage.getItem(STORE));
    return kept?.v === VERSION && ORDER.includes(kept.preset) ? kept : null;
  } catch {
    return null;
  }
};
const write = (pick) => {
  try {
    if (pick) localStorage.setItem(STORE, JSON.stringify({ v: VERSION, ...pick }));
    else localStorage.removeItem(STORE);
  } catch {
    // storage blocked: worked out again on the next visit
  }
};

let picked = null;
/** The preset for this device: the one kept from the last visit, else by the card's name or the test. */
export function devicePreset() {
  picked ??= read()?.preset ?? pick();
  return picked;
}

function pick() {
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  if (canvas) canvas.width = canvas.height = SIZE;
  const gl = canvas?.getContext('webgl2', { powerPreference: 'default', antialias: false });
  if (!gl) return 'veryHigh';
  const card = cardName(gl);
  let preset = presetForCard(card, isPhone());
  let ms = null;
  if (!preset) {
    ms = drawingTest(gl);
    preset = presetForTest(ms);
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  console.info('[device]', JSON.stringify({ card, testMs: ms && +ms.toFixed(3), preset }));
  write({ card, preset });
  return preset;
}

/** Forgets the kept preset when it was picked for another card than `gl`'s: the next visit picks again. */
export function checkCard(gl) {
  const kept = read();
  if (kept && kept.card !== cardName(gl)) write(null);
}

/** The next visit starts one preset lower: this one's frames dipped (stage/steady.js). Only for a preset picked here, and never on a phone: those stay on Medium (the user, 2026-12-26). */
export function startLower() {
  const kept = read();
  if (!picked || !kept || kept.preset !== picked || isPhone()) return;
  const lower = ORDER[ORDER.indexOf(picked) - 1];
  if (lower) write({ ...kept, preset: lower });
}
