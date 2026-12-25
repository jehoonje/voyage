// What stands on the other side besides rock (버섯 군락과 수정 군락): groves of great mushrooms, fifty times as tall as
// whoever walks under them, and beds of crystal. No three.js here (the tests ask it anything); mushrooms.js and
// crystals.js draw it. As the land (land.js) it is worked out from the place alone, so it is the same for everyone.
//
//   grovesNear   the groves round a place: { x, z, r, seed }. giantsOf: the great ones, drawn from far off; growingIn: all that
//                stands in one (the great ones, the middling and small ones round their feet, the crystals between them)
//   bedsNear     the beds of crystal: out on the dunes, along the shore, on the floors of the canyons, under the sea.
//                crystalsOf: the clusters of one
//   tuftsIn      the little shining plants of a small cell, under the mushrooms and about the crystals
//   placeOf      land.js placeKind, and these: 'grove', 'crystal'
import { land, placeKind, canyonIn, canyonsNear, gorgeAt, gorgeHalf, gorgePoint, shadeAt, whirlAt, WHIRL_CELL, BASIN_R, LANDING, CAVE_MID, REACH } from './land.js';
import { islesNear } from './drift.js';
import { valeNear, valeGround, GROTTO_MID } from './vale.js';
import { hash2, vnoise, mix } from '../noise.js';

export const GROVE_CELL = 1300, BED_CELL = 640, TUFT_CELL = 12;
export const TALL = [62, 92]; // m: the great ones (one is some 1.6 m tall)
export const CAPS = 3, CLUSTERS = 4; // how many shapes there are of each
const S = {}, S2 = {}, H = (i, j, s) => hash2(i * 47 + s * 23, j * 67 - s * 11);

/** in the bowl of a whirl, or too near it */
function whirled(x, z, m = 0) { const w = whirlAt(Math.floor(x / WHIRL_CELL), Math.floor(z / WHIRL_CELL)); return !!w && Math.hypot(x - w.x, z - w.z) < w.r * 1.6 + m; }
/** the lowest the ground is under something r metres round */
function footAt(x, z, r, n) { let y = land(x, z, S).h; for (let a = 0; a < n; a++) y = Math.min(y, land(x + Math.cos((a / n) * 6.283) * r, z + Math.sin((a / n) * 6.283) * r, S).h); return y; }

/** where the middle of a mushroom's cap lies, from its foot (its cap 1 from middle to edge): mushrooms.js bends the stalk so */
export function capMiddle(v) { const way = hash2(v * 41 + 1, v * 17 + 3) * Math.PI * 2, lean = [0.34, 0.2, 0.12][v % 3]; return { way, x: Math.cos(way) * lean, z: Math.sin(way) * lean }; }
/** and that of one standing: { x, z } */
export function capOver(q) { const m = capMiddle(q.v), c = Math.cos(q.yaw), s = Math.sin(q.yaw); return { x: q.x + (c * m.x + s * m.z) * q.w, z: q.z + (-s * m.x + c * m.z) * q.w }; }

/* ---------- the groves ---------- */
const makeGrove = (x, z, r, seed, n = 4) => ({ x, z, r, seed, n });
/** set by hand: one beyond the lens to the left as one lands, one behind one's back */
export const GROVES = [makeGrove(-158, -196, 135, 5, 5), makeGrove(196, 318, 120, 9, 4)];
const cells = new Map();
export function groveAt(i, j) {
  const k = i + ',' + j; let g = cells.get(k); if (g !== undefined) return g; g = null;
  if (H(i, j, 1) < 0.62) for (let t = 0; t < 5 && !g; t++) {
    const x = (i + 0.16 + 0.68 * H(i, j, 10 + t)) * GROVE_CELL, z = (j + 0.16 + 0.68 * H(i, j, 20 + t)) * GROVE_CELL, r = 105 + 65 * H(i, j, 3), far = Math.hypot(x, z);
    if (far < 620 || far > REACH - 1500 || GROVES.some((q) => Math.hypot(q.x - x, q.z - z) < 480)) continue;
    if (valeNear(x, z, r + 60)) continue; { const c = canyonsNear(x, z, r + 120, [])[0]; if (c) continue; }
    let ok = !whirled(x, z, 20), lo = 1e9, hi = -1e9; // (dry, no rock, and near enough level)
    for (let a = 0; ok && a < 9; a++) { const d = a ? r * 0.6 : 0; land(x + Math.cos(a * 0.785) * d, z + Math.sin(a * 0.785) * d, S); lo = Math.min(lo, S.h); hi = Math.max(hi, S.h); if (S.h < 1.6 || S.rock > 0.16 || hi - lo > 30) ok = false; }
    if (ok) g = makeGrove(x, z, r, Math.floor(H(i, j, 4) * 9999), 3 + Math.floor(H(i, j, 5) * 3));
  }
  cells.set(k, g); return g;
}
export function grovesNear(x, z, R, out = []) {
  out.length = 0; const add = (g) => { if (g && Math.hypot(g.x - x, g.z - z) < R + g.r) out.push(g); }, n = GROVE_CELL, q = R + 175; for (const g of GROVES) add(g);
  for (let j = Math.floor((z - q) / n); j <= Math.floor((z + q) / n); j++) for (let i = Math.floor((x - q) / n); i <= Math.floor((x + q) / n); i++) add(groveAt(i, j));
  return out;
}
/** how much of a grove (x, z) is in: 1 at its heart … 0 */
export function groveK(x, z, list) { let k = 0; for (const g of list) k = Math.max(k, 1 - Math.hypot(x - g.x, z - g.z) / g.r); return Math.max(0, k); }

const open = (x, z, low = 0.8) => { land(x, z, S2); return S2.h > low && S2.rock < 0.4 && Math.hypot(x, z) > BASIN_R * 1.12 && !whirled(x, z); };
/** a mushroom: x, z, y (its foot), h (m), w (its cap's radius), yaw, v (which shape), tint (0 mint … 1 amber), ph */
const cap = (x, z, h, wide, yaw, v, tint, ph, n) => ({ kind: 'shroom', x, z, y: footAt(x, z, h * 0.07, n) - h * 0.012, h, w: h * wide, yaw: yaw * 6.283, v, tint, ph });
export function giantsOf(g) {
  if (g.giants) return g.giants; const out = (g.giants = []), h = (k) => hash2(g.seed + k * 13, g.seed * 3 - k * 29);
  for (let k = 0, t = 0; k < g.n && t < 40; t++) { // the tallest in the middle, the next close by it, the rest further off
    const a = h(t) * 6.283, d = k === 0 ? 0 : k < 3 ? 24 + 14 * h(t + 50) : g.r * (0.42 + 0.3 * h(t + 50)), x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d, tall = k === 0 ? mix(80, TALL[1], h(3)) : mix(TALL[0], 80, h(t + 90)) * (k < 3 ? 1 - 0.0 * k : 1);
    if (!open(x, z, 1) || out.some((q) => Math.hypot(q.x - x, q.z - z) < 20 || Math.abs(q.y + q.h - tall - S2.h) < 5)) { if (k === 0) { k = 1; g.n++; } continue; } // (no two caps at one height)
    out.push(cap(x, z, tall, 0.38 + 0.09 * h(t + 130), h(t + 170), k % CAPS, 0.12 * h(t + 210), h(t + 250) * 10, 6)); k++;
  }
  return out;
}
export function growingIn(g) {
  if (g.all) return g.all; const big = giantsOf(g), out = (g.all = [...big]), h = (k) => hash2(g.seed * 7 + k * 17, g.seed - k * 31);
  const near = (x, z, m) => out.some((q) => q.kind === 'shroom' && Math.hypot(q.x - x, q.z - z) < m + q.w * (q.h > 40 ? 0.3 : 0.45));
  for (let k = 0; k < 26; k++) { // the middling ones, in twos and threes, round the great ones' feet and out from them
    const b = big[Math.floor(h(k) * big.length)] || g, a = h(k + 100) * 6.283, d = 15 + g.r * 0.5 * h(k + 200) ** 1.4, x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d, tall = 9 + 27 * h(k + 300) ** 1.7;
    if (!open(x, z) || near(x, z, tall * 0.16)) continue; out.push(cap(x, z, tall, 0.34 + 0.14 * h(k + 400), h(k + 500), Math.floor(h(k + 600) * CAPS), h(k + 700) < 0.24 ? 0.85 : 0.2 * h(k + 800), h(k + 850) * 10, 3));
  }
  for (let k = 0; k < 13; k++) { // the small ones: little companies of them
    const b = out[Math.floor(h(k + 900) * out.length)] || g, a = h(k + 950) * 6.283, d = (b.h > 40 ? 11 : 4) + 26 * h(k + 1000), cx = b.x + Math.cos(a) * d, cz = b.z + Math.sin(a) * d, warm = h(k + 1050) < 0.5 ? 0.9 : 0.15, n = 3 + Math.floor(5 * h(k + 1100));
    for (let q = 0; q < n; q++) { const e = q * 2.4 + h(k * 9 + q + 1200) * 1.5, m = 1.1 + 1.3 * q * h(k * 9 + q + 1300), x = cx + Math.cos(e) * m, z = cz + Math.sin(e) * m, tall = (q ? 1.3 + 2.6 * h(k * 9 + q + 1400) : 3.2 + 3.6 * h(k + 1500)); if (!open(x, z) || near(x, z, tall * 0.12)) continue; out.push(cap(x, z, tall, 0.4 + 0.16 * h(k * 9 + q + 1600), h(k * 9 + q + 1700), Math.floor(h(k * 9 + q + 1800) * CAPS), warm + 0.1 * h(q + 1900), h(q + k + 1950) * 10, 1)); }
  }
  for (let k = 0; k < 9; k++) { // and crystals between them
    const a = h(k + 2000) * 6.283, d = g.r * (0.16 + 0.66 * h(k + 2100)), x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d, s = 1.6 + 5.2 * h(k + 2200) ** 1.8; if (!open(x, z) || near(x, z, s)) continue; out.push(shard(x, z, s, h(k + 2300), Math.floor(h(k + 2400) * CLUSTERS), h(k + 2500), h(k + 2600) * 10));
  }
  return out;
}

/* ---------- the crystals ---------- */
/** a cluster: x, z, y, s (m: how tall its tallest stands), yaw, v, tint (0 violet … 1 mint), ph */
function shard(x, z, s, yaw, v, tint, ph) { const q = { kind: 'crystal', x, z, y: footAt(x, z, s * 0.3, s > 4 ? 5 : 3) - s * 0.05, s, yaw: yaw * 6.283, v, tint, ph }; if (canyonIn(x, z)) q.lit = shadeAt(x, z); return q; }
const makeBed = (x, z, r, tall, n, seed) => ({ x, z, r, tall, n, seed });
/** by hand: by the stones where one lands */
export const BEDS = [makeBed(25, 96, 7, 4.6, 4, 3), makeBed(-60, 94, 13, 8.5, 7, 4), makeBed(88, 62, 11, 6.2, 6, 8), makeBed(-14, 205, 12, 7, 6, 12)];
const beds = new Map();
export function bedAt(i, j) {
  const k = i + ',' + j; let b = beds.get(k); if (b !== undefined) return b; b = null;
  if (H(i, j, 41) < 0.66) for (let t = 0; t < 3 && !b; t++) {
    const x = (i + 0.08 + 0.84 * H(i, j, 50 + t)) * BED_CELL, z = (j + 0.08 + 0.84 * H(i, j, 60 + t)) * BED_CELL, far = Math.hypot(x, z), big = H(i, j, 42) < 0.34;
    if (far < BASIN_R * 1.9 || far > REACH - 600 || canyonIn(x, z) || valeNear(x, z, 20) || whirled(x, z, 14) || Math.hypot(x - CAVE_MID.x, z - CAVE_MID.z) < 95) continue;
    land(x, z, S); const y = S.h; if (y < -42 || (y < 0.8 && H(i, j, 43) < 0.45) || Math.hypot(land(x + 6, z, S).h - y, land(x, z + 6, S).h - y) > 3.4) continue;
    b = makeBed(x, z, big ? 17 + 12 * H(i, j, 44) : 7 + 8 * H(i, j, 44), big ? 9 + 9 * H(i, j, 45) : 2.6 + 4 * H(i, j, 45), (big ? 7 : 3) + Math.floor(5 * H(i, j, 46)), Math.floor(H(i, j, 47) * 9999)); b.big = big;
  }
  beds.set(k, b); return b;
}
/** those along a canyon's floor, at the foot of its walls */
function canyonBeds(c) {
  if (c.beds) return c.beds; const out = (c.beds = []), h = (k) => hash2(c.seed * 5 + k * 19, c.seed + k * 7);
  for (let k = 0; k < 13; k++) { const u = (-0.86 + (k + h(k) * 0.8) * 0.14) * c.r, side = h(k + 20) < 0.5 ? -1 : 1, p = gorgePoint(c, u, gorgeAt(c, u) + side * gorgeHalf(c, u) * (0.62 + 0.2 * h(k + 40))); if (land(p.x, p.z, S).h < 0.6) continue; const big = h(k + 60) < 0.3, b = makeBed(p.x, p.z, big ? 9 : 6, big ? 8 + 6 * h(k + 80) : 2.2 + 3.4 * h(k + 80), 3 + Math.floor(3 * h(k + 100)), Math.floor(h(k + 120) * 9999)); b.big = big; out.push(b); }
  return out;
}
const CS = [];
export function bedsNear(x, z, R, out = []) {
  out.length = 0; const add = (b) => { if (b && Math.hypot(b.x - x, b.z - z) < R + b.r) out.push(b); }, n = BED_CELL, q = R + 30; for (const b of BEDS) add(b);
  for (let j = Math.floor((z - q) / n); j <= Math.floor((z + q) / n); j++) for (let i = Math.floor((x - q) / n); i <= Math.floor((x + q) / n); i++) add(bedAt(i, j));
  for (const c of canyonsNear(x, z, q, CS)) canyonBeds(c).forEach(add);
  return out;
}
export function crystalsOf(b) {
  if (b.all) return b.all; const out = (b.all = []), h = (k) => hash2(b.seed * 3 + k * 11, b.seed - k * 37), hue = h(99);
  for (let k = 0; k < b.n; k++) { // the greatest in the middle, less and less outward
    const a = k * 2.4 + h(1) * 6.283, d = k === 0 ? 0 : b.r * (0.3 + 0.7 * Math.sqrt(k / b.n)) * (0.75 + 0.4 * h(k + 10)), x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d; if (Math.hypot(x, z) < BASIN_R * 1.04 || Math.hypot(x - LANDING.x, z - LANDING.z) < 15) continue;
    const c = canyonIn(x, z); land(x, z, S); if (c && (S.h < 0.3 || S.h > land(b.x, b.z, S2).h + 5)) continue; // (none up its wall, none in the stream)
    out.push(shard(x, z, b.tall * (k === 0 ? 1 : (0.62 - 0.4 * (k / b.n)) * (0.7 + 0.6 * h(k + 20))), h(k + 30), Math.floor(h(k + 40) * CLUSTERS), Math.min(1, Math.max(0, hue + (h(k + 50) - 0.5) * 0.5)), h(k + 60) * 10));
  }
  return out;
}

/* ---------- the little shining plants ---------- */
const tufts = new Map(), GN = [], BN = [], VG = { h: 0, rock: 0, k: 0, green: 0 };
/** those of a small cell: [{ x, y, z, s (m tall), yaw, v, tint }] */
export function tuftsIn(i, j) {
  const k = i * 65536 + j; let l = tufts.get(k); if (l) return l; l = []; const c = TUFT_CELL, cx = (i + 0.5) * c, cz = (j + 0.5) * c, g = groveK(cx, cz, grovesNear(cx, cz, c, GN)); let near = 0; for (const b of bedsNear(cx, cz, c, BN)) near = Math.max(near, 1 - Math.hypot(b.x - cx, b.z - cz) / (b.r + c));
  const vg = valeNear(cx, cz) && valeGround(cx, cz, 0, 0, VG) && VG.k > 0.5 && Math.hypot(cx - GROTTO_MID.x, cz - GROTTO_MID.z) > 34 ? VG.green : 0; // (the violet vale's ledges and banks: vale.js)
  const lush = Math.max(g > 0 ? 0.25 + g * 1.3 : 0, near * 0.7, vg * 0.95) * (0.7 + 1.5 * Math.max(0, vnoise(cx / 27, cz / 27) + 0.35)), n = Math.min(17, Math.floor(lush * 12 + H(i, j, 70)));
  if (lush > 0) for (let q = 0; q < n; q++) { const x = (i + H(i, j, 80 + q)) * c, z = (j + H(i, j, 100 + q)) * c; if (!open(x, z)) continue; const s = H(i, j, 120 + q); l.push({ x, z, y: S2.h - 0.03, s: 0.35 + 1.1 * s * s + (s > 0.93 ? 0.9 : 0), yaw: H(i, j, 140 + q) * 6.283, v: H(i, j, 160 + q) < 0.62 ? 0 : 1, tint: H(i, j, 180 + q) }); }
  if (tufts.size > 1400) tufts.clear(); tufts.set(k, l); return l;
}

/* ---------- names ---------- */
const PG = [], PB = [];
/** what kind of place (x, z) is, these too */
export function placeOf(x, z, y = 0) {
  if (y > 40) { const q = islesNear(x, z, 0, PG).find((i) => y > i.y - 4 && y < i.y + i.r); if (q) return 'isle'; }
  const k = placeKind(x, z); if (k === 'basin' || k === 'sea') return k;
  if (groveK(x, z, grovesNear(x, z, 10, PG)) > 0.08) return 'grove';
  if (k !== 'canyon' && bedsNear(x, z, 30, PB).some((b) => b.tall > 6 && Math.hypot(b.x - x, b.z - z) < b.r + 16)) return 'crystal';
  return k;
}
