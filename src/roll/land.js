// The rolled land (말려 올라간 땅): a wood in autumn whose ground curls up at both sides and closes overhead, so one can walk
// right round it. No three.js here (the tests ask it anything).
//
// It is worked out FLAT, as a strip: u goes round (C metres, and then it is the same place again), z goes along, y is up
// from the ground. One walks, jumps and swims on that strip as on any land, always upright; only the drawing is rolled
// (bend.js), about whoever is looking, so what was overhead comes round under one's feet as one walks to the side.
//
//   heights     one sheet of them (SHEET), baked once from height(): the shader draws it and the feet stand on it
//   the coil    a long smooth ridge of pale fallen leaves winding round and round the inside, a turn every COIL metres:
//               walk along its crest and you go right round and come out further in
//   lakes       hollows filled to y = 0
//   wood        where the trees stand (the same TILE of them over and over, thinned by the wood's own edge)
//   the way in  an avenue at the near end (z about 0), flat there and open to the sky: curl(z) says how far it has rolled up
import { sstep, clamp, hash2 } from '../noise.js';

export const C = 1536, R = C / (Math.PI * 2);          // m round, and from the ground to the middle of it all (244 m)
export const Z0 = -384, Z1 = 2688;                     // the strip's two ends (m)
export const STEP = 3, NU = C / STEP, NZ = (Z1 - Z0) / STEP; // the sheet: 512 × 1024 heights, 3 m apart
export const TILE = 96;                                // m: the trees' pattern comes again after this
export const WALK0 = -14, WALK1 = 1840;                // how far one can go along it
export const CURL0 = 24, CURL1 = 236;                  // z over which it curls up from flat to closed
export const MOUTH1 = 1980;                            // from here on in it draws together toward the far opening
export const COIL = 384, COIL_Z = 330;                 // m: a turn of the ridge; where it crosses u = 0 first
export const CREST = 13;                               // m: how high it stands
const COIL_COS = Math.cos(Math.atan2(COIL, C));

export const wrap = (u) => u - Math.floor(u / C) * C;               // 0 … C
export const near = (d) => d - Math.round(d / C) * C;               // the short way round: -C/2 … C/2
/** how far it has curled up when one stands at z: 0 flat … 1 closed */
export const curl = (z) => sstep(CURL0, CURL1, z);

/** smooth noise that comes round again: cells of `cell` m (C must hold a whole number of them), -1 … 1 */
export function around(u, z, cell, seed = 0) {
  const n = Math.round(C / cell), x = wrap(u) / cell, y = z / cell, i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j;
  f = f * f * f * (f * (f * 6 - 15) + 10); g = g * g * g * (g * (g * 6 - 15) + 10);
  const v = (a, b) => hash2(((a % n) + n) % n + seed * 131 + 7, b * 3 - seed * 57 + 11);
  return ((v(i, j) * (1 - f) + v(i + 1, j) * f) * (1 - g) + (v(i, j + 1) * (1 - f) + v(i + 1, j + 1) * f) * g) * 2 - 1;
}

/** the water: u, z, half its size round and along, and how it is turned */
export const LAKES = [
  { u: 186, z: 562, a: 128, b: 84, turn: 0.25 },       // beyond the first ridge, on the left as one comes over it
  { u: 742, z: 706, a: 160, b: 90, turn: -0.2 },       // straight overhead from there
  { u: -330, z: 826, a: 112, b: 80, turn: 0.45 },
  { u: 300, z: 1366, a: 146, b: 78, turn: -0.3 },
  { u: 900, z: 1132, a: 104, b: 76, turn: 0.1 },
];
/** how deep in a lake's hollow (u, z) lies: 1 in its middle, 0 at its shore, below that outside it */
export function lakeAt(u, z) {
  let k = -9;
  for (const l of LAKES) {
    if (Math.abs(z - l.z) > 260) continue;
    const d = near(u - l.u), e = z - l.z, c = Math.cos(l.turn), s = Math.sin(l.turn), x = (d * c + e * s) / l.a, y = (e * c - d * s) / l.b;
    const r = Math.hypot(x, y) + around(u, z, 48, 5) * 0.1 + around(u, z, 96, 6) * 0.14;
    k = Math.max(k, 1 - r);
  }
  return k;
}

/** across the coil's ridge: m from its crest (+ further along z), signed */
export function coilAt(u, z) {
  const t = (z - COIL_Z - (COIL * u) / C) / COIL, f = t - Math.round(t);
  return f * COIL * COIL_COS + around(u, z, 192, 9) * 9;
}
/** the ridge starts low on the far side of the way in, and winds on from there: how much of it stands at (u, z) */
function begun(u, z) {
  const d = near(u), n = Math.round((z - COIL_Z - (COIL * d) / C) / COIL);
  return n < 0 ? 0 : n > 0 ? 1 : sstep(-740, -520, d);
}
/** its outline: a long back on the near side, falling a little quicker on the far one */
function ridge(d) { const w = d < 0 ? 46 : 38, k = clamp(1 - Math.abs(d) / w, 0, 1); return k * k * (3 - 2 * k); }

/** the avenue one comes in by: 1 on it, 0 away from it */
export function avenueAt(u, z) {
  if (z > COIL_Z + 20) return 0;
  const d = Math.abs(near(u) - pathU(z)); return sstep(34, 12, d) * sstep(COIL_Z - 20, COIL_Z - 90, z);
}
/** where its path lies at z */
export const pathU = (z) => Math.sin(z * 0.013) * 5 * sstep(30, 110, z);
/** how trodden the ground is */
export function pathAt(u, z) { return z > COIL_Z - 14 ? 0 : sstep(2.7, 1.2, Math.abs(near(u) - pathU(z)) + around(u, z, 6, 3) * 0.35) * sstep(COIL_Z - 14, COIL_Z - 60, z); }

/** the ground's height (m) */
export function height(u, z) {
  let h = 8.5 + around(u, z, 384, 1) * 7 + around(u, z, 192, 2) * 4.2 + around(u, z, 96, 3) * 2 + around(u, z, 48, 4) * 0.8;
  if (h < 5) h = 2.4 + 2.6 * Math.exp((h - 5) / 2.6); // (dry, but for the lakes)
  const d = coilAt(u, z), k = ridge(d), first = begun(u, z);
  const top = CREST + 5.5 + around(u, z, 384, 8) * 2.6;
  h += (Math.max(h * 0.35 + top, h) - h) * k * first;
  // level round the avenue
  const v = avenueAt(u, z); h += (4.5 + sstep(120, COIL_Z - 40, z) * 3 - h) * v;
  const l = lakeAt(u, z);
  if (l > -0.55) { const s = sstep(-0.55, 0.02, l); h += (1.5 - h) * s; if (l > -0.06) h = Math.min(h, 1.5 - sstep(-0.06, 0.5, l) * 11.5); }
  return h;
}

/** what lies on it: { wood 0..1, pale 0..1 (the ridge's bleached leaves and straw), path 0..1 } */
export function cover(u, z, h, out) {
  const d = coilAt(u, z), first = begun(u, z);
  const pale = sstep(50, 24, Math.abs(d + 5) + around(u, z, 24, 12) * 5) * first;
  const glade = sstep(0.36, 0.62, around(u, z, 192, 21) * 0.62 + around(u, z, 96, 22) * 0.5);
  let wood = (1 - pale) * (1 - glade); if (pale > 0.02) wood *= sstep(0.5, 0.05, pale);
  const l = lakeAt(u, z); wood *= sstep(0.02, -0.12, l) * sstep(0.7, 1.7, h);
  out.path = pathAt(u, z); wood *= 1 - avenueAt(u, z);
  out.wood = wood; out.pale = Math.max(pale, glade * 0.6 * (1 - pale)); out.avenue = avenueAt(u, z);
  return out;
}

/* ---------- the sheet ---------- */
export const SHEET = { h: new Float32Array(NU * NZ), rows: 0, look: new Uint8Array(NU * NZ * 4) };
const O = {};
/** bake some more of it, about ms milliseconds; true once it is all there */
export function bake(ms = 6) {
  const t0 = performance.now(), { h, look } = SHEET;
  while (SHEET.rows < NZ) {
    const j = SHEET.rows, z = Z0 + j * STEP;
    for (let i = 0; i < NU; i++) h[j * NU + i] = height(i * STEP, z);
    SHEET.rows++;
    if (j >= 2) dress(j - 1); // (its slopes ask the row after it)
    if (SHEET.rows === NZ) { dress(0); dress(NZ - 1); }
    if ((j & 3) === 3 && performance.now() - t0 > ms) break;
  }
  return SHEET.rows >= NZ;
  function dress(j) {
    const z = Z0 + j * STEP, a = Math.max(0, j - 1), b = Math.min(NZ - 1, j + 1);
    for (let i = 0; i < NU; i++) {
      const k = j * NU + i, gx = (h[j * NU + ((i + 1) % NU)] - h[j * NU + ((i + NU - 1) % NU)]) / (2 * STEP), gz = (h[b * NU + i] - h[a * NU + i]) / ((b - a) * STEP), l = Math.hypot(gx, 1, gz);
      cover(i * STEP, z, h[k], O);
      look[k * 4] = Math.round(127.5 - (gx / l) * 127); look[k * 4 + 1] = Math.round(127.5 - (gz / l) * 127); look[k * 4 + 2] = Math.round(O.wood * 255); look[k * 4 + 3] = Math.round(O.pale * 255);
    }
  }
}
/** the ground just as it is drawn close by: flat between its corners, the squares' diagonals all one way (groundView.js) */
export function drawn(x, z) {
  const u = wrap(x) / STEP, v = clamp((z - Z0) / STEP, 0, NZ - 1.001), i = Math.floor(u) % NU, j = Math.floor(v), f = u - Math.floor(u), g = v - j, h = SHEET.h, i1 = (i + 1) % NU;
  const a = h[j * NU + i], b = h[j * NU + i1], c = h[(j + 1) * NU + i], d = h[(j + 1) * NU + i1];
  return f + g <= 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);
}
const byte = (x, z, k) => { const i = Math.floor(wrap(x) / STEP) % NU, j = clamp(Math.round((z - Z0) / STEP), 0, NZ - 1); return SHEET.look[(j * NU + i) * 4 + k] / 255; };
export const woodAt = (x, z) => byte(x, z, 2), paleAt = (x, z) => byte(x, z, 3);

/* ---------- the trees ---------- */
export const KINDS = ['mapleA', 'mapleB', 'ginkgo', 'seqA', 'seqB'];
/** one TILE of the wood: { x, z, s (size), yaw, kind, tone (0..1: its own colour), keep (0..1: which go first where it thins) } */
export const PATTERN = (() => {
  let s = 20261; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, out = [];
  const gap = (a, b) => { const w = (d) => d - Math.round(d / TILE) * TILE; return Math.hypot(w(a.x - b.x), w(a.z - b.z)); };
  for (let n = 0; n < 9000 && out.length < 190; n++) {
    const t = { x: rnd() * TILE, z: rnd() * TILE, s: 0.95 + rnd() * 0.55 }, room = n < 4000 ? 3.35 : 2.75;
    if (out.some((q) => gap(q, t) < room * (q.s + t.s))) continue;
    t.yaw = rnd() * 6.283; const r = rnd(); t.kind = r < 0.1 ? 2 : r < 0.56 ? 0 : 1; t.tone = rnd(); t.keep = rnd(); out.push(t);
  }
  return out;
})();
/** m from its middle: how thick a trunk is, by kind, at size 1 */
export const TRUNK = [0.4, 0.38, 0.32, 0.5, 0.45];
const tiles = new Map();
/** the trees of tile (i round, j along): a flat list, 8 numbers a tree: u, y, z, size, yaw, kind, tone, tall */
export const TREE = 8;
export function treesIn(i, j) {
  const n = C / TILE, k = ((i % n) + n) % n + j * 64; let l = tiles.get(k); if (l) return l;
  l = []; const u0 = (((i % n) + n) % n) * TILE, z0 = Z0 + j * TILE;
  if (z0 >= Z0 && z0 < Z1) {
    for (const t of PATTERN) {
      const u = u0 + t.x, z = z0 + t.z, w = woodAt(u, z); if (w < 0.08 + t.keep * 0.75) continue;
      l.push(u, drawn(u, z) - 0.2, z, t.s * (0.82 + 0.18 * w), t.yaw, t.kind, t.tone, 0.92 + t.keep * 0.2);
    }
    for (const t of AVENUE) { const u = wrap(t.u); if (u >= u0 && u < u0 + TILE && t.z >= z0 && t.z < z0 + TILE) l.push(u, drawn(u, t.z) - 0.2, t.z, t.s, t.yaw, t.kind, t.tone, 1); }
  }
  l = new Float32Array(l); tiles.set(k, l); return l;
}
/** the avenue's two rows, as the walk at home has them (walks.js), so the one goes on into the other */
export const AVENUE = (() => {
  let s = 777; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, out = [];
  for (let z = -120, n = 0; z < COIL_Z - 62; z += 3.2, n++) for (const k of [-1, 1]) {
    const off = 3 + (n % 2 ? 8.6 : 3.4); if (rnd() < 0.04) continue;
    out.push({ u: pathU(z) + (off + (rnd() - 0.5) * 0.6) * k, z, s: (n % 2 ? 0.85 : 0.92) + rnd() * 0.22, yaw: rnd() * 6.283, kind: rnd() < 0.75 ? 3 : 4, tone: rnd() });
  }
  return out;
})();
