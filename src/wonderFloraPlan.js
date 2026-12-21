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
//   · the salt flat: round its white edge, salt-tolerant scrub — old man saltbush and seashore dropseed in the damp
//     margin, big sagebrush further out on the dry ground — and nothing at all on the crust itself.
//
// The same for everyone: a fixed jittered grid, hashed, over the land's own heights (world.js sample).
import { hash2, vnoise, sstep } from './noise.js';
import { sample } from './world.js';
import { FALLS, useFalls, SALT as SALT0, FLORA_R, FLORA_BANK, floraGround, riverDist, fallsDist, fallsWater, wonderClear, saltAt, saltD } from './wonders.js';
import { swampField, SWAMP_WATER } from './swamp.js';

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
};
export const TREE_KINDS = new Set(['alderA', 'alderB', 'birch', 'cypressA', 'cypressB', 'tupelo']);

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
