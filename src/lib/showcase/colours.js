// A fabric view's colours, taken from its cloth's photo: the card is the cloth's deepest colour
// made dark, the accent (lines, labels, the gold stars) its brightest thread colour, lightened
// until it reads clearly on the card. Worked out once per photo, in the browser.

const SAMPLE = 64; // the photo is read at this size: enough for its colours, quick to scan
const CARD_LIGHTNESS = 0.13; // the card's lightness (HSL): dark enough for cream text
const CARD_MAX_SATURATION = 0.5;
const ACCENT_MIN_CONTRAST = 5; // accent on card, WCAG contrast ratio (4.5 is the floor for small text)
const SHARE = 0.12; // the darkest / brightest share of the photo's pixels that set the colours

export const DEFAULT_COLOURS = { card: '#1c1410', accent: '#d6ae5c' };

const cache = new Map();

/** The { card, accent } colours for the photo at `url` (a Promise; cached). */
export function fabricColours(url) {
  if (!cache.has(url))
    cache.set(
      url,
      read(url).catch(() => DEFAULT_COLOURS),
    );
  return cache.get(url);
}

async function read(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: SAMPLE, height: SAMPLE });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
  const { data } = ctx.getImageData(0, 0, SAMPLE, SAMPLE);
  const px = [];
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] > 200) px.push(toHsl(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255));
  if (px.length < 50) return DEFAULT_COLOURS;
  const n = Math.max(1, Math.round(px.length * SHARE));

  const deep = mean([...px].sort((a, b) => a.l - b.l).slice(0, n));
  const card = { h: deep.h, s: Math.min(deep.s, CARD_MAX_SATURATION), l: CARD_LIGHTNESS };

  // The thread: the brightest, most colourful pixels (gold on black, white on maroon ...).
  const thread = mean([...px].sort((a, b) => b.l * (0.35 + b.s) - a.l * (0.35 + a.s)).slice(0, n));
  const accent = { ...thread, s: Math.min(thread.s, 0.75) };
  while (contrast(accent, card) < ACCENT_MIN_CONTRAST && accent.l < 0.95) accent.l += 0.02;

  return { card: hex(card), accent: hex(accent) };
}

// ---- colour helpers ----

function mean(list) {
  // hue is an angle: average it as a direction, weighted by saturation
  let x = 0,
    y = 0,
    s = 0,
    l = 0;
  for (const c of list) {
    x += Math.cos(c.h * 2 * Math.PI) * c.s;
    y += Math.sin(c.h * 2 * Math.PI) * c.s;
    s += c.s;
    l += c.l;
  }
  return { h: (Math.atan2(y, x) / (2 * Math.PI) + 1) % 1, s: s / list.length, l: l / list.length };
}

function toHsl(r, g, b) {
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    l = (max + min) / 2,
    d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h / 6, s, l };
}

function toRgb({ h, s, l }) {
  const k = (n) => (n + h * 12) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

function luminance(c) {
  const [r, g, b] = toRgb(c).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const hex = (c) =>
  '#' +
  toRgb(c)
    .map((v) =>
      Math.round(Math.max(0, Math.min(1, v)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
