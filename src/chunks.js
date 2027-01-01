// Streams terrain chunks around the player: build near, drop far, cull off-screen.
import * as THREE from 'three';
import { hash2, vnoise } from './noise.js';
import { sample, biome, groundColor, splat, weights, autumnAt, winterAt } from './world.js';
import { standing } from './turf.js';
import { LOOP, home, stale, lapOf, as, FLAT } from './curl/loop.js';
import { archClear } from './arches.js';
import { bridgeClear } from './bridgeSites.js';
import { FOOTED, footY, deadYaw } from './footing.js';
import { wonderClear, floraGround } from './wonders.js';
import { beaconClear, CLEAR } from './beacons.js';
import { museumClear } from './museum.js';
import { treasureClear } from './treasureSpots.js';
import { createTerrainMaterial } from './terrainMaterial.js';
import { cliffPush, steepness, onCliff } from './cliffShape.js';
import { onBankWay } from './bankWays.js';
import { crossingAside } from './plazaCrossings.js';
import { firAt, firSize, firFoot, leaDaisy, leaYellow, basinTree, leaFieldAt, LEA_FIELDS } from './greatMeadows.js';
import { LONE_R } from './leaTree.js';
import { SPIRE } from './treeModels.js';
import { TYPES, TINT, TREE_MAT, LOW_GROWTH, TALL, pickVegetation, pickDesert, pickBurnt, HUNT_THIN, liteParts, canopyAt, cactusKind } from './vegetation.js';
import { cactusGrove, rockyPatch } from './desertFields.js';
import { huntDepth } from './zones.js';
import { useTreeMaterials } from './glb.js';
import { compileFor } from './warm.js';

useTreeMaterials(TREE_MAT); // models built to stand among the oaks wear the oaks' bark and leaves
import { CHOPPABLE, felled, poseTree, treeStretch, treeTurn, treeGirth } from './forestry.js';

import { CHUNK, CHUNK_RADIUS, FIR_MELT } from './reach.js';
import { SHADOW_ONLY } from './layers.js';
export { CHUNK, CHUNK_RADIUS };
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
// phones stream a smaller ring of chunks (dense foliage is expensive)
// what grows in winter in place of each summer thing (chunks below)
const WINTER_KIND = { pine: 'snowpine', broad: 'snowpine', pohutukawa: 'snowpine', birch: 'snowpine', willow: 'snowpine', jungle: 'snowpine', rock: 'snowrock', log: 'snowlog', stump: 'snowstump' }; // (deadwood under snow, not green with moss)
const WINTER_SLEEP = new Set(['bush', 'flax', 'fern', 'bigleaf', 'palm', 'cabbage', 'datepalm', 'mushrooms', 'agarics', 'lilies']);
const SEG = 32, RADIUS = CHUNK_RADIUS, R1 = CHUNK_RADIUS + 1, STEP = CHUNK / SEG, VEG_GRID = 4;
/** the tall wood throws shadows only from chunks this close to yours (in chunks, rows and columns); the sun's
 *  shadow box (sky.js, 40-55 m) barely reaches further, so only its outer strip loses them */
const NEAR = 1;
// further than this past a chunk's edge (m, from the eye: high up in a glider that is most of them) its tall trees
// draw their lighter selves (vegetation.js liteParts: about a third of the trunk's triangles, half the leaf cards) and,
// on a phone, its ground cover is left out (beyond some 80 m under the trees it is only fog-coloured specks).
// ?lod=0: everything whole, to compare
const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const LOD_ON = typeof location === 'undefined' || !/[?&]lod=0\b/.test(location.search || '');
const LOD_FAR = TOUCH ? 40 : 70;
const CACTI = new Set(['cactus', 'organpipe', 'mandacaru', 'bluecolumn']); // (the saguaro and its neighbours: plantModels.js)
const LEAF_HUE = new Set(['pine', 'spire', 'broad', 'jungle', 'birch', 'willow', 'bush', 'fern', 'bigleaf']); // (leaves that vary in hue tree to tree)
const STONE_VARY = new Set(['basalt', 'rock', 'redrock', 'snowrock', 'crag', 'stonehead', 'log', 'snowlog', 'driftwood', 'snag', 'bones', 'cactus', 'organpipe', 'mandacaru', 'bluecolumn']); // (no cost: a colour per instance; the deadwood and bones too)
// each tree's trunk a bark of its own too: some older and darker, some greyer, some a warmer red-brown (the brown bark
// already had an instance-colour program, for the fallen logs: no new program, nothing more drawn)
// the forest floor's mushrooms and the water lilies each a shade of their own too (they wear the bones' painted material,
// whose instance-colour program the bones already use: nothing new drawn or built)
const SMALL_VARY = new Set(['mushrooms', 'agarics', 'lilies']);
// each cactus in a grove its own green: some a bluer, waxier green, some a warmer olive, none paler than before (pale
// desert plants are not wanted): the instance colour the cacti already had, a stronger hue in it
export function cactusShade(rr) {
  const a = (rr * 8.37) % 1, b = (rr * 3.53) % 1, v = 0.86 + 0.2 * a, h = b - 0.5;
  return [v * (1 + 0.2 * h), v * (1 + 0.03 * h), v * (1 - 0.28 * h)];
}
export function smallShade(rr, lily) {
  const a = (rr * 6.83) % 1, b = (rr * 2.91) % 1, v = 0.88 + 0.24 * a;
  if (!lily) return [v * (1 + (b - 0.5) * 0.08), v, v * (1 - (b - 0.5) * 0.1)]; // (a cap a little lighter or darker, warmer or cooler)
  const h = b - 0.5; // pads: some a yellower, some a deeper blue-green, as in a real pond
  return [v * (1 + 0.22 * h), v * (1 + 0.04 * h), v * (1 - 0.3 * h)];
}
const BIRCH_BARK = TYPES.birch[0][1], PALM_BARK = TYPES.palm[0][1], DATE_BARK = TYPES.datepalm[0][1], BARK_VARY = new Set([TREE_MAT.bark, TYPES.snowlog[0][1], BIRCH_BARK, PALM_BARK, DATE_BARK, TYPES.spire[0][1]]);
// a palm's fronds (above): a deeper or fresher green, and one palm in six yellowing in the sun, as coconut palms do (no
// paler on the whole: the beaches' palms are as bright as before)
// the firs further up a mountain a darker, bluer green, as spruce woods look below the treeline; those in the lowland
// woods as they were (a colour on the instance colour they already had: nothing more drawn)
export function pineHeightShade(y) {
  const k = Math.min(1, Math.max(0, (y - 18) / 30)), m = k * k * (3 - 2 * k);
  return [1 - 0.16 * m, 1 - 0.1 * m, 1 - 0.02 * m];
}
export function palmShade(rr) {
  const a = (rr * 11.71) % 1, b = (rr * 4.37) % 1;
  if (b < 0.16) return [1.16, 1.04, 0.62]; // (sun-tired: yellower)
  const d = (a - 0.5) * 0.2; // d<0 a deeper, bluer green; d>0 a fresher, yellower one
  return [1 + d * 0.8 - 0.02, 1 - 0.02, 1 - d * 1.2 - 0.02];
}
/** a birch's own bark: some a clean chalk white, some greyer and duller with age, a few a touch pinkish or creamy (silver
 *  birch as it grows); never the warm brown the oaks' shade can take */
export function birchShade(rr) {
  const a = (rr * 7.43) % 1, b = (rr * 3.29) % 1, v = 0.84 + 0.2 * a, w = (b - 0.5) * 0.06;
  return [v * (1 + w), v, v * (1 - w * 0.6)];
}
/** a coconut palm's trunk: some weathered a pale silver-grey, some a warmer brown, lighter or darker (its nuts' own
 *  colours ride on top: vegetation.js) */
export function palmBarkShade(rr) {
  const a = (rr * 8.17) % 1, b = (rr * 5.53) % 1, v = 0.86 + 0.22 * a, w = (b - 0.5) * 0.16; // w>0 warmer, w<0 greyer
  return [v * (1 + w), v * (1 + w * 0.3), v * (1 - w * 0.8)];
}
export function barkShade(rr, snowy) {
  const a = (rr * 5.71) % 1, b = (rr * 9.13) % 1;
  if (snowy) { const v = 0.92 + 0.12 * a; return [v, v, v]; } // (snow on the bark: lighter or darker only, never tinted)
  const v = 0.84 + 0.34 * a, w = (b - 0.5) * 0.24; // w>0 a warmer, redder bark; w<0 a cooler, greyer one
  return [v * (1 + w), v * (1 + w * 0.25), v * (1 - w * 0.9)];
}
// on a phone, the woods' small things cost a draw each in every chunk (jehoon picked lighter on phones only, Dec 24):
// the lying wood throws no shadow (a few centimetres of shade under a trunk), and mushrooms show only within some 12 m
// of the chunk's edge; a computer keeps all of it
const PHONE_NO_SHADOW = new Set(['log', 'snowlog', 'stump', 'snowstump', 'driftwood']), PHONE_CLOSE = new Set(['mushrooms', 'agarics']), CLOSE = 12;
/** collider radius per type, before instance scale: the trunk as it stands at body height, flare included —
 *  the jungle giant's root flare and buttress fins reach about a metre out, so its circle covers them */
const SHADOW_TALL = 24, SHADOW_SPREAD = 10; // m: the tallest thing a chunk grows above its ground, and how far a crown leans out
const CACTUS_H = { cactus: 4.1, organpipe: 2.9, mandacaru: 3.2, bluecolumn: 2.6 }; // m: each kind's height as made
const CACTUS_UP = 1.3; // (the saguaros a third bigger than the rest's measure: 3–6 m, as tall ones stand over a desert)
// each saguaro its own size: many young ones knee- to head-high, fewer grown, a few old giants towering over the sand
// (about 1.7 m to 8.4 m; the average about as before, so the desert's weight on the phone stays the same)
/** a boulder here? the shallow water (a foot to a metre or so) along a shore that is not a sandy beach: rocky and
 * wooded coasts and the banks of lakes and rivers keep the stones the land shed, half out of the water */
function shoreRockHere(x, z, h, wi, wj) {
  if (h > -0.2 || h < -1.6 || hash2(wi * 29 + 11, wj * 31 - 5) > 0.12) return false;
  for (let k = 0; k < 6; k++) {
    const a = k * 1.047, q = sample(x + Math.cos(a) * 14, z + Math.sin(a) * 14);
    if (q.h > 0.6) return biome(q) !== 'beach';
  }
  return false;
}
/** water lilies here? still shallow water (a foot to a metre and a half) on lakes and slow rivers, not the sea's
 * coasts (no deep water near), in patches */
function lilyHere(x, z, h, wi, wj) {
  if (h > -0.3 || h < -1.5 || hash2(wi * 37 - 1, wj * 41 + 9) > 0.18 || vnoise(x * 0.03 + 7, z * 0.03 - 4) < 0.1) return false;
  for (let k = 0; k < 8; k++) { const a = k * 0.785; for (const d of [120, 280]) if (sample(x + Math.cos(a) * d, z + Math.sin(a) * d).h < -6) return false; } // (the open sea: its swell and surf are no place for them)
  return true;
}
/** where a wood stood in the burning ring before it burnt, 0..1 */
const burntWood = (x, z) => Math.min(1, Math.max(0, vnoise(x * 0.0085 + 90, z * 0.0085 - 17) * 1.9 + 0.32));
export const cactusSize = (rr) => (0.38 + 1.5 * rr ** 1.6) * CACTUS_UP;
/** and each saguaro its own girth: some stout old columns, some slim (another of its numbers: not tied to its height) */
export const cactusGirth = (rr) => 0.86 + 0.3 * ((rr * 11.29) % 1);
const TRUNK_R = { pine: 0.22, spire: 0.22, snowpine: 0.22, broad: 0.42, jungle: 1.1, palm: 0.3, cabbage: 0.3, datepalm: 0.36, pohutukawa: 0.5, cactus: 0.24, organpipe: 0.42, mandacaru: 0.21, bluecolumn: 0.15, birch: 0.18, willow: 0.58 };
/* The beaches' palms (jehoon, Dec 25: "뉴질랜드처럼 야자나무 다양하면"): a stretch of coast grows one kind — coconut palms
   or cabbage trees (no nikau: jehoon, Dec 25, "이나무는 빼줘"; don't bring them back) — so a chunk still draws its palms in one pair of meshes (no more draws); the kind from a slow
   field at the chunk's middle, so a grove of one kind runs on along the shore for some hundreds of metres. The oases
   grow date palms of their own (treeModels.js). */
export function palmKind(x, z) {
  if (x * x + z * z < 160 * 160) return 'palm'; // (the beach everyone first wakes on keeps its coconut palms, as it always had)
  const k = vnoise(x * 0.0012 + 300, z * 0.0012 - 70);
  return k < 0.3 ? 'palm' : 'cabbage'; // (the coconut palms where the nikau grew, too)
}
/** whether a chunk lies by the sea (the open sea's deep water within some 160 m of its middle): its broadleaf trees are pōhutukawa,
 *  New Zealand's Christmas tree, which grows along the coasts, leaning out over the water. The whole chunk the one way,
 *  so it still draws its broadleaf in one pair of meshes (no more draws). Returns the heading toward that water (the
 *  nearest found), or null: the chunk's pōhutukawa lean that way, without each feeling out the ground's slope */
export function nearCoast(x, z) {
  for (const d of [70, 160]) for (let k = 0; k < 8; k++) { const a = k * 0.785; if (sample(x + Math.cos(a) * d, z + Math.sin(a) * d).h < -6) return a; } // (the open sea's depth: not a lake's or a river's)
  return null;
}
/** [lean (rad), heading] of one palm: a coconut palm most of all leans, over toward the sea (downhill) give or take,
 *  some barely, some by up to 15°; the date palms stand nearly straight, the cabbage trees a little askew */
export function palmLean(t, rr, x, z, ground, sea = null) {
  const u = (rr * 5.13) % 1, w = (rr * 3.71) % 1;
  let lean = t === 'palm' ? (u < 0.35 ? u * 0.1 : 0.035 + (u - 0.35) * 0.34) : t === 'datepalm' ? u * 0.04
    : t === 'cabbage' ? u * 0.09 : t === 'pohutukawa' ? 0.03 + u * 0.12 : (WOOD_LEAN[t] || 0) * u ** 1.6; // (the woods: most stand straight, a few lean a little)
  let dir = w * 6.283;
  if (t === 'pohutukawa' && sea !== null) dir = sea + (w - 0.5) * 1.3; // (out over the sea: the chunk's heading to it, nearCoast)
  else if (t === 'palm' || t === 'willow') { // (and a willow leans out over the water below it)
    const gx = ground(x + 1.5, z) - ground(x - 1.5, z), gz = ground(x, z + 1.5) - ground(x, z - 1.5);
    if (Math.hypot(gx, gz) > 0.05) dir = Math.atan2(-gz, -gx) + (w - 0.5) * 1.3;
    // a coconut palm at the very top of the tide leans out further over the water, as the sea undercuts its roots and
    // it grows out toward the open light: up to half as much again on the lowest sand (the four heights above, averaged)
    if (t === 'palm') {
      const h = (ground(x + 1.5, z) + ground(x - 1.5, z) + ground(x, z + 1.5) + ground(x, z - 1.5)) / 4;
      lean *= 1 + 0.5 * Math.min(1, Math.max(0, (2.4 - h) / 1.4));
    }
  }
  return [lean, dir];
}
/* The woods' trees not all bolt upright either, as no real wood is: most stand straight, a few lean a little, each its own
   way (rad at most): the birches most (their groves full of leaning stems), the willows out over the water, the broadleaf
   and jungle trees a touch, the firs hardly at all. Only how each is set down (the hook and the felling follow it):
   nothing more drawn. */
const WOOD_LEAN = { broad: 0.07, birch: 0.13, jungle: 0.05, willow: 0.16, pine: 0.025, spire: 0.02, snowpine: 0.02, snag: 0.24 }; // (a snag: dead on its feet, its roots rotting, leaning more than the living)
const LEANS = new Set(['palm', 'cabbage', 'datepalm', 'pohutukawa', ...Object.keys(WOOD_LEAN)]);
/* Up toward the treeline the firs grow smaller and bent, as they do on a real mountainside (the last ones low, wind-shorn,
   all leaning away from the prevailing west wind): how far into that, 0..1, from where one stands. Only how each is set
   down (smaller: less to draw if anything) */
export function treelineK(t, y) {
  const k = t === 'pine' ? (y - 32) / 16 : t === 'snowpine' ? (y - 50) / 14 : -1;
  return k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
}
const treeSize = (t, rr, y) => (0.75 + rr * 0.6) * (t === 'spire' ? SPIRE.size : 1) * (1 - 0.42 * treelineK(t, y)); // (a tree's own size, shrunk toward the treeline)
/** solid props: [collider radius, scale range [min, span]] before instance scale */
const BIG = new Set(['crag', 'snag', 'cactus', 'organpipe', 'mandacaru', 'bluecolumn', 'stonehead', 'giantbones']); // (what else stands as high as a rope bridge's low ends: kept from under them)
const PROPS = { charred: [0.3, 0.75, 0.6], charred2: [0.3, 0.75, 0.6], charred3: [0.3, 0.75, 0.6], basalt: [0, 0.35, 1.9], crag: [2.0, 0.8, 0.6], snag: [0.3, 0.8, 0.5], stonehead: [2.4, 0.95, 0.25], redrock: [0, 0.6, 1.6], snowrock: [0, 0.6, 1.6], rock: [0, 0.6, 1.6] };
/** [centre height, radius] spheres approximating each tree type, before instance scale */
const OCCLUDERS = {
  pine: [[1.6, 2.1], [3.8, 1.6], [5.9, 1.1], [7.9, 0.6]],
  spire: [[1.9, 1.35], [3.8, 1.05], [5.9, 0.75], [8.2, 0.4]],
  snowpine: [[1.6, 2.1], [3.8, 1.6], [5.9, 1.1], [7.9, 0.6]],
  broad: [[1.2, 0.5], [3.8, 2.0]],
  jungle: [[2, 0.6], [4.5, 0.6], [7.4, 3.0]],
  palm: [[2.5, 0.4], [5.3, 2.4]],
  cabbage: [[1.4, 0.35], [4.0, 1.8]],
  datepalm: [[2.6, 0.45], [6.3, 2.4]],
  pohutukawa: [[1.2, 0.55], [3.8, 2.9]],
  birch: [[1.6, 0.3], [4.9, 1.6]],
  willow: [[1.3, 0.6], [3.6, 2.7]],
};

/** the ground's triangles are the same in every chunk: one index list, shared (read only) by all of them */
const GROUND_INDEX = (() => {
  const n = SEG + 1, idx = new Uint16Array(SEG * SEG * 6);
  let o = 0;
  for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d;
  }
  return idx;
})();

/**
 * Let go of one chunk's dressing of a shared model: its own fade buffer and its own vertex-array state, but not the
 * model's vertex and index buffers. Those are shared by every chunk (and three's geometry dispose would delete them
 * from the graphics card, so every chunk still standing would send the whole tree model up again on the next frame:
 * a stall each time a row of chunks was dropped behind you).
 */
function disposeDressing(m) {
  if (m.userData.shadowBy) m.userData.shadowBy.dispose(); // (its geometry is the lighter one, disposed below)
  for (const g of new Set([m.geometry, ...(m.userData.lod || [])])) {
    for (const name of Object.keys(g.attributes)) if (name !== 'aFade') g.deleteAttribute(name);
    g.setIndex(null);
    g.dispose();
  }
  m.dispose(); // (its per-instance matrices and colours)
}

export class ChunkManager {
  constructor(scene) {
    this.scene = scene;
    this.mat = createTerrainMaterial();
    this.leaMat = null; // (the great meadows' ground, the same way: leaGround)
    this.fireMat = null; // (the burning ring's ground, made when one first comes near it: fireGround)
    this.chunks = new Map();
    this.hookSources = []; // more trees a grapple can bite into, drawn by others (addGrappleSource)
    this.queue = [];
    this.center = '';
    this.job = null; // the chunk being made a slice at a time: { cx, cz, key, it }
    this._dummy = new THREE.Object3D();
    this._col = new THREE.Color();
    this._tmp = [0, 0, 0];
    this._frustum = new THREE.Frustum();
    this._pm = new THREE.Matrix4();
    // which way (and how fast) you are going, in metres a frame, smoothed: chunks one crossing ahead are made early
    this._last = null; this._vx = 0; this._vz = 0;
    this._warm = 0;
    this.budget = touch ? 2.5 : 4; // ms a frame for making chunks
  }

  /** make a chunk now, whole (the start, a jump across the map) */
  build(cx, cz) {
    const it = this._make(cx, cz);
    while (!it.next().done);
  }

  /**
   * A chunk, made in slices: each yield is a fraction of a millisecond of work, so pump() can stop between them when
   * the frame's time is spent and carry on next frame. Same steps and same result as making it in one go; the chunk
   * joins the world (this.chunks, the scene) only at the very end, whole.
   */
  *_make(cx, cz) {
    const n = SEG + 1, W = SEG + 3, hg = new Float32Array(W * W);
    const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3);
    const cl = new Float32Array(n * n * 3), sw = new Float32Array(n * n * 4), dz = new Float32Array(n * n), canopy = new Float32Array(n * n);
    // (gone round the ring of the blossom hills, curl/loop.js: X, Z is the ground it is made of; x0, z0 where it lies as it is drawn)
    const x0 = cx * CHUNK, z0 = cz * CHUNK, lap = lapOf(x0 + CHUNK / 2, z0 + CHUNK / 2), X = x0 - lap * LOOP.Vx, Z = z0 - lap * LOOP.Vz;
    let hmin = 1e9, hmax = -1e9;
    const ss = []; let burns = null, flows = null, leas = null; // (aV: only where the square reaches into the burning ring, volcano.js)
    // one extra ring of samples so normals match across chunk seams
    for (let j = -1; j <= SEG + 1; j++) {
      for (let i = -1; i <= SEG + 1; i++) {
        const s = sample(X + i * STEP, Z + j * STEP);
        hg[(j + 1) * W + i + 1] = s.h;
        if (s.lava > -14) { if (!flows) flows = new Uint8Array(W * W); flows[(j + 1) * W + i + 1] = 1; }
        if (i >= 0 && j >= 0 && i <= SEG && j <= SEG) { const k = j * n + i; ss[k] = s; if (s.fire > 0) { if (!burns) { burns = new Float32Array(n * n * 4); for (let q = 1; q < burns.length; q += 4) burns[q] = -20; } burns[k * 4] = s.fire; burns[k * 4 + 1] = s.lava; burns[k * 4 + 2] = s.dead; burns[k * 4 + 3] = s.crust; } else if (s.lea > 0) { if (!leas) leas = new Float32Array(n * n * 4); leas[k * 4] = s.lea; leas[k * 4 + 1] = leaDaisy(X + i * STEP, Z + j * STEP, s); leas[k * 4 + 2] = s.wind; leas[k * 4 + 3] = leaYellow(X + i * STEP, Z + j * STEP, s); } }
      }
      if ((j & 3) === 3) yield;
    }
    // the cliffs broken up (cliffShape.js): each point of the grid and its ring pushed sideways along the slope's fall,
    // on steep ground only; the heights stay. The ring's own slope needs one sample past it.
    // (its own arrays: chunks are built a slice at a time, side by side, so nothing shared between them)
    const dg = new Float32Array(W * W * 2), cav = new Float32Array(n * n), push = new Float32Array(W * W);
    let anySteep = false;
    const hAt = (i, j) => (i >= -1 && j >= -1 && i <= SEG + 1 && j <= SEG + 1 ? hg[(j + 1) * W + i + 1] : sample(X + i * STEP, Z + j * STEP).h);
    for (let j = -1; j <= SEG + 1; j++) for (let i = -1; i <= SEG + 1; i++) {
      const a = (j + 1) * W + i + 1;
      const gx = (hAt(i + 1, j) - hAt(i - 1, j)) / (2 * STEP), gz = (hAt(i, j + 1) - hAt(i, j - 1)) / (2 * STEP);
      const sl = Math.hypot(gx, gz), st = steepness(sl);
      const d = st > 0 && !leas && !(flows && flows[a]) ? cliffPush(X + i * STEP, hg[a], Z + j * STEP, st) : 0;
      push[a] = d;
      dg[a * 2] = d ? (-gx / sl) * d : 0; dg[a * 2 + 1] = d ? (-gz / sl) * d : 0; // (downhill: out into the open air)
      if (d) anySteep = true;
    }
    const tmp = this._tmp;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i, s = ss[k], x = X + i * STEP, z = Z + j * STEP, a = (j + 1) * W + i + 1;
        pos[k * 3] = x0 + i * STEP + dg[a * 2]; pos[k * 3 + 1] = s.h; pos[k * 3 + 2] = z0 + j * STEP + dg[a * 2 + 1];
        let nx, ny, nz;
        if (anySteep) { // the normal of the pushed surface: across its neighbours (the ring keeps it the same at the seams)
          const ux = 2 * STEP + dg[(a + 1) * 2] - dg[(a - 1) * 2], uy = hg[a + 1] - hg[a - 1], uz = dg[(a + 1) * 2 + 1] - dg[(a - 1) * 2 + 1];
          const vx = dg[(a + W) * 2] - dg[(a - W) * 2], vy = hg[a + W] - hg[a - W], vz = 2 * STEP + dg[(a + W) * 2 + 1] - dg[(a - W) * 2 + 1];
          nx = vy * uz - vz * uy; ny = vz * ux - vx * uz; nz = vx * uy - vy * ux;
        } else { nx = hg[a - 1] - hg[a + 1]; ny = 2 * STEP; nz = hg[a - W] - hg[a + W]; }
        const l = Math.hypot(nx, ny, nz);
        nor[k * 3] = nx / l; nor[k * 3 + 1] = ny / l; nor[k * 3 + 2] = nz / l;
        // hollows and edges: where the ground (and the push) dips below its neighbours, a hollow (+); stands proud, an edge (−)
        cav[k] = Math.max(-1, Math.min(1, ((hg[a - 1] + hg[a + 1] + hg[a - W] + hg[a + W]) / 4 - hg[a]) * 0.35 + (push[a] - (push[a - 1] + push[a + 1] + push[a - W] + push[a + W]) / 4) * -1.4 - push[a] * 0.18));
        groundColor(s, x, z, tmp);
        cl[k * 3] = tmp[0]; cl[k * 3 + 1] = tmp[1]; cl[k * 3 + 2] = tmp[2];
        splat(s, sw, k * 4);
        sw[k * 4] += standing(s, x, z, sw[k * 4]); // (over 1: the meadow's grass stands here: turf.js, terrainMaterial.js)
        { const d = weights(s)[0], bog = Math.max(s.swamp || 0, s.marsh || 0, s.pond || 0); dz[k] = d > 0.01 ? d : -bog; } // desert (0..1), or a swamp as below 0 (terrainMaterial.js: no surf foam there)
        canopy[k] = s.h > 1 && !(s.bloom > 0.3) ? canopyAt(biome(s), s.h, vnoise(x * 0.0035 + 61, z * 0.0035 - 14)) : 0; // (how much crown is overhead: the far forest floor's shade, terrainMaterial.js)
        if (s.h < hmin) hmin = s.h;
        if (s.h > hmax) hmax = s.h;
      }
      if ((j & 7) === 7) yield;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    geo.setAttribute('aW', new THREE.BufferAttribute(sw, 4));
    geo.setAttribute('aD', new THREE.BufferAttribute(dz, 1));
    geo.setAttribute('aC', new THREE.BufferAttribute(cav, 1));
    geo.setAttribute('aS', new THREE.BufferAttribute(canopy, 1));
    geo.setIndex(new THREE.BufferAttribute(GROUND_INDEX, 1));
    geo.computeBoundingSphere();

    const group = new THREE.Group();
    if (burns) geo.setAttribute('aV', new THREE.BufferAttribute(burns, 4));
    if (leas) geo.setAttribute('aL', new THREE.BufferAttribute(leas, 4));
    const ground = new THREE.Mesh(geo, burns ? this.fireGround() : leas ? this.leaGround() : this.mat); ground.name = 'ground'; ground.renderOrder = 800; /* (after all that stands on it: grass, trees and flowers hide much of it, which then need not be painted; before the far land, 850, and the sky) */
    ground.receiveShadow = true;
    group.add(ground);
    yield;
    const veg = { meshes: null, trees: null, solids: null };
    yield* this._vegetation(cx, cz, group, veg, lap, X, Z);
    const { meshes, trees, solids } = veg;

    this.scene.add(group); group.name ||= 'chunk'; // (?perf names it)
    const sphere = new THREE.Sphere(
      new THREE.Vector3(x0 + CHUNK / 2, (hmin + hmax) / 2 + 4, z0 + CHUNK / 2),
      CHUNK * 0.75 + (hmax - hmin) / 2 + 8,
    );
    // the box everything in it stays inside (crowns lean a little over the edge; trees stand tall above the ground)
    const box = { x0: x0 - SHADOW_SPREAD, x1: x0 + CHUNK + SHADOW_SPREAD, z0: z0 - SHADOW_SPREAD, z1: z0 + CHUNK + SHADOW_SPREAD, y0: hmin - 2, y1: hmax + SHADOW_TALL };
    // made ahead of you (beyond the ring you see): kept out of sight until you get there
    const ahead = this._outside(cx, cz);
    if (ahead) group.visible = false;
    this.chunks.set(cx + ',' + cz, { cx, cz, group, geo, sphere, box, meshes, trees, solids, ahead, pushed: anySteep });
  }

  /** the material of the squares that reach into the burning ring */
  leaGround() { return this.leaMat || (this.leaMat = createTerrainMaterial({ lea: true })); }
  fireGround() { return this.fireMat || (this.fireMat = createTerrainMaterial({ fire: true })); }

  *_vegetation(cx, cz, group, out, lap = 0, X = cx * CHUNK, Z = cz * CHUNK) {
    const shoreKind = palmKind(X + 0.5 * CHUNK, Z + 0.5 * CHUNK);
    const seaward = nearCoast(X + 0.5 * CHUNK, Z + 0.5 * CHUNK), coastal = seaward !== null; // (its broadleaf trees pōhutukawa: nearCoast below)
    const lists = {}, gn = CHUNK / VEG_GRID, i0 = Math.floor(X / VEG_GRID), j0 = Math.floor(Z / VEG_GRID), dx = lap * LOOP.Vx, dz = lap * LOOP.Vz, more = lap ? 1 : 0; // (round the ring its cells don't lie on this square's own: one more each way, and what falls outside left out)
    for (let gj = 0; gj < gn + more; gj++) {
      for (let gi = 0; gi < gn + more; gi++) {
        const wi = i0 + gi, wj = j0 + gj;
        const r = hash2(wi * 3 + 1, wj * 7 + 2);
        if (r > 0.82) continue;
        const x = (wi + hash2(wi, wj * 5 + 9)) * VEG_GRID, z = (wj + hash2(wi * 11 + 3, wj)) * VEG_GRID;
        if (lap && (x < X || x >= X + CHUNK || z < Z || z >= Z + CHUNK)) continue;
        const s = sample(x, z), b = biome(s);
        // landmarks: a rare colossal stone head somewhere in the dunes
        if (s.wet) continue; // (nothing grows in an oasis's water)
        if (b === 'desert' && archClear(x, z)) continue; // (nor inside a rock arch: arches.js)
        let t = s.lea > 0.3 ? (firAt(x, z) ? 'spire' : null) // the great meadows: nothing but their firs (greatMeadows.js)
          : b === 'desert' && hash2(wi * 13 + 5, wj * 29 + 1) < 0.00005 && s.h < 30 ? 'stonehead'
          : b === 'desert' && hash2(wi * 17 + 3, wj * 19 - 7) < 0.00003 && !s.oasis ? 'giantbones' // the bones of something enormous, half buried in the sand
          : b === 'sea' ? (shoreRockHere(x, z, s.h, wi, wj) ? 'rock' : lilyHere(x, z, s.h, wi, wj) ? 'lilies' : null) // boulders in the shallows of rocky shores (no sea stacks: jehoon, Dec 24, "기둥은 지우자")
          : s.oasis > 0.12 && b === 'desert' ? (r < 0.26 * s.oasis ? 'datepalm' : r < 0.26 * s.oasis + 0.1 ? 'bush' : s.oasis < 0.7 && r > 0.66 ? 'redrock' : null) // an oasis's bank: date palms round the water, some scrub, red stones along its rim (oasis.js)
          : b === 'volcano' ? pickBurnt(r, hash2(wi * 5 - 3, wj * 11 + 1), s, burntWood(x, z))
          : b === 'desert' ? pickDesert(r, cactusGrove(x, z), rockyPatch(x, z), vnoise(x * 0.0035 + 61, z * 0.0035 - 14), s.dune || 0) // saguaros in groves, scrub only by the rocks, the great dunes bare (desertFields.js)
          : pickVegetation(b, r, s.h, vnoise(x * 0.0035 + 61, z * 0.0035 - 14), b === 'mountain' && s.h > 48 ? weights(s)[0] : 0); // stand: which kind of wood grows here; dry: a desert's high ground
        if (!t) continue;
        if (t === 'cactus') t = cactusKind(x, z, hash2(wi * 7 + 19, wj * 13 - 6), hash2(wi + 77, wj - 31));
        if (t === 'palm' && b === 'beach') t = shoreKind; // (one kind of palm to a chunk: palmKind above)
        else if (t === 'broad' && coastal) t = 'pohutukawa'; // (every one in the chunk, whatever wood it stands in: one pair of meshes)
        else if (t === 'bush' && coastal) t = 'flax'; // (and its bushes harakeke, the coasts' flax: one mesh, as the bushes were)
        // autumn ground grows its own trees (seasons.js): the summer ones (and the mossy rocks) give way
        if (t !== 'stonehead' && autumnAt(x, z) > hash2(wi * 5 + 1, wj * 3 - 7)) continue;
        if (s.bloom > 0.05 + hash2(wi * 9 - 2, wj * 7 + 4) * 0.5) continue; // the blossom hills grow their own cherries, flowers and stones (wonderFlora.js)
        if (wonderClear(x, z) > hash2(wi * 7 - 5, wj * 11 + 3) * 1.15) continue; // the open ground round the great falls (wonders.js)
        if (beaconClear(x, z) < CLEAR) continue; // the hilltop round a beacon kept open (beacons.js)
        if (museumClear(x, z)) continue; // the museum's ground: nothing through its floor or on its steps (museum.js)
        { const br = bridgeClear(x, z, s.h); if (br > 1 || (br && (TALL.has(t) || BIG.has(t)))) continue; } // (nor up through a rope bridge, or in the way onto it: bridgeSites.js)
        if (onBankWay(x, z, TALL.has(t) || BIG.has(t) ? 2 : -0.8)) continue; // (nor in the way up out of a gorge by a plaza: bankWays.js)
        if (crossingAside(x, z) < (TALL.has(t) || BIG.has(t) ? 3.6 : 0.6)) continue; // (nor on the path to a bridge there: plazaCrossings.js)
        if (treasureClear(x, z, 2.6)) continue; // (nor through a treasure's hiding place: treasureSpots.js)
        if (t !== 'rock' && floraGround(x, z) > hash2(wi * 3 - 9, wj * 5 + 7)) continue; // the falls' riverside wood grows here instead (wonderFlora.js)
        if (HUNT_THIN[b] && TALL.has(t) && hash2(wi * 17 + 4, wj * 23 - 9) < HUNT_THIN[b] * huntDepth(x, z)) continue; // the hunting grounds' woods, thinned (vegetation.js)
        // winter: the woods stand as snowy firs (fewer of them), the rocks wear snow, the undergrowth sleeps; the
        // desert's own things stay as they are
        const wa = winterAt(x, z);
        if (wa > 0.3) {
          if (WINTER_KIND[t]) { if (hash2(wi * 11 - 3, wj * 7 + 5) < 0.3 * wa) continue; t = WINTER_KIND[t]; }
          else if (WINTER_SLEEP.has(t) && wa > hash2(wi * 3 + 8, wj * 13 - 2)) continue;
        }
        if (s.fire > 0.04 && b !== 'volcano') { if (hash2(wi * 21 + 9, wj * 5 - 2) < s.fire * 1.5) continue; if (TALL.has(t) || CACTI.has(t)) t = 'charred2'; } // (the ring's edge: scorched)
        if (t !== 'spire' && onCliff(x, z, s.h)) continue; // nothing on a cliff's face: it is pushed out and drawn in there (cliffShape.js), a rock or a cactus would hang off it or sink in
        let fy = t === 'lilies' ? 0.015 : s.h - 0.15; // (lilies float on the water's surface)
        if (FOOTED[t]) { fy = footY(t, x, z, s.h, hash2(wi + 77, wj - 31)); if (fy === null) continue; } // (big stones and lying wood set down to the ground's low side, or left out where it falls away too steeply)
        if (t === 'spire') fy = firFoot(x, z, s.h); // (on however steep a hillside: greatMeadows.js)
        const rr = hash2(wi + 77, wj - 31); (lists[t] || (lists[t] = [])).push(x + dx, fy, z + dz, s.lea > 0.3 ? firSize(rr) : rr, wi, wj);
      }
      if ((gj & 3) === 3) yield;
    }
    const meshes = [], trees = new Map(), solids = [], dummy = this._dummy, col = this._col;
    if (leaFieldAt(X, Z, CHUNK)) for (const n in LEA_FIELDS) { const T = basinTree(n); if (T.x >= X && T.x < X + CHUNK && T.z >= Z && T.z < Z + CHUNK) solids.push({ x: T.x, z: T.z, r: LONE_R, top: Infinity }); } // (the lone tree in its basin: leaTree.js)
    for (const t in lists) {
      const L = lists[t], cnt = L.length / 6, typeMeshes = [], lite = LOD_ON ? liteParts(t) : null;
      let leans = null;
      if (LEANS.has(t)) { leans = new Float32Array(cnt * 2); for (let q = 0; q < cnt; q++) {
        let [l, d] = palmLean(t, L[q * 6 + 3], L[q * 6], L[q * 6 + 2], (x, z) => sample(x, z).h, seaward);
        const k = treelineK(t, L[q * 6 + 1]); if (k > 0 && k * 0.17 > l) { l = k * 0.17; d = (((L[q * 6 + 3] * 6.17) % 1) - 0.5) * 0.7; } // (bent away from the west wind: toward +x, give or take)
        leans[q * 2] = l; leans[q * 2 + 1] = d;
      } }
      let part = -1;
      for (const [g, mat, tint] of TYPES[t]) {
        part++;
        // per-chunk geometry wrapper: shares the vertex buffers, adds a per-instance fade
        const geo = new THREE.BufferGeometry();
        geo.setIndex(g.index);
        for (const name in g.attributes) geo.setAttribute(name, g.attributes[name]);
        const fade = new THREE.InstancedBufferAttribute(new Float32Array(cnt).fill(1), 1);
        geo.setAttribute('aFade', fade);
        const im = new THREE.InstancedMesh(geo, mat, cnt); im.name = t;
        // the lighter tree for when the chunk is far off (same per-tree fade, so a felled one stays gone in both)
        const lg = lite && lite[part] !== g ? lite[part] : null;
        if (lg) {
          const alt = new THREE.BufferGeometry();
          alt.setIndex(lg.index);
          for (const name in lg.attributes) alt.setAttribute(name, lg.attributes[name]);
          alt.setAttribute('aFade', fade);
          im.userData.lod = [geo, alt];
          // a trunk's shadow (boughs and roots and all) from the lighter trunk, seen only by the sun's shadow cameras: in a
          // shadow map's 8 cm texels the two are the same shape, at a third of the triangles. (Crowns keep their own:
          // the dappled light through the leaves is drawn from every card.)
          if ((lg.index || t === 'spire') && TALL.has(t)) { // (and the giants of the meadows their crowns too: half the cards, so much larger, throw the same shade from thirty metres up)
            const sh = new THREE.InstancedMesh(alt, mat, cnt);
            sh.instanceMatrix = im.instanceMatrix; // (shares the trees' places: a felled one goes from both)
            sh.name = t; sh.frustumCulled = false; sh.layers.set(SHADOW_ONLY); sh.castShadow = false;
            if (mat.userData.depth) sh.customDepthMaterial = mat.userData.depth;
            sh.userData.shadowFor = im; im.userData.shadowBy = sh;
            group.add(sh);
          }
        }
        if (t === 'spire') { im.userData.out = FIR_MELT[2]; im.userData.whole = true; } // (past that its picture stands for it, leaFirs.js; and it keeps every spray and its whole trunk till then, or one would see them go)
        if (LOD_ON && TOUCH && LOW_GROWTH.has(t)) im.userData.low = true;
        im.frustumCulled = false; // culled per chunk instead
        // what it may throw shadows as (cull decides when, see _dress): the wood only close by, ground cover never
        im.userData.shadow = LOW_GROWTH.has(t) || (TOUCH && PHONE_NO_SHADOW.has(t)) ? 'never' : TALL.has(t) ? 'near' : 'always';
        if (LOD_ON && TOUCH && PHONE_CLOSE.has(t)) im.userData.close = true; // (on a phone: only from the chunks right round you)
        im.castShadow = im.userData.shadow !== 'never' && !im.userData.shadowBy;
        if (mat.userData.depth) im.customDepthMaterial = mat.userData.depth; // leaf-shaped shadows
        for (let q = 0; q < cnt; q++) {
          const rr = L[q * 6 + 3], P = PROPS[t], sc = P ? P[1] + rr * P[2] : (CACTI.has(t) ? cactusSize(rr) : treeSize(t, rr, L[q * 6 + 1]));
          dummy.position.set(L[q * 6], L[q * 6 + 1] - (t === 'stonehead' ? 0.6 : 0), L[q * 6 + 2]);
          if (leans) treeTurn(dummy.quaternion, rr, leans[q * 2], leans[q * 2 + 1]); else dummy.rotation.set(0, t === 'driftwood' ? deadYaw(t, L[q * 6], L[q * 6 + 2], rr) : rr * 6.283, 0); // (driftwood along the shore: footing.js)
          if (P && !P[0]) dummy.scale.set(sc * (1 + rr), sc * 0.65, sc); // boulders: squat
          else if (TRUNK_R[t] && !CACTI.has(t)) { const w = sc * treeGirth(rr, t); dummy.scale.set(w, sc * treeStretch(rr, t), w); } // (its own height and girth: forestry.js)
          else if (CACTI.has(t)) { const w = sc * cactusGirth(rr); dummy.scale.set(w, sc, w); }
          else dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          im.setMatrixAt(q, dummy.matrix);
          if (tint) {
            const b = TINT[tint], v = 0.82 + rr * 0.36;
            // and each tree a green of its own, as a real wood is: some a warmer yellow-green, some a cooler blue-green
            // (an instance colour it already had: nothing more drawn; the dry scrub and the palms keep theirs)
            const hue = LEAF_HUE.has(tint) && t !== 'snowpine' ? ((rr * 13.37) % 1) - 0.5 : 0; // (the snowy firs keep their colour: snow tinted yellow or blue looks wrong)
            col.setRGB(b[0] * v * (1 + 0.16 * hue), b[1] * (0.9 + rr * 0.2), b[2] * v * (1 - 0.22 * hue));
            if (t === 'pine') { const k = pineHeightShade(L[q * 6 + 1]); col.setRGB(col.r * k[0], col.g * k[1], col.b * k[2]); } // (up the mountain the firs grow darker)
            if (tint === 'palm') { // each palm its own crown too: most a deeper or a fresher green, one in six gone a sun-tired yellow-green
              const k = palmShade(rr); col.setRGB(col.r * k[0], col.g * k[1], col.b * k[2]);
            }
            im.setColorAt(q, col);
          }
          else if (SMALL_VARY.has(t)) { const k = smallShade(rr, t === 'lilies'); col.setRGB(k[0], k[1], k[2]); im.setColorAt(q, col); }
          else if (BARK_VARY.has(mat) && !STONE_VARY.has(t)) { const k = mat === BIRCH_BARK ? birchShade(rr) : mat === PALM_BARK || mat === DATE_BARK ? palmBarkShade(rr) : barkShade(rr, mat !== TREE_MAT.bark); col.setRGB(k[0], k[1], k[2]); im.setColorAt(q, col); }
          else if (STONE_VARY.has(t)) { // each stone a shade of its own: lighter or darker, a touch warmer or cooler
            const h2 = (rr * 7.31) % 1, v = 0.86 + 0.26 * ((rr * 3.17) % 1), w = (h2 - 0.5) * 0.1;
            col.setRGB(v * (1 + w), v, v * (1 - w * 1.2));
            if (CACTI.has(t)) { const k = cactusShade(rr); col.setRGB(k[0], k[1], k[2]); } // (a grove's cacti not all one green)
            if (t === 'rock' && L[q * 6 + 1] < 0.6) { const wet = Math.min(1, Math.max(0, (0.6 - L[q * 6 + 1]) / 1.2)); col.setRGB(col.r * (1 - 0.3 * wet), col.g * (1 - 0.18 * wet), col.b * (1 - 0.34 * wet)); } // a boulder in the shallows: wet, dark, a film of green weed on it (colour only)
            im.setColorAt(q, col);
          }
        }
        group.add(im);
        meshes.push(im);
        typeMeshes.push(im);
      }
      if (CHOPPABLE.has(t)) {
        for (let q = 0; q < cnt; q++) {
          const rr = L[q * 6 + 3], key = L[q * 6 + 4] + ',' + L[q * 6 + 5];
          const tree = { key, type: t, x: L[q * 6], y: L[q * 6 + 1], z: L[q * 6 + 2], rr, sc: treeSize(t, rr, L[q * 6 + 1]), meshes: typeMeshes, idx: q, hidden: false, busy: false };
          if (leans) { // (a leaning palm: how far its trunk drifts per metre up, for the hook: grapple.js)
            const tl = Math.tan(tree.lean = leans[q * 2]); tree.leanDir = leans[q * 2 + 1];
            tree.lx = tl * Math.cos(tree.leanDir); tree.lz = tl * Math.sin(tree.leanDir);
          }
          if (felled.has(key)) { tree.hidden = true; poseTree(tree, 0, 0, 1, 0); }
          trees.set(key, tree);
          solids.push({ x: tree.x, z: tree.z, r: TRUNK_R[t] * tree.sc * treeGirth(rr, t), top: Infinity, tree });
        }
      } else if (t === 'log' || t === 'stump' || t === 'driftwood' || t === 'charlog' || t === 'snowlog' || t === 'snowstump') { // deadwood: something to step up onto, not walk through
        for (let q = 0; q < cnt; q++) {
          const rr = L[q * 6 + 3], x = L[q * 6], y = L[q * 6 + 1], z = L[q * 6 + 2], sc = 0.75 + rr * 0.6;
          if (t === 'stump' || t === 'snowstump') { solids.push({ x, z, r: 0.5 * sc, top: y + 0.75 * sc }); continue; }
          const a = deadYaw(t, x, z, rr), dx = Math.cos(a), dz = -Math.sin(a); // (the log's length, turned as it was drawn)
          if (t === 'driftwood' || t === 'charlog') { for (const u of [-1.4, -0.2, 1]) solids.push({ x: x + dx * u * sc, z: z + dz * u * sc, r: 0.3 * sc, top: y + 0.5 * sc }); continue; }
          for (const u of [-1.8, -0.6, 0.6, 1.8]) solids.push({ x: x + dx * u * sc, z: z + dz * u * sc, r: 0.42 * sc, top: y + 0.78 * sc });
          solids.push({ x: x + (dx * -3.25 - dz * 0.35) * sc, z: z + (dz * -3.25 + dx * 0.35) * sc, r: 0.5 * sc, top: y + 0.63 * sc }); // (the stump it broke from)
        }
      } else if (CACTI.has(t) || PROPS[t]) {
        for (let q = 0; q < cnt; q++) {
          const rr = L[q * 6 + 3], x = L[q * 6], y = L[q * 6 + 1], z = L[q * 6 + 2], P = PROPS[t];
          if (CACTI.has(t)) solids.push({ x, z, r: TRUNK_R[t] * cactusSize(rr) * cactusGirth(rr), top: Infinity, cactus: { y, h: CACTUS_H[t] * cactusSize(rr) } }); // (a saguaro: the grapple bites into it too)
          else if (P[0]) solids.push({ x, z, r: P[0] * (P[1] + rr * P[2]), top: Infinity }); // pillars and statues
          else {
            const sc = P[1] + rr * P[2];
            if (sc > 0.9) solids.push({ x, z, r: sc * (1 + rr * 0.5) * 0.8, top: y + sc * 0.6 });
          }
        }
      }
      yield;
    }
    out.meshes = meshes; out.trees = trees; out.solids = solids;
  }

  drop(key) {
    const c = this.chunks.get(key);
    this.scene.remove(c.group);
    c.geo.dispose();
    for (const m of c.meshes) disposeDressing(m);
    this.chunks.delete(key);
  }

  /** drop every chunk (and the one half made): the land changed under them (seasons.js), they are made again */
  dropAll() {
    for (const k of [...this.chunks.keys()]) this.drop(k);
    this.job = null; this.queue = []; this.center = '';
  }

  /** chunks beyond the ring round your chunk (made ahead of you, or left behind) */
  _outside(cx, cz) {
    return !!this.center && (Math.abs(cx - this._ccx) > RADIUS || Math.abs(cz - this._ccz) > RADIUS);
  }

  /** queue chunks around (px,pz); sync builds everything immediately */
  update(px, pz, sync = false) {
    if (this._loopV !== LOOP.v) { this._loopV = LOOP.v; if (this.chunks.size || this.job) { // (the ring's seam came, or went: what lies on it is made again)
      for (const [k, c] of this.chunks) if (stale(c.cx * CHUNK, c.cz * CHUNK, (c.cx + 1) * CHUNK, (c.cz + 1) * CHUNK)) { this.drop(k); this.center = ''; }
      if (this.job && stale(this.job.cx * CHUNK, this.job.cz * CHUNK, (this.job.cx + 1) * CHUNK, (this.job.cz + 1) * CHUNK)) { this.job = null; this.center = ''; } } }
    // which way you are going: smoothed metres a frame (a jump of more than a chunk is not a way of going)
    if (this._last && !sync) {
      const dx = px - this._last[0], dz = pz - this._last[1];
      if (Math.abs(dx) < CHUNK && Math.abs(dz) < CHUNK) { this._vx += (dx - this._vx) * 0.1; this._vz += (dz - this._vz) * 0.1; }
    } else { this._vx = this._vz = 0; }
    this._last = [px, pz];
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK), key = ccx + ',' + ccz;
    if (key === this.center && !sync) return;
    this.center = key; this._ccx = ccx; this._ccz = ccz;
    for (const k of [...this.chunks.keys()]) {
      const [a, b] = k.split(',').map(Number);
      if (Math.abs(a - ccx) > RADIUS + 1 || Math.abs(b - ccz) > RADIUS + 1) this.drop(k);
    }
    // a chunk half made that is now out of reach is let go
    if (this.job && (sync || Math.abs(this.job.cx - ccx) > RADIUS + 1 || Math.abs(this.job.cz - ccz) > RADIUS + 1)) this.job = null;
    // nearest first; at the same distance, the ones ahead of you before the ones behind
    const sp = Math.hypot(this._vx, this._vz), hx = sp > 1e-4 ? this._vx / sp : 0, hz = sp > 1e-4 ? this._vz / sp : 0;
    this.queue = [];
    for (let j = -RADIUS; j <= RADIUS; j++) for (let i = -RADIUS; i <= RADIUS; i++) {
      if (!this.chunks.has(ccx + i + ',' + (ccz + j))) this.queue.push([ccx + i, ccz + j, i * i + j * j - (i * hx + j * hz) * 0.5]);
    }
    this.queue.sort((a, b) => a[2] - b[2]);
    if (sync) { for (const q of this.queue) if (!this.chunks.has(q[0] + ',' + q[1])) this.build(q[0], q[1]); this.queue = []; }
  }

  /** the ground round (px, pz) as it truly lies, made ready out of sight while the ring still stands (curl/loop.js): a few slices a frame.
   *  moved: the ring's own lies elsewhere than it, so nothing of it can stay. True once it is all there */
  stage(px, pz, moved, ms) {
    const S = this._stage ||= { chunks: new Map(), job: null, scene: new THREE.Group(), center: 'x' }, cx = Math.floor(px / CHUNK), cz = Math.floor(pz / CHUNK), t0 = performance.now();
    const has = (k, i, j) => S.chunks.has(k) || (!moved && this.chunks.has(k) && !stale(i * CHUNK, j * CHUNK, (i + 1) * CHUNK, (j + 1) * CHUNK));
    do {
      if (!S.job) {
        let q = null, d = 1e9; for (let j = -RADIUS; j <= RADIUS; j++) for (let i = -RADIUS; i <= RADIUS; i++) { const e = i * i + j * j; if (e < d && !has(cx + i + ',' + (cz + j), cx + i, cz + j)) { d = e; q = [cx + i, cz + j]; } }
        if (!q) return true; S.job = this._make(q[0], q[1]);
      }
      const own = [this.chunks, this.scene, this.center]; this.chunks = S.chunks; this.scene = S.scene; this.center = ''; let r; try { r = as(FLAT, () => S.job.next()); } finally { [this.chunks, this.scene, this.center] = own; } if (r.done) S.job = null;
    } while (performance.now() - t0 < ms);
    return false;
  }
  /** and now it is the ground */
  swap(moved) {
    const S = this._stage; this._stage = null; if (!S) return; this._loopV = LOOP.v; this.job = null; this.queue = []; this.center = ''; this._last = null;
    for (const [k, c] of [...this.chunks]) if (moved || S.chunks.has(k) || stale(c.cx * CHUNK, c.cz * CHUNK, (c.cx + 1) * CHUNK, (c.cz + 1) * CHUNK)) this.drop(k);
    for (const [k, c] of S.chunks) { this.chunks.set(k, c); this.scene.add(c.group); }
  }
  unstage() { const S = this._stage; this._stage = null; if (S) for (const c of S.chunks.values()) { c.geo.dispose(); for (const m of c.meshes) disposeDressing(m); } }

  /** the chunks you will need after your next crossing, if you are on the move: those of the rings round the chunks
   *  you may cross into next (east or west, north or south, or the corner between, as you are heading) that aren't
   *  there yet, those you are heading most straight at first. All of them lie within the reach update() keeps. */
  _ahead() {
    const vx = this._vx, vz = this._vz, sp = Math.hypot(vx, vz);
    if (sp < 0.03 || !this._last || !this.center) return null; // under ~2 m/s: nothing to get ahead of
    const ccx = this._ccx, ccz = this._ccz, hx = vx / sp, hz = vz / sp;
    const sx = hx > 0.1 ? 1 : hx < -0.1 ? -1 : 0, sz = hz > 0.1 ? 1 : hz < -0.1 ? -1 : 0;
    let best = null, bd = Infinity;
    for (let j = -R1; j <= R1; j++) for (let i = -R1; i <= R1; i++) {
      // in the ring round one of the chunks next along: east/west, north/south or the corner
      const inRing = (ox, oz) => (ox || oz) && Math.abs(i - ox) <= RADIUS && Math.abs(j - oz) <= RADIUS;
      if (!(inRing(sx, 0) || inRing(0, sz) || inRing(sx, sz))) continue;
      const x = ccx + i, z = ccz + j;
      if (this.chunks.has(x + ',' + z) || (this.job && this.job.cx === x && this.job.cz === z)) continue;
      const d = Math.max(Math.abs(i), Math.abs(j)) * 4 + (i * i + j * j) * 0.01 - (i * hx + j * hz);
      if (d < bd) { bd = d; best = [x, z]; }
    }
    return best;
  }

  /** make queued chunks a slice at a time while the frame's time allows (a phone ~2.5 ms, a computer ~4 ms; a little
   *  more while a whole row is still missing), and at least one slice a frame; no more than perFrame chunks finished
   *  a frame. Once the ring round you is whole, the time left goes to the chunks ahead of you, so a crossing finds
   *  them already made. */
  pump(perFrame = 2) {
    const behind = this.queue.length > 2 * RADIUS + 1;
    const t0 = performance.now(), budget = this.budget * (behind ? 1.25 : 1);
    let done = 0, first = true;
    while (done < perFrame) {
      if (!first && performance.now() - t0 > budget) break;
      if (!this.job) {
        let q = null;
        while (this.queue.length) { const c = this.queue.shift(); if (!this.chunks.has(c[0] + ',' + c[1])) { q = c; break; } }
        if (!q) {
          q = this._ahead();
          if (!q || done > 0) break; // (ahead: only on a frame with nothing else made)
        }
        this.job = { cx: q[0], cz: q[1], it: this._make(q[0], q[1]) };
      }
      first = false;
      if (this.job.it.next().done) { this.job = null; done++; }
    }
  }

  /**
   * Every kind of tree, bush and rock, built once out of sight so its shaders are ready before the first wood of
   * that kind comes into view (from a glider, a whole new kind of forest can come in at once). First the programs
   * for drawing them (compileFor, in the background where the browser can), then one copy of each stands for a few
   * frames far under the ground, so the programs that draw their shadows get built too. Call once a frame until
   * it is done; target: the render target the world is drawn into (post.js).
   */
  warm(renderer, camera, target = null) {
    if (this._warm === 0) {
      this._warm = 1;
      const g = new THREE.Group(), dummy = this._dummy, col = this._col.setRGB(1, 1, 1), made = new Set();
      dummy.position.set(camera.position.x, camera.position.y - 4000, camera.position.z); // under the ground, past every far plane
      dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
      for (const t in TYPES) {
        for (const [geo, mat, tint0] of TYPES[t]) {
          const tint = tint0 || STONE_VARY.has(t) || SMALL_VARY.has(t) || (BARK_VARY.has(mat) && t !== 'pine' && t !== 'snowpine'); // (a stone's own shade is an instance colour too: its own program; the bark both ways: the trunks and logs with a colour, the models that wear the oaks' bark (glb.js) without, warmed here by the pine's)
          const id = mat.uuid + (tint ? '+c' : '');
          if (made.has(id)) continue; // the same material with or without instance colours: one program each
          made.add(id);
          const wrap = new THREE.BufferGeometry(); // as a chunk dresses it: the shared buffers plus a fade
          wrap.setIndex(geo.index);
          for (const name in geo.attributes) wrap.setAttribute(name, geo.attributes[name]);
          wrap.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(1).fill(1), 1));
          const im = new THREE.InstancedMesh(wrap, mat, 1);
          im.frustumCulled = false;
          im.castShadow = true;
          if (mat.userData.depth) im.customDepthMaterial = mat.userData.depth;
          im.setMatrixAt(0, dummy.matrix);
          if (tint) im.setColorAt(0, col);
          g.add(im);
        }
      }
      this._warmGroup = g;
      const next = () => { this._warm = 2; this._warmFrames = 3; };
      compileFor(renderer, g, camera, this.scene, target).then(next, next);
      return;
    }
    if (this._warm === 2) {
      if (!this._warmGroup.parent) this.scene.add(this._warmGroup);
      else if (--this._warmFrames <= 0) {
        this.scene.remove(this._warmGroup);
        for (const m of this._warmGroup.children) disposeDressing(m);
        this._warmGroup = null;
        this._warm = 3;
      }
    }
  }

  /** solid colliders within ~4 m of (px,pz), written into out */
  /**
   * The ground's height as it is drawn here, where a cliff's face has been pushed sideways (cliffShape.js): the
   * pushed triangles over (x, z), the highest of them. null where nothing is pushed (then the ground is just as
   * world.js samples it) or the chunk isn't built. So one stands on the rock one sees, not inside it.
   */
  groundAt(x, z) {
    x += LOOP.dx; z += LOOP.dz; // (asked by true places, here and in all that follows; the squares lie as they are drawn: curl/loop.js)
    let best = -Infinity;
    const R = 4; // m: the most a face is pushed (PUSH_MAX), and a little over
    const c0 = Math.floor((x - R) / CHUNK), c1 = Math.floor((x + R) / CHUNK), d0 = Math.floor((z - R) / CHUNK), d1 = Math.floor((z + R) / CHUNK);
    for (let cz = d0; cz <= d1; cz++) for (let cx = c0; cx <= c1; cx++) {
      const c = this.chunks.get(cx + ',' + cz);
      if (!c || !c.pushed) continue;
      const p = c.geo.attributes.position.array, n = SEG + 1, x0 = cx * CHUNK, z0 = cz * CHUNK;
      const fi = Math.floor((x - x0) / STEP), fj = Math.floor((z - z0) / STEP);
      for (let j = Math.max(0, fj - 3); j <= Math.min(SEG - 1, fj + 3); j++) for (let i = Math.max(0, fi - 3); i <= Math.min(SEG - 1, fi + 3); i++) {
        const a = j * n + i, b = a + 1, cc = a + n, d = cc + 1;
        for (let t = 0; t < 2; t++) {
          const A = (t ? b : a) * 3, B = cc * 3, C = (t ? d : b) * 3; // (the grid's two triangles: a c b, b c d)
          const ax = p[A], az = p[A + 2], bx = p[B] - ax, bz = p[B + 2] - az, ex = p[C] - ax, ez = p[C + 2] - az, px = x - ax, pz = z - az;
          const den = bx * ez - ex * bz;
          if (Math.abs(den) < 1e-9) continue;
          const u = (px * ez - ex * pz) / den, v = (bx * pz - px * bz) / den;
          if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
          const y = p[A + 1] + u * (p[B + 1] - p[A + 1]) + v * (p[C + 1] - p[A + 1]);
          if (y > best) best = y;
        }
      }
    }
    return best === -Infinity ? null : best;
  }

  solidsNear(px, pz, out) {
    out.length = 0; const { dx, dz } = LOOP; px += dx; pz += dz;
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const s of c.solids) {
        if (s.tree && s.tree.hidden) continue;
        if (Math.abs(s.x - px) < 4 && Math.abs(s.z - pz) < 4) out.push(dx || dz ? { ...s, x: s.x - dx, z: s.z - dz } : s);
      }
    }
    return out;
  }

  /** what a paraglider can fly into near (px, pz), as upright cylinders { x, z, r, y0, y1, leafy } in world height:
   *  a tree's trunk and its crown (the OCCLUDERS spheres, a little inside the leaves), rocks and pillars up to their
   *  tops (an unknown top: 4.5 m above the ground). Written into out. */
  obstaclesNear(px, pz, out, reach = 9) {
    out.length = 0; px += LOOP.dx; pz += LOOP.dz;
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const s of c.solids) {
        if (Math.abs(s.x - px) > reach || Math.abs(s.z - pz) > reach) continue;
        const t = s.tree;
        if (t) {
          if (t.hidden) continue;
          const parts = OCCLUDERS[t.type];
          const top = parts ? Math.max(...parts.map(([h, r]) => h + r)) * t.sc : 6 * t.sc;
          out.push({ x: s.x, z: s.z, r: s.r, y0: t.y - 1, y1: t.y + top * 0.9, leafy: false }); // the trunk, up through the crown
          if (parts) for (const [h, r] of parts) if (r > 0.7) out.push({ x: s.x, z: s.z, r: r * t.sc * 0.75, y0: t.y + (h - r * 0.7) * t.sc, y1: t.y + (h + r * 0.7) * t.sc, leafy: true });
        } else {
          const g = sample(s.x - LOOP.dx, s.z - LOOP.dz).h;
          out.push({ x: s.x, z: s.z, r: s.r, y0: g - 1, y1: s.top < Infinity ? s.top : g + 4.5, leafy: false });
        }
      }
    }
    if (LOOP.lap) for (const o of out) { o.x -= LOOP.dx; o.z -= LOOP.dz; }
    return out;
  }

  /** these types have other shapes now (plantModels.js): the ones that stand put them on where they are */
  refit(types) {
    const again = new Set(types);
    for (const c of this.chunks.values()) {
      const part = {}, bare = (g, was) => { const n = new THREE.BufferGeometry(); n.setIndex(g.index); for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); n.setAttribute('aFade', was.attributes.aFade); return n; };
      for (const im of c.meshes) {
        if (!again.has(im.name)) continue;
        const t = im.name, i = (part[t] = (part[t] ?? -1) + 1), [g, mat] = TYPES[t][i], lite = LOD_ON ? liteParts(t) : null, lg = lite && lite[i] !== g ? lite[i] : null, old = new Set([im.geometry, ...(im.userData.lod || [])]), far = !!im.userData.lod && im.geometry === im.userData.lod[1];
        const near = bare(g, im.geometry), alt = lg ? bare(lg, im.geometry) : near;
        im.userData.lod = lg ? [near, alt] : undefined; im.geometry = far ? alt : near; im.material = mat; im.customDepthMaterial = mat.userData.depth;
        if (im.userData.shadowBy) { im.userData.shadowBy.geometry = alt; im.userData.shadowBy.material = mat; }
        for (const o of old) { for (const k of Object.keys(o.attributes)) o.deleteAttribute(k); o.setIndex(null); o.dispose(); }
      }
    }
  }

  /** standing trees within r of (px, pz) a grapple can bite into: { x, z, y (its foot), top (its height, m), r (its
   *  trunk) }, written into out */
  grappleTrees(px, pz, r, out = []) {
    out.length = 0; px += LOOP.dx; pz += LOOP.dz;
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK), n = Math.ceil(r / CHUNK);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const t of c.trees.values()) {
        if (t.hidden || t.busy) continue;
        const dx = t.x - px, dz = t.z - pz;
        if (dx * dx + dz * dz > r * r) continue;
        const parts = OCCLUDERS[t.type];
        const top = (parts ? Math.max(...parts.map(([h, rr]) => h + rr)) : 6) * t.sc;
        out.push({ x: t.x, z: t.z, y: t.y, top, r: (TRUNK_R[t.type] || 0.3) * t.sc, key: t.key, lx: t.lx, lz: t.lz });
      }
      for (const s of c.solids) { // the desert's saguaros hold a hook as well as a tree does
        if (!s.cactus) continue;
        const dx = s.x - px, dz = s.z - pz;
        if (dx * dx + dz * dz > r * r) continue;
        out.push({ x: s.x, z: s.z, y: s.cactus.y, top: s.cactus.h, r: s.r, key: 'cactus:' + Math.round(s.x) + ',' + Math.round(s.z) });
      }
    }
    for (const f of this.hookSources) f(px, pz, r, out); // the walks' metasequoias and maples, the swamps' cypresses…
    if (LOOP.lap) for (let i = 0; i < out.length; i++) out[i] = { ...out[i], x: out[i].x - LOOP.dx, z: out[i].z - LOOP.dz };
    return out;
  }
  /** f(px, pz, r, out): pushes more trees within r into out, as grappleTrees does (seasons.js, wonderFlora.js) */
  addGrappleSource(f) { this.hookSources.push(f); }

  /** hide (and clear a way through) every tree within r of a point — a mine is dug where nothing grows */
  hideTreesNear(px, pz, r) {
    px += LOOP.dx; pz += LOOP.dz;
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const t of c.trees.values()) {
        if (t.hidden) continue;
        if ((t.x - px) ** 2 + (t.z - pz) ** 2 > r * r) continue;
        t.hidden = true;
        poseTree(t, 0, 0, 1, 0);
      }
    }
  }

  /** the bushes, ferns, flowers and small stones within r of a point put away (a house stands there: homes.js), kept to
   *  be put back by plantsBack. Once a chunk (key: whose), so it may be asked again and again as chunks come in. */
  plantsAway(key, px, pz, r) {
    px += LOOP.dx; pz += LOOP.dz;
    const c0 = Math.floor((px - r) / CHUNK), c1 = Math.floor((px + r) / CHUNK), d0 = Math.floor((pz - r) / CHUNK), d1 = Math.floor((pz + r) / CHUNK), m4 = this._dummy.matrix;
    for (let cz = d0; cz <= d1; cz++) for (let cx = c0; cx <= c1; cx++) {
      const c = this.chunks.get(cx + ',' + cz);
      if (!c || (c.away && c.away.has(key))) continue;
      const gone = [];
      for (const m of c.meshes) {
        if (CHOPPABLE.has(m.name)) continue; // (trees are felled: hideTreesNear)
        let hit = false;
        for (let i = 0; i < m.count; i++) {
          m.getMatrixAt(i, m4);
          const e = m4.elements;
          if ((e[12] - px) ** 2 + (e[14] - pz) ** 2 > r * r) continue;
          gone.push([m, i, m4.clone()]); hit = true;
          for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[k] = 0;
          m.setMatrixAt(i, m4);
        }
        if (hit) m.instanceMatrix.needsUpdate = true;
      }
      (c.away || (c.away = new Map())).set(key, gone);
    }
  }
  plantsBack(key) {
    for (const c of this.chunks.values()) {
      const gone = c.away && c.away.get(key);
      if (!gone) continue;
      for (const [m, i, mat] of gone) { m.setMatrixAt(i, mat); m.instanceMatrix.needsUpdate = true; }
      c.away.delete(key);
    }
  }
  /** a stone, a cactus or the like (nothing one can fell) standing within r of a point? (flora: the laid-out plants
   *  make way for a house by themselves: wonderFlora.js) */
  stoneWithin(px, pz, r) {
    px += LOOP.dx; pz += LOOP.dz;
    const c0 = Math.floor((px - r - 3) / CHUNK), c1 = Math.floor((px + r + 3) / CHUNK), d0 = Math.floor((pz - r - 3) / CHUNK), d1 = Math.floor((pz + r + 3) / CHUNK);
    for (let cz = d0; cz <= d1; cz++) for (let cx = c0; cx <= c1; cx++) {
      const c = this.chunks.get(cx + ',' + cz);
      if (c) for (const s of c.solids) if (!s.tree && !s.flora && Math.hypot(s.x - px, s.z - pz) < r + s.r) return true;
    }
    return false;
  }

  /** every standing tree within r of a point (a plot to be cleared before a house goes up), written into out */
  treesWithin(px, pz, r, out = []) {
    out.length = 0; if (LOOP.lap) return out; // (round the ring: no felling)
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK), n = Math.ceil(r / CHUNK);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const t of c.trees.values()) {
        if (t.hidden) continue;
        if ((t.x - px) ** 2 + (t.z - pz) ** 2 <= r * r) out.push(t);
      }
    }
    return out;
  }

  /** tree record by key "wi,wj", if its chunk is loaded */
  treeAt(key) {
    const [wi, wj] = key.split(',').map(Number), gn = CHUNK / VEG_GRID;
    const c = this.chunks.get(Math.floor(wi / gn) + ',' + Math.floor(wj / gn));
    return c ? c.trees.get(key) : null;
  }

  /** closest standing tree within maxD of (px,pz) */
  nearestTree(px, pz, maxD) {
    if (LOOP.lap) return null;
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    let best = null, bd = maxD * maxD;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const t of c.trees.values()) {
        if (t.hidden || t.busy) continue;
        const d = (t.x - px) ** 2 + (t.z - pz) ** 2;
        if (d < bd) { bd = d; best = t; }
      }
    }
    return best;
  }

  /**
   * Trees whose crown or trunk (rough spheres per type) the segment a→b passes through.
   * Used to dissolve trees standing between the camera and the hero.
   */
  treesOnSegment(ax, ay, az, bx, by, bz, out) {
    ax += LOOP.dx; bx += LOOP.dx; az += LOOP.dz; bz += LOOP.dz;
    const dx = bx - ax, dy = by - ay, dz = bz - az, len2 = dx * dx + dy * dy + dz * dz;
    const ccx = Math.floor(ax / CHUNK), ccz = Math.floor(az / CHUNK);
    out.clear();
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const t of c.trees.values()) {
        if (t.hidden) continue;
        if (Math.abs(t.x - ax) > 16 || Math.abs(t.z - az) > 16) continue;
        for (const [cy, r] of OCCLUDERS[t.type]) {
          const ox = t.x - ax, oy = t.y + cy * t.sc - ay, oz = t.z - az, rr = r * t.sc + 0.3;
          const proj = Math.min(1, Math.max(0, (ox * dx + oy * dy + oz * dz) / len2));
          if (proj <= 0.02) continue;
          const px = ox - dx * proj, py = oy - dy * proj, pz = oz - dz * proj;
          if (px * px + py * py + pz * pz < rr * rr) { out.add(t); break; }
        }
      }
    }
    return out;
  }

  /** hide chunks outside the view, but keep nearby ones so they still cast shadows into it */
  /** box: the sun's shadow box (sky.js shadowBox) — a chunk whose footprint seen from the sun misses it can't throw
   *  a shadow into it, so its plants stay out of the shadow maps (each one is drawn there twice over otherwise) */
  /** farCut: chunks wholly further off than this (m) are not drawn (beyond the fog they would only be fog) */
  cull(camera, px, pz, box = null, farCut = Infinity) {
    this._pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._pm);
    let shown = false;
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    for (const c of this.chunks.values()) {
      // made ahead of you: out of sight until you reach it; then into view one a frame (each one's buffers go up to
      // the graphics card the first time it is drawn, so a whole row of them coming in at once would stall a frame)
      if (c.ahead) {
        if (shown || this._outside(c.cx, c.cz)) { c.group.visible = false; continue; }
        c.ahead = false; shown = true;
      }
      const dx = c.sphere.center.x - px, dz = c.sphere.center.z - pz;
      const dist = Math.hypot(dx, dz);
      c.cut = dist - c.sphere.radius >= farCut; // (not drawn at all, so the far land stands in for it: farland.js)
      c.group.visible = !c.cut && (this._frustum.intersectsSphere(c.sphere) || dist < c.sphere.radius + 60);
      let cast = true;
      if (box && c.group.visible) {
        // the chunk's box seen from the sun: its eight corners on the shadow map's two axes
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        const b = c.box, f = box.focus, lx = box.lx, ly = box.ly;
        for (let k = 0; k < 8; k++) {
          const x = (k & 1 ? b.x1 : b.x0) - f.x, y = (k & 2 ? b.y1 : b.y0) - f.y, z = (k & 4 ? b.z1 : b.z0) - f.z;
          const u = x * lx.x + y * lx.y + z * lx.z, v = x * ly.x + y * ly.y + z * ly.z;
          if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
        }
        const e = box.ext + 2;
        cast = u1 > -e && u0 < e && v1 > -e && v0 < e;
      }
      // far off (from the eye): the lighter trees, and on a phone no ground cover
      const far = LOD_ON && Math.hypot(c.sphere.center.x - camera.position.x, c.sphere.center.y - camera.position.y, c.sphere.center.z - camera.position.z) - c.sphere.radius > LOD_FAR;
      if (far !== c.far) {
        c.far = far;
        for (const m of c.meshes) {
          if (m.userData.lod && !m.userData.whole) m.geometry = m.userData.lod[far ? 1 : 0];
          if (m.userData.low) m.visible = !far && (!m.userData.close || c.close);
        }
      }
      const close = LOD_ON && TOUCH && Math.hypot(c.sphere.center.x - camera.position.x, c.sphere.center.y - camera.position.y, c.sphere.center.z - camera.position.z) - c.sphere.radius < CLOSE;
      if (close !== c.close) { c.close = close; for (const m of c.meshes) if (m.userData.close) m.visible = !c.far && close; }
      //(the nearest first: they hide the rest, and what is hidden costs nothing)
      if (c.firs !== undefined || c.meshes.length !== c.firsN) { c.firsN = c.meshes.length; c.firs = c.meshes.some((m) => m.userData.out) ? 1 : undefined; if (c.firs) { const d = Math.hypot(c.sphere.center.x - camera.position.x, c.sphere.center.y - camera.position.y, c.sphere.center.z - camera.position.z) - c.sphere.radius; for (const m of c.meshes) if (m.userData.out) { m.visible = d < m.userData.out; m.renderOrder = 0.1 + Math.max(0, d) * 0.001; } } }
      const near = Math.abs(c.cx - ccx) <= NEAR && Math.abs(c.cz - ccz) <= NEAR;
      if (cast !== c.cast || near !== c.near) { c.cast = cast; c.near = near; this._dress(c); }
      // a chunk kept for its shadows only (beside or behind you, out of the view): its meshes stay out of the picture
      // (layer 0) and in the sun's shadow maps alone (SHADOW_ONLY), as it is not seen anyway — nothing changes on
      // screen, but its trees are no longer sent through the picture's pass for nothing
      const seen = c.group.visible && this._frustum.intersectsSphere(c.sphere);
      if (seen !== c.seen || c.meshes.length !== c.seenN) {
        c.seen = seen; c.seenN = c.meshes.length;
        for (const m of c.meshes) {
          if (m.userData.shadowFor) continue; // (a trunk's shadow copy is shadow-only anyway)
          if (seen) { m.layers.enable(0); m.layers.disable(SHADOW_ONLY); } else { m.layers.disable(0); m.layers.enable(SHADOW_ONLY); }
        }
      }
    }
  }

  /** which of a chunk's plants go into the shadow maps: none outside the sun's box; inside it the rocks and the
   *  like always, the tall wood only from chunks near you, ground cover never */
  _dress(c) {
    for (const m of c.meshes) {
      const s = m.userData.shadow, cast = c.cast && s !== 'never' && (s !== 'near' || c.near);
      if (m.userData.shadowBy) { m.castShadow = false; m.userData.shadowBy.castShadow = cast; } // (its lighter copy casts it)
      else m.castShadow = cast;
    }
  }
}
