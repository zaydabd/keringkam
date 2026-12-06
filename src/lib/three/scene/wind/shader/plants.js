// Trees, bushes, palms and the room's plants: the bend from the base, the limbs and twigs, the
// leaf cards, the far crowns and the fronds (windMove's branch), and a card's corner turned on its
// stalk (windCornerOf).

import { W, f, TAU, springOf, SP } from '../settings.js';

const L = W.leaf;
const LIMB = W.limb;
const TWIG = W.twig;
const IN = W.indoor;

export const plantGlsl = /* glsl */ `  #if WIND_PLANT
  // A plant, from its own base (windRoot): world base R, height H, how high up this point is (h).
  vec3 R = (modelMatrix * vec4(windRoot.xyz, 1.0)).xyz;
  float H = max(windRoot.w * length(modelMatrix[1].xyz), 0.3);
  float h = clamp((w.y - R.y) / H, 0.0, 1.0);
  gain *= windIndoor(R);
  if (h <= 0.0) {
    // Below its base: a strand trailing from a plant in the room (the pothos on the window ledge
    // and on the stand). Held where it leaves the pot, it swings into the room as a vine does,
    // the tip the most and later, each strand a little out of step with the next. (The ledge's
    // trough stands in the wall, just behind the room's box: 0.15 m more counts.)
    float hang = windInside(R + vec3(0.0, 0.0, 0.15)) * clamp((R.y - w.y) / ${f(IN.hang)}, 0.0, 1.0);
    if (hang <= 0.0) return vec3(0.0);
    float ph = windHash(floor(R * 10.0));
    vec2 sp = windSpring(R.xz, windKind.w + ${f(W.vine.down)} * hang, ${f(springOf(SP.vine))});
    float swing = windFloor(sp.x) * gain;
    float sway = windNoise(${f(TAU / 3.1)} * t * (0.85 + 0.3 * ph) - hang * ${f(W.vine.wave)} + dot(w.xz, vec2(7.1, 5.3)), ph);
    o = (windIntoRoom(wd3) * swing + side * 0.3 * sway * windStir(swing, sp.y * gain)) * ${f(IN.swing)} * hang * hang;
    return windToLocal(m, o);
  }
  float far =1.0 + ${f(W.far.boost)} * smoothstep(${f(W.far.from)}, ${f(W.far.to)}, distance(R, cameraPosition));
  float bend = windKind.x * H * far; // m the top moves in a full push
  float ph = windHash(floor(R * 10.0));
  float period = 1.6 + 0.45 * sqrt(H); // its own sway: big plants slower
  // Main bending: the plant's spring, read later the higher up this point is (the push runs up
  // the plant), downwind, with its own light sway about that.
  vec2 sp = windSpring(R.xz, windKind.w * sqrt(H) * (${f(SP.up)} + ${f(1 - SP.up)} * h), windSpringOf(H));
  float lean = windFloor(sp.x) * gain;
  float stir = windStir(lean, sp.y * gain);
  float own = windNoise(${f(TAU)} * t / period, ph);
  o = (wd3 * lean * windLean + (wd3 * 0.3 + side * 0.6) * windKind.y * own * (0.3 + 0.7 * lean)) * bend * h * h;
  // Its branches, each on its own; a plant without (the far crowns): its parts out of step by
  // where they sit round its axis.
  if (windLimb.w > 0.0) o += windBranch(local, w, windLimb, vec4(vec3(${f(LIMB.press)}, ${f(LIMB.flap)}, ${f(LIMB.swing)}) * windParts.x * far, ${f(LIMB.rate)}), lean, stir, wd3, t);
  if (windTwig.w > 0.0) o += windBranch(local, w, windTwig, vec4(vec3(${f(TWIG.press)}, ${f(TWIG.flap)}, ${f(TWIG.swing)}) * windParts.y * far, ${f(TWIG.rate)}), lean, stir, wd3, t);
  if (windLimb.w <= 0.0 && windTwig.w <= 0.0) {
    vec2 rad = (w.xz - R.xz) / (0.5 * H);
    float r = min(length(rad), 1.0);
    float br = sin(${f(TAU)} * t / (period * 0.55) + dot(rad, vec2(2.3, 1.7)) * 1.5 + ph * 3.0 + h * 2.0);
    o += (wd3 * 0.6 + vec3(0.0, 0.4, 0.0)) * br * windKind.z * bend * r * h * (0.3 + 0.7 * lean);
  }
  // Keep the length from the base: a bend, not a stretch.
  vec3 rel = w - R;
  float len = length(rel);
  if (len > 1e-3) o = normalize(rel + o) * len - rel;
  // The leaves (cards, the nipah's leaflets, the far crowns' edges): only where the wind is strong
  // now, most on the outside facing the wind.
  if (windMode > 1.5) {
    float here = windAt(w.xz, 0.0) * gain;
    vec3 outward = w - (R + vec3(0.0, 0.6 * H, 0.0));
    float facing = 0.5 - 0.5 * dot(normalize(outward.xz + vec2(1e-4, 0.0)), wd);
    float s = windShake(here) * (0.25 + 0.75 * clamp(length(outward) / (0.5 * H), 0.0, 1.0)) * (0.45 + 0.55 * facing);
    if (s <= 0.0) {
      // calm here: nothing shakes (and no more work)
    } else if (windMode < 2.5) {
      float hs = windHash(p);
      windTurn = ${f(L.turn)} * s * sin(t * ${f(L.rate * TAU)} * (0.75 + 0.5 * hs) + hs * ${f(TAU)});
      windFlip = ${f(L.flip)} * s * (0.5 + 0.5 * sin(t * ${f(L.rate * TAU * 0.8)} * (0.7 + 0.6 * fract(hs * 13.7)) + hs * 31.0));
    } else {
      bool palm = windMode > 6.5;
      float amp = palm ? ${f(W.ripple.palm)} : ${f(W.ripple.crown)} * far;
      float across = palm ? ${f(W.ripple.palmAcross)} : ${f(W.ripple.crownAcross)};
      vec3 dir = palm ? vec3(0.0, 0.7, 0.0) + wd3 * 0.3 : normalize(outward + vec3(0.0, 1e-4, 0.0));
      o += dir * amp * s * sin(t * ${f(L.rate * TAU)} + dot(w, vec3(1.3, 1.7, 1.1)) * across);
    }
  }
  return windToLocal(m, o);
  #else
  return o; // none of the plant's: nothing (the branch above returned)
  #endif
`;

/** The end of windMove, and windCornerOf. */
export const cornerGlsl = /* glsl */ `}
// A leaf card's corner (camera-facing cards: corner = its view-space offset from the card's
// centre, a turn and a size of (u, v) in -0.5..0.5, with uv = (u, v) + 0.5): turned on its stalk
// end (the card's bottom middle) by windTurn, and narrowed across by windFlip as it turns edge-on.
vec2 windCornerOf(vec2 c) {
  if (windTurn == 0.0 && windFlip == 0.0) return c;
  vec2 q = uv - 0.5;
  float d = max(dot(q, q), 1e-4);
  vec2 U = vec2(c.x * q.x + c.y * q.y, c.y * q.x - c.x * q.y) / d; // the card's across axis (its size and turn)
  vec2 V = vec2(-U.y, U.x); // and its length axis
  vec2 rel = U * q.x * (1.0 - windFlip) + V * (q.y + 0.5);
  float cs = cos(windTurn), sn = sin(windTurn);
  return -0.5 * V + vec2(rel.x * cs - rel.y * sn, rel.x * sn + rel.y * cs);
}
`;
