// What grows where, by the land's kind and a throw of the dice: kept apart from the models (vegetation.js), so it can be asked
// without a page (growth.js, and the worker that lays the far woods: farWoodWorker.js).
import { vnoise } from './noise.js';

/** per-instance colour variation; leaf colour itself comes from the textures */
export const TINT = {
  pine: [0.95, 1, 0.95], spire: [0.6, 0.72, 0.64], broad: [1, 1, 0.95], jungle: [0.95, 1, 0.95],
  bush: [1, 1, 0.95], palm: [1, 1, 0.95], birch: [1.02, 1, 0.92], willow: [1, 1, 0.92],
  dry: [1.2, 0.86, 0.5], fern: [0.95, 1.05, 0.9], bigleaf: [1, 1.05, 0.95],
};

/** the tall wood: throws shadows only from chunks close to you (chunks.js NEAR) */
export const TALL = new Set(['pine', 'spire', 'snowpine', 'broad', 'jungle', 'palm', 'cabbage', 'datepalm', 'pohutukawa', 'birch', 'willow', 'charred', 'charred2', 'charred3']);

/* The hunting grounds' woods are thinned (chunks.js): the jungle, a wall of giants elsewhere, keeps 2 of its 5 tall trees
   there, a forest 3 of 4, so there is room to see and to shoot between them; the undergrowth and the rest stay. */
export const HUNT_THIN = { jungle: 0.6, forest: 0.25 };

/** how much of the ground the tall trees' crowns cover here, 0..1, worked out from the same chances pickVegetation
 * uses (not from the trees themselves, so it runs smoothly across the chunks' seams): the far forest floor's shade */
export function canopyAt(b, h, stand) {
  switch (b) {
    case 'forest': return stand < -0.18 ? 0.75 : stand > 0.28 ? 0.8 : 0.85;
    case 'jungle': return 1;
    case 'mountain': return h > 48 ? 0.2 : 0.35;
    case 'snow': return 0.15;
    case 'meadow': return 0.1;
  }
  return 0;
}

/** what stands in the burning ring: burnt trees where a wood once was (wood 0..1), black stones; bare up the great
 *  volcanoes (up: m), and on the dead sea's floor (dead 0..1) old bones and stranded wood; nothing in or by the lava */
export function pickBurnt(r, h2, s, wood) {
  if (s.lava > -2.5) return null;
  if (s.dead > 0.45) return s.h < 0.1 ? null : r < 0.006 ? 'bones' : r < 0.011 ? 'charlog' : r < 0.03 ? 'basalt' : null;
  const up = Math.min(1, Math.max(0, (s.h - 40) / 45)), t = (0.012 + 0.085 * wood) * (1 - up) * (1 - s.bare * 0.6);
  return r < t ? ['charred', 'charred2', 'charred3'][Math.floor(h2 * 3)] : r < t + 0.006 * (1 - up) ? 'charlog' : r < t + 0.05 + 0.05 * s.bare ? 'basalt' : null;
}
/** pick a vegetation type for a biome given a random r in [0,1) */
/**
 * stand (-1..1, slowly varying): forests grow in stands of one kind — fir woods, broadleaf
 * woods, birch groves — with only a little of anything else mixed in. Jungles stay a tangle.
 */
/** the desert, Sahara-like (desertFields.js): saguaros only in groves, rocks mostly in rocky patches with the dry scrub
 *  only there, bones now and then; the great dunes bare (no rock towers) */
export function pickDesert(r, grove, rocky, stand, dune) {
  if (dune > 2.5) return r < 0.0015 ? 'bones' : null; // (the sand sea: bare but for a bleached skull now and then)
  const a = 0.09 * grove, b = a + 0.01 + 0.1 * rocky, c = b + 0.08 * rocky, d = c + 0.003;
  return r < a ? 'cactus' : r < b ? 'redrock' : r < c ? 'dryshrub' : r < d ? 'bones' : null; // (no rock towers: jehoon, Dec 25 "바위탑 없애줘")
}
/** which cactus stands at a grove's spot: a grove is mostly of one kind (a slow field), with the odd neighbour among them
 *  (q 0..1); rr: its size (chunks.js cactusSize). A saguaro only grows arms when it is tall, so the small ones are others */
export function cactusKind(x, z, q, rr) {
  const f = vnoise(x * 0.011 - 53, z * 0.011 + 27) * 0.5 + 0.5, k = q < 0.72 ? f : (q * 37.7) % 1;
  const t = k < 0.42 ? 'cactus' : k < 0.58 ? 'organpipe' : k < 0.72 ? 'mandacaru' : 'bluecolumn';
  return t === 'cactus' && rr < 0.4 ? (q < 0.4 ? 'organpipe' : 'bluecolumn') : t;
}
/** dry: the desert's weight in the climate (world.js weights): high ground in desert country wears no snow */
export function pickVegetation(b, r, h, stand = 0, dry = 0) {
  // willows like the low ground by rivers and lakes
  if ((b === 'meadow' || b === 'forest' || b === 'jungle') && h < 5 && r < 0.05) return 'willow';
  switch (b) {
    case 'forest':
      if (stand < -0.18) return r < 0.3 ? 'pine' : r < 0.315 ? 'broad' : r < 0.33 ? 'rock' : r < 0.43 ? 'fern' : r < 0.434 ? 'log' : r < 0.4375 ? 'snag' : r < 0.447 ? 'agarics' : null; // fir wood (wide cones: fewer trunks)
      if (stand > 0.28) return r < 0.34 ? 'birch' : r < 0.37 ? 'pine' : r < 0.45 ? 'bush' : r < 0.5 ? 'fern' : null; // birch grove
      return r < 0.34 ? 'broad' : r < 0.37 ? 'birch' : r < 0.39 ? 'rock' : r < 0.47 ? 'bush' : r < 0.53 ? 'fern' : r < 0.535 ? 'log' : r < 0.548 ? 'mushrooms' : null; // broadleaf wood (and the deadwood a wood leaves on its floor)
    case 'jungle': return r < 0.5 ? 'jungle' : r < 0.57 ? 'broad' : r < 0.67 ? 'bigleaf' : r < 0.78 ? 'fern' : r < 0.84 ? 'bush' : r < 0.86 ? 'rock' : r < 0.866 ? 'log' : null; // (and the jungle's fallen trunks, deep in moss)
    case 'meadow': return r < 0.03 ? 'broad' : r < 0.055 ? 'birch' : r < 0.07 ? 'rock' : r < 0.16 ? 'bush' : null;
    case 'desert': return pickDesert(r, 0, 0, stand, 0); // (chunks.js calls pickDesert with the fields)
    case 'beach': return h > 0.8 && r < 0.07 ? 'palm' : h > 0.9 && h < 3 && r < 0.082 ? 'driftwood' : null; // (driftwood the sea left along the top of the beach)
    case 'mountain': return h > 48 ? (dry > 0.5 ? (r < 0.05 ? 'redrock' : r < 0.1 ? 'dryshrub' : null) : r < 0.1 ? 'snowpine' : r < 0.16 ? 'snowrock' : null)
      : r < 0.13 ? 'pine' : r < 0.21 ? 'rock' : r < 0.24 ? 'fern' : h > 18 && stand < -0.2 && r < 0.2418 ? 'crag' : r >= 0.2418 && r < 0.2435 ? 'snag' : null; // (granite tors on the hills' shoulders, a few to a stretch)
    case 'snow': return r < 0.06 ? 'snowpine' : r < 0.1 ? 'snowrock' : r < 0.102 ? 'snag' : null;
  }
  return null;
}
