// What is up in the air of the other side (하늘 고래, 떠 있는 섬, 빛 해파리): where it is, and how it moves. No three.js here
// (the tests ask it anything); driftView.js draws it.
//
//   whales    each goes round one long loop over the land, a hundred metres of it, at a walking boat's pace, always over
//             the top of whatever stands under its way. Where it is comes from the clock alone, so everyone sees it there
//   isles     rocks that hang in the air, flat above and ragged beneath, with a little grove of their own on top. Only the
//             UFO gets one there. None hangs in a whale's way
//   jellies   shining bells afloat in the groves. One springs off them: in each grove some hang in a rising ring round a
//             great mushroom, each a leap over the last, up to its cap
import { land, massifsNear, canyonsNear, highsNear, REACH } from './land.js';
import { grovesNear, giantsOf, growingIn, capOver, CAPS, CLUSTERS } from './growth.js';
import { HUNG, valeNear, VALE } from './vale.js';
import { hash2, mix, sstep, vnoise } from '../noise.js';

const S = {}, TAU = Math.PI * 2, H = (i, j, s) => hash2(i * 59 + s * 17, j * 61 - s * 13), ms = [], cs = [], gs = [];
/** the top of whatever stands within r of (x, z), about: m over the sea */
export function topOf(x, z, r) {
  let y = 0; for (let a = 0; a < 9; a++) y = Math.max(y, land(x + (a ? Math.cos(a * 0.785) * r : 0), z + (a ? Math.sin(a * 0.785) * r : 0), S).h);
  const h = y; for (const m of massifsNear(x, z, 760, ms)) if (!m.sea && Math.hypot(m.x - x, m.z - z) < m.r * 1.25 + r) y = Math.max(y, land(m.x, m.z, S).h + (m.kind === 'mount' ? m.top * 0.7 + 84 : m.top * (m.kind === 'arch' ? 1.5 : 1.15))); // (its spires with it)
  for (const q of highsNear(x, z, r + 20, cs)) y = Math.max(y, 16 + q.top * 1.02);
  for (const c of canyonsNear(x, z, r + 20, cs)) y = Math.max(y, c.top * 1.15 + 6);
  if (valeNear(x, z, r - 100)) y = Math.max(y, VALE.top * 1.3);
  for (const g of grovesNear(x, z, r + 30, gs)) y = Math.max(y, h + 98);
  return y;
}

/* ---------- the whales ---------- */
export const WHALE_CELL = 5200, PACE = 9; // m/s
const makeWhale = (x, z, a, b, turn, len, dir, ph, seed) => {
  const w = { x, z, a, b, c: Math.cos(turn), s: Math.sin(turn), len, dir, ph, seed, w: (dir * PACE) / ((a + b) / 2), y: 0 }; let y = 0;
  for (let k = 0; k < 40; k++) { const q = loop(w, (k / 40) * TAU); y = Math.max(y, topOf(q.x, q.z, len * 0.4)); } w.y = Math.max(105, y + 30 + len * 0.17); return w; };
const loop = (w, a) => { const u = Math.cos(a) * w.a, v = Math.sin(a) * w.b; return { x: w.x + u * w.c - v * w.s, z: w.z + u * w.s + v * w.c }; };
let first = null; const whales = new Map();
/** the one that goes round the lens */
export const whale0 = () => first || (first = makeWhale(-40, 40, 520, 400, 0.35, 104, 1, 3.6, 1));
export function whaleOf(i, j) {
  const k = i + ',' + j; let w = whales.get(k); if (w !== undefined) return w; w = null;
  const x = (i + 0.3 + 0.4 * H(i, j, 2)) * WHALE_CELL, z = (j + 0.3 + 0.4 * H(i, j, 3)) * WHALE_CELL, a = 620 + 380 * H(i, j, 4), far = Math.hypot(x, z);
  if (H(i, j, 1) < 0.72 && far > 2400 && far < REACH - 2000) w = makeWhale(x, z, a, a * (0.62 + 0.3 * H(i, j, 5)), H(i, j, 6) * TAU, 78 + 44 * H(i, j, 7), H(i, j, 8) < 0.5 ? -1 : 1, H(i, j, 9) * TAU, Math.floor(H(i, j, 10) * 999));
  whales.set(k, w); return w;
}
export function whalesNear(x, z, R, out = []) {
  out.length = 0; const add = (w) => { if (w && Math.hypot(w.x - x, w.z - z) < R + w.a) out.push(w); }, n = WHALE_CELL, q = R + 1000; add(whale0());
  for (let j = Math.floor((z - q) / n); j <= Math.floor((z + q) / n); j++) for (let i = Math.floor((x - q) / n); i <= Math.floor((x + q) / n); i++) add(whaleOf(i, j));
  return out;
}
/** where it is at the clock's second t: { x, y, z, yaw (the way it swims: atan2(dx, dz)) } */
export function whaleAt(w, t, out = {}) {
  const a = w.ph + ((w.w * t) % TAU), p = loop(w, a), q = loop(w, a + w.dir * 0.02); out.x = p.x; out.z = p.z; out.y = w.y + Math.sin(t * 0.06 + w.seed) * 7; out.yaw = Math.atan2(q.x - p.x, q.z - p.z); return out;
}

/* ---------- the isles ---------- */
export const ISLE_CELL = 2500, ISLES = 2, DEEP = 1.42; // how many shapes; how far down one hangs, by its own breadth
/** the edge of an isle's flat top, all round; and how high the top is there: both by its breadth (driftView.js shapes it so) */
export const isleEdge = (v, a) => 1 + 0.13 * Math.sin(a * 2 + v * 2.1) + 0.07 * Math.sin(a * 5 - v) + 0.035 * Math.sin(a * 11 + v * 4);
export const isleTop = (v, x, z) => { const d = Math.min(1.2, Math.hypot(x, z)); return 0.09 * (1 - d * d) + 0.045 * vnoise(x * 2.3 + v * 7, z * 2.3) * (1 - 0.5 * d) + 0.016 * vnoise(x * 7, z * 7 + v); };
const makeIsle = (x, z, r, v, yaw, seed, up) => ({ kind: 'isle', x, z, r, v, yaw, seed, up, y: topOf(x, z, r) + 30 + r * DEEP + up });
const isles = new Map(); let mine = null; const wn = [];
/** one hung by hand: past the lens, to the right as one lands */
export const isle0 = () => mine || (mine = makeIsle(330, -640, 58, 0, 0.6, 4, 20));
/** those that hang in the violet vale, between its walls (vale.js) */
let hangs = null; const hung = () => hangs || (hangs = HUNG.map((q) => { const o = makeIsle(q.x, q.z, q.r, q.i % ISLES, 1.3 + q.i * 2.1, 30 + q.i, 0); o.y = q.y; return o; }));
export function isleOf(i, j) {
  const k = i + ',' + j; let q = isles.get(k); if (q !== undefined) return q; q = null;
  if (H(i, j, 21) < 0.66) for (let t = 0; t < 4 && !q; t++) {
    const x = (i + 0.1 + 0.8 * H(i, j, 30 + t)) * ISLE_CELL, z = (j + 0.1 + 0.8 * H(i, j, 40 + t)) * ISLE_CELL, r = 26 + 44 * H(i, j, 22) ** 1.4, far = Math.hypot(x, z);
    if (far < 900 || far > REACH - 900 || valeNear(x, z, -150) || !clear(x, z, r)) continue; q = makeIsle(x, z, r, Math.floor(H(i, j, 23) * ISLES), H(i, j, 24) * TAU, Math.floor(H(i, j, 25) * 9999), 70 * H(i, j, 26));
  }
  isles.set(k, q); return q;
}
/** out of every whale's way */
function clear(x, z, r) { for (const w of whalesNear(x, z, 200, wn)) for (let k = 0; k < 60; k++) { const p = loop(w, (k / 60) * TAU); if (Math.hypot(p.x - x, p.z - z) < r * 1.2 + w.len * 0.5 + 40) return false; } return true; }
export function islesNear(x, z, R, out = []) {
  out.length = 0; const add = (q) => { if (q && Math.hypot(q.x - x, q.z - z) < R + q.r * 1.25) out.push(q); }, n = ISLE_CELL, m = R + 90; add(isle0()); for (const q of hung()) add(q);
  for (let j = Math.floor((z - m) / n); j <= Math.floor((z + m) / n); j++) for (let i = Math.floor((x - m) / n); i <= Math.floor((x + m) / n); i++) add(isleOf(i, j));
  return out;
}
/** a place on its top: u, w by its breadth → the world */
export function onIsle(q, u, w) { const c = Math.cos(q.yaw), s = Math.sin(q.yaw); return { x: q.x + (c * u + s * w) * q.r, y: q.y + isleTop(q.v, u, w) * q.r, z: q.z + (-s * u + c * w) * q.r }; }
/** what stands on it: as growth.js growingIn's; and its shining plants, as tuftsIn's */
export function isleThings(q) {
  if (q.all) return q.all; const out = (q.all = []), h = (k) => hash2(q.seed + k * 13, q.seed * 3 - k * 29), near = (x, z, m) => out.some((p) => Math.hypot(p.x - x, p.z - z) < m + (p.w || p.s) * 0.4);
  for (let k = 0; k < 16; k++) { const a = h(k) * TAU, d = k < 3 ? [0.3, 0.55, 0.62][k] : 0.2 + 0.62 * Math.sqrt(h(k + 30)), p = onIsle(q, Math.cos(a) * d, Math.sin(a) * d), tall = k < 3 ? q.r * mix(0.55, 0.26, k / 2) : 1.6 + 4.2 * h(k + 60) ** 2; if (near(p.x, p.z, tall * 0.2)) continue;
    out.push({ kind: 'shroom', x: p.x, z: p.z, y: p.y - tall * 0.035, h: tall, w: tall * (0.36 + 0.14 * h(k + 90)), yaw: h(k + 120) * TAU, v: Math.floor(h(k + 150) * CAPS), tint: h(k + 180) < 0.3 ? 0.9 : 0.12, ph: h(k + 210) * 10 }); }
  for (let k = 0; k < 7; k++) { const a = h(k + 300) * TAU, d = 0.35 + 0.45 * h(k + 330), p = onIsle(q, Math.cos(a) * d, Math.sin(a) * d), s = k ? 1.4 + 3 * h(k + 360) : q.r * 0.13; if (near(p.x, p.z, s * 0.6)) continue; out.push({ kind: 'crystal', x: p.x, z: p.z, y: p.y - s * 0.07, s, yaw: h(k + 390) * TAU, v: Math.floor(h(k + 420) * CLUSTERS), tint: h(k + 450), ph: h(k + 480) * 10 }); }
  return out;
}
export function isleTufts(q) {
  if (q.tufts) return q.tufts; const out = (q.tufts = []), n = Math.min(210, Math.round(q.r * 3.4));
  for (let k = 0; k < n; k++) { const a = hash2(q.seed + k, 3) * TAU, d = 0.88 * Math.sqrt(hash2(q.seed - k, 5)), p = onIsle(q, Math.cos(a) * d, Math.sin(a) * d), s = hash2(k, q.seed); out.push({ x: p.x, y: p.y - 0.06, z: p.z, s: 0.35 + 1.1 * s * s, yaw: s * 40, v: hash2(k * 3, q.seed) < 0.6 ? 0 : 1, tint: hash2(k * 7, q.seed + 1) }); }
  return out;
}

/* ---------- the jellies ---------- */
export const SPRING = 13.5, STEP = 6.4; // m: how high one throws you; how much higher each of the ring hangs than the last
/** those of a grove: [{ x, y, z, r (m), ph, tint, ring (which of the ring, or -1) }] */
export function jelliesOf(g) {
  if (g.jellies) return g.jellies; const out = (g.jellies = []), big = giantsOf(g), h = (k) => hash2(g.seed * 5 + k * 7, g.seed * 2 - k * 23), all = growingIn(g).filter((q) => q.kind === 'shroom' && q.h > 9), caps = all.map((q) => ({ q, c: capOver(q) }));
  /** nothing there: neither stalk nor cap, nor a cap within `over` m above */
  const free = (x, y, z, m, over = m) => caps.every(({ q, c }) => { const t = (y - q.y) / q.h; if (t > 1 + 4.5 / q.h || t < -0.1) return true; if (t > 0.76 - over / q.h && Math.hypot(x - c.x, z - c.z) < q.w * 1.06 + m) return false; const k = sstep(0, 0.93, Math.max(0, t)), sx = mix(q.x, c.x, k), sz = mix(q.z, c.z, k); return Math.hypot(x - sx, z - sz) > q.w * 0.34 + m; });
  let best = null; // the ring: round whichever great one leaves most room for it
  for (const q of big) { const c = capOver(q), n = Math.ceil((q.h * 1.03 - 3) / STEP); for (const wide of [6.5, 11, 16]) for (let t = 0; t < 20; t++) for (const dir of [-1, 1]) {
    if (best && best.k > 0.99) break;
    const l = []; let ok = 0; for (let k = 0; k < n; k++) { const u = k / (n - 1), R = q.w + wide - 0.2 * wide * u, a = (t / 20) * TAU + dir * k * (12.5 / R), mx = mix(q.x, c.x, sstep(0, 1, u)), mz = mix(q.z, c.z, sstep(0, 1, u)), x = mx + Math.cos(a) * R, z = mz + Math.sin(a) * R, y = q.y + 3.4 + k * STEP; land(x, z, S); if (S.h < 0.5 || y < S.h + 2 || !free(x, y, z, 2.4, 14)) break; ok++; l.push({ x, y, z, r: 2.5, ph: h(k) * 9, tint: 0.15 + 0.5 * u, ring: k }); }
    if (!best || ok / n > best.k) best = { k: ok / n, l, q };
  } }
  if (best && best.k > 0.99) { out.push(...best.l); g.ring = best.q; }
  for (let k = 0; k < 34 && out.length < 34; k++) { const a = h(k + 100) * TAU, d = g.r * 0.9 * Math.sqrt(h(k + 140)), x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d, r = 0.8 + 1.7 * h(k + 180) ** 1.5; land(x, z, S); if (S.h < 0.5) continue; const y = S.h + 3.2 + 30 * h(k + 220) ** 1.8; if (free(x, y, z, r + 3.5) && out.every((j) => Math.hypot(j.x - x, j.y - y, j.z - z) > j.r + r + 4)) out.push({ x, y, z, r, ph: h(k + 260) * 9, tint: h(k + 300), ring: -1 }); }
  return out;
}
/** where one hangs at the second t: those of the ring keep their places, the rest go about a little */
export function jellyAt(j, t, out = {}) { const w = j.ring < 0 ? 3 : 0.35; out.x = j.x + Math.sin(t * 0.13 + j.ph) * w; out.z = j.z + Math.cos(t * 0.11 + j.ph * 1.7) * w; out.y = j.y + Math.sin(t * 0.7 + j.ph * 3) * 0.32; return out; }
