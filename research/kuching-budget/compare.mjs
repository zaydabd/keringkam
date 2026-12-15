// Before/after of the window view: both frames side by side, then the far bank's trees enlarged.
// node research/kuching-budget/compare.mjs <before.png> <after.png> <out.png>
import sharp from 'sharp';
const [a, b, out, box, la = 'Before', lb = 'After'] = process.argv.slice(2); // box: left,top,width,height of the enlarged part
const [cl, ct, cw, ch] = (box ?? '400,470,1160,240').split(',').map(Number);
const crop = { left: cl, top: ct, width: cw, height: ch };
const label = (t, w, h) => Buffer.from(`<svg width="${w}" height="${h}"><rect x="8" y="8" width="${t.length * 13 + 20}" height="34" rx="6" fill="rgba(0,0,0,0.6)"/><text x="18" y="32" font-family="Arial" font-size="22" fill="white">${t}</text></svg>`);
const full = async (f, t) => sharp(await sharp(f).resize(960, 540).toBuffer()).composite([{ input: label(t, 960, 540), top: 0, left: 0 }]).png().toBuffer();
const zoom = async (f, t) => sharp(await sharp(f).extract(crop).resize(1920, Math.round(1920 * crop.height / crop.width), { kernel: 'nearest' }).toBuffer()).composite([{ input: label(t, 1920, Math.round(1920 * crop.height / crop.width)), top: 0, left: 0 }]).png().toBuffer();
const zh = Math.round(1920 * crop.height / crop.width);
await sharp({ create: { width: 1920, height: 540 + 2 * zh, channels: 3, background: '#000' } })
  .composite([
    { input: await full(a, la), top: 0, left: 0 },
    { input: await full(b, lb), top: 0, left: 960 },
    { input: await zoom(a, 'Before (enlarged)'), top: 540, left: 0 },
    { input: await zoom(b, 'After (enlarged)'), top: 540 + zh, left: 0 },
  ]).png().toFile(out);
