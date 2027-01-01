// The other side (다른 세계): the land you fall into through a sky lens. No three.js here (the tests ask it anything).
//
// A desert of navy sand under a violet sky, bare but for groves of great mushrooms and beds of crystal (growth.js): long dunes; dark rock standing out of
// the sand as spires, as mountains and as arches one can walk under; low mist lying in it; and here and there the mist
// turns on itself over a shallow bowl of sand. Round it lies a sea, mint where it is thin over the sand and dark teal
// where it is deep. It is an island: past ~17 km there is only the sea, and at 20 km (REACH) one goes no further.
//
// Everything is worked out from the place alone, as the land at home is (world.js), so it is the same for everyone:
//   land(x, z)       its height, how much of it is rock, and how deep the sea is there
//   MASSIFS          what stands where (massifAt: one cell; massifsNear: round a point), the near ones set by hand so
//                    that who arrives sees spires on the left, the arch on the right, and the lens between them
//   highsNear        the great dunes
//   whirlsNear       the turning mists
//   bouldersIn       the loose rocks of one small cell
//   seabed           the floor of the sea: shelves and steps, long rocky ridges, sheer trenches, round black pits
//   CAVE             the hollow hill down in the nearest bay (cave.js)
//   canyonIn         the high ground cut through by gorges: whose it is (canyonPieces: the rock standing in it; shadeAt:
//                    how high its walls' shadow comes up)
import { sstep, mix, clamp, vnoise, fbm, hash2 } from '../noise.js';
import { valeNear, valeGround, VALE, toVale, GROTTO_MID, valeMid, valeHalf, valePoint } from './vale.js';

export const REACH = 20000; // m from the lens: as far as one can go
export const EDGE_SOFT = 420; // m before that where the way out grows heavy

/** the silver lens: over the middle of the land */
export const SILVER = { x: 0, z: 0, r: 28, up: 48, h: 5 };
SILVER.cy = SILVER.h + SILVER.up;
export const BASIN_R = 92; // m: the shallow bowl under it, where the great mist turns
/** where you come down, and the way you then look (toward the lens) */
export const LANDING = { x: 0, z: 114, face: Math.PI };
/** the light of this place comes from behind the lens, a little to the left of it and always from there: the sky
 *  does not turn here. (toward the light, unit) */
const LN = Math.hypot(-0.3, 0.52, -0.8);
export const LIGHT = [-0.3 / LN, 0.52 / LN, -0.8 / LN];

const H = (i, j, s) => hash2(i * 53 + s * 19, j * 71 - s * 7);

/* ---------- the sea's edge ---------- */
const BAY = { x: 260, z: 2050, r: 1420 }; // the nearest sea: over the dunes behind you as you land
/** > 0 land, < 0 sea; about 1 per 2.5 km, so its slope at the shore is a beach's */
function continent(x, z) {
  const r = Math.hypot(x, z);
  let e = 0.27 + fbm(x / 5200 + 3.7, z / 5200 - 1.9, 4) * 1.15 - 1.9 * sstep(12500, 18200, r);
  e = Math.max(e, (1500 - r) * 4.2e-4); // (the lens stands on land)
  const wob = vnoise(x / 260, z / 260) * 70 + vnoise(x / 74 + 9, z / 74) * 16;
  const b = (Math.hypot((x - BAY.x) * 0.72, z - BAY.z) - BAY.r + wob) * 4.2e-4;
  return Math.min(e, b);
}
const IN_K = 125, IN_H = 11, OUT_H = 62;
const ground0 = (e) => (e >= 0 ? IN_H * (1 - Math.exp((-IN_K * e) / IN_H)) : -OUT_H * (1 - Math.exp((IN_K * e) / OUT_H)));

/* ---------- the floor of the sea ---------- */
/** the hollow hill on the sea's floor (cave.js): its mouth, the way in from there (yaw: 0 is +z), and the floor's depth */
export const CAVE = { x: 300, z: 1130, yaw: 0.35, y: -27 };
const CS = Math.sin(CAVE.yaw), CC = Math.cos(CAVE.yaw);
export const CAVE_MID = { x: CAVE.x + CS * 30, z: CAVE.z + CC * 30 }; // (the middle of the hill)
const PIT_CELL = 780, SEA = { h: 0, rock: 0 };
/** what the plain slope down (h, m) becomes at (x, z): into SEA */
function seabed(x, z, h) {
  const k = sstep(-3, -15, h); let y = h, rock = 0;
  // broad hollows and rises; steps down, as if it had sunk a little at a time
  y += fbm(x / 880 + 11, z / 880 - 4, 3) * 44 * k + vnoise(x / 60, z / 60) * 1.4 * k + vnoise(x / 140 - 3, z / 140) * 3.6 * k;
  { const S = 10, q = y / S + vnoise(x / 210, z / 210) * 0.7, f = q - Math.floor(q); y += (Math.floor(q) + sstep(0.3, 0.7, f) - q) * S * 0.75 * k; }
  // long ridges of bare rock
  const rg = ridge(x / 560 + 2.2, z / 560 - 7.1), up = sstep(0.42, 0.72, rg) * k; y += up * 26; rock = sstep(0.25, 0.7, up);
  // trenches cut through all of it, their walls near sheer
  const v = Math.abs(vnoise(x / 610 + 40.3, z / 610 + 8.8) + vnoise(x / 95, z / 95) * 0.03), cut = (1 - sstep(0.035, 0.085, v)) * sstep(-9, -20, h); y -= cut * 42; rock = Math.max(rock, cut > 0.03 && cut < 0.97 ? 1 : cut * 0.3);
  // and round pits, straight down into the dark
  const i = Math.floor(x / PIT_CELL), j = Math.floor(z / PIT_CELL);
  if (H(i, j, 91) < 0.4) { const px = (i + 0.25 + 0.5 * H(i, j, 92)) * PIT_CELL, pz = (j + 0.25 + 0.5 * H(i, j, 93)) * PIT_CELL, r = 26 + 34 * H(i, j, 94), d = Math.hypot(x - px, z - pz) + vnoise(x / 17, z / 17) * 5, c = (1 - sstep(r * 0.78, r * 1.08, d)) * sstep(-7, -14, h); y -= c * (30 + 40 * H(i, j, 95)); rock = Math.max(rock, c > 0.02 && c < 0.98 ? 1 : 0); }
  // (always under the sea)
  const lid = -3 - 1.6 * k; if (y > lid - 3) y = lid - 3 + 3 * (1 - Math.exp(-(y - lid + 3) / 3));
  SEA.h = Math.max(-150, y); SEA.rock = rock;
}

/* ---------- the dunes ---------- */
const WX = 0.83, WZ = 0.56; // the way the wind blows
/** a dune's outline across the wind: a long back, a short steep lee */
function dune(t) { t -= Math.floor(t); return t < 0.7 ? sstep(0, 0.7, t) : 1 - sstep(0.7, 1, t); }
function dunes(x, z) {
  const u = (x * WX + z * WZ) / 230 + fbm(x / 640, z / 640, 2) * 1.5, v = (x * -WZ + z * WX) / 520;
  const big = 0.3 + 0.7 * (vnoise(Math.floor(u) * 3.1 + 0.5, v + Math.floor(u) * 7.7) * 0.5 + 0.5);
  const u2 = (x * 0.62 + z * 0.78) / 52 + vnoise(x / 90, z / 90) * 0.9;
  const small = 0.4 + 0.6 * (vnoise(x / 120 + 5, z / 120) * 0.5 + 0.5);
  return dune(u) * 13 * big + dune(u2) * 1.7 * small + vnoise(x / 310 - 8, z / 310) * 3.5;
}

/* ---------- the great dunes (높은 사구) ---------- */
// Here and there the wind has heaped the sand far higher: a crescent dune, or two or three run together, as high as a
// tower: a long back one can climb up out of the wind's side, a knife of a crest that winds, a steep smooth lee, and two
// horns reaching on down the wind. (Never so steep that ground.js would take it for rock.)
export const HIGH_CELL = 2700;
const highCells = new Map(), HIGH_R = 640;
function makeHigh(x, z, top, seed) {
  const h = (k) => hash2(seed + k * 13, seed * 3 - k * 29), l = [{ a: 0, b: 0, top }], n = 1 + Math.floor(h(1) * 2.6);
  for (let k = 0; k < n; k++) l.push({ a: (h(k + 5) - 0.35) * 240, b: (k % 2 ? -1 : 1) * (170 + 130 * h(k + 9)), top: top * (0.42 + 0.3 * h(k + 13)) });
  for (const q of l) { q.half = q.top * 3.5 + 40; q.back = q.top * 4.4; q.lee = q.top * 3; q.s = h(q.b + 40) * 50; } return { x, z, r: HIGH_R, top, seed, l };
}
/** the nearest, set by hand: off to the right of the lens as one lands */
export const HIGH0 = makeHigh(1320, 60, 74, 5);
export function highAt(i, j) {
  const k = i + ',' + j; let q = highCells.get(k); if (q !== undefined) return q; q = null;
  if (H(i, j, 121) < 0.92) {
    const x = (i + 0.25 + 0.5 * H(i, j, 122)) * HIGH_CELL, z = (j + 0.25 + 0.5 * H(i, j, 123)) * HIGH_CELL, far = Math.hypot(x, z); let ok = far > 2300 && far < REACH - 2500 && Math.hypot(x - HIGH0.x, z - HIGH0.z) > HIGH_R * 2;
    for (let a = 0; ok && a < 9; a++) if (continent(x + (a ? Math.cos(a * 0.785) * HIGH_R : 0), z + (a ? Math.sin(a * 0.785) * HIGH_R : 0)) < 0.022) ok = false;
    if (ok && !canyonsNear(x, z, HIGH_R * 1.1).length && !valeNear(x, z, HIGH_R)) q = makeHigh(x, z, 44 + 52 * H(i, j, 124), Math.floor(H(i, j, 125) * 9999));
  }
  highCells.set(k, q); return q;
}
export function highsNear(x, z, R, out = []) {
  out.length = 0; const n = HIGH_CELL, add = (q) => { if (q && Math.hypot(q.x - x, q.z - z) < R + q.r) out.push(q); }; add(HIGH0);
  for (let j = Math.floor((z - R - 700) / n); j <= Math.floor((z + R + 700) / n); j++) for (let i = Math.floor((x - R - 700) / n); i <= Math.floor((x + R + 700) / n); i++) add(highAt(i, j)); return out;
}
/** how much higher the sand lies at (x, z) for them */
export function highDune(x, z) {
  let q = (x - HIGH0.x) ** 2 + (z - HIGH0.z) ** 2 < HIGH_R * HIGH_R ? HIGH0 : highAt(Math.floor(x / HIGH_CELL), Math.floor(z / HIGH_CELL)); if (!q) return 0; // (none leaves its cell)
  const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d >= HIGH_R) return 0; const a = dx * WX + dz * WZ, b = dz * WX - dx * WZ; let y = 0;
  for (const c of q.l) {
    const w = b - c.b, e = w / c.half; if (e * e >= 1) continue; const k = (1 - e * e) ** 1.25, s = a - c.a - e * e * c.half * 0.62 - vnoise(w / 74 + c.s, 2.7) * 15 - vnoise(w / 27 + c.s, 8.1) * 3.4, len = 0.3 + 0.7 * k; // (s: m past the crest, down the wind)
    const t = s < 0 ? 1 + s / (c.back * len) : 1 - s / (c.lee * len); if (t > 0) y = Math.max(y, c.top * k * (2 * t * t - t * t * t));
  }
  return y * (1 - sstep(HIGH_R * 0.8, HIGH_R, d));
}

/* ---------- high ground, cut through by gorges (절벽 계곡) ---------- */
// Here and there the land stands up as a table of rock a kilometre or two across, sheer on every side, and is cut to its
// foot again: one great gorge winding all the way through, a mint stream along its floor; narrow side ones wandering
// off from it; the walls in two or three great steps with ledges between. Columns of rock stand out of the walls and up
// from the floor, and arches span the gorge from wall to wall: the very shapes the spires and arches elsewhere are.
export const CANYON_CELL = 4000;
const canyonCells = new Map();
const makeCanyon = (x, z, r, top, yaw, seed) => ({ x, z, r, top, seed, yaw, s: Math.sin(yaw), c: Math.cos(yaw), a1: hash2(seed, 3) * 6.28, a2: hash2(seed, 8) * 6.28 });
/** the nearest one, set by hand: over the dunes to the left of the lens as one lands */
export const CANYON0 = makeCanyon(-1980, -120, 860, 78, 1.18, 77);
export function canyonAt(i, j) {
  const k = i + ',' + j; let c = canyonCells.get(k); if (c !== undefined) return c; c = null;
  if (H(i, j, 101) < 0.72) {
    const x = (i + 0.31 + 0.38 * H(i, j, 102)) * CANYON_CELL, z = (j + 0.31 + 0.38 * H(i, j, 103)) * CANYON_CELL, r = 620 + 330 * H(i, j, 104), far = Math.hypot(x, z);
    let dry = far > 3200 && far < REACH - 2600 && Math.hypot(x - CANYON0.x, z - CANYON0.z) > 3000 && continent(x, z) > 0.05;
    for (let a = 0; dry && a < 10; a++) if (continent(x + Math.cos(a * 0.628) * r * 1.15, z + Math.sin(a * 0.628) * r * 1.15) < 0.035) dry = false;
    if (dry && !valeNear(x, z, r * 1.3)) c = makeCanyon(x, z, r, 58 + 44 * H(i, j, 105), H(i, j, 106) * Math.PI, Math.floor(H(i, j, 107) * 9999));
  }
  canyonCells.set(k, c); return c;
}
/** the canyon land (x, z) belongs to, a little way round it too, or null */
export function canyonIn(x, z) {
  if ((x - CANYON0.x) ** 2 + (z - CANYON0.z) ** 2 < (CANYON0.r * 1.26) ** 2) return CANYON0;
  const c = canyonAt(Math.floor(x / CANYON_CELL), Math.floor(z / CANYON_CELL)); // (none leaves its cell)
  return c && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r * 1.26) ** 2 ? c : null;
}
export function canyonsNear(x, z, R, out = []) {
  out.length = 0; const add = (c) => { if (c && Math.hypot(c.x - x, c.z - z) < R + c.r) out.push(c); };
  add(CANYON0); const n = CANYON_CELL;
  for (let j = Math.floor((z - R) / n); j <= Math.floor((z + R) / n); j++) for (let i = Math.floor((x - R) / n); i <= Math.floor((x + R) / n); i++) add(canyonAt(i, j));
  return out;
}
/** the great gorge's middle: how far off the straight line (m) at u along it; and half its width there */
export const gorgeAt = (c, u) => c.r * (0.17 * Math.sin(u / (c.r * 0.34) + c.a1) + 0.055 * Math.sin(u / (c.r * 0.13) + c.a2));
export const gorgeHalf = (c, u) => 27 + 13 * vnoise(u / 150 + c.seed, 3.3);
/** a place in it: u along, w across → the world */
export const gorgePoint = (c, u, w = 0) => ({ x: c.x + c.s * u + c.c * w, z: c.z + c.c * u - c.s * w });
const CUT = { p: 0, stream: 9, edge: 0 };
/** how much of its height stands at (x, z): p 0..1 (0: a gorge's floor, or outside); stream: m from the middle of the water;
 *  edge: m in from its outer edge. rough: without the walls' raggedness (its shadow) */
function cut(c, x, z, rough = false) {
  const dx = x - c.x, dz = z - c.z, u = dx * c.s + dz * c.c, w = dx * c.c - dz * c.s;
  const rag = rough ? 0 : vnoise(x / 47 + c.seed, z / 47) * 8 + vnoise(x / 16, z / 16 + c.seed) * 3 + Math.abs(vnoise(x / 9 + 5, z / 9)) * 1.6;
  const m = gorgeAt(c, u), slope = (gorgeAt(c, u + 4) - m) / 4, off = Math.abs(w - m) / Math.sqrt(1 + slope * slope);
  const edge = c.r * (1 + 0.11 * vnoise(dx / 330 + c.seed, dz / 330)) - Math.hypot(dx, dz) + rag * 1.6;
  let d = Math.min(off - gorgeHalf(c, u) + rag, edge);
  if (d > -2) d = Math.min(d, Math.abs(vnoise(x / 360 + c.seed * 1.7, z / 360 - c.seed)) * 205 - 11 + rag * 0.55); // (the narrow ones: where a slow noise passes through nothing)
  CUT.stream = off; CUT.edge = edge; CUT.u = u;
  if (d <= 0) { CUT.p = 0; CUT.d = d; return CUT; }
  const l = 0.3 + 1.2 * (vnoise(x / 190 + 9, z / 190 + c.seed) * 0.5 + 0.5), a = 5, b = a + 9 * l, e = b + 5.5, f = e + 12 * l; // the steps: up, a ledge, up, a ledge, up
  CUT.p = 0.4 * sstep(0, a, d) + 0.05 * sstep(a, b, d) + 0.33 * sstep(b, e, d) + 0.04 * sstep(e, f, d) + 0.18 * sstep(f, f + 5, d); CUT.d = d;
  return CUT;
}
const TAN = LIGHT[1] / Math.hypot(LIGHT[0], LIGHT[2]), LX = LIGHT[0] / Math.hypot(LIGHT[0], LIGHT[2]), LZ = LIGHT[2] / Math.hypot(LIGHT[0], LIGHT[2]), OPEN = -1e3;
/** how high the shadow of a canyon's walls comes up at (x, z), m over the sea (−1000: none) */
export function shadeAt(x, z) {
  const c = canyonIn(x, z); if (!c) return OPEN; let y = OPEN;
  for (const s of [8, 18, 32, 50, 74, 104, 142]) { const p = cut(c, x + LX * s, z + LZ * s, true).p; if (p > 0.05) y = Math.max(y, 4 + p * c.top - s * TAN); }
  return y;
}
/** the rock standing in it, as piecesOf's: columns out of the walls, pinnacles on the floor, arches across */
export function canyonPieces(c) {
  if (c.pieces) return c.pieces; const out = (c.pieces = []), h = (k) => hash2(c.seed + k * 13, c.seed * 3 - k * 29); let k = 0;
  const stand = (u, w, tall, wide, yaw, v) => { const g = gorgePoint(c, u, w); let y = land(g.x, g.z, SCR2).h; for (let a = 0; a < 8; a++) y = Math.min(y, land(g.x + Math.cos(a * 0.785) * wide * 1.5, g.z + Math.sin(a * 0.785) * wide * 1.5, SCR2).h); y -= tall * 0.06 + 1.5; // (its foot on the lowest ground under it)
    out.push({ kind: 'spire', x: g.x, z: g.z, y, h: tall, w: wide, yaw: yaw * 6.283, v: Math.floor(v * 4), lean: 0 }); };
  for (let u = -c.r * 0.93; u < c.r * 0.93; u += 34 + 26 * h(k)) for (const side of [-1, 1]) {
    k++; if (h(k + 100) < 0.22) continue; const v = u + (h(k + 200) - 0.5) * 30, tall = c.top * (0.42 + 0.62 * h(k + 300)), wide = 6 + 5.5 * h(k + 400);
    stand(v, gorgeAt(c, v) + side * (gorgeHalf(c, v) - 1 + wide * 0.35), tall, wide, h(k + 500), h(k + 600));
  }
  for (let q = 0; q < 7; q++) { const u = (h(q + 700) * 2 - 1) * c.r * 0.86; stand(u, gorgeAt(c, u) + (h(q + 710) < 0.5 ? -1 : 1) * gorgeHalf(c, u) * 0.52, c.top * (0.24 + 0.3 * h(q + 720)), 3.2 + 2.6 * h(q + 730), h(q + 740), h(q + 750)); }
  for (let q = 0; q < 4; q++) { // the arches, wall to wall, well up
    const u = (-0.72 + q * 0.47 + 0.14 * (h(q + 800) - 0.5)) * c.r, m = gorgeAt(c, u), sl = (gorgeAt(c, u + 5) - m) / 5, g = gorgePoint(c, u, m), w = gorgeHalf(c, u) + 15, turn = c.yaw + Math.atan(sl); // (which way the gorge runs there)
    out.push({ kind: 'arch', x: g.x, z: g.z, y: 3 + c.top * (0.1 + 0.2 * h(q + 810)), h: c.top * (0.5 + 0.16 * h(q + 820)), w, yaw: turn + (h(q + 830) < 0.5 ? 0 : Math.PI), v: q % 2, lean: 0, high: true });
  }
  if (c === CANYON0) { const i = out.findIndex((p) => p.kind === 'spire' && Math.hypot(p.x + 2281, p.z + 123) < 11); if (i >= 0) out.splice(i, 1); } // (the mouth of its northern gorge is left open: ECHO RACER's course goes in by it, racer/courseLine.js)
  for (const p of out) p.lit = shadeAt(p.x, p.z);
  return out;
}

let valeRock = null;
/** the rock standing in the violet vale (vale.js): pinnacles up from its floor by the walls, and out of its ledges */
export function valePieces() {
  if (valeRock) return valeRock; const out = (valeRock = []), h = (k, s) => hash2(k * 31 + s, s * 13 - k * 7);
  for (let k = 0; k < 46; k++) {
    const u = 40 + (k + 0.8 * h(k, 1)) * (VALE.len - 60) / 46, s = k & 1 ? 1 : -1, low = h(k, 2) < 0.7, a = low ? -5 - 15 * h(k, 3) : 12 + 40 * h(k, 3), w = valeMid(u) + s * (valeHalf(u) + a), p = valePoint(u, w), tall = (low ? 20 + 46 * h(k, 4) ** 1.4 : 16 + 26 * h(k, 4)), wide = tall * (0.15 + 0.08 * h(k, 5));
    if (Math.hypot(p.x - GROTTO_MID.x, p.z - GROTTO_MID.z) < 105 || (s < 0 && u > 180 && u < 1180 && low && a > -13)) continue; // (off the ledge, and off the path)
    let y = land(p.x, p.z, SCR2).h; if (y < 0.6) continue; for (let b = 0; b < 8; b++) y = Math.min(y, land(p.x + Math.cos(b * 0.785) * wide * 1.3, p.z + Math.sin(b * 0.785) * wide * 1.3, SCR2).h);
    out.push({ kind: 'spire', x: p.x, z: p.z, y: y - tall * 0.06 - 1, h: tall, w: wide, yaw: h(k, 6) * 6.283, v: Math.floor(h(k, 7) * 4), lean: (h(k, 8) - 0.5) * 0.08 });
  }
  return out;
}

/* ---------- the rock that stands out of the sand ---------- */
export const MASSIF_CELL = 1500;
/** set by hand, round the lens (as one sees it on landing) */
const NEAR = [
  { kind: 'spires', x: -300, z: -300, r: 150, top: 118, n: 7, seed: 11 },
  { kind: 'spires', x: -150, z: -640, r: 120, top: 70, n: 5, seed: 12 },
  { kind: 'arch', x: 262, z: -232, r: 120, top: 92, span: 122, yaw: -0.42, seed: 21 },
  { kind: 'mount', x: 760, z: -1250, r: 520, top: 190, n: 4, seed: 31 },
  { kind: 'spires', x: 470, z: 330, r: 90, top: 46, n: 4, seed: 13 },
  { kind: 'arch', x: -620, z: 760, r: 110, top: 74, span: 96, yaw: 0.9, seed: 22 }, // (its feet in the shallows of the bay)
  { kind: 'arch', x: 150, z: 1235, r: 52, top: 13, span: 27, yaw: 0.35, seed: 41, sea: true }, // (and under the bay, on the way to the hollow hill)
  { kind: 'spires', x: 478, z: 1150, r: 52, top: 15, n: 6, seed: 42, sea: true },
];
const cells = new Map();
/** what stands in cell (i, j), or null */
export function massifAt(i, j) {
  const k = i + ',' + j;
  let m = cells.get(k);
  if (m !== undefined) return m;
  m = null;
  if (Math.abs(i + 0.5) > 1 || Math.abs(j + 0.5) > 1) { // (the four cells round the lens hold only what is set there)
    if (H(i, j, 1) < 0.74) {
      const x = (i + 0.2 + 0.6 * H(i, j, 2)) * MASSIF_CELL, z = (j + 0.2 + 0.6 * H(i, j, 3)) * MASSIF_CELL, e = canyonIn(x, z) ? -9 : continent(x, z), q = H(i, j, 4);
      const kind = q < 0.42 ? 'spires' : q < 0.7 ? 'mount' : 'arch';
      if (!valeNear(x, z, kind === 'mount' ? 700 : 260) && e > (kind === 'arch' ? -0.03 : kind === 'mount' ? 0.06 : 0.02) && Math.hypot(x, z) < REACH) {
        const s = H(i, j, 5), seed = Math.floor(H(i, j, 6) * 1e6);
        m = kind === 'spires' ? { kind, x, z, r: 90 + 110 * s, top: 46 + 100 * s, n: 4 + Math.floor(s * 5), seed }
          : kind === 'mount' ? { kind, x, z, r: 300 + 260 * s, top: 90 + 130 * s, n: 2 + Math.floor(s * 4), seed }
          : { kind, x, z, r: 80 + 70 * s, top: 50 + 60 * s, span: 70 + 80 * s, yaw: H(i, j, 7) * Math.PI, seed };
      }
    }
  }
  if (!m && (Math.abs(i + 0.5) > 1 || Math.abs(j + 0.5) > 1) && H(i, j, 1) < 0.8) { // under the sea as well: pinnacles and arches standing on its floor
    const x = (i + 0.2 + 0.6 * H(i, j, 2)) * MASSIF_CELL, z = (j + 0.2 + 0.6 * H(i, j, 3)) * MASSIF_CELL, e = continent(x, z);
    if (e < -0.1 && Math.hypot(x, z) < REACH && Math.hypot(x - CAVE_MID.x, z - CAVE_MID.z) > 320) {
      const s = H(i, j, 5), seed = Math.floor(H(i, j, 6) * 1e6), d = -ground0(e), top = d * (0.35 + 0.25 * s);
      m = H(i, j, 4) < 0.55 ? { kind: 'spires', x, z, r: 60 + 60 * s, top: d * (0.5 + 0.35 * s), n: 5 + Math.floor(s * 4), seed, sea: true } : { kind: 'arch', x, z, r: 60 + 40 * s, top, span: top * (1.5 + 0.6 * s), yaw: H(i, j, 7) * Math.PI, seed, sea: true };
    }
  }
  cells.set(k, m);
  return m;
}
/** everything standing within R of (x, z), nearest first not promised */
export function massifsNear(x, z, R, out = []) {
  out.length = 0;
  for (const m of NEAR) if ((m.x - x) ** 2 + (m.z - z) ** 2 < R * R) out.push(m);
  const i0 = Math.floor((x - R) / MASSIF_CELL), i1 = Math.floor((x + R) / MASSIF_CELL), j0 = Math.floor((z - R) / MASSIF_CELL), j1 = Math.floor((z + R) / MASSIF_CELL);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const m = massifAt(i, j); if (m && (m.x - x) ** 2 + (m.z - z) ** 2 < R * R) out.push(m); }
  return out;
}

/** the pieces of a massif that are drawn as rock of their own (spires, the arch): [{ kind, x, z, y (its foot), h, w (its
 *  half-width at the foot, m), yaw, v (which shape), lean }] — the land under them already worked out */
export function piecesOf(m) {
  if (m.pieces) return m.pieces;
  const out = [], s = (k) => hash2(m.seed + k * 13, m.seed * 3 - k * 29);
  if (m.kind === 'arch') {
    const y = Math.min(under(m, -1), under(m, 1)) - 3;
    out.push({ kind: 'arch', x: m.x, z: m.z, y, h: m.top, w: m.span / 2, yaw: m.yaw, v: Math.floor(s(1) * 2), lean: 0 });
    // the spire it leans on at one end, and a lesser one at the other
    const [ax, az] = [Math.cos(m.yaw), -Math.sin(m.yaw)], e = m.span * 0.56;
    out.push(spire(m.x + ax * e, m.z + az * e, m.top * (1.12 + 0.3 * s(2)), m.span * 0.15, s(3), s(4)));
    out.push(spire(m.x - ax * e * 1.05, m.z - az * e * 1.05, m.top * (0.42 + 0.2 * s(5)), m.span * 0.12, s(6), s(7)));
  } else {
    for (let k = 0; k < m.n; k++) {
      const a = k * 2.4 + s(20) * 6.28, d = m.kind === 'mount' ? m.r * (0.12 + 0.42 * s(30 + k)) : m.r * 0.72 * Math.sqrt((k + 0.2) / m.n);
      const tall = m.kind === 'mount' ? 34 + 46 * s(40 + k) : m.top * (k === 0 ? 1 : 0.28 + 0.5 * s(40 + k) * (1 - (k / m.n) * 0.5));
      out.push(spire(m.x + Math.cos(a) * d, m.z + Math.sin(a) * d, tall, tall * (0.17 + 0.09 * s(50 + k)), s(60 + k), s(70 + k)));
    }
  }
  m.pieces = out;
  return out;
}
function spire(x, z, h, w, a, b) { return { kind: 'spire', x, z, y: land(x, z, SCR2).h - h * 0.06 - 1.5, h, w, yaw: a * 6.283, v: Math.floor(b * 4), lean: (a - 0.5) * 0.09 }; }
const under = (m, side) => land(m.x + Math.cos(m.yaw) * m.span * 0.5 * side, m.z - Math.sin(m.yaw) * m.span * 0.5 * side, SCR2).h;

const ridge = (x, z) => { let s = 0, a = 0.55, f = 1, n = 0, w = 1; for (let k = 0; k < 5; k++) { let v = 1 - Math.abs(vnoise(x * f + k * 13.7, z * f - k * 5.1)); v *= v; v *= w; w = clamp(v * 1.7, 0, 1); s += a * v; n += a; a *= 0.5; f *= 2.07; } return s / n; };

/* ---------- the turning mists ---------- */
export const WHIRL_CELL = 460;
const whirls = new Map();
/** the whirl of cell (i, j), or null: { x, z, r, y (the ground in its middle, or the sea), sea, spin (±1), ph } */
export function whirlAt(i, j) {
  const k = i + ',' + j;
  let w = whirls.get(k);
  if (w !== undefined) return w;
  w = null;
  if (H(i, j, 11) < 0.42) {
    const x = (i + 0.2 + 0.6 * H(i, j, 12)) * WHIRL_CELL, z = (j + 0.2 + 0.6 * H(i, j, 13)) * WHIRL_CELL, r = 9 + 25 * H(i, j, 14) ** 1.6;
    if (!canyonIn(x, z) && !valeNear(x, z, 60) && Math.hypot(x, z) > BASIN_R * 2.4 + r && Math.hypot(x, z) < REACH) {
      const s = bare(x, z, {}); // (the ground before whirls are pressed into it)
      const steep = Math.hypot(bare(x + 9, z, SCR3).h - bare(x - 9, z, SCR3).h, bare(x, z + 9, SCR3).h - bare(x, z - 9, SCR3).h) / 18;
      if (s.h < -4) w = { x, z, r: r * 1.2, y: 0, sea: true };
      else if (s.h > 1.6 && s.rock < 0.15 && steep < 0.2) w = { x, z, r, y: s.h - 0.8, sea: false };
      if (w) { w.spin = H(i, j, 15) < 0.5 ? -1 : 1; w.ph = H(i, j, 16) * 100; }
    }
  }
  whirls.set(k, w);
  return w;
}
export const GREAT_WHIRL = { x: 0, z: 0, r: BASIN_R * 0.86, y: 0, sea: false, spin: 1, ph: 0, great: true };
export function whirlsNear(x, z, R, out = []) {
  out.length = 0;
  if (x * x + z * z < R * R) out.push(GREAT_WHIRL);
  const i0 = Math.floor((x - R) / WHIRL_CELL), i1 = Math.floor((x + R) / WHIRL_CELL), j0 = Math.floor((z - R) / WHIRL_CELL), j1 = Math.floor((z + R) / WHIRL_CELL);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const w = whirlAt(i, j); if (w && (w.x - x) ** 2 + (w.z - z) ** 2 < R * R) out.push(w); }
  return out;
}

/* ---------- the land ---------- */
const SCR = {}, SCR2 = {}, SCR3 = {}, near = [], VG = { h: 0, rock: 0, k: 0, green: 0 };
/** the land without the whirls' bowls: { h, rock } */
function bare(x, z, out) {
  const r = Math.hypot(x, z), e = continent(x, z);
  let h = ground0(e), rock = 0;
  const inland = sstep(0.4, 6.5, h), open = sstep(BASIN_R + 6, 430, r);
  if (inland > 0) { const up = highDune(x, z); h += (dunes(x, z) * mix(0.12, 1, open) * (1 - 0.6 * sstep(4, 26, up)) + up) * inland; }
  else if (h < -3) {
    seabed(x, z, h); h = SEA.h; rock = SEA.rock;
    const d = Math.hypot(x - CAVE_MID.x, z - CAVE_MID.z); if (d < 120) { const k = 1 - sstep(48, 112, d + vnoise(x / 23, z / 23) * 8); h = mix(h, CAVE.y + vnoise(x / 9, z / 9) * 0.3, k); rock *= 1 - k; } // (level about the hollow hill)
  }
  massifsNear(x, z, 760, near);
  for (let q = 0; q < near.length; q++) {
    const m = near[q], dx = x - m.x, dz = z - m.z, R = m.r * (m.kind === 'mount' ? 1.25 : 1.35), d = Math.hypot(dx, dz);
    if (d > R * 1.3) continue;
    const w = d + vnoise(x / (m.r * 0.32) + m.seed, z / (m.r * 0.32)) * m.r * 0.22, k = 1 - sstep(0, R, w);
    if (k <= 0) continue;
    if (m.kind === 'mount') {
      const rg = ridge((x + m.seed) / (m.r * 0.62), (z - m.seed) / (m.r * 0.62));
      const r2 = ridge((x - m.seed) / 74, (z + m.seed) / 74), k2 = sstep(0.03, 0.4, k);
      h += Math.pow(k, 1.55) * m.top * (0.28 + 1.0 * rg) + k2 * (r2 - 0.35) * (16 + m.top * 0.22); // (its great ridges, and the crags on them)
      rock = Math.max(rock, sstep(0.05, 0.22, k * (0.5 + rg)));
    } else {
      const rg = ridge((x + m.seed) / 58, (z - m.seed) / 58), up = m.kind === 'spires' ? m.top * 0.24 : m.top * 0.09;
      h += Math.pow(k, 1.7) * up * (0.35 + 1.2 * rg);
      rock = Math.max(rock, sstep(0.22, 0.52, k * (0.42 + rg * 1.05)));
    }
  }
  const cn = canyonIn(x, z);
  if (cn) {
    const q = cut(cn, x, z), inn = sstep(-110, 30, q.edge), up = q.p; // (its floor is levelled a little before its walls begin)
    let f = mix(h, 3.4 + dunes(x, z) * 0.13 + vnoise(x / 33, z / 33) * 0.7, inn);
    const wet = (1 - sstep(4 + 2.5 * vnoise(x / 60, z / 60), 12.5, q.stream)) * sstep(cn.r * 0.93, cn.r * 0.8, Math.abs(q.u)); f = mix(f, -2.3, wet); // the stream
    h = f + up * cn.top + (up > 0.9 ? (up - 0.9) * 10 * (vnoise(x / 58, z / 58) * 4 + vnoise(x / 21, z / 21) * 1.2) : 0);
    rock = Math.max(rock * (1 - inn), up > 0 ? 1 : 0.7 * sstep(-7, 0, q.d) * inn);
  }
  if (valeGround(x, z, h, rock, VG)) { h = VG.h; rock = VG.rock; } // the violet vale (vale.js)
  if (r < BASIN_R * 2) { // the bowl under the lens
    const k = 1 - sstep(BASIN_R * 0.75, BASIN_R * 1.75, r + vnoise(x / 40, z / 40) * 7), b = SILVER.h - 2.6 * (1 - Math.min(1, r / BASIN_R) ** 2);
    h = mix(h, b, k); rock *= 1 - k;
  }
  out.h = h; out.rock = rock; out.e = e;
  return out;
}
/** the land at (x, z): { h (m over the sea), rock (0..1), depth (m of sea over it) } */
export function land(x, z, out = {}) {
  bare(x, z, out);
  const ci = Math.floor(x / WHIRL_CELL), cj = Math.floor(z / WHIRL_CELL); // (a whirl's bowl never leaves its cell: 0.2 of it kept clear)
  const w = whirlAt(ci, cj);
  if (w && !w.sea) {
    const d = Math.hypot(x - w.x, z - w.z), k = 1 - sstep(w.r * 0.85, w.r * 1.55, d);
    if (k > 0) out.h = mix(out.h, w.y - 0.9 * (1 - Math.min(1, d / w.r) ** 2), k);
  }
  out.depth = Math.max(0, -out.h);
  return out;
}
export const heightAt = (x, z) => land(x, z, SCR).h;
GREAT_WHIRL.y = SILVER.h - 2.6;

/** where one may go: past the edge you are turned back, gently (x, z, vx and vz are put right in o). Returns 0..1:
 *  how near to the end of it you are */
export function keepIn(o) {
  const r = Math.hypot(o.x, o.z), soft = REACH - EDGE_SOFT;
  if (r <= soft) return 0;
  const k = Math.min(1, (r - soft) / EDGE_SOFT), out = (o.vx * o.x + o.vz * o.z) / r;
  if (out > 0) { o.vx -= (out * k * o.x) / r; o.vz -= (out * k * o.z) / r; }
  if (r > REACH) { o.x *= REACH / r; o.z *= REACH / r; }
  return k;
}

/* ---------- loose rocks ---------- */
export const BOULDER_CELL = 72;
const boulderCells = new Map();
/** the loose rocks of a small cell: [{ x, y, z, s (m across), yaw, tip, v, r, top }] */
export function bouldersIn(i, j) {
  const k = i + ',' + j;
  let list = boulderCells.get(k);
  if (list) return list;
  list = [];
  const cx = (i + 0.5) * BOULDER_CELL, cz = (j + 0.5) * BOULDER_CELL;
  const here = land(cx, cz, {}), wild = here.rock > 0.1 ? 1 : 0.35 + 0.35 * vnoise(cx / 420, cz / 420);
  const n = Math.floor(H(i, j, 21) * 4.2 * wild + H(i, j, 22) * 0.9);
  for (let q = 0; q < n; q++) {
    const x = (i + H(i, j, 30 + q)) * BOULDER_CELL, z = (j + H(i, j, 40 + q)) * BOULDER_CELL;
    if (Math.hypot(x, z) < BASIN_R * 1.02 || Math.hypot(x - LANDING.x, z - LANDING.z) < 14) continue;
    if (Math.hypot(x - CAVE_MID.x, z - CAVE_MID.z) < 58) continue;
    const g = land(x, z, SCR2), hh = g.h, cn = canyonIn(x, z) || (valeNear(x, z) ? VALE : null);
    if (cn === VALE && Math.hypot(x - GROTTO_MID.x, z - GROTTO_MID.z) < 78) continue; // (nor before the cave)
    if (cn && (hh < 0.5 || Math.hypot(land(x + 2, z, SCR3).h - hh, land(x, z + 2, SCR3).h - hh) > 1.6)) continue; // (none hanging on a cliff, nor in the stream)
    const big = H(i, j, 50 + q), s = big > 0.94 ? 6 + 9 * H(i, j, 60 + q) : 0.7 + 3.4 * big * big;
    put(list, x, z, s, H(i, j, 70 + q), H(i, j, 80 + q), hh);
    if (cn && cn !== VALE) list[list.length - 1].lit = shadeAt(x, z);
  }
  for (const b of BY_HAND) if (Math.floor(b[0] / BOULDER_CELL) === i && Math.floor(b[1] / BOULDER_CELL) === j) put(list, b[0], b[1], b[2], b[3], b[4], land(b[0], b[1], SCR2).h);
  boulderCells.set(k, list);
  if (boulderCells.size > 900) boulderCells.delete(boulderCells.keys().next().value);
  return list;
}
const BY_HAND = [ // round the landing, as in the picture this place was drawn from
  [-34, 88, 13, 0.2, 0.3], [-46, 78, 7, 0.7, 0.6], [-25, 80, 3.2, 0.4, 0.8], [38, 92, 9, 0.55, 0.1], [47, 84, 5, 0.1, 0.5], [30, 99, 2.4, 0.9, 0.7],
];
function put(list, x, z, s, a, b, h) {
  const sink = s * 0.16;
  list.push({ x, z, y: h - sink, s, yaw: a * 6.283, tip: (b - 0.5) * 0.5, v: s > 2.6 ? [2, 4, 5][Math.floor(b * 3) % 3] : [0, 1, 3, 2][Math.floor(b * 4) % 4], r: s * 0.44, top: h - sink + s * 0.56 });
}

/* ---------- names ---------- */
/** what kind of place (x, z) is: 'basin' | 'sea' | 'shore' | 'arch' | 'spires' | 'mount' | 'canyon' | 'high' | 'dunes' */
export function placeKind(x, z) {
  if (Math.hypot(x, z) < BASIN_R * 1.5) return 'basin';
  const l = land(x, z, SCR);
  if (valeNear(x, z)) { const q = toVale(x, z); if (q.u > -40 && q.u < VALE.len + 40 && Math.abs(q.w) < VALE.wide) return 'vale'; }
  if (l.h < -1.2 && !canyonIn(x, z)) return 'sea';
  { const c = canyonIn(x, z); if (c && Math.hypot(x - c.x, z - c.z) < c.r * 1.04) return 'canyon'; }
  const ms = massifsNear(x, z, 620, []);
  let best = null, bd = Infinity;
  for (const m of ms) { const d = Math.hypot(m.x - x, m.z - z) / (m.r * (m.kind === 'mount' ? 1.1 : 1.5)); if (d < 1 && d < bd) { bd = d; best = m; } }
  if (best) return best.kind;
  return l.h < 2.2 ? 'shore' : highDune(x, z) > 16 ? 'high' : 'dunes';
}

/* ---------- the save ---------- */
/** where one was on the other side of a sky lens, from a save: { x, z, id } or null */
export function cleanOther(v) {
  if (!v || typeof v !== 'object' || !Number.isFinite(v.x) || !Number.isFinite(v.z) || Math.hypot(v.x, v.z) > REACH + 100) return null;
  return { x: Math.round(v.x * 10) / 10, z: Math.round(v.z * 10) / 10, id: typeof v.id === 'string' ? v.id.slice(0, 16) : '' };
}
