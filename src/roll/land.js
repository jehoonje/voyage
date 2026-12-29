// The rolled land (말려 올라간 땅): a wood in autumn whose ground curls up ahead of one and behind and closes overhead, so one can
// walk right round it. No three.js here (the tests ask it anything).
//
// It is worked out FLAT, as a strip: u goes round (C metres, and then it is the same place again), z goes along, y is up
// from the ground. One walks, jumps and swims on that strip as on any land, always upright; only the drawing is rolled
// (bend.js), about whoever is looking, so what was overhead comes round under one's feet as one walks on.
//
//   heights     one sheet of them (SHEET), baked once from height(): the shader draws it and the feet stand on it
//   the coil    a long smooth ridge of pale fallen leaves winding round and round the inside, a turn every COIL metres:
//               walk along its crest and you go right round and come out further in
//   lakes       hollows filled to y = 0
//   wood        where the trees stand (the same TILE of them over and over, thinned by the wood's own edge)
//   the road    the metasequoia avenue goes right round, at z about ROAD. Where one comes in (u = 0) it is the very one at home that one
//               was walking on (its bends, its rise and fall, its trees one by one: gate.js), for a couple of hundred metres; and there the
//               land is still flat, and open to the sky: curlAt(u, z) says how far it has rolled up for one who gets that far
import { sstep, clamp, hash2 } from '../noise.js';
import { homeRoad, homeRow, homeDecor } from './gate.js';

export const C = 1536, R = C / (Math.PI * 2);          // m round, and from the ground to the middle of it all (244 m)
export const Z0 = -384, Z1 = 2688;                     // the strip's two ends (m)
export const STEP = 3, NU = C / STEP, NZ = (Z1 - Z0) / STEP; // the sheet: 512 × 1024 heights, 3 m apart
export const TILE = 96;                                // m: the trees' pattern comes again after this
export const WALK0 = 190, WALK1 = 1840;                // how far one can go along it
export const ROAD = 906;                               // z: about where the road goes round
export const CURL0 = 26, CURL1 = 250;                  // m from where one comes in: over these it curls up, from flat to closed
export const MOUTH0 = 150, MOUTH1 = 1980;              // past these it draws together toward its two openings
export const COIL = 384, COIL_Z = 330;                 // m: a turn of the ridge; where it crosses u = 0 first
export const CREST = 13;                               // m: how high it stands
const COIL_COS = Math.cos(Math.atan2(COIL, C));

export const wrap = (u) => u - Math.floor(u / C) * C;               // 0 … C
export const near = (d) => d - Math.round(d / C) * C;               // the short way round: -C/2 … C/2
/** how far it has curled up for one who has come as far as (u, z): 0 flat … 1 closed. (It does not lie down again: side.js) */
export const curlAt = (u, z) => sstep(CURL0, CURL1, Math.hypot(near(u), z - ROAD));

/** smooth noise that comes round again: cells of `cell` m (C must hold a whole number of them), -1 … 1 */
export function around(u, z, cell, seed = 0) {
  const n = Math.round(C / cell), x = wrap(u) / cell, y = z / cell, i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j;
  f = f * f * f * (f * (f * 6 - 15) + 10); g = g * g * g * (g * (g * 6 - 15) + 10);
  const v = (a, b) => hash2(((a % n) + n) % n + seed * 131 + 7, b * 3 - seed * 57 + 11);
  return ((v(i, j) * (1 - f) + v(i + 1, j) * f) * (1 - g) + (v(i, j + 1) * (1 - f) + v(i + 1, j + 1) * f) * g) * 2 - 1;
}

/** the water: u, z, half its size round and along, and how it is turned */
export const LAKES = [
  { u: 186, z: 562, a: 128, b: 84, turn: 0.25 },
  { u: 742, z: 706, a: 160, b: 90, turn: -0.2 },       // straight overhead from where one comes in
  { u: -330, z: 772, a: 112, b: 66, turn: 0.2 },       // beside the road, where it comes round again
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

/* ---------- the road ---------- */
const HOME_AS_IS = 170, HOME_GONE = 340;               // m in from u = 0: home's road just as it is, and none of it left
/** the road's own numbers every STEP m round: z of its middle, its height; worked out once */
const RD = { z: null, y: null };
function layRoad() {
  const z = new Float32Array(NU), y = new Float32Array(NU), h0 = homeRoad(0).h;
  for (let i = 0; i < NU; i++) {
    const u = near(i * STEP), t = (u / C) * Math.PI * 2, d = u < 0 ? sstep(-150, -20, u) : 1 - sstep(HOME_AS_IS, HOME_GONE, u), own = 1 - d;
    const h = d > 0 ? homeRoad(Math.max(-20, u)) : null; // (its last metres at home, and past them no more)
    z[i] = ROAD + (Math.sin(t * 4) * 5 + Math.sin(t * 7 + 1) * 3) * own - (h ? h.side * d : 0);
    // (over the ridge, where that comes across half way round, by a pass)
    y[i] = ROAD_Y + (h ? (h.h - h0) * d : 0) + (Math.sin(t * 5 + 2) * 1.1 + Math.sin(t * 11) * 0.5 + 7 * sstep(230, 40, Math.abs(Math.abs(u) - C / 2))) * own;
  }
  RD.z = z; RD.y = y;
}
export const ROAD_Y = 8.5;
const of = (a, u) => { const q = wrap(u) / STEP, i = Math.floor(q), f = q - i; return a[i % NU] + (a[(i + 1) % NU] - a[i % NU]) * f; };
/** where its middle lies at u, and how high it is there */
export function roadZ(u) { if (!RD.z) layRoad(); return of(RD.z, u); }
export function roadY(u) { if (!RD.y) layRoad(); return of(RD.y, u); }
/** its line, for the shader: z every STEP m round */
export function roadLine() { if (!RD.z) layRoad(); return RD.z; }
/** m from the middle of it */
export const offRoad = (u, z) => (Math.abs(z - ROAD) > 90 ? 90 : Math.abs(z - roadZ(u)));
/** the open strip along it: 1 on it, 0 in the wood. Wide where one comes in, as at home; further on the wood stands closer */
export function avenueAt(u, z) { const d = offRoad(u, z); if (d >= 70) return 0; const w = 1 - sstep(190, 330, Math.abs(near(u))); return sstep(34 + 32 * w, 16 + 30 * w, d); }
/** how trodden the ground is */
export function pathAt(u, z) { const d = offRoad(u, z); return d > 6 ? 0 : 1 - sstep(1.8, 3.5, d + around(u, z, 6, 3) * 0.2); }

/** the ground's height (m) */
export function height(u, z) {
  let h = 8.5 + around(u, z, 384, 1) * 7 + around(u, z, 192, 2) * 4.2 + around(u, z, 96, 3) * 2 + around(u, z, 48, 4) * 0.8;
  if (h < 5) h = 2.4 + 2.6 * Math.exp((h - 5) / 2.6); // (dry, but for the lakes)
  const d = coilAt(u, z), k = ridge(d), first = begun(u, z);
  const top = CREST + 5.5 + around(u, z, 384, 8) * 2.6;
  h += (Math.max(h * 0.35 + top, h) - h) * k * first;
  // level round the road
  const v = sstep(64, 13, offRoad(u, z)); if (v > 0) h += (roadY(u) + around(u, z, 24, 14) * 0.25 * sstep(3, 12, offRoad(u, z)) - h) * v;
  const l = lakeAt(u, z);
  if (l > -0.55) { const s = sstep(-0.55, 0.02, l); h += (1.5 - h) * s; if (l > -0.06) h = Math.min(h, 1.5 - sstep(-0.06, 0.1, l) * 2.3 - sstep(0.05, 0.75, l) * 8.2); } // (a clear shelf, then the deep)
  return h;
}

/** what lies on it: { wood 0..1, pale 0..1 (the ridge's bleached leaves and straw), path 0..1 } */
export function cover(u, z, h, out) {
  const d = coilAt(u, z), first = begun(u, z);
  const pale = sstep(50, 24, Math.abs(d + 5) + around(u, z, 24, 12) * 5) * first;
  const glade = sstep(0.36, 0.62, around(u, z, 192, 21) * 0.62 + around(u, z, 96, 22) * 0.5);
  let wood = (1 - pale) * (1 - glade); if (pale > 0.02) wood *= sstep(0.5, 0.05, pale);
  const l = lakeAt(u, z); wood *= sstep(0.02, -0.12, l) * sstep(0.7, 1.7, h);
  // along the road: its own rows of trees (seen from far off they are a wood too, two trees deep), and lawns
  const v = avenueAt(u, z), d2 = offRoad(u, z); wood *= 1 - v; out.rows = d2 < 24 ? sstep(3.6, 5.6, d2) * sstep(15.5, 12.5, d2) : 0;
  out.path = pathAt(u, z); out.wood = Math.max(wood, out.rows * 0.92); out.pale = Math.max(pale, glade * 0.6 * (1 - pale)) * (1 - v); out.avenue = v;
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
      const u = u0 + t.x, z = z0 + t.z, w = woodAt(u, z) * (1 - sstep(0.1, 0.5, avenueAt(u, z))); if (w < 0.08 + t.keep * 0.75) continue;
      l.push(u, drawn(u, z) - 0.2, z, t.s * (0.82 + 0.18 * w), t.yaw, t.kind, t.tone, 0.92 + t.keep * 0.2);
    }
    for (const t of avenue()) { const u = wrap(t.u); if (u >= u0 && u < u0 + TILE && t.z >= z0 && t.z < z0 + TILE) l.push(u, drawn(u, t.z) - 0.2, t.z, t.s, t.yaw, t.kind, t.tone, t.tall); }
  }
  l = new Float32Array(l); tiles.set(k, l); return l;
}
/** the road's own trees: { u, z, s, yaw, kind, tone, tall }. Where one comes in, the very ones that stand there at home; from there on
 *  two rows either side, as the walk at home has them (walks.js) */
let AV = null;
export function avenue() {
  if (AV) return AV; let s = 777; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, out = [], END = HOME_GONE - 20, gap = 3.2;
  for (const t of homeRow()) if (t.on > -21 && t.on < END && Math.abs(t.off) < 60) out.push({ u: t.on, z: roadZ(t.on) - t.off, s: t.s, yaw: t.yaw, kind: KINDS.indexOf(t.kind), tone: rnd(), tall: t.tall });
  const many = Math.floor((C - 21.6 - END) / gap / 2) * 2, step = (C - 21.6 - END) / many;
  for (let n = 0; n <= many; n++) for (const k of [-1, 1]) {
    const u = END + n * step, off = 3 + (n % 2 ? 8.6 : 3.4); if (rnd() < 0.04) continue;
    out.push({ u, z: roadZ(u) + (off + (rnd() - 0.5) * 0.6) * k, s: (n % 2 ? 0.85 : 0.92) + rnd() * 0.22, yaw: rnd() * 6.283, kind: rnd() < 0.75 ? 3 : 4, tone: rnd(), tall: 0.94 + rnd() * 0.14 });
  }
  return (AV = out);
}
/** its benches and lamp posts: { kind, u, z, yaw }, home's first and then as at home */
let DE = null;
export function decor() {
  if (DE) return DE; const out = [], turn = (u) => Math.atan2(2, roadZ(u + 1) - roadZ(u - 1)); let n = 0, last = { bench: 0, lamppost: 0 };
  for (const t of homeDecor()) if (t.on > -21 && t.on < 300) { out.push({ kind: t.kind, u: t.on, z: roadZ(t.on) - t.off, yaw: t.yaw }); last[t.kind] = Math.max(last[t.kind], t.on); }
  for (const [kind, gap, off] of [['bench', 37, 4.3], ['lamppost', 44, 4.9]]) for (let u = last[kind] + gap; u < C - 30; u += gap) { const k = n++ % 2 ? 1 : -1; out.push({ kind, u, z: roadZ(u) + off * k, yaw: kind === 'bench' ? turn(u) + (k > 0 ? Math.PI / 2 : -Math.PI / 2) : 0 }); }
  return (DE = out);
}
/** how thick the fallen leaves lie: down the road, and under its trees (as walks.js walkLitter has it) */
let LG = null;
export function litterAt(u, z) {
  const d = offRoad(u, z); if (d > 66) return 0; const x = wrap(u);
  if (!LG) { LG = new Map(); for (const t of avenue()) { const k = Math.floor(wrap(t.u) / 8) * 1000 + Math.floor(t.z / 8); (LG.get(k) || LG.set(k, []).get(k)).push(t); } }
  let k = (1 - sstep(2.4, 4.6, d)) * 0.6; const ci = Math.floor(x / 8), cj = Math.floor(z / 8), n = C / 8;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const t of LG.get((((ci + i) % n) + n) % n * 1000 + cj + j) || []) k = Math.max(k, sstep(3.6 * t.s, 1.2, Math.hypot(near(x - t.u), z - t.z)) * 0.9);
  return k;
}
