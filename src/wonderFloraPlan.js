// Where the plants of the two wonders grow (no three.js here, so the tests can ask it anything; wonderFlora.js draws
// them). The plants are TreeGen Studio presets (github.com/SamG-Coder/ProcThreeTree, MIT), baked once to
// public/assets/models/wonder-flora.glb:
//
//   · the great falls: a riverside wood on the green banks round the falls and up its river (wonders.js
//     floraGround) — black alders and river birches, red osier dogwood and salmonberry, and sword, ostrich and lady
//     ferns, thickest where the water is close and the spray drifts; the open views below and above the falls
//     (wonderClear) keep only the low plants;
//   · the swamps (swamp.js), far out: bald cypresses standing in the pools on their knees, tupelos on the
//     hummocks, buttonbush at the edges, cattails and reeds in the shallows, white water lilies out on the water —
//     laid out a 64 m cell at a time as you go (planSwampCell);
//   · the blossom hills (blossom.js, ~22 km west): cherries in bloom in groves and down the avenue, redbuds,
//     azalea and spirea round the groves and the banks, pale stones on the slopes (planBlossomCell), and a meadow of
//     wildflowers in drifts of colour laid out close round you (planBloomCell) — blossom-flora.glb;
//   · the salt flat: round its white edge, salt-tolerant scrub — old man saltbush and seashore dropseed in the damp
//     margin, big sagebrush further out on the dry ground — and nothing at all on the crust itself.
//
// The same for everyone: a fixed jittered grid, hashed, over the land's own heights (world.js sample).
import { hash2, vnoise, sstep } from './noise.js';
import { sample, biome } from './world.js';
import { FALLS, SALT as SALT0, FLORA_R, floraGround, riverDist, fallsDist, fallsWater, wonderClear, saltAt, saltD } from './wonders.js';
import { swampField, SWAMP_WATER } from './swamp.js';
import { blossomField, blossomTree, TREE_CELL, avenueAt, avenuePath, avenueDist, AVENUE, AVE_STEP, AVE_ROW, groveAt, flowerDrifts, flowerThick, petalsAt } from './blossom.js';

/** each kind: its file part name (wonder-flora.glb), its height in the file (m), a scale range, a trunk radius
 *  (solid for the walker, 0: you walk through it), how far off it is still drawn (m), and a tint on its leaves */
export const FLORA_KINDS = {
  alderA: { h: 15.7, sc: [0.55, 0.3], r: 0.32, far: 330, lit: 1.05 },
  alderB: { h: 15.8, sc: [0.55, 0.3], r: 0.32, far: 330, lit: 1.05 },
  birch: { h: 16.4, sc: [0.5, 0.28], r: 0.26, far: 330, lit: 1.0 },
  dogwood: { h: 2.8, sc: [0.7, 0.35], r: 0, far: 140, lit: 1.0 },
  salmonberry: { h: 2.3, sc: [0.7, 0.35], r: 0, far: 140, lit: 1.0 },
  swordfern: { h: 0.95, sc: [0.32, 0.2], r: 0, far: 90, lit: 0.72 },
  ostrich: { h: 1.28, sc: [0.32, 0.2], r: 0, far: 90, lit: 0.72 },
  lady: { h: 0.88, sc: [0.32, 0.2], r: 0, far: 90, lit: 0.72 },
  saltbush: { h: 1.34, sc: [0.7, 0.6], r: 0, far: 170, lit: 0.95 },
  sage: { h: 1.5, sc: [0.7, 0.5], r: 0, far: 170, lit: 0.95 },
  dropseed: { h: 0.39, sc: [1.6, 1.2], r: 0, far: 70, lit: 0.9 },
  // the swamps (swamp-flora.glb)
  cypressA: { file: 'swamp', h: 18.7, sc: [0.5, 0.35], r: 0.42, far: 300, lit: 1.0, cap: 500 },
  cypressB: { file: 'swamp', h: 18.7, sc: [0.5, 0.35], r: 0.42, far: 300, lit: 1.0, cap: 500 },
  tupelo: { file: 'swamp', h: 17, sc: [0.45, 0.3], r: 0.3, far: 300, lit: 1.0, cap: 400 },
  buttonbush: { file: 'swamp', h: 2, sc: [0.7, 0.4], r: 0, far: 140, lit: 1.0, cap: 600 },
  cattail: { file: 'swamp', h: 1.84, sc: [0.6, 0.45], r: 0, far: 110, lit: 0.9, cap: 2500 },
  reed: { file: 'swamp', h: 2.42, sc: [0.55, 0.4], r: 0, far: 110, lit: 0.9, cap: 2500 },
  lily: { file: 'swamp', h: 0.14, sc: [0.9, 0.7], r: 0, far: 80, lit: 1.0, cap: 2500 },
  // the blossom hills (blossom-flora.glb; blossom.js). The cherries and the redbud swap to a lighter make of
  // themselves past lodAt (m); glow: their blossom keeps a little light of its own, so it stays pink in shade
  cherryA: { file: 'blossom', h: 7.58, sc: [0.85, 0.45], r: 0.28, far: 330, lit: 1.12, glow: 0.34, cap: 260, lod: 'cherryAFar', lodAt: 80 },
  cherryB: { file: 'blossom', h: 7.57, sc: [0.85, 0.45], r: 0.28, far: 330, lit: 1.12, glow: 0.34, cap: 260, lod: 'cherryBFar', lodAt: 80 },
  cherryC: { file: 'blossom', h: 7.59, sc: [0.85, 0.45], r: 0.28, far: 330, lit: 1.1, glow: 0.34, cap: 260, lod: 'cherryCFar', lodAt: 80 },
  redbud: { file: 'blossom', h: 6.8, sc: [0.75, 0.3], r: 0.24, far: 330, lit: 1.08, glow: 0.3, cap: 60, lod: 'redbudFar', lodAt: 80 },
  cherryAFar: { file: 'blossom', h: 7.58, sc: [0.85, 0.45], r: 0, far: 330, lit: 1.12, glow: 0.34, cap: 420 },
  cherryBFar: { file: 'blossom', h: 7.57, sc: [0.85, 0.45], r: 0, far: 330, lit: 1.12, glow: 0.34, cap: 420 },
  cherryCFar: { file: 'blossom', h: 7.59, sc: [0.85, 0.45], r: 0, far: 330, lit: 1.1, glow: 0.34, cap: 420 },
  redbudFar: { file: 'blossom', h: 6.75, sc: [0.75, 0.3], r: 0, far: 330, lit: 1.08, glow: 0.3, cap: 120 },
  azalea: { file: 'blossom', h: 1.38, sc: [0.85, 0.45], r: 0, far: 150, lit: 1.08, glow: 0.18, cap: 900 },
  spirea: { file: 'blossom', h: 1.08, sc: [0.9, 0.45], r: 0, far: 150, lit: 1.08, glow: 0.15, cap: 900 },
  cosmos: { file: 'blossom', h: 0.9, sc: [0.8, 0.45], r: 0, far: 80, lit: 1.05, cap: 3600 },
  muhly: { file: 'blossom', h: 0.94, sc: [0.8, 0.5], r: 0, far: 80, lit: 1.05, cap: 1600 },
  daisy: { file: 'blossom', h: 0.59, sc: [0.85, 0.5], r: 0, far: 80, lit: 1.05, cap: 3600 },
  cornflower: { file: 'blossom', h: 0.73, sc: [0.8, 0.45], r: 0, far: 80, lit: 1.05, cap: 3000 },
  lupine: { file: 'blossom', h: 1.15, sc: [0.75, 0.4], r: 0, far: 80, lit: 1.05, cap: 1600 },
  poppy: { file: 'blossom', h: 0.64, sc: [0.85, 0.45], r: 0, far: 80, lit: 1.05, cap: 3000 },
  calpoppy: { file: 'blossom', h: 0.41, sc: [1.1, 0.6], r: 0, far: 80, lit: 1.05, cap: 1600 },
  boulder: { file: 'blossom', h: 1.92, sc: [0.55, 0.9], r: 0.5, far: 260, lit: 1.0, cap: 160 },
  limestone: { file: 'blossom', h: 1.56, sc: [0.5, 0.8], r: 0.45, far: 260, lit: 1.0, cap: 160 },
};
export const TREE_KINDS = new Set(['alderA', 'alderB', 'birch', 'cypressA', 'cypressB', 'tupelo', 'cherryA', 'cherryB', 'cherryC', 'redbud']);
/** the blossom hills' far makes of their trees (drawn in their place past lodAt: wonderFlora.js) cast shadows too */
export const SHADOW_KINDS = new Set([...TREE_KINDS, 'cherryAFar', 'cherryBFar', 'cherryCFar', 'redbudFar', 'boulder', 'limestone']);

const slopeAt = (x, z, h) => {
  const e = 1.6;
  return Math.max(Math.abs(sample(x + e, z).h - h), Math.abs(sample(x, z + e).h - h)) / e;
};
function put(out, kind, x, z, y, r) {
  const K = FLORA_KINDS[kind];
  out.push({ kind, x, z, y, sc: K.sc[0] + r * K.sc[1], yaw: hash2(x * 0.37, z * 0.53) * 6.283, r: K.r ? K.r * (K.sc[0] + r * K.sc[1]) * 2 : 0 });
}

/** the riverside wood round the great falls: [{ kind, x, y, z, sc, yaw, r }] */
export function planFalls(step = 5) {
  const out = [], F = FALLS, R = FLORA_R + 50;
  const span = 900; // the box round the falls and its river (the river runs ~700 m up north-west)
  const x0 = F.x - span, x1 = F.x + R, z0 = F.z - R, z1 = F.z + span;
  for (let gz = Math.floor(z0 / step); gz * step < z1; gz++) {
    for (let gx = Math.floor(x0 / step); gx * step < x1; gx++) {
      const x = (gx + hash2(gx * 3 + 1, gz * 7 - 2)) * step, z = (gz + hash2(gx * 5 - 3, gz * 11 + 4)) * step;
      const g = floraGround(x, z);
      if (g <= 0 || g < hash2(gx * 13 + 7, gz * 17 - 5)) continue;
      const s = sample(x, z);
      if (s.h < 0.9 || s.riv) continue; // the sea, the beach, the land's own rivers
      const fw = fallsWater(x, z);
      if (fw > 0 && fw > s.h - 0.6) continue; // the river and the pool up top
      const sl = slopeAt(x, z, s.h);
      if (sl > 0.85) continue; // the cliffs
      // wet: close to the water, or in the spray below the falls
      const wet = Math.max(1 - sstep(4, 30, riverDist(x, z)), 1 - sstep(40, 140, fallsDist(x, z)));
      const open = wonderClear(x, z), grove = vnoise(x * 0.02 + 3, z * 0.02 - 8);
      const r = hash2(gx * 29 + 3, gz * 31 - 9), q = hash2(gx * 7 - 11, gz * 3 + 13);
      const y = s.h - 0.12;
      const pTree = sl < 0.45 && open < 0.3 && riverDist(x, z) > 5 ? (grove > 0.05 ? 0.05 : 0.014) * (1 - open) : 0;
      const pShrub = 0.014 + 0.03 * wet;
      const pFern = 0.035 + 0.22 * wet;
      if (r < pTree) put(out, q < 0.4 ? 'birch' : q < 0.7 ? 'alderA' : 'alderB', x, z, y - 0.1, hash2(gx + 5, gz - 3));
      else if (r < pTree + pShrub) put(out, q < 0.55 ? 'dogwood' : 'salmonberry', x, z, y, hash2(gx - 2, gz + 9));
      else if (r < pTree + pShrub + pFern) put(out, q < 0.45 ? 'swordfern' : q < 0.75 ? 'lady' : 'ostrich', x, z, y, hash2(gx + 8, gz + 1));
    }
  }
  return out;
}

/** the scrub round a salt flat's edge (SALT: which one, wonders.js SALTS): [{ kind, x, y, z, sc, yaw, r }] */
export function planSalt(step = 6, SALT = SALT0) {
  const out = [], R = SALT.r + SALT.edge + 170;
  for (let gz = Math.floor((SALT.z - R) / step); gz * step < SALT.z + R; gz++) {
    for (let gx = Math.floor((SALT.x - R) / step); gx * step < SALT.x + R; gx++) {
      const x = (gx + hash2(gx * 3 + 2, gz * 7 - 1)) * step, z = (gz + hash2(gx * 5 - 4, gz * 11 + 6)) * step;
      const dx = x - SALT.x, dz = z - SALT.z;
      if (dx * dx + dz * dz > R * R) continue;
      const d = saltD(x, z, SALT); // m out from the level white ground (negative: on it)
      if (d < 12) continue; // the crust itself stays bare
      if (d > SALT.edge + 150) continue;
      const sa = saltAt(x, z);
      const s = sample(x, z);
      if (s.h < 1 || s.riv || slopeAt(x, z, s.h) > 0.5) continue;
      const r = hash2(gx * 23 + 1, gz * 19 - 7), q = hash2(gx * 11 + 5, gz * 13 + 2);
      // the damp margin (still a little salty): dropseed tufts and saltbush; further out the dry ground: sage
      const margin = 1 - sstep(25, 90, d), clump = vnoise(x * 0.03 - 4, z * 0.03 + 7);
      const pTuft = (0.12 + 0.12 * margin) * (clump > -0.1 ? 1 : 0.3) * (1 - sa * 0.6);
      const pBush = 0.009 + 0.016 * margin * (clump > 0.1 ? 1 : 0.4);
      const y = s.h - 0.08;
      if (r < pBush) put(out, margin > 0.4 ? (q < 0.75 ? 'saltbush' : 'sage') : (q < 0.65 ? 'sage' : 'saltbush'), x, z, y, hash2(gx + 3, gz - 7));
      else if (r < pBush + pTuft * margin + 0.02) put(out, 'dropseed', x, z, y, hash2(gx - 6, gz + 2));
    }
  }
  return out;
}

/** one 64 m cell of swamp (ci, cj: its index): [{ kind, x, y, z, sc, yaw, r }] (empty where there is no swamp) */
export const SWAMP_CELL = 64;
export function planSwampCell(ci, cj, step = 4) {
  const out = [], x0 = ci * SWAMP_CELL, z0 = cj * SWAMP_CELL;
  if (swampField(x0 + SWAMP_CELL / 2, z0 + SWAMP_CELL / 2) <= 0 && swampField(x0, z0) <= 0 && swampField(x0 + SWAMP_CELL, z0 + SWAMP_CELL) <= 0) return out;
  const n = SWAMP_CELL / step;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const gx = ci * n + i, gz = cj * n + j;
    const x = (gx + hash2(gx * 3 + 5, gz * 7 - 3)) * step, z = (gz + hash2(gx * 5 + 2, gz * 11 - 8)) * step;
    const s = sample(x, z);
    if (s.swamp < 0.5 || s.riv) continue;
    const h = s.h - SWAMP_WATER, r = hash2(gx * 17 - 1, gz * 13 + 6), q = hash2(gx * 7 + 9, gz * 19 - 4), v = hash2(gx + 41, gz - 13);
    const reedy = vnoise(x * 0.06 + 2, z * 0.06 - 5) > 0 ? 1 : 0.35; // the reed beds come in patches
    if (h < -0.25) { // open water: lilies, the odd cypress standing in it
      if (r < 0.012) put(out, q < 0.5 ? 'cypressA' : 'cypressB', x, z, s.h - 0.1, v);
      else if (r < 0.012 + 0.2 * sstep(-0.3, -0.5, h) * (vnoise(x * 0.08 - 9, z * 0.08 + 1) > -0.1 ? 1 : 0.2)) put(out, 'lily', x, z, SWAMP_WATER + 0.1, v);
    } else if (h < 0.3) { // the shallows and the water's edge: cattails, reeds, cypresses on their knees
      if (r < 0.03) put(out, q < 0.5 ? 'cypressA' : 'cypressB', x, z, s.h - 0.1, v);
      else if (r < 0.03 + 0.08 * reedy) put(out, q < 0.55 ? 'cattail' : 'reed', x, z, s.h - 0.05, v);
      else if (r < 0.345) put(out, 'buttonbush', x, z, s.h - 0.05, v);
    } else { // the hummocks: tupelos and cypresses, buttonbush, a few reeds
      if (r < 0.026) put(out, q < 0.55 ? 'tupelo' : q < 0.8 ? 'cypressA' : 'cypressB', x, z, s.h - 0.1, v);
      else if (r < 0.058) put(out, 'buttonbush', x, z, s.h - 0.05, v);
      else if (r < 0.058 + 0.05 * reedy * (1 - sstep(0.3, 0.8, h))) put(out, 'reed', x, z, s.h - 0.05, v);
    }
  }
  return out;
}

/* ------------------------------------------------------------------------------------------ the blossom hills */

/** one 64 m cell of the blossom hills (ci, cj): its cherries and redbuds, the avenue's rows and hedges, shrubs round
 *  the groves and the banks, and stones on the slopes: [{ kind, x, y, z, sc, yaw, r }] */
export const BLOSSOM_CELL = 64;
const firm = (x, z, maxSlope) => {
  const s = sample(x, z);
  if (s.h < 0.9 || s.riv || s.bloom < 0.3) return null;
  const b = biome(s);
  if (b !== 'meadow' && b !== 'beach') return null;
  if (slopeAt(x, z, s.h) > maxSlope) return null;
  return s;
};
export function planBlossomCell(ci, cj) {
  const out = [], x0 = ci * BLOSSOM_CELL, z0 = cj * BLOSSOM_CELL, x1 = x0 + BLOSSOM_CELL, z1 = z0 + BLOSSOM_CELL;
  if (Math.max(blossomField(x0, z0), blossomField(x1, z0), blossomField(x0, z1), blossomField(x1, z1), blossomField(x0 + 32, z0 + 32)) <= 0) return out;
  const cherry = (q) => (q < 0.34 ? 'cherryA' : q < 0.67 ? 'cherryB' : 'cherryC');
  // the hills' trees: one chance in every TREE_CELL square (blossom.js, so the petals under them lie where they stand)
  for (let j = Math.floor(z0 / TREE_CELL); j * TREE_CELL < z1; j++) for (let i = Math.floor(x0 / TREE_CELL); i * TREE_CELL < x1; i++) {
    const t = blossomTree(i, j);
    if (!t || t.x < x0 || t.x >= x1 || t.z < z0 || t.z >= z1) continue;
    const s = firm(t.x, t.z, 0.42);
    if (!s) continue;
    put(out, t.k < 0.08 ? 'redbud' : cherry((t.k - 0.08) / 0.92), t.x, t.z, s.h - 0.15, t.s);
  }
  // the avenue: a cherry each side every AVE_STEP m, azalea and spirea hedging the path in turns
  const cu = Math.cos(AVENUE.dir), su = Math.sin(AVENUE.dir);
  const uu = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => (x - AVENUE.x) * cu + (z - AVENUE.z) * su);
  const ua = Math.max(-AVENUE.len / 2, Math.min(...uu) - 2), ub = Math.min(AVENUE.len / 2, Math.max(...uu) + 2);
  for (let k = Math.ceil(ua / AVE_STEP); k * AVE_STEP <= ub; k++) for (const side of [-1, 1]) {
    const u = k * AVE_STEP + (side > 0 ? AVE_STEP / 2 : 0);
    const [x, z] = avenueAt(u, side * (AVE_ROW + (hash2(k * 3 + side, 7) - 0.5) * 0.8));
    if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
    const s = firm(x, z, 0.45);
    if (!s) continue;
    put(out, hash2(k * 5 - side, 11) < 0.5 ? 'cherryB' : 'cherryC', x, z, s.h - 0.15, 0.55 + hash2(k * 7 + side, 3) * 0.45);
  }
  for (let k = Math.ceil(ua / 1.6); k * 1.6 <= ub; k++) for (const side of [-1, 1]) {
    const u = k * 1.6;
    const [x, z] = avenueAt(u, side * (AVENUE.w + 2.1 + hash2(k + side * 5, 2) * 0.4));
    if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
    if (hash2(k * 11 + side, 5) < 0.12) continue; // gaps here and there
    const s = firm(x, z, 0.5);
    if (!s) continue;
    put(out, Math.floor(u / 27) % 2 ? 'azalea' : 'spirea', x, z, s.h - 0.06, hash2(k - side, 9));
  }
  // shrubs: round the groves' edges and along the banks; stones: on the slopes, and a few by the water
  const step = 6, m = BLOSSOM_CELL / step;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const gx = ci * m + i, gz = cj * m + j;
    const x = (gx + hash2(gx * 3 + 7, gz * 5 - 2)) * step, z = (gz + hash2(gx * 7 - 4, gz * 3 + 9)) * step;
    const r = hash2(gx * 17 + 3, gz * 13 - 5);
    if (r > 0.08) continue;
    if (avenueDist(x, z) < AVE_ROW + 2.5) continue;
    const s = firm(x, z, 0.75);
    if (!s || blossomField(x, z) < 0.4) continue;
    const g = groveAt(x, z), sl = slopeAt(x, z, s.h), bank = 1 - sstep(2.5, 5, s.h);
    const pShrub = 0.012 + 0.05 * (g > 0.15 && g < 0.7 ? 1 : 0.2) + 0.03 * bank;
    const pStone = 0.004 + 0.03 * sstep(0.15, 0.45, sl) + 0.008 * bank;
    if (r < pStone) { if (petalsAt(x, z) < 0.5) put(out, hash2(gx + 3, gz - 1) < 0.6 ? 'boulder' : 'limestone', x, z, s.h - 0.35, hash2(gx - 7, gz + 2)); }
    else if (r < pStone + pShrub && sl < 0.45) put(out, hash2(gx * 5, gz * 7) < 0.55 ? 'azalea' : 'spirea', x, z, s.h - 0.06, hash2(gx + 8, gz - 4));
  }
  return out;
}

/** one 32 m cell of the hills' wildflowers (ci, cj): clumps in drifts of colour across the open meadow */
export const BLOOM_CELL = 32;
export function planBloomCell(ci, cj) {
  const out = [], x0 = ci * BLOOM_CELL, z0 = cj * BLOOM_CELL;
  if (Math.max(blossomField(x0, z0), blossomField(x0 + BLOOM_CELL, z0 + BLOOM_CELL), blossomField(x0 + 16, z0 + 16)) <= 0.2) return out;
  // the ground on a 2 m grid (the land is that smooth; far fewer looks at it than one per flower)
  const G = 2, GN = BLOOM_CELL / G + 1, gh = new Float32Array(GN * GN), gok = new Uint8Array(GN * GN), gf = new Float32Array(GN * GN);
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const s = sample(x0 + i * G, z0 + j * G);
    gh[j * GN + i] = s.h; gok[j * GN + i] = s.h >= 1 && !s.riv && s.h <= 30 ? 1 : 0; gf[j * GN + i] = s.bloom;
  }
  // the trees round the cell: no flowers right under one (its fallen petals lie there: blossom.js petalsAt)
  const trees = [];
  for (let j = Math.floor((z0 - 8) / TREE_CELL); j * TREE_CELL < z0 + BLOOM_CELL + 8; j++) for (let i = Math.floor((x0 - 8) / TREE_CELL); i * TREE_CELL < x0 + BLOOM_CELL + 8; i++) {
    const t = blossomTree(i, j);
    if (t) trees.push(t.x, t.z);
  }
  const kinds = ['cosmos', 'muhly', 'daisy', 'cornflower', 'lupine', 'poppy', 'calpoppy'], w = new Array(7);
  const step = 1.2, n = Math.round(BLOOM_CELL / step);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const gx = ci * n + i, gz = cj * n + j;
    const x = x0 + (i + hash2(gx * 3 + 1, gz * 7 - 3)) * (BLOOM_CELL / n), z = z0 + (j + hash2(gx * 5 - 6, gz * 11 + 2)) * (BLOOM_CELL / n);
    const fi = (x - x0) / G, fj = (z - z0) / G, i0 = Math.min(GN - 2, Math.floor(fi)), j0 = Math.min(GN - 2, Math.floor(fj)), u = fi - i0, v = fj - j0, k = j0 * GN + i0;
    const f = gf[k] + (gf[k + 1] - gf[k]) * u + (gf[k + GN] - gf[k]) * v;
    if (f < 0.3) continue;
    const r = hash2(gx * 13 + 9, gz * 17 - 1);
    if (r > 0.9 * flowerThick(x, z) * sstep(0.3, 0.7, f)) continue;
    if (avenuePath(x, z) > 0.05) continue;
    if (!(gok[k] && gok[k + 1] && gok[k + GN] && gok[k + GN + 1])) continue; // water, a river, the high ground
    const h00 = gh[k], h10 = gh[k + 1], h01 = gh[k + GN], h11 = gh[k + GN + 1];
    if (Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00), Math.abs(h11 - h10)) / G > 0.55) continue; // too steep
    let under = false;
    for (let t = 0; t < trees.length && !under; t += 2) under = (trees[t] - x) ** 2 + (trees[t + 1] - z) ** 2 < 8.4; // (within ~2.9 m of a trunk)
    if (under) continue;
    const h = h00 + (h10 - h00) * u + (h01 - h00) * v + (h00 - h10 - h01 + h11) * u * v;
    const fd = flowerDrifts(x, z), q = hash2(gx * 7 - 2, gz * 3 + 5);
    w[0] = fd[0] + 0.12; w[1] = fd[0] * 0.45; w[2] = fd[1] + 0.12; w[3] = fd[2] * 0.7 + 0.05; w[4] = fd[2] * 0.5; w[5] = fd[3] * 0.6 + 0.04; w[6] = fd[3] * 0.4 + 0.02;
    let tot = 0; for (const t of w) tot += t;
    let pick = q * tot, kk = 0;
    while (kk < 6 && (pick -= w[kk]) > 0) kk++;
    put(out, kinds[kk], x, z, h - 0.04, hash2(gx + 31, gz - 17));
  }
  return out;
}
