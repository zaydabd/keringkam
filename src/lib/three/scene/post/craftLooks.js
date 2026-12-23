// The restyle pass's stranger looks (restyle.js; the user, 2026-12-23: "something more uniqe or
// something i wouldnt expect"): the room as something made by hand. Songket, glass beads, a
// shadow play, stained glass, cut paper. They also read the outline's buffers: which part a pixel
// belongs to (tEdge alpha), and how far it is (tDepth), from which comes its place in the room.
// Every number is a design choice.

import { PLAN } from '../world/plan.js';

const R = PLAN.room;
const v3 = (...v) => `vec3(${v.map((x) => x.toFixed(3)).join(', ')})`;

export const CRAFT = /* glsl */ `
  uniform sampler2D tEdge, tDepth;
  uniform vec2 nearFar;
  uniform vec3 eye;
  uniform float time; // seconds; stands still when the visitor asks for less motion
  // A cell's size on the view field, so that a whole number of cells goes round the horizon (no seam behind it).
  float pitch(float css) { float round1 = 6.2831853 * focal; return round1 / floor(round1 / (css * scale)); }
  // The screen place that reads the field at f (viewField, the other way).
  vec2 fieldToUv(vec2 f) {
    vec2 a = f / focal;
    vec3 c = vec3(sin(a.x) * cos(a.y), sin(a.y), -cos(a.x) * cos(a.y)) * viewRotation;
    return clamp(0.5 + focal * c.xy / max(-c.z, 0.05) / resolution, 0.5 * px, 1.0 - 0.5 * px);
  }
  float metres(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    return d >= 1.0 ? nearFar.y : nearFar.x * nearFar.y / (nearFar.y - d * (nearFar.y - nearFar.x));
  }
  vec3 placeOf(vec2 uv, float z) { return eye + viewRotation * (vec3((uv - 0.5) * resolution / focal, -1.0) * z); }
  // Metres in from the room's shell: about 0 on the walls, floor and ceiling, below 0 outside.
  float inFrom(vec3 p) {
    vec3 a = p - ${v3(R.x0, 0, R.z0)}, b = ${v3(R.x1, R.top, R.z1)} - p;
    return min(min(a.x, b.x), min(min(a.z, b.z), min(a.y, b.y)));
  }
  // What is at uv: 0 a wall, 1 the floor, 2 a thing in the room, 3 the view outside.
  float kindOf(vec2 uv) {
    vec3 p = placeOf(uv, metres(uv));
    float d = inFrom(p);
    return d < -0.25 ? 3.0 : d > 0.045 ? 2.0 : p.y < 0.06 ? 1.0 : 0.0;
  }
  // 1 where something nearer ends, or one kind of thing meets another.
  float borderAt(vec2 uv, float width) {
    float z = metres(uv), kind = kindOf(uv), e = 0.0;
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0471976;
      vec2 q = uv + vec2(cos(a), sin(a)) * width * scale * px;
      e = max(e, max(smoothstep(0.03, 0.06, abs(metres(q) - z) / z) * step(min(z, metres(q)), 12.0), step(0.5, abs(kindOf(q) - kind))));
    }
    return e;
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 57.3)); }
  float partOf(vec2 uv) { return texture2D(tEdge, uv).a; }
  // A fabric held up close is shown as itself (its own view); across the room it is made of what the room is.
  vec3 cloth(vec3 made) {
    float close = smoothstep(1.55, 1.3, metres(vUv));
    return mix(made, texture2D(tPlain, vUv).rgb, (1.0 - texture2D(tDiffuse, vUv).a) * max(fabric, close));
  }
  float keepOf(vec2 uv) { return 1.0 - texture2D(tDiffuse, uv).a; } // 1 on the fabrics
`;

export const CRAFT_LOOKS = {
  // Songket: silk with a gold weft laid over it. Light is woven: the brighter a place, the more
  // gold floats there, in the cloth's own diamonds.
  songket: {
    radius: 4,
    main: /* glsl */ `
    void main() {
      vec2 at = viewField(gl_FragCoord.xy, resolution, viewRotation, focal);
      float size = pitch(3.0);
      vec2 cell = at / size;
      vec2 id = floor(cell), f = fract(cell) - 0.5;
      vec2 uv = fieldToUv((id + 0.5) * size);
      vec3 c = texture2D(tDiffuse, uv).rgb;
      float kind = kindOf(uv);
      float l = pow(luma(c), 0.72);
      // The motif: diamonds of ten threads, a small one in the middle of each.
      // The walls are a sparse, large check, the floor a fine one, the things in the room close-woven.
      float n = kind < 0.5 ? 14.0 : kind < 1.5 ? 10.0 : 6.0;
      vec2 m = abs(mod(id, n) - 0.5 * n);
      float diamond = (m.x + m.y) / n;
      float motif = mix(diamond, fract(diamond * 2.0), 0.4);
      float gold = smoothstep(-0.05, 0.05, l * set_gold - (kind < 1.5 ? 0.42 + 0.62 * motif : 0.12 + 0.5 * motif));
      // The silk under it: deep, in the colour that was there.
      float top = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b));
      vec3 hue = (c - low) / max(top - low, 0.03);
      float sat = smoothstep(0.08, 0.5, (top - low) / max(top, 0.05));
      gold *= 1.0 - borderAt(uv, 2.5); // a thread of bare silk round every thing
      vec3 ground = kind < 0.5 ? vec3(0.3, 0.03, 0.07) : kind < 1.5 ? vec3(0.06, 0.05, 0.2) : vec3(0.07, 0.03, 0.05);
      vec3 silk = mix(ground, 0.04 + 0.4 * hue * vec3(0.95, 0.7, 0.95), sat * (kind < 1.5 ? 0.0 : 1.0)) * (0.55 + 0.7 * l);
      float warp = 0.72 + 0.28 * cos(f.x * 6.2831853);
      silk *= warp;
      // The gold thread: round, broken where the warp ties it, and shining in bands that slide as you look around.
      float round1 = sqrt(max(0.0, 1.0 - 4.0 * f.y * f.y * 0.92));
      float tie = smoothstep(0.5, 0.32, abs(f.x)) * 0.35 + 0.65;
      float sheen = max(0.5 + 0.5 * set_sheen * sin(at.x / (150.0 * scale) + at.y / (260.0 * scale) + (vUv.x - 0.5) * 5.0 + noise4(at / (90.0 * scale)).x * 3.0), 0.0);
      float twist = 0.85 + 0.3 * hash(id);
      vec3 metal = mix(vec3(0.86, 0.6, 0.2), vec3(0.88, 0.86, 0.84), smoothstep(0.0, 0.12, c.b - c.r)); // silver in the blues
      metal = mix(metal, metal * (0.35 + hue), 0.4 * sat);
      vec3 thread = metal * (0.32 + 0.75 * round1) * tie * twist * (0.62 + 0.6 * sheen) + vec3(1.0, 0.9, 0.62) * pow(round1 * sheen, 6.0) * 0.3 * l;
      vec3 woven = mix(silk, thread, gold);
      gl_FragColor = vec4(cloth(woven), 1.0);
    }`,
  },
  // Beadwork: round glass beads threaded in rows, each one colour.
  beads: {
    radius: 4,
    main: /* glsl */ `
    void main() {
      vec2 at = viewField(gl_FragCoord.xy, resolution, viewRotation, focal);
      float size = pitch(5.5);
      vec2 g = at / vec2(size, size * 0.88);
      float row = floor(g.y);
      g.x += 0.5 * mod(row, 2.0);
      vec2 id = floor(g), f = fract(g) - 0.5;
      vec2 mid = (id + 0.5 - vec2(0.5 * mod(row, 2.0), 0.0)) * vec2(size, size * 0.88);
      vec3 c = texture2D(tDiffuse, fieldToUv(mid)).rgb;
      // Bead makers' colours: strong, and only so many of each.
      c = saturate3(pow(c, vec3(0.74)), 1.5);
      c = floor(c * 7.0 + 0.5) / 7.0;
      vec2 jig = (hash2(id) - 0.5) * 0.08;
      vec2 p = (f - jig) * 2.0 * (1.0 + 0.08 * hash(id + 9.0));
      float r2 = dot(p, p);
      float inside = smoothstep(1.0, 0.8, r2);
      float z = sqrt(max(0.0, 1.0 - r2));
      vec3 n = vec3(p, z);
      float lit = 0.62 + 0.8 * clamp(dot(n, normalize(vec3(-0.45, 0.6, 0.66))), 0.0, 1.0);
      float glow = smoothstep(0.2, 0.95, dot(n, normalize(vec3(0.5, -0.6, 0.35)))) * 0.4 * set_through; // light come through the glass
      float shine = pow(max(0.0, dot(n, normalize(vec3(-0.4, 0.55, 0.8)))), 42.0);
      float hole = smoothstep(0.07, 0.02, dot(p, p)) * 0.35;
      vec3 bead = c * (1.0 - 0.6 * borderAt(fieldToUv(mid), 2.0)) * (lit + glow) * (0.92 + 0.16 * hash(id + 3.0)) * (1.0 - hole) + shine * 0.75 * set_shine;
      vec3 string = c * 0.28 + vec3(0.02, 0.012, 0.015);
      gl_FragColor = vec4(cloth(mix(string, bead, inside)), 1.0);
    }`,
  },
  // Wayang kulit: the walls and floor are the cotton screen, lit by an oil lamp; everything in the
  // room is a puppet of cut leather held against it, its light places punched through.
  wayang: {
    radius: 5,
    main: /* glsl */ `
    // How much of a puppet is at uv: 0 the screen (the room's shell, or the sky), 1 a thing. y: its distance.
    vec2 thing(vec2 uv) {
      float z = metres(uv);
      vec3 p = placeOf(uv, z);
      float wall = inFrom(p);
      float inside = smoothstep(0.03, 0.06, wall);
      float outside = step(wall, -0.25) * step(z, 200.0) * mix(0.88, 0.6, smoothstep(8.0, 120.0, z));
      return vec2(max(inside, outside), z);
    }
    void main() {
      vec2 at = viewField(gl_FragCoord.xy, resolution, viewRotation, focal) / scale;
      vec3 paint = texture2D(tDiffuse, vUv).rgb;
      float l = pow(luma(paint), 0.8);
      // The lamp hangs before the middle of the screen, and breathes a little.
      vec2 from = (vUv - vec2(0.5, 0.62)) * vec2(resolution.x / resolution.y, 1.0);
      float flame = noise4(vec2(time * 2.3, 0.5)).x * 0.7 + noise4(vec2(time * 6.1, 9.5)).y * 0.3;
      flame = 0.5 + (flame - 0.5) * set_flicker;
      float lamp = exp(-dot(from, from) * max(2.35 - 0.6 * flame, 0.3) / set_lamp);
      vec3 light = mix(vec3(0.42, 0.13, 0.03), vec3(1.0, 0.74, 0.36), lamp) + vec3(0.18, 0.16, 0.1) * lamp * lamp;
      float weave = 0.95 + 0.05 * sin(at.x * 2.4) * sin(at.y * 2.4) + 0.05 * (noise4(at / 70.0).x - 0.5);
      // The screen: the room's boards only just show, as old stains.
      vec3 screen = light * weave * (0.84 + 0.22 * smoothstep(0.1, 0.7, l));
      vec2 here = thing(vUv);
      // The further from the screen's light, the softer a shadow's edge.
      float body = 0.0, all = 0.0;
      for (int i = 0; i < 12; i++) {
        float a = float(i) * 2.39996, r = sqrt(float(i) + 0.5) / 3.5;
        body += thing(vUv + vec2(cos(a), sin(a)) * r * 2.6 * scale * px).x;
        all += 1.0;
      }
      body /= all;
      // Cut leather: outlines and light places are punched out as rows of small holes.
      float cut = smoothstep(0.05, 0.16, abs(luma(texture2D(tPlain, vUv).rgb) - luma(paint)));
      vec2 h = at / 5.0;
      h.x += 0.5 * mod(floor(h.y), 2.0);
      float open = smoothstep(0.34, 0.86, l);
      open *= 1.0 - 0.85 * step(9.0, here.y); // what is far is a plain shadow
      float holes = smoothstep(0.06, -0.06, length(fract(h) - 0.5) - 0.62 * open) * step(0.02, open);
      float through = max(holes * 0.85, cut * 0.45);
      // The leather is dyed, and the lamp shows a little of it.
      vec3 dye = saturate3(paint, 2.2);
      vec3 leather = light * (0.045 + 0.34 * set_dye * dye * smoothstep(0.12, 0.6, l));
      vec3 puppet = mix(leather, light * mix(vec3(1.0), dye * 1.4, 0.55), through);
      gl_FragColor = vec4(cloth(mix(screen, puppet, body)), 1.0);
    }`,
  },
  // Stained glass: panes cut along the things in the room, held in lead, the day behind them.
  glass: {
    radius: 5,
    main: /* glsl */ `
    void main() {
      vec2 at = viewField(gl_FragCoord.xy, resolution, viewRotation, focal);
      float kind = kindOf(vUv), keep = keepOf(vUv);
      float size = pitch(keep > 0.5 ? 13.0 : kind < 1.5 ? 44.0 : 22.0);
      vec2 g = at / size, base = floor(g);
      float mine = partOf(vUv);
      float d1 = 9.0, d2 = 9.0;
      vec2 seed = g;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 id = base + vec2(x, y);
        vec2 s = id + 0.12 + 0.76 * hash2(id);
        float d = length(s - g);
        if (d < d1) { d2 = d1; d1 = d; seed = s; } else if (d < d2) d2 = d;
      }
      // A pane's glass: the colours of its own thing round the pane's middle.
      vec4 sum = vec4(texture2D(tDiffuse, vUv).rgb, 1.0) * 0.6;
      for (int i = 0; i < 10; i++) {
        float a = float(i) * 2.39996, r = sqrt(float(i) + 0.3) / 3.2 * 0.42;
        vec2 uv = fieldToUv((seed + vec2(cos(a), sin(a)) * r) * size);
        float same = step(abs(kindOf(uv) - kind), 0.1) * step(abs(partOf(uv) - mine), kind < 1.5 ? 2.0 : 0.004);
        sum += vec4(texture2D(tDiffuse, uv).rgb, 1.0) * same;
      }
      vec3 c = sum.rgb / sum.w;
      float l = luma(c);
      c = saturate3(clamp(c * pow(max(l, 0.03), 0.66) / max(l, 0.03), 0.0, 1.0), 1.75);
      // Glass is never brown: the shade is cobalt and violet, the light amber and rose.
      float pick = hash(floor(seed * 7.0) + 11.0);
      vec3 night = mix(vec3(0.1, 0.16, 0.55), vec3(0.4, 0.08, 0.42), pick), day = mix(vec3(1.0, 0.6, 0.12), vec3(0.95, 0.24, 0.2), pick * pick);
      vec3 pane = mix(night, day, smoothstep(0.12, 0.5, l + 0.16 * (pick - 0.5)));
      pane = mix(pane, vec3(1.0, 0.93, 0.7), smoothstep(0.6, 0.95, l));
      float wood = smoothstep(0.0, 0.1, c.r - c.g) * smoothstep(-0.02, 0.08, c.g - c.b) * (1.0 - keep) * step(kind, 2.5);
      c = mix(c, pane, wood * (kind < 1.5 ? 0.85 : 0.5));
      // Each pane is its own melt; ripples and seeds in the glass; the day is brighter high up.
      float melt = 0.82 + 0.36 * hash(floor(seed * 7.0) + mine * 91.0);
      float ripple = noise4(at / (vec2(11.0, 26.0) * scale) + seed * 3.0).x - 0.5;
      float bright = melt * (1.0 + 0.4 * ripple) * (0.86 + 0.34 * vUv.y);
      c = (c * bright + 0.12 * c * c) * set_daylight;
      c += smoothstep(0.86, 0.97, noise4(at / (3.2 * scale)).z) * 0.12 * c;
      // Lead: between panes, and round every thing.
      float w = max((kind < 1.5 ? 1.25 : 0.75) * scale / size * set_lead, 1e-4);
      float lead = smoothstep(w * 1.5, w * 0.7, 0.5 * (d2 - d1));
      lead = max(lead, borderAt(vUv, 1.6 * set_lead)) * step(0.01, set_lead);
      float ridge = noise4(at / (5.0 * scale)).y;
      gl_FragColor = vec4(cloth(mix(c, vec3(0.045, 0.045, 0.055) + 0.09 * ridge, lead)), 1.0);
    }`,
  },
  // Cut paper: every thing and every tone is its own sheet, laid over the one behind, each with a shadow.
  paper: {
    radius: 7,
    main: /* glsl */ `
    float toneOf(vec2 uv) { return floor(pow(luma(texture2D(tDiffuse, uv).rgb), 0.75) * set_sheets); }
    void main() {
      vec2 at = viewField(gl_FragCoord.xy, resolution, viewRotation, focal) / scale;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float mine = partOf(vUv), z = metres(vUv), tone = toneOf(vUv);
      // The sheet's colour: one step of light, clean card colours.
      float l = max(luma(c), 0.02);
      float step1 = pow((tone + 0.75) / (set_sheets + 0.4), 1.12);
      vec3 card = saturate3(clamp(c / l * step1, 0.0, 1.0), 0.95);
      card = mix(card, vec3(1.0, 0.95, 0.88), 0.1);
      // Shadows from the sheets above it, towards the lower right, longer from nearer things.
      vec2 towards = vec2(-0.6, 0.8) * scale * px;
      float shade = 0.0;
      for (int i = 1; i <= 9; i++) {
        vec2 uv = vUv + towards * float(i) * 1.15;
        float dz = z - metres(uv);
        float over = smoothstep(0.02, 0.05, dz / z); // a nearer thing
        float sheet = (1.0 - over) * step(abs(dz / z), 0.05) * step(toneOf(uv) + 0.5, tone) * step(float(i), 3.5) * 0.75; // a darker tone lies on a lighter
        shade = max(shade, max(over, sheet) * (1.0 - float(i) / 11.0));
      }
      // The cut edge catches the light.
      vec2 back = vUv + towards * 1.0;
      float rim = max(step(toneOf(back) - 0.5 , tone - 1.0) * 0.0, step(tone + 0.5, toneOf(back)));
      rim = max(rim, step(0.02, (metres(back) - z) / z));
      vec4 fibre = noise4(at / 1.4);
      float grain = (fibre.x + noise4(at / vec2(9.0, 2.0)).y - 1.0) * 0.07;
      card *= 1.0 + grain;
      card = mix(card, card * vec3(0.42, 0.38, 0.5), min(shade * 0.85 * set_lift, 1.0));
      card = mix(card, min(card * 1.25 + 0.14, 1.0), rim * 0.75);
      gl_FragColor = vec4(cloth(card), 1.0);
    }`,
  },
};
