// The great meadows (먼 초원): past the great mesas, where the desert ends (some 40 km from the plazas), one stretch of
// steep green hill country behind each of the four mesa countries (greatMesas.js), some four and a half kilometres across,
// with a bay of the sea at its far corner. Made after jehoon's pictures (Dec 31, twice). One land, hardly a flat place in it:
//
//   fold    everywhere that is nothing else: ridge behind ridge, round-backed and steep, spurs running down between soft deep valleys
//   wind    two open fields, gently waved, a low crest here and there where the grass breaks over like a wave
//   fir     hillsides with dark firs in small tight groups, golden patches, tiny yellow flowers
//   daisy   long hillsides white with daisies, up to the ridge
//   bowl    a round hill standing by itself with a shallow basin in its top, and one broad tree in that (basinTree)
//   wood    at the far end the land climbs into a mountainside thick with firs; two groves of them nearer in. Round each lies
//   lawn    short smooth turf
//   river   a clear stream out of the hills, widening to a mere, and on into
//   sea     the bay: grass right down to the shore
//
// All the open land is long grass laid over by the wind (long: 0..1), which way is for the shaders to say (meadowBlades.js leaLay).
//
//   LEA_FIELDS             where they are: { a, x, z, s, c, flip } (u: outward, v: across, m from its middle; v is mirrored by flip)
//   greatMeadowAt(x, z, h) the ground there, given h as the land had it: k (0..1 how much of a meadow), h, and how much of each it is
//   basinTree(n)           the lone tree of field n: { x, y, z, r, tall }
//   facePlace(kind, n)     the middle of a kind of place in field n, as world [x, z]
//   leaGold, leaDaisy, leaYellow   what grows and what colour it is (world.js, grass.js, leaFlowers.js)
//   firAt, firsIn          its firs: one to a 4 m square of the chunks' own planting (chunks.js), or none
//
// Pure functions of (x, z), the same for everyone (world.js asks). Nothing nearer than 40 km from the plazas is touched.
import { vnoise, sstep, hash2 } from './noise.js';
import { MESA_FIELDS } from './greatMesas.js';

export const LEA_FROM = 40000; // m from the middle of the plazas: none of it nearer than this
export const LEA_R = 42600, HALF = 2200, EDGE = 420; // m: how far out a field's middle lies; half its side; how wide its edge is
const WOB = 190; // m: how far the edge wanders
const OUT = HALF + EDGE + WOB, SEA_OUT = 1000; // (the bay reaches out further)
export const LEA_FIELDS = MESA_FIELDS.map(({ a }, i) => ({ a, x: Math.sin(a) * LEA_R, z: Math.cos(a) * LEA_R, s: Math.sin(a), c: Math.cos(a), flip: i & 1 ? -1 : 1 }));

/* where everything lies in a field: u outward, v across (m) */
const BOWL = { u: -330, v: 330, foot: 190, rim: 47, high: 45, deep: 6 };
const SPOTS = [['fir', -1230, -960, 430], ['daisy', -1240, 930, 400], ['wind', -240, -1010, 350], ['wind', 560, 1560, 330]]; // kind, u, v, how wide
const GROVES = [[-560, 1540, 125], [420, 420, 105]];
const SEA = { u: 2280, v: 1480, r: 1090 };
export const FACES = ['fir', 'daisy', 'wind', 'fold', 'bowl', 'wood', 'lawn', 'river', 'sea'];
/** the river's middle line: how far out it runs at v, and half its width there */
const riverU = (v) => 420 + 985 * sstep(-160, 960, v) + 150 * Math.sin(v * 0.0043 + 1.1) * (1 - sstep(500, 900, v)) + 46 * Math.sin(v * 0.0121 + 0.4);
const riverW = (v) => 8.5 * sstep(-1800, -1420, v) + 40 * Math.exp(-(((v + 330) / 210) ** 2)) + 3 * Math.sin(v * 0.017) + 26 * sstep(520, 980, v);

/** the field (x, z) is in, or null */
export function leaFieldAt(x, z, pad = 0) {
  const r2 = x * x + z * z;
  if (r2 < (LEA_FROM - pad) ** 2 || r2 > (LEA_R + (OUT + SEA_OUT) * 1.42 + pad) ** 2) return null;
  for (const f of LEA_FIELDS) {
    const dx = x - f.x, dz = z - f.z;
    if (Math.abs(dx * f.s + dz * f.c) < OUT + SEA_OUT + pad && Math.abs(dx * f.c - dz * f.s) < OUT + SEA_OUT + pad) return f;
  }
  return null;
}
/** world (x, z) of a place in a field: u m outward from its middle, v m across */
export const leaPlace = (f, u, v) => [f.x + f.s * u + f.c * v, f.z + f.c * u - f.s * v];

const BASE = 9;
const round = (n, e) => Math.sqrt(n * n + e * e) - e; // (|n|, its crease eased)
/** ridges: long round-backed crests, wandering, spurs and gullies running down their flanks */
function ridges(x, z) {
  const wx = x + vnoise(x * 0.0029 - 3, z * 0.0029 + 6) * 120, wz = z + vnoise(x * 0.0029 + 14, z * 0.0029 - 2) * 120;
  const a = Math.max(0, 1 - round(vnoise(wx * 0.0043 - 21, wz * 0.0043 + 17), 0.09) * 1.32), b = Math.max(0, 1 - round(vnoise(wx * 0.0098 + 5, wz * 0.0098 - 9), 0.08) * 1.35), c = vnoise(wx * 0.021 - 8, wz * 0.021 + 3);
  const big = a * a * (1.5 - 0.5 * a); // (steepest halfway up, round over the top)
  return big * (64 + 16 * vnoise(x * 0.0017 + 4, z * 0.0017 - 7)) + b * b * (7 + 16 * big * (1.25 - big)) + c * (1 + 2.2 * big);
}
/** the open fields: slow swells, and long low crests, gentle on one side and breaking over on the other */
function waves(x, z) {
  const p = (x * 0.0142 + z * 0.0061 + vnoise(x * 0.0052 + 2, z * 0.0052) * 2.3), f = p - Math.floor(p), c = sstep(0, 0.74, f) * (1 - sstep(0.78, 1, f));
  return 6 + vnoise(x * 0.0041 + 2, z * 0.0041 + 9) * 8 + c * 5.2 * (0.55 + 0.45 * vnoise(x * 0.009 - 4, z * 0.009 + 1));
}

export const makeLea = () => ({ k: 0, h: 0, fir: 0, daisy: 0, fold: 0, wind: 0, bowl: 0, wood: 0, lawn: 0, river: 0, shore: 1e9, long: 0 });
const LM = makeLea();
/** the meadow at (x, z), the land there having been h. river: 1 in its water, less on its banks; shore: m from the bay (< 0: in it); long: 0..1 how long the grass stands */
export function greatMeadowAt(x, z, h, out = LM) {
  out.k = out.fir = out.daisy = out.fold = out.wind = out.bowl = out.wood = out.lawn = out.river = out.long = 0; out.shore = 1e9; out.h = h;
  const f = leaFieldAt(x, z);
  if (!f) return out;
  const dx = x - f.x, dz = z - f.z, u = dx * f.s + dz * f.c, v = (dx * f.c - dz * f.s) * f.flip, r = Math.sqrt(x * x + z * z);
  const w1 = vnoise(x * 0.0013 + f.a * 7, z * 0.0013 + 3), w2 = vnoise(x * 0.0051 - 2, z * 0.0051 + f.a);
  // its edge: a broad rounded square that wanders; on the side toward the plazas it begins where the desert's sand ends
  const uu = u < 0 ? u * 0.8 : u, q = Math.sqrt(Math.sqrt(uu ** 4 + v ** 4)) + (w1 * 0.8 + w2 * 0.2) * WOB;
  let k = (1 - sstep(HALF, HALF + EDGE, q)) * sstep(LEA_FROM, LEA_FROM + 260, r + (w2 - 1) * 30);
  const shore = Math.hypot(u - SEA.u, v - SEA.v) - SEA.r + w1 * 150 + w2 * 75 + vnoise(x * 0.019, z * 0.019) * 13;
  if (shore < 260) k = Math.max(k, 1 - sstep(-40, 260, shore)); // (the bay, out past the field's own edge too)
  if (k <= 0) return out;
  out.k = k; out.shore = shore;
  const wob = (w1 * 0.55 + w2 * 0.45) * 150;
  // the wood on the mountainside, the groves, and the turf round them
  const end = u - 1290 - w1 * 210 - w2 * 70 - sstep(150, 520, v) * 1600; let wood = sstep(-14, 30, end), lawn = sstep(-265, -120, end), climb = sstep(-40, 620, end);
  for (const [gu, gv, gr] of GROVES) { const d = Math.hypot(u - gu, v - gv) + w2 * 34; if (d < gr + 175) { wood = Math.max(wood, 1 - sstep(gr - 8, gr + 14, d)); lawn = Math.max(lawn, 1 - sstep(gr + 70, gr + 175, d)); } }
  const sea = sstep(20, 330, shore); if (shore < 60) wood *= sstep(15, 60, shore);
  // the hills
  let left = 1 - lawn, roll = 0;
  for (const [kind, su, sv, sr] of SPOTS) {
    const d = Math.hypot(u - su, v - sv) + wob, w = 1 - sstep(sr - 120, sr + 120, d); if (w <= 0) continue;
    const g = Math.min(left, w); out[kind] = Math.max(out[kind], g); if (kind === 'wind') { left -= g; roll += g * waves(x, z); } else left -= g * 0.999;
  }
  out.fold = Math.max(0, left); out.lawn = lawn; out.wood = wood;
  const hill = 1 - lawn - out.wind; if (hill > 0.001) roll += hill * ridges(x, z);
  if (lawn > 0) roll += lawn * (6 + (vnoise(x * 0.0061 + 5, z * 0.0061 - 3) * 0.5 + 0.5) * 13 + climb * (118 + 26 * vnoise(x * 0.0058, z * 0.0058 + 8) + 22 * vnoise(x * 0.0021 + 9, z * 0.0021)));
  // the hill with the basin, open ground about it
  const bd = Math.hypot(u - BOWL.u, v - BOWL.v), be = bd * (1 + 0.05 * w2);
  if (bd < 520) {
    roll *= 0.3 + 0.7 * sstep(210, 520, bd);
    if (be < BOWL.foot) { // (round-shouldered, steepest halfway down, a soft rim round the hollow)
      const t = be / BOWL.foot, dome = 1 - sstep(0.17, 1, t), inside = be < BOWL.rim ? 1 - sstep(0.12, 1, be / BOWL.rim) : 0;
      const up = dome * BOWL.high; roll = roll * (1 - dome) + up - inside * BOWL.deep; out.bowl = dome;
    }
  }
  // the river's valley, and the shore
  let H = BASE + roll;
  const rw = riverW(v);
  const flows = sstep(-1900, -1420, v); if (flows > 0 && shore > -30) { // (it wells up between the hills)
    const du = (riverU(v + 4) - riverU(v - 4)) / 8, d = Math.abs(u - riverU(v)) / Math.sqrt(1 + du * du) - rw + vnoise(x * 0.045, z * 0.045) * 2.2; // m from the water's edge
    if (d < 240) {
      const open = 1.1 + 2.4 * sstep(2, 26, d); H += (open - H) * (1 - sstep(6, 240, d) ** 1.25) * flows;
      H += (-2.7 - H) * (1 - sstep(-7, 3.2, d)) * sstep(0.4, 1, flows); out.river = (1 - sstep(-1, 12, d)) * sstep(0.4, 0.9, flows); if (d < 26) { out.wood *= sstep(12, 26, d); }
    }
  }
  if (shore < 330) { const low = 0.9 + 3 * sstep(4, 60, shore); H = low + (H - low) * sea; H += (-15 - H) * (1 - sstep(-95, 7, shore)) ** 1.0; }
  out.long = (1 - lawn) * (1 - 0.3 * out.fir) * (1 - 0.5 * out.daisy) * (1 - 0.45 * sstep(0.8, 1, out.bowl)) * (1 - 0.35 * out.river);
  out.h = h + (H + vnoise(x * 0.11, z * 0.11) * 0.05 - h) * k;
  return out;
}
const TREES = [], TM = makeLea();
/** the one broad tree in the basin of field n: x, z; y the ground's height there; r: the basin's rim from it (m); tall: how high it stands (m) */
export function basinTree(n) {
  if (!TREES[n]) { const [x, z] = facePlace('bowl', n); TREES[n] = { x, z, y: greatMeadowAt(x, z, 0, TM).h, r: BOWL.rim, tall: 15.5 }; }
  return TREES[n];
}
/** 0..1: in one of the meadows, fading out over `fade` m past its edge (the view, the sky) */
export function leaVista(x, z, fade = 500) {
  const f = leaFieldAt(x, z, fade); if (!f) return 0;
  const dx = x - f.x, dz = z - f.z, u = dx * f.s + dz * f.c, v = (dx * f.c - dz * f.s) * f.flip, q = Math.sqrt(Math.sqrt((u < 0 ? u * 0.88 : u) ** 4 + v ** 4));
  return Math.max(1 - sstep(HALF, HALF + fade, q), 1 - sstep(SEA.r - 200, SEA.r - 200 + fade, Math.hypot(u - SEA.u, v - SEA.v)));
}
const PLACES = { bowl: [BOWL.u, BOWL.v], fold: [-880, -60], wood: [1600, -500], lawn: [1600, -500], river: [riverU(-330) - riverW(-330) - 9, -330], sea: [SEA.u - (SEA.r + 60) * 0.86, SEA.v - (SEA.r + 60) * 0.5], grove: [GROVES[1][0], GROVES[1][1]] };
/** the middle of a field's place of a kind, as world [x, z] (river: on the bank of its mere; sea: near the shore; lawn: before the wood) */
export function facePlace(kind, n = 0) {
  const f = LEA_FIELDS[n], s = PLACES[kind] || SPOTS.find((q) => q[0] === kind).slice(1); let [u, v] = s; v *= f.flip;
  if (kind === 'lawn') { const M = makeLea(); while (u > 800 && greatMeadowAt(...leaPlace(f, u, v), 0, M).wood > 0) u -= 8; u -= 26; } // (out of the wood, onto the lawn before it)
  return leaPlace(f, u, v);
}

/* ------------------------------------------------------------------------------------------------ what grows there */

/** 0..1: how golden the grass is, in soft patches some tens of metres wide (the fir hills most, a little in the swells) */
export function leaGold(x, z, M) {
  const much = M.fir * 0.55 + M.fold * 0.1 + M.daisy * 0.12;
  if (much < 0.02) return 0;
  const n = vnoise(x * 0.011 + 8, z * 0.017 - 5) * 0.62 + vnoise(x * 0.034 - 2, z * 0.05 + 7) * 0.3 + vnoise(x * 0.11, z * 0.16) * 0.12;
  return much * sstep(-0.42, 0.55, n);
}
/** 0..1: how thick the daisies stand; and the small yellow flowers of the fir hills */
export function leaDaisy(x, z, M) {
  if (M.daisy < 0.02) return 0;
  const n = vnoise(x * 0.021 - 4, z * 0.021 + 11) * 0.6 + vnoise(x * 0.075 + 3, z * 0.075 - 6) * 0.4;
  return sstep(0.05, 0.75, M.daisy) * (0.42 + 0.58 * sstep(-0.45, 0.25, n));
}
export function leaYellow(x, z, M) {
  const much = M.fir + M.lawn * 0.25;
  if (much < 0.02) return 0;
  return much * sstep(-0.1, 0.5, vnoise(x * 0.018 + 21, z * 0.03 - 3) * 0.7 + vnoise(x * 0.08, z * 0.08 + 5) * 0.3);
}

/* ---------- the firs ---------- */
const CLUMP = 104, VG = 4; // m: one chance of a group to such a square; the chunks' planting grid (chunks.js VEG_GRID)
const groups = new Map(), GM = makeLea();
const lay = (x, z) => greatMeadowAt(x, z, BASE, GM).h;
/** the group of firs in square (i, j), or null: { x, z, r (m), n (0..1 how close they stand) } */
export function firGroup(i, j) {
  const key = i * 131072 + j; let g = groups.get(key); if (g !== undefined) return g; g = null;
  let x = (i + 0.2 + 0.6 * hash2(i * 7 + 5, j * 11 - 3)) * CLUMP, z = (j + 0.2 + 0.6 * hash2(i * 13 - 9, j * 5 + 1)) * CLUMP;
  const f = leaFieldAt(x, z);
  if (f) {
    // (up toward the ridge near by: a few steps uphill from where the square's chance fell)
    for (let n = 0; n < 5; n++) { const h0 = lay(x, z), gx = lay(x + 9, z) - h0, gz = lay(x, z + 9) - h0, l = Math.hypot(gx, gz); if (l < 0.25) break; x += (gx / l) * 11; z += (gz / l) * 11; }
    const M = greatMeadowAt(x, z, BASE, GM), t = hash2(i * 17 + 3, j * 23 + 7), s = hash2(i * 3 - 5, j * 19 + 2);
    if (M.k > 0.97 && M.shore > 90 && M.river < 0.01 && M.h > 6 && !M.bowl && M.wood < 0.01 && t < M.fir * 0.66 + M.lawn * 0.12 + M.fold * 0.05)
      g = s < 0.36 ? { x, z, r: 2.6, n: 1 } : { x, z, r: 4.5 + 8.5 * ((s - 0.36) / 0.64) ** 1.5, n: 0.94, turn: s * 40, thin: 0.45 + 0.4 * hash2(i + 9, j - 4) };
  }
  if (groups.size > 6000) groups.clear();
  groups.set(key, g); return g;
}
const WM = makeLea(), CLOSE = 0.24; // (of the planting grid's squares in the wood, how many have a tree)
/** ...in the wood: at (x, z), the place of square (wi, wj)? */
const inWood = (x, z, wi, wj) => { const n = hash2(wi * 7 - 3, wj * 13 + 5); return n < CLOSE && greatMeadowAt(x, z, BASE, WM).k > 0.9 && n < CLOSE * WM.wood; };
/** does a fir stand at (x, z), the place the chunks' planting has for its square (wi, wj)? */
export function firAt(x, z) {
  if (leaFieldAt(x, z) && inWood(x, z, Math.floor(x / VG), Math.floor(z / VG))) return true;
  const ci = Math.floor(x / CLUMP), cj = Math.floor(z / CLUMP);
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const g = firGroup(i, j); if (!g) continue;
    let dx = x - g.x, dz = z - g.z; if (Math.abs(dx) > g.r || Math.abs(dz) > g.r) continue;
    if (g.turn) { const c = Math.cos(g.turn), s = Math.sin(g.turn), a = dx * c + dz * s; dz = (dz * c - dx * s) / g.thin; dx = a; } // (a group is longer than it is wide)
    if (dx * dx + dz * dz < g.r * g.r) return true;
  }
  return false;
}
/** the chunks' own place for a plant in square (wi, wj) of their grid, as chunks.js _vegetation has it */
export const plantAt = (wi, wj) => [(wi + hash2(wi, wj * 5 + 9)) * VG, (wj + hash2(wi * 11 + 3, wj)) * VG];
/** a fir's own number (0..1: its size, its turn, its shade) from the one the chunks give a plant: none of them small */
export const firSize = (rr) => 0.3 + 0.7 * rr;
const WOOD_BLOCK = 32, BM = makeLea();
/** every fir within a square of land, into out: [x, z, its number] each (for the far ones: leaFirs.js) */
export function firsIn(x0, z0, x1, z1, out = [], groupsOnly = false) { for (const _ of firsBy(x0, z0, x1, z1, out, groupsOnly)); return out; }
/** the same, a strip at a time (yields between); groupsOnly: not the woods' */
export function* firsBy(x0, z0, x1, z1, out, groupsOnly = false) {
  const has = (wi, wj) => hash2(wi * 3 + 1, wj * 7 + 2) <= 0.82; // (the chunks' planting leaves the others empty)
  const put = (wi, wj, x, z) => { if (x >= x0 && x < x1 && z >= z0 && z < z1) out.push([x, z, firSize(hash2(wi + 77, wj - 31))]); };
  for (let cj = Math.floor(z0 / CLUMP) - 1; cj <= Math.floor(z1 / CLUMP) + 1; cj++) {
    for (let ci = Math.floor(x0 / CLUMP) - 1; ci <= Math.floor(x1 / CLUMP) + 1; ci++) {
      const g = firGroup(ci, cj); if (!g || g.x + g.r < x0 || g.x - g.r > x1 || g.z + g.r < z0 || g.z - g.r > z1) continue;
      for (let wj = Math.floor((g.z - g.r) / VG) - 1; wj <= Math.floor((g.z + g.r) / VG); wj++) for (let wi = Math.floor((g.x - g.r) / VG) - 1; wi <= Math.floor((g.x + g.r) / VG); wi++) {
        if (!has(wi, wj)) continue;
        const [x, z] = plantAt(wi, wj);
        if (firAt(x, z)) put(wi, wj, x, z);
      }
    }
    yield;
  }
  if (groupsOnly) return;
  // the wood: block by block, only where there is any
  for (let bz = Math.floor(z0 / WOOD_BLOCK); bz * WOOD_BLOCK < z1; bz++) {
    for (let bx = Math.floor(x0 / WOOD_BLOCK); bx * WOOD_BLOCK < x1; bx++) {
      let any = false; for (const [a, b] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]]) if (greatMeadowAt((bx + a) * WOOD_BLOCK, (bz + b) * WOOD_BLOCK, BASE, BM).wood > 0) { any = true; break; }
      if (!any) continue;
      for (let wj = (bz * WOOD_BLOCK) / VG; wj < ((bz + 1) * WOOD_BLOCK) / VG; wj++) for (let wi = (bx * WOOD_BLOCK) / VG; wi < ((bx + 1) * WOOD_BLOCK) / VG; wi++) {
        if (hash2(wi * 7 - 3, wj * 13 + 5) >= CLOSE || !has(wi, wj)) continue;
        const [x, z] = plantAt(wi, wj); if (inWood(x, z, wi, wj)) put(wi, wj, x, z);
      }
    }
    yield;
  }
}
