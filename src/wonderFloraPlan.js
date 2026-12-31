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
//   · the blossom hills (blossom.js, ~22 km west): each kind in its own groves — cherries in three pinks, peach,
//     almond, redbud, Tibetan cherry, the odd old cherry alone in the meadow — and down the avenue; azalea and spirea
//     in clumps round the groves and the banks, pale stones on the slopes (planBlossomCell); and close round you the
//     wildflowers, each to its own ground, and lilies on the ponds (planBloomCell) — blossom-flora.glb;
//   · the deserts (jehoon asked for them): their plants grow in stands, as real desert plants do where a little
//     more water gathers, with bare sand between — groves of Joshua trees, scrub of creosote bush and flowering
//     brittlebush, golden barrel cacti and blue agaves in clusters among them, the odd ocotillo on its own; laid out
//     a 64 m cell at a time as you go (planDesertCell) — desert-flora.glb (tools/flora-bake/bake-node.mjs);
//   · the salt flat: round its white edge, salt-tolerant scrub — old man saltbush and seashore dropseed in the damp
//     margin, big sagebrush further out on the dry ground — and nothing at all on the crust itself.
//
// The same for everyone: a fixed jittered grid, hashed, over the land's own heights (world.js sample).
import { hash2, vnoise, sstep } from './noise.js';
import { sample, biome, autumnAt, winterAt } from './world.js';
import { archClear } from './arches.js';
import { rockyPatch, BARE_DUNE } from './desertFields.js';
import { FALLS, useFalls, SALT as SALT0, FLORA_R, FLORA_BANK, floraGround, riverDist, fallsDist, fallsWater, wonderClear, saltAt, saltD } from './wonders.js';
import { swampField, SWAMP_WATER } from './swamp.js';
import { blossomField, blossomTree, TREE_CELL, avenueAt, pathHere, avenueDist, trailDist, AVENUE, AVE_STEP, AVE_ROW, groveAt, shrubAt, FLOWERS, flowerWeights, flowerPatch, petalsAt, pondEdge, PONDS } from './blossom.js';

/** each kind: its file part name (wonder-flora.glb), its height in the file (m), a scale range, a trunk radius
 *  (solid for the walker, 0: you walk through it), how far off it is still drawn (m), and a tint on its leaves.
 *  asPainted: its textures are read as they are painted, like the land's own trees' (wonderFlora.js material) */
export const FLORA_KINDS = {
  alderA: { h: 15.7, sc: [0.55, 0.3], r: 0.32, far: 330, lit: 1.0, asPainted: true },
  alderB: { h: 15.8, sc: [0.55, 0.3], r: 0.32, far: 330, lit: 1.0, asPainted: true },
  birch: { h: 16.4, sc: [0.5, 0.28], r: 0.26, far: 330, lit: 1.0, asPainted: true },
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
  // the deserts (desert-flora.glb): the Joshua trees and ocotillo stand tall and are seen far (the Joshua trees in a
  // lighter make past 80 m: wonderFlora.js AUTO_LOD); the scrub, cacti and agaves close by only (the most of them drawn
  // at once kept to a phone's measure)
  joshua: { file: 'desert', h: 7.01, sc: [0.6, 0.45], r: 0.22, far: 240, lit: 1.0, cap: 60 },
  joshuaB: { file: 'desert', h: 7.21, sc: [0.6, 0.45], r: 0.22, far: 240, lit: 1.0, cap: 60 },
  ocotillo: { file: 'desert', h: 6.39, sc: [0.5, 0.3], r: 0, far: 220, lit: 1.0, cap: 40 },
  creosote: { file: 'desert', h: 1.32, sc: [0.8, 0.5], r: 0, far: 110, lit: 0.95, cap: 110 },
  brittlebush: { file: 'desert', h: 1.37, sc: [0.6, 0.35], r: 0, far: 100, lit: 0.95, cap: 110 },
  agave: { file: 'desert', h: 1.32, sc: [0.55, 0.35], r: 0, far: 90, lit: 0.95, cap: 120 },
  // the blossom hills (blossom-flora.glb; blossom.js). The cherries and the redbud swap to a lighter make of
  // themselves past lodAt (m); glow: their blossom keeps a little light of its own, so it stays pink in shade
  cherryA: { file: 'blossom', h: 7.58, sc: [0.85, 0.45], r: 0.28, far: 330, lit: 1.12, glow: 0.34, cap: 340, lod: 'cherryAFar', lodAt: 80 },
  cherryB: { file: 'blossom', h: 7.57, sc: [0.85, 0.45], r: 0.28, far: 330, lit: 1.12, glow: 0.34, cap: 340, lod: 'cherryBFar', lodAt: 80 },
  cherryC: { file: 'blossom', h: 7.59, sc: [0.85, 0.45], r: 0.28, far: 330, lit: 1.1, glow: 0.34, cap: 340, lod: 'cherryCFar', lodAt: 80 },
  redbud: { file: 'blossom', h: 6.8, sc: [0.75, 0.3], r: 0.24, far: 330, lit: 1.08, glow: 0.3, cap: 60, lod: 'redbudFar', lodAt: 80 },
  cherryAFar: { file: 'blossom', h: 7.58, sc: [0.85, 0.45], r: 0, far: 330, lit: 1.12, glow: 0.34, cap: 600 },
  cherryBFar: { file: 'blossom', h: 7.57, sc: [0.85, 0.45], r: 0, far: 330, lit: 1.12, glow: 0.34, cap: 600 },
  cherryCFar: { file: 'blossom', h: 7.59, sc: [0.85, 0.45], r: 0, far: 330, lit: 1.1, glow: 0.34, cap: 600 },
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
  cherryOld: { file: 'blossom', h: 7.54, sc: [1.25, 0.35], r: 0.4, far: 360, lit: 1.12, glow: 0.34, cap: 40, lod: 'cherryOldFar', lodAt: 90 },
  tibetan: { file: 'blossom', h: 8.87, sc: [0.75, 0.35], r: 0.3, far: 330, lit: 1.05, cap: 160, lod: 'tibetanFar', lodAt: 80 },
  peach: { file: 'blossom', h: 4.79, sc: [0.9, 0.35], r: 0.2, far: 300, lit: 1.42, glow: 0.22, soft: 0.6, cap: 200, lod: 'peachFar', lodAt: 70 },
  almond: { file: 'blossom', h: 5.37, sc: [0.9, 0.35], r: 0.2, far: 300, lit: 1.42, glow: 0.22, soft: 0.6, cap: 200, lod: 'almondFar', lodAt: 70 },
  cherryOldFar: { file: 'blossom', h: 7.33, sc: [1.25, 0.35], r: 0, far: 360, lit: 1.12, glow: 0.34, cap: 60 },
  tibetanFar: { file: 'blossom', h: 8.76, sc: [0.75, 0.35], r: 0, far: 330, lit: 1.05, cap: 260 },
  peachFar: { file: 'blossom', h: 4.77, sc: [0.9, 0.35], r: 0, far: 300, lit: 1.42, glow: 0.22, soft: 0.6, cap: 300 },
  almondFar: { file: 'blossom', h: 5.37, sc: [0.9, 0.35], r: 0, far: 300, lit: 1.42, glow: 0.22, soft: 0.6, cap: 300 },
  coneflower: { file: 'blossom', h: 0.9, sc: [0.8, 0.45], r: 0, far: 80, lit: 1.05, cap: 1800 },
  yarrow: { file: 'blossom', h: 0.7, sc: [0.85, 0.45], r: 0, far: 80, lit: 1.05, cap: 1800 },
  bluebell: { file: 'blossom', h: 0.3, sc: [1.5, 0.7], r: 0, far: 70, lit: 1.05, cap: 1800 },
  susan: { file: 'blossom', h: 0.7, sc: [0.85, 0.45], r: 0, far: 80, lit: 1.05, cap: 1800 },
  gazania: { file: 'blossom', h: 0.3, sc: [1.4, 0.6], r: 0, far: 70, lit: 1.05, cap: 1800 },
  iris: { file: 'blossom', h: 0.9, sc: [0.9, 0.5], r: 0, far: 90, lit: 1.0, cap: 1200 },
  marigold: { file: 'blossom', h: 0.4, sc: [1.1, 0.5], r: 0, far: 80, lit: 1.0, cap: 1200 },
  // the wildflowers out in the open country (meadow-flora.glb; planMeadowCell)
  wildDaisy: { file: 'meadow', h: 0.59, sc: [1.4, 0.5], r: 0, far: 72, lit: 0.86, asPainted: true, cap: 1800 },
  wildSusan: { file: 'meadow', h: 0.74, sc: [1.2, 0.45], r: 0, far: 72, lit: 0.68, asPainted: true, cap: 1600 },
  wildCosmos: { file: 'meadow', h: 0.9, sc: [1.1, 0.4], r: 0, far: 72, lit: 0.7, asPainted: true, cap: 1600 },
  pondlily: { file: 'blossom', h: 0.14, sc: [0.9, 0.7], r: 0, far: 90, lit: 1.0, cap: 1200 },
};
export const TREE_KINDS = new Set(['alderA', 'alderB', 'birch', 'cypressA', 'cypressB', 'tupelo', 'cherryA', 'cherryB', 'cherryC', 'redbud', 'cherryOld', 'tibetan', 'peach', 'almond', 'joshua', 'joshuaB']);
/** the blossom hills' far makes of their trees (drawn in their place past lodAt: wonderFlora.js) cast shadows too */
export const SHADOW_KINDS = new Set([...TREE_KINDS, 'cherryAFar', 'cherryBFar', 'cherryCFar', 'redbudFar', 'cherryOldFar', 'tibetanFar', 'peachFar', 'almondFar', 'boulder', 'limestone']);

const slopeAt = (x, z, h) => {
  const e = 1.6;
  return Math.max(Math.abs(sample(x + e, z).h - h), Math.abs(sample(x, z + e).h - h)) / e;
};
function put(out, kind, x, z, y, r) {
  const K = FLORA_KINDS[kind];
  out.push({ kind, x, z, y, sc: K.sc[0] + r * K.sc[1], yaw: hash2(x * 0.37, z * 0.53) * 6.283, r: K.r ? K.r * (K.sc[0] + r * K.sc[1]) * 2 : 0 });
}

/** the riverside wood round the great falls: [{ kind, x, y, z, sc, yaw, r }] */
export function planFalls(step = 5, F = FALLS) {
  const out = [], R = FLORA_R + 50;
  // the box round the falls and its river (its banks: FLORA_BANK + 35 either side)
  const B = F.rb, m = 120 - (FLORA_BANK + 35);
  const x0 = Math.min(F.x - R, B[0] + m), x1 = Math.max(F.x + R, B[1] - m), z0 = Math.min(F.z - R, B[2] + m), z1 = Math.max(F.z + R, B[3] - m);
  useFalls(F);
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

/* ------------------------------------------------------------------------------------------ the deserts */

/** one 64 m cell of desert (ci, cj): its plants in stands with bare sand between: [{ kind, x, y, z, sc, yaw, r }]
 *  (empty where there is no desert). Each kind keeps to its own ground: the Joshua trees in groves on the higher,
 *  gentler ground; creosote and brittlebush in scrub where the stands are; barrel cacti in tight clusters and agaves
 *  in clumps among the scrub; an ocotillo now and then on a rocky slope; the dunes themselves bare. */
export const DESERT_CELL = 64;
export function planDesertCell(ci, cj, step = 4) {
  const out = [], x0 = ci * DESERT_CELL, z0 = cj * DESERT_CELL;
  const deserty = (x, z) => biome(sample(x, z)) === 'desert';
  if (!deserty(x0 + 32, z0 + 32) && !deserty(x0, z0) && !deserty(x0 + 64, z0) && !deserty(x0, z0 + 64) && !deserty(x0 + 64, z0 + 64)) return out;
  const n = DESERT_CELL / step;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const gx = ci * n + i, gz = cj * n + j;
    const x = (gx + hash2(gx * 3 - 7, gz * 7 + 5)) * step, z = (gz + hash2(gx * 5 + 9, gz * 11 - 2)) * step;
    const s = sample(x, z);
    if (s.h < 1.2 || s.riv || s.salt > 0.2 || s.oasis > 0.05 || biome(s) !== 'desert' || archClear(x, z)) continue; // (an oasis grows its palms instead: chunks.js)
    const sl = slopeAt(x, z, s.h);
    if (sl > 0.7) continue;
    // the stands: where the ground holds a little more water (a broad field), scrub; outside them bare sand, a lone
    // bush now and then. Groves of Joshua trees on a field of their own, the cacti in groves of theirs: chunks.js
    const stand = sstep(0.05, 0.3, vnoise(x * 0.011 + 17, z * 0.011 - 23));
    const grove = sstep(0.15, 0.4, vnoise(x * 0.006 - 41, z * 0.006 + 9)) * (1 - sstep(0.35, 0.6, sl));
    const r = hash2(gx * 19 + 4, gz * 23 - 6), q = hash2(gx * 11 - 3, gz * 5 + 8), v = hash2(gx + 27, gz - 31);
    const y = s.h - 0.06;
    // (Sahara-like, jehoon Dec 24: the pale ones, the silvery brittlebush and the blue agaves, gone; the creosote only in
    // the rocky patches, by the stones; no barrel cacti any more (Dec 31: the four columnar kinds stand for every cactus: plantModels.js); the great dunes bare: desertFields.js)
    if ((s.dune || 0) > BARE_DUNE) continue;
    const pJosh = 0.018 * grove, pOco = (0.0012 + 0.006 * sstep(0.25, 0.5, sl)) * (1 - grove);
    const pScrub = 0.07 * rockyPatch(x, z) * (0.5 + 0.5 * stand);
    if (r < pJosh) put(out, q < 0.5 ? 'joshua' : 'joshuaB', x, z, y - 0.1, v);
    else if (r < pJosh + pOco) put(out, 'ocotillo', x, z, y - 0.05, v);
    else if (r < pJosh + pOco + pScrub) put(out, 'creosote', x, z, y, v);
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
/** the hills' trees alone, on any piece of ground (planBlossomCell below; curl/bake.js: the same ones seen from afar) */
export function planBlossomTrees(x0, z0, x1, z1, out = []) {
  // one chance in every TREE_CELL square (blossom.js, so the petals under them lie where they stand)
  for (let j = Math.floor(z0 / TREE_CELL); j * TREE_CELL < z1; j++) for (let i = Math.floor(x0 / TREE_CELL); i * TREE_CELL < x1; i++) {
    const t = blossomTree(i, j);
    if (!t || t.x < x0 || t.x >= x1 || t.z < z0 || t.z >= z1) continue;
    const s = firm(t.x, t.z, 0.42);
    if (!s) continue;
    put(out, t.kind, t.x, t.z, s.h - 0.15, t.s);
  }
  // the avenue: a cherry each side every AVE_STEP m
  const [ua, ub] = alongAvenue(x0, z0, x1, z1);
  for (let k = Math.ceil(ua / AVE_STEP); k * AVE_STEP <= ub; k++) for (const side of [-1, 1]) {
    const u = k * AVE_STEP + (side > 0 ? AVE_STEP / 2 : 0);
    const [x, z] = avenueAt(u, side * (AVE_ROW + (hash2(k * 3 + side, 7) - 0.5) * 0.8));
    if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
    const s = firm(x, z, 0.45);
    if (!s) continue;
    put(out, hash2(k * 5 - side, 11) < 0.5 ? 'cherryB' : 'cherryC', x, z, s.h - 0.15, 0.55 + hash2(k * 7 + side, 3) * 0.45);
  }
  return out;
}
/** from where to where (m along it) the avenue may cross this piece of ground */
function alongAvenue(x0, z0, x1, z1) {
  const uu = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => (x - AVENUE.x) * AVENUE.c + (z - AVENUE.z) * AVENUE.s);
  return [Math.max(-AVENUE.len / 2, Math.min(...uu) - 2), Math.min(AVENUE.len / 2, Math.max(...uu) + 2)];
}
export function planBlossomCell(ci, cj) {
  const out = [], x0 = ci * BLOSSOM_CELL, z0 = cj * BLOSSOM_CELL, x1 = x0 + BLOSSOM_CELL, z1 = z0 + BLOSSOM_CELL;
  if (Math.max(blossomField(x0, z0), blossomField(x1, z0), blossomField(x0, z1), blossomField(x1, z1), blossomField(x0 + 32, z0 + 32)) <= 0) return out;
  planBlossomTrees(x0, z0, x1, z1, out);
  // the avenue's hedges: azalea and spirea in turns
  const [ua, ub] = alongAvenue(x0, z0, x1, z1);
  for (let k = Math.ceil(ua / 1.6); k * 1.6 <= ub; k++) for (const side of [-1, 1]) {
    const u = k * 1.6;
    const [x, z] = avenueAt(u, side * (AVENUE.w + 2.1 + hash2(k + side * 5, 2) * 0.4));
    if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
    if (hash2(k * 11 + side, 5) < 0.12) continue; // gaps here and there
    const s = firm(x, z, 0.5);
    if (!s) continue;
    put(out, Math.floor(u / 27) % 2 ? 'azalea' : 'spirea', x, z, s.h - 0.06, hash2(k - side, 9));
  }
  // shrubs: in clumps round the groves' edges and along the banks (blossom.js shrubAt); stones: on the slopes, and
  // a few by the water
  const step = 3, m = BLOSSOM_CELL / step;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const gx = ci * m + i, gz = cj * m + j;
    const x = (gx + hash2(gx * 3 + 7, gz * 5 - 2)) * step, z = (gz + hash2(gx * 7 - 4, gz * 3 + 9)) * step;
    const r = hash2(gx * 17 + 3, gz * 13 - 5);
    if (r > 0.3) continue;
    if (avenueDist(x, z) < AVE_ROW + 2.5 || trailDist(x, z) < 2) continue;
    const [clump, shrub] = shrubAt(x, z);
    const g = groveAt(x, z), edge = g > 0.12 && g < 0.65 ? 1 : 0.15;
    if (r > 0.012 && clump < 0.05) continue; // (only a stone, here and there, outside a clump)
    const s = firm(x, z, 0.75);
    if (!s || blossomField(x, z) < 0.4) continue;
    const sl = slopeAt(x, z, s.h), bank = Math.max(1 - sstep(2.5, 5, s.h), 1 - sstep(2, 9, pondEdge(x, z)));
    const pStone = 0.0012 + 0.008 * sstep(0.15, 0.45, sl) + 0.002 * bank;
    const pShrub = clump * (0.05 * edge + 0.06 * bank) * (sl < 0.45 ? 1 : 0);
    if (r < pStone) { if (petalsAt(x, z) < 0.5 && pondEdge(x, z) > 1) put(out, hash2(gx + 3, gz - 1) < 0.6 ? 'boulder' : 'limestone', x, z, s.h - 0.35, hash2(gx - 7, gz + 2)); }
    else if (r < pStone + pShrub && pondEdge(x, z) > 1.5) put(out, shrub, x, z, s.h - 0.06, hash2(gx + 8, gz - 4));
  }
  return out;
}

/** one 32 m cell of the hills' wildflowers (ci, cj): clumps in drifts of colour across the open meadow */
export const BLOOM_CELL = 32;
const KINDS_F = FLOWERS.map((f) => f[0]), WET_F = new Set(['iris', 'marigold']);
export function planBloomCell(ci, cj) {
  const out = [], x0 = ci * BLOOM_CELL, z0 = cj * BLOOM_CELL;
  if (Math.max(blossomField(x0, z0), blossomField(x0 + BLOOM_CELL, z0 + BLOOM_CELL), blossomField(x0 + 16, z0 + 16)) <= 0.2) return out;
  // the ground on a 2 m grid (the land is that smooth; far fewer looks at it than one per flower)
  const G = 2, GN = BLOOM_CELL / G + 1, gh = new Float32Array(GN * GN), gok = new Uint8Array(GN * GN), gf = new Float32Array(GN * GN);
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const s = sample(x0 + i * G, z0 + j * G);
    gh[j * GN + i] = s.h; gok[j * GN + i] = !s.riv && s.h <= 30 ? 1 : 0; gf[j * GN + i] = s.bloom;
  }
  // the trees round the cell: no flowers right under one (its fallen petals lie there: blossom.js petalsAt)
  const trees = [];
  for (let j = Math.floor((z0 - 8) / TREE_CELL); j * TREE_CELL < z0 + BLOOM_CELL + 8; j++) for (let i = Math.floor((x0 - 8) / TREE_CELL); i * TREE_CELL < x0 + BLOOM_CELL + 8; i++) {
    const t = blossomTree(i, j);
    if (t) trees.push(t.x, t.z);
  }
  const nearPond = PONDS.some((p) => Math.abs(p[0] - (x0 + 16)) < p[2] + 40 && Math.abs(p[1] - (z0 + 16)) < p[2] + 40);
  const w = new Array(FLOWERS.length).fill(0);
  const step = 0.85, n = Math.round(BLOOM_CELL / step); // (close-set: in the drifts a carpet, between them nothing)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const gx = ci * n + i, gz = cj * n + j;
    const x = x0 + (i + hash2(gx * 3 + 1, gz * 7 - 3)) * (BLOOM_CELL / n), z = z0 + (j + hash2(gx * 5 - 6, gz * 11 + 2)) * (BLOOM_CELL / n);
    const fi = (x - x0) / G, fj = (z - z0) / G, i0 = Math.min(GN - 2, Math.floor(fi)), j0 = Math.min(GN - 2, Math.floor(fj)), u = fi - i0, v = fj - j0, k = j0 * GN + i0;
    const f = gf[k] + (gf[k + 1] - gf[k]) * u + (gf[k + GN] - gf[k]) * v;
    if (f < 0.3) continue;
    if (!(gok[k] && gok[k + 1] && gok[k + GN] && gok[k + GN + 1])) continue; // a river, the high ground
    const h00 = gh[k], h10 = gh[k + 1], h01 = gh[k + GN], h11 = gh[k + GN + 1];
    const h = h00 + (h10 - h00) * u + (h01 - h00) * v + (h00 - h10 - h01 + h11) * u * v;
    const r = hash2(gx * 13 + 9, gz * 17 - 1), q = hash2(gx * 7 - 2, gz * 3 + 5);
    // out on a pond: white lilies, in rafts
    if (h < -0.3) {
      if (nearPond && r < 0.45 * (0.3 + 0.7 * sstep(-0.2, 0.3, vnoise(x * 0.15 + 3, z * 0.15 - 1))) && pondEdge(x, z) < -0.8) put(out, 'pondlily', x, z, 0.03, q);
      continue;
    }
    const pe = nearPond ? pondEdge(x, z) : Infinity;
    const wet = Math.max(1 - sstep(0.4, 2.2, h), 1 - sstep(0.3, 3.2, pe)); // the water's edge
    if (h < 0.15 && pe > 0.6) continue; // (the open shore, not a pond's own edge)
    if (r > Math.min(0.95, flowerPatch(x, z) + 0.8 * wet * wet) * sstep(0.3, 0.7, f)) continue;
    if (pathHere(x, z) > 0.05) continue;
    const sl = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00), Math.abs(h11 - h10)) / G;
    if (sl > 0.55) continue; // too steep
    let under = false;
    for (let t = 0; t < trees.length && !under; t += 2) under = (trees[t] - x) ** 2 + (trees[t + 1] - z) ** 2 < 8.4; // (within ~2.9 m of a trunk)
    if (under) continue;
    // which kind: its own patch and its own ground (sun, the groves' shade, a dry slope, the water's edge)
    flowerWeights(x, z, groveAt(x, z), sstep(0.12, 0.4, sl), wet, w);
    let best = 0, bv = -1;
    for (let kk = 0; kk < w.length; kk++) { const vv = w[kk] * (0.7 + 0.6 * hash2(gx * 31 + kk, gz * 17 - kk)); if (vv > bv) { bv = vv; best = kk; } }
    const kind = KINDS_F[best];
    if (h < 0.4 && !WET_F.has(kind)) continue;
    put(out, kind, x, z, h - 0.04, hash2(gx + 31, gz - 17));
  }
  return out;
}

/* ------------------------------------------------------------------------------------------ the open country's wildflowers */

/** one 32 m cell of the meadows and the light woods: oxeye daisies, black-eyed Susans and garden cosmos
 *  (jehoon asked for them, Dec 31), each in drifts of its own standing up out of the grass, plain grass between, a few strays round about. The
 *  blossom hills, the autumn walks and December's snow have their own ground */
export const MEADOW_CELL = 32;
const WILD = ['wildDaisy', 'wildSusan', 'wildCosmos'];
/** 0..1: how thick a drift of kind k stands here */
export const wildDrift = (k, x, z) => sstep(0.3, 0.56, vnoise(x * 0.021 + k * 37.3 + 5, z * 0.021 - k * 21.7) * 0.75 + vnoise(x * 0.09 - k * 11, z * 0.09 + k * 7) * 0.25);
export function planMeadowCell(ci, cj) {
  const out = [], x0 = ci * MEADOW_CELL, z0 = cj * MEADOW_CELL, G = 4, GN = MEADOW_CELL / G + 1, gh = new Float32Array(GN * GN), gw = new Float32Array(GN * GN); let any = 0;
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const x = x0 + i * G, z = z0 + j * G, s = sample(x, z), b = biome(s); gh[j * GN + i] = s.h;
    const open = b === 'meadow' ? 1 : b === 'forest' ? 0.4 : 0; // (the woods: thinner, where light comes in; none in the jungle: jehoon, Dec 31)
    const w = s.h < 0.9 || s.h > 60 || s.riv || s.wet || s.bloom > 0.05 || s.fire > 0.04 || s.swamp > 0.2 || s.salt > 0.1 ? 0 : open * (1 - Math.max(autumnAt(x, z), winterAt(x, z))) * (1 - wonderClear(x, z) * 0.7) * (s.lea > 0 ? 0.7 * (1 - sstep(3.2, 4.6, s.h)) : 1); // (the great meadows have their own flowers and long grass, greatMeadows.js: these only low by their stream and shore)
    gw[j * GN + i] = w; any = Math.max(any, w);
  }
  if (any < 0.05) return out;
  const step = 1.0, n = MEADOW_CELL / step;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const gx = ci * n + i, gz = cj * n + j, x = x0 + (i + hash2(gx * 3 + 21, gz * 7 - 13)) * step, z = z0 + (j + hash2(gx * 5 - 16, gz * 11 + 22)) * step;
    const fi = (x - x0) / G, fj = (z - z0) / G, i0 = Math.min(GN - 2, Math.floor(fi)), j0 = Math.min(GN - 2, Math.floor(fj)), u = fi - i0, v = fj - j0, k = j0 * GN + i0;
    const w = Math.min(gw[k], gw[k + 1], gw[k + GN], gw[k + GN + 1]); if (w <= 0) continue;
    const r = hash2(gx * 13 + 29, gz * 17 - 11); let best = 0, bv = 0;
    for (let q = 0; q < 3; q++) { const d = wildDrift(q, x, z); if (d > bv) { bv = d; best = q; } }
    if (r > (0.5 * bv + 0.014) * w) continue;
    if (bv < 0.05) best = Math.floor(hash2(gx - 3, gz + 8) * 3);
    if (Math.max(Math.abs(gh[k + 1] - gh[k]), Math.abs(gh[k + GN] - gh[k])) / G > 0.6) continue; // too steep
    put(out, WILD[best], x, z, sample(x, z).h - 0.04, hash2(gx + 51, gz - 37));
  }
  return out;
}
