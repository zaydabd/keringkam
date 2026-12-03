// Waterfront zone map: plan view, river at top, house at bottom. 1 m = 12 px.
import sharp from 'sharp';
const out = process.argv[2];
const S = 12, X0 = -50, X1 = 50, ZT = -26, ZB = 12;
const W = (X1 - X0) * S, H = (ZB - ZT) * S + 90;
const px = (x) => (x - X0) * S, pz = (z) => (z - ZT) * S;
const rect = (x0, z0, x1, z1, fill, extra = '') => `<rect x="${px(x0)}" y="${pz(Math.min(z0, z1))}" width="${(x1 - x0) * S}" height="${Math.abs(z1 - z0) * S}" fill="${fill}" ${extra}/>`;
const label = (x, z, t, size = 15, fill = '#222') => `<text x="${px(x)}" y="${pz(z)}" font-family="Segoe UI, Arial" font-size="${size}" fill="${fill}" text-anchor="middle" dominant-baseline="middle">${t}</text>`;
const num = (x, z, n) => `<circle cx="${px(x)}" cy="${pz(z)}" r="13" fill="#fff" stroke="#333" stroke-width="2"/>${label(x, z + 0.05, n, 15, '#000')}`;
let g = '';
g += rect(X0, ZT, X1, -18, '#8fb8c9'); // river
g += label(-30, -22, 'RIVER (bridge, boats: not in this layer)', 16, '#1d3f52');
g += rect(X0, -18, X1, -17.6, '#e8e0cf'); // kerb
for (let x = -48; x <= 48; x += 1.7) g += `<rect x="${px(x) - 2}" y="${pz(-17.7) - 2}" width="4" height="4" fill="#111"/>`;
g += `<line x1="${px(X0)}" y1="${pz(-17.7)}" x2="${px(X1)}" y2="${pz(-17.7)}" stroke="#111" stroke-width="1.5"/>`;
g += rect(X0, -17.6, X1, -11, '#a98d73'); // promenade
g += rect(X0, -11, X1, -9.6, '#a9cf7c'); // verge
g += rect(X0, -9.6, X1, -6.8, '#6f9a4f'); // bank (a gentle slope)
g += rect(X0, -6.8, X1, ZB, '#c4dd96'); // terrace
// house + garden
g += rect(-4.31, -5.61, 1.45, 1.31, '#c9a27a', 'stroke="#5a3d22" stroke-width="2"');
g += label(-1.4, -2.2, 'HOUSE', 14, '#3a2410');
g += rect(-5.1, -6.6, 2.3, -5.61, '#c2407f', 'opacity="0.8"');
g += rect(1.45, -5.61, 2.3, 1.31, '#c2407f', 'opacity="0.8"');
g += rect(-5.1, -5.61, -4.31, 1.31, '#c2407f', 'opacity="0.8"');
// window view wedge from the window eye
const ex = -0.475, ez = -4.62, len = 30, a0 = -17, a1 = 58;
const pt = (a) => [ex + len * Math.sin(a * Math.PI / 180), ez - len * Math.cos(a * Math.PI / 180)];
const [ax, az] = pt(a0), [bx, bz] = pt(a1);
g += `<polygon points="${px(ex)},${pz(ez)} ${px(ax)},${pz(az)} ${px(bx)},${pz(bz)}" fill="#fff" opacity="0.35" stroke="#fff" stroke-width="2" stroke-dasharray="6 4"/>`;
g += label(9, -24.4, 'window view (keep open)', 14, '#fff');
// steps down the bank
for (let i = 0; i < 8; i++) g += rect(3, -7.05 - i * 0.35, 5, -7.4 - i * 0.35, i % 2 ? '#d8cfbe' : '#cfc4b0');
g += rect(3, -9.85, 5, -11, '#cfc4b0');
// bank shrubs (low)
for (let x = -48; x <= 48; x += 2.2) if (x < 1.8 || x > 6.2) g += `<circle cx="${px(x)}" cy="${pz(-8.2)}" r="${0.9 * S}" fill="#3f7a3a" stroke="#2c5a28"/>${x % 6.6 < 2.2 ? `<circle cx="${px(x) + 4}" cy="${pz(-7.6)}" r="3" fill="#e0475b"/>` : ''}`;
// shade trees on the verge, 12 m apart, skipping the window view
const trees = [-46, -34, -22, -10, 22, 34, 46];
for (const x of trees) g += `<circle cx="${px(x)}" cy="${pz(-10.3)}" r="${4 * S}" fill="#2f6b2f" opacity="0.55" stroke="#1d4a1d" stroke-width="2"/><circle cx="${px(x)}" cy="${pz(-10.3)}" r="4" fill="#5a3d22"/>`;
// benches between trees, facing the river
for (const x of [-40, -28, -16, 28, 40, 4, 12]) g += rect(x - 0.9, -10.6, x + 0.9, -10.1, '#8a5a2b', 'stroke="#4a2f12"');
// promenade swirls hint
for (let x = -44; x <= 44; x += 9) g += `<circle cx="${px(x)}" cy="${pz(-14.3)}" r="${1.6 * S}" fill="none" stroke="#e5d2a8" stroke-width="5" opacity="0.7"/>`;
// backdrop
g += rect(X0, 7, X1, ZB, '#2f5e33', 'opacity="0.75"');
g += label(-30, 9.5, 'tree belt behind the house (option)', 14, '#fff');
// numbers
g += num(-44, -8.2, 1); g += num(-34, -10.3, 2); g += num(-12, -14.3, 3); g += num(-25, -17.8, 4);
g += num(-20, 3, 5); g += num(-48, -14.3, 6); g += num(6.5, -8.4, 7);
// scale + legend
const ly = (ZB - ZT) * S + 20;
g += `<rect x="0" y="${ly - 20}" width="${W}" height="90" fill="#fbf8f1"/>`;
g += `<line x1="20" y1="${ly + 10}" x2="${20 + 10 * S}" y2="${ly + 10}" stroke="#000" stroke-width="3"/><text x="20" y="${ly + 30}" font-family="Segoe UI, Arial" font-size="13">10 m</text>`;
g += `<text x="180" y="${ly + 8}" font-family="Segoe UI, Arial" font-size="14">1 planted bank   2 shade trees + grass verge   3 promenade   4 kerb + railing (keep)   5 lawn round the house   6 street runs on into the haze   7 steps down from the house</text>`;
g += `<text x="180" y="${ly + 32}" font-family="Segoe UI, Arial" font-size="13" fill="#555">Plan view, river at the top. Brown bars: benches facing the river. Pink: the house's bougainvillea (layer 1, kept). Sizes are estimates.</text>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${g}</svg>`;
await sharp(Buffer.from(svg)).png().toFile(out);
console.log('saved', out);
