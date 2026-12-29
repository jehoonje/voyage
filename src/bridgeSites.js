// The rope bridges (출렁다리): where they hang, and the shape of one, worked out the same for every player. Rivers cut
// deep gorges into the high ground here and there, their walls far too steep to climb; a scan of the land within ten
// kilometres of the middle (every 8 m) found where a gorge is deep, both rims stand about level on firm, walkable ground
// and nothing else is built (tools/bridges-test.mjs holds each place to it). Fourteen of them have a bridge.
//
// A bridge is measured along itself: s metres from its A end (0..L; the ramps up onto it lie beyond both ends), v
// metres to the side, and it hangs as a rope does: down in the middle by SAG of its length. How it moves (wind, the
// weight and the steps of whoever is on it) is laid over that as a few slow waves (bridges.js, and the same sum in
// the shader): deckAt is the one place both the walking and the picture take it from.
import { land as sample } from './world.js';
import { TIMBER, DECK_UP, DECK_HALF } from './plazaCrossings.js';

export const SAG = 0.052;    // of its length: how far the middle hangs down
export const LIFT = 0.4;     // m: the deck's ends over the highest ground there
export const RAMP = 2.4;     // m: the plank ramp up onto it
export const HALF = 0.95;    // m: half the planks' length (the deck's width)
export const WALK = 0.66;    // m: how far off the middle the side ropes let you go
export const RAIL = 1.05;    // m: the hand ropes over the planks
export const THICK = 0.12;   // m: planks and the ropes under them
// Each bridge carries its own of these (half, walk, ramp, thick), for the broad timber ones by the plazas (plazaCrossings.js) are
// built of the same maths: b.timber, no ropes, so they never move, and they rise in the middle (sag < 0) instead of hanging.
const ROPE = { timber: false, half: HALF, walk: WALK, ramp: RAMP, thick: THICK };
const BEAM = { timber: true, half: DECK_HALF, walk: DECK_HALF - 0.32, ramp: 0.7, thick: 0.42 };

/** [x, z of one end, x, z of the other] */
export const BRIDGES = [
  [84.5, 636, 83.5, 676],            // the river south of the plazas: 27 m down
  [-927, 797, -930, 849],            // a mountain gorge south-west: 47 m
  [1477, -558.5, 1558, -507.5],      // a wide desert canyon: 40 m down, 96 m across
  [-1630, -626.5, -1577, -655.5],    // where the meadow meets the desert: 36 m
  [-988.5, -2134.5, -1018.5, -1993.5], // the dry snowy canyon up north: 55 m down, the longest of all
  [3818, 262, 3918, 354],            // a mountain gorge out east: 51 m down, 136 m across
  [131.5, -4653.5, 146.5, -4617.5],  // a narrow cleft far north: 42 m
  [-4515.5, -1108.5, -4511.5, -1068.5], // a wooded gorge out west: 33 m
  [-6249, 1683.5, -6245, 1747.5],    // a long wooded gorge, further west: 32 m
  [3499.5, 5610, 3529.5, 5634],      // the south-eastern mountains: 38 m
  [-6196, -3819.5, -6144, -3841.5],  // a desert canyon in the north-west: 42 m
  [6500, -3078, 6525, -3096],        // a jungle ravine: 27 m
  [-8931, 3464.5, -8885, 3431.5],    // the far western mountains: 43 m
  [4183.5, 8987, 4225.5, 8941],      // the far south: 50 m
];

const h = (x, z) => sample(x, z).h;
let list = null;
/** the rope bridges, then the timber ones: { i, ax, az, bx, bz, L, dx, dz (the way from A to B), ya, yb (the deck's ends), ga, gb (the ground at
 *  the foot of its ramps), sag, x, z (the middle) } */
export function bridgeList() {
  if (list) return list;
  list = BRIDGES.map(([ax, az, bx, bz], i) => {
    const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
    const end = (x, z, o) => { // the highest ground under this end and its posts
      let y = h(x, z);
      for (const q of [-1.3, 1.3]) for (const r of [-0.5, 1.2, 2.6]) y = Math.max(y, h(x + dx * o * r - dz * q, z + dz * o * r + dx * q));
      return y + LIFT;
    };
    const foot = (x, z) => Math.min(h(x, z) + 0.18, Math.max(h(x, z), ...[-0.9, -0.45, 0.45, 0.9].map((q) => h(x - dz * q, z + dx * q)))); // (the highest under a ramp's last plank, so none of it sinks in; but never too high a step up)
    return { ...ROPE, i, ax, az, bx, bz, L, dx, dz, ya: end(ax, az, -1), yb: end(bx, bz, 1), sag: SAG * L, x: (ax + bx) / 2, z: (az + bz) / 2,
      ga: foot(ax - dx * RAMP, az - dz * RAMP), gb: foot(bx + dx * RAMP, bz + dz * RAMP) };
  });
  for (const [ax, az, ay, bx, bz, by, up] of TIMBER) { // (the ground at their ends is laid level at just that height)
    const L = Math.hypot(bx - ax, bz - az);
    list.push({ ...BEAM, i: list.length, ax, az, bx, bz, L, dx: (bx - ax) / L, dz: (bz - az) / L, ya: ay + DECK_UP, yb: by + DECK_UP, sag: -up, x: (ax + bx) / 2, z: (az + bz) / 2, ga: ay - 0.05, gb: by - 0.05 });
  }
  return list;
}

/** a point in a bridge's own measure: [s, v] */
export function toBridge(b, x, z, out = [0, 0]) {
  const ox = x - b.ax, oz = z - b.az;
  out[0] = ox * b.dx + oz * b.dz; out[1] = ox * b.dz - oz * b.dx; // (v: to the left of the way from A to B, seen from above with z down the page)
  return out;
}
/** and back: [x, z] */
export const fromBridge = (b, s, v = 0) => [b.ax + b.dx * s + b.dz * v, b.az + b.dz * s - b.dx * v];

/** the deck's height at rest, s along it (its ramps too), as the ropes hang */
export function restY(b, s) {
  if (s < 0) return b.ya + (b.ga + 0.05 - b.ya) * Math.min(1, -s / b.ramp);
  if (s > b.L) return b.yb + (b.gb + 0.05 - b.yb) * Math.min(1, (s - b.L) / b.ramp);
  const u = s / b.L;
  return b.ya + (b.yb - b.ya) * u - 4 * b.sag * u * (1 - u);
}

/* ---------- how it moves ---------- */
/** a bridge's motion: v: four waves up and down (sin πu, 2πu, 3πu, 4πu; m); l: two to the side (m); r: two of roll
 *  (rad); on: up to four people standing on it, [u, how far their weight draws the middle down (m)] */
export const stillness = () => ({ v: [0, 0, 0, 0], l: [0, 0], r: [0, 0], on: [0.5, 0, 0.5, 0, 0.5, 0, 0.5, 0] });
export const FOOT = 0.03, FOOT_W = 1.1; // m: the planks give this much right under a foot, over this far either way
const PI = Math.PI;
/** up or down from the rest at u (0..1) */
export function heave(b, m, u) {
  if (u <= 0 || u >= 1) return 0;
  let y = m.v[0] * Math.sin(PI * u) + m.v[1] * Math.sin(2 * PI * u) + m.v[2] * Math.sin(3 * PI * u) + m.v[3] * Math.sin(4 * PI * u);
  for (let k = 0; k < 8; k += 2) {
    const w = m.on[k + 1]; if (w <= 0) continue;
    const u0 = m.on[k], d = ((u - u0) * b.L) / FOOT_W;
    y -= 4 * w * Math.min(u * (1 - u0), u0 * (1 - u)) + FOOT * Math.min(1, w * 8) * Math.exp(-d * d) * Math.min(1, u * (1 - u) * 20);
  }
  return y;
}
export const sway = (m, u) => (u <= 0 || u >= 1 ? 0 : m.l[0] * Math.sin(PI * u) + m.l[1] * Math.sin(2 * PI * u));
export const roll = (m, u) => (u <= 0 || u >= 1 ? 0 : m.r[0] * Math.sin(PI * u) + m.r[1] * Math.sin(2 * PI * u));
/** the same three sums for the shader: uV, uLR, uOn1, uOn2, uSpan (its length) */
export const MOVE_GLSL = /* glsl */ `
uniform vec4 uV, uLR, uOn1, uOn2; uniform float uSpan;
float bridgeSag(float u, vec2 p) {
  float d = (u - p.x) * uSpan / ${FOOT_W.toFixed(3)};
  return 4. * p.y * min(u * (1. - p.x), p.x * (1. - u)) + ${FOOT.toFixed(3)} * min(1., p.y * 8.) * exp(-d * d) * min(1., u * (1. - u) * 20.);
}
// (x: to the side, y: up, z: roll)
vec3 bridgeMove(float u) {
  if (u <= 0. || u >= 1.) return vec3(0.);
  vec4 s = sin(3.14159265 * u * vec4(1., 2., 3., 4.));
  return vec3(dot(uLR.xy, s.xy), dot(uV, s) - bridgeSag(u, uOn1.xy) - bridgeSag(u, uOn1.zw) - bridgeSag(u, uOn2.xy) - bridgeSag(u, uOn2.zw), dot(uLR.zw, s.xy));
}`;

/** the top of the planks at (s, v) as they lie now, or null off them. v is measured from the deck's middle as it is */
export function deckAt(b, m, s, v) {
  if (s < -b.ramp || s > b.L + b.ramp) return null;
  const u = s / b.L, off = v - sway(m, u);
  if (Math.abs(off) > b.half) return null;
  if (b.timber) return restY(b, s);
  return restY(b, s) + heave(b, m, u) + roll(m, u) * off;
}

/* ---------- which bridge is near: a coarse grid, so asking costs nothing where there is none ---------- */
const CELL = 256;
let grid = null;
function cells() {
  grid = new Map();
  for (const b of bridgeList()) {
    const M = 14, i0 = Math.floor((Math.min(b.ax, b.bx) - M) / CELL), i1 = Math.floor((Math.max(b.ax, b.bx) + M) / CELL), j0 = Math.floor((Math.min(b.az, b.bz) - M) / CELL), j1 = Math.floor((Math.max(b.az, b.bz) + M) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = i * 100003 + j; if (grid.has(k)) grid.get(k).push(b); else grid.set(k, [b]); }
  }
}
const NONE = [];
export function bridgesAt(x, z) { if (!grid) cells(); return grid.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) || NONE; }

const sv = [0, 0];
/** 0: nothing here; 1: keep trees off (they would grow up through the deck, or over the way onto it); 2: keep
 *  everything off (the ramps, the posts, and where the planks hang low over the ground). hh: the ground's height */
export function bridgeClear(x, z, hh) {
  for (const b of bridgesAt(x, z)) {
    const [s, v] = toBridge(b, x, z, sv), a = Math.abs(v), past = s < 0 ? -s : s > b.L ? s - b.L : 0;
    if (a > 7 || past > 12) continue;
    if (b.timber) { // (broader, and its rails and posts)
      if (past > 0 || s < 1.5 || s > b.L - 1.5) { if (a < 2.9 && past < 5.5) return 2; if (a < 4.6) return 1; continue; }
      const up = restY(b, s) - (hh === undefined ? h(x, z) : hh);
      if (up < 2.6 && a < 3.4) return 2;
      if (up < 17) return 1;
      continue;
    }
    if (a > 6) continue;
    if (past > 0 || s < 1.5 || s > b.L - 1.5) { if (a < 2 && past < 5.5) return 2; if (a < 3.6) return 1; continue; }
    const up = restY(b, s) - (hh === undefined ? h(x, z) : hh);
    if (up < 2.6 && a < 2.2) return 2;
    if (up < 17 && a < 5.5) return 1;
  }
  return 0;
}
/** is a home's plot (its middle, its radius) over a bridge, its posts or the way onto it? 'rope' | 'timber' | '' */
export function bridgePlot(x, z, R) {
  for (const b of bridgeList()) {
    if (Math.abs(b.x - x) > b.L + R + 20 || Math.abs(b.z - z) > b.L + R + 20) continue;
    const [s, v] = toBridge(b, x, z, sv), over = Math.max(0, -s - 6, s - b.L - 6);
    if (Math.hypot(over, Math.max(0, Math.abs(v) - 3 - (b.half - HALF))) < R) return b.timber ? 'timber' : 'rope';
  }
  return '';
}
