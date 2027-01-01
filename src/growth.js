// Where everything that grows stands, on any square of ground, worked out from the land alone: the same trees in the same places
// whoever asks. chunks.js plants the real ones by it round you; farWoodWorker.js, off the main thread, the pictures of those very
// trees out to the horizon (farWood.js). No three.js and no page here.
import { hash2, vnoise } from './noise.js';
import { sample, biome, weights, autumnAt, winterAt } from './world.js';
import { LOOP } from './curl/loop.js';
import { archClear } from './arches.js';
import { bridgeClear } from './bridgeSites.js';
import { FOOTED, footY } from './footing.js';
import { wonderClear, floraGround } from './wonders.js';
import { beaconClear, CLEAR } from './beacons.js';
import { museumClear } from './museum.js';
import { treasureClear } from './treasureSpots.js';
import { onCliff } from './cliffShape.js';
import { onBankWay } from './bankWays.js';
import { crossingAside } from './plazaCrossings.js';
import { cactusGrove, rockyPatch } from './desertFields.js';
import { huntDepth } from './zones.js';
import { TALL, HUNT_THIN, pickVegetation, pickDesert, pickBurnt, cactusKind } from './vegPick.js';
import { firAt, firSize, firFoot, SPIRE_SIZE } from './greatMeadows.js';
import { CHUNK } from './reach.js';

export const VEG_GRID = 4; // m: a plant to a cell, at most
// what grows in winter in place of each summer thing (chunks below)
const WINTER_KIND = { pine: 'snowpine', broad: 'snowpine', pohutukawa: 'snowpine', birch: 'snowpine', willow: 'snowpine', jungle: 'snowpine', rock: 'snowrock', log: 'snowlog', stump: 'snowstump' }; // (deadwood under snow, not green with moss)
const WINTER_SLEEP = new Set(['bush', 'flax', 'fern', 'bigleaf', 'palm', 'cabbage', 'datepalm', 'mushrooms', 'agarics', 'lilies']);
export const CACTI = new Set(['cactus', 'organpipe', 'mandacaru', 'bluecolumn']); // (the saguaro and its neighbours: plantModels.js)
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
export const LEANS = new Set(['palm', 'cabbage', 'datepalm', 'pohutukawa', ...Object.keys(WOOD_LEAN)]);
/* Up toward the treeline the firs grow smaller and bent, as they do on a real mountainside (the last ones low, wind-shorn,
   all leaning away from the prevailing west wind): how far into that, 0..1, from where one stands. Only how each is set
   down (smaller: less to draw if anything) */
export function treelineK(t, y) {
  const k = t === 'pine' ? (y - 32) / 16 : t === 'snowpine' ? (y - 50) / 14 : -1;
  return k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
}
export const treeSize = (t, rr, y) => (0.75 + rr * 0.6) * (t === 'spire' ? SPIRE_SIZE : 1) * (1 - 0.42 * treelineK(t, y)); // (a tree's own size, shrunk toward the treeline)
const BIG = new Set(['crag', 'snag', 'cactus', 'organpipe', 'mandacaru', 'bluecolumn', 'stonehead', 'giantbones']); // (what else stands as high as a rope bridge's low ends: kept from under them)

/** all that grows on one square of ground, kind by kind: x, y (its foot), z, a number of its own (0..1), and its cell, six to a plant.
 *  A generator: a row of cells at a time. tall: only the tall wood (farWoodWorker.js), the rest not even looked at */
export function* grow(cx, cz, lap = 0, X = cx * CHUNK, Z = cz * CHUNK, tall = false) {
    const shoreKind = palmKind(X + 0.5 * CHUNK, Z + 0.5 * CHUNK);
    const seaward = nearCoast(X + 0.5 * CHUNK, Z + 0.5 * CHUNK), coastal = seaward !== null; // (its broadleaf trees pōhutukawa: nearCoast below)
    const lists = {}, gn = CHUNK / VEG_GRID, i0 = Math.floor(X / VEG_GRID), j0 = Math.floor(Z / VEG_GRID), dx = lap * LOOP.Vx, dz = lap * LOOP.Vz, more = lap ? 1 : 0; // (round the ring its cells don't lie on this square's own: one more each way, and what falls outside left out)
    for (let gj = 0; gj < gn + more; gj++) {
      for (let gi = 0; gi < gn + more; gi++) {
        const wi = i0 + gi, wj = j0 + gj;
        const r = hash2(wi * 3 + 1, wj * 7 + 2);
        if (r > 0.82) continue;
        if (tall && r > 0.57) continue; // (no tall tree is ever picked by so high a throw: vegPick.js; but the great meadows' firs, whose pictures are their own: leaFirs.js)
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
        if (!t || (tall && !TALL.has(t))) continue;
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
    return { lists, seaward };
}
