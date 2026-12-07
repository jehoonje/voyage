// World generation: height, climate, biome and ground colour for any (x, z).
import { vnoise, fbm, clamp, mix, sstep } from './noise.js';

export const WATER_LEVEL = 0;

/** season regions: for now circles (the ?autumn / ?winter preview, seasons.js); later the rings of the world.
 *  Each is all-in to 62 % of its radius and fades back to the land's own season at its edge. */
export const AUTUMN = { x: 0, z: 0, r: 0, litterAt: null }; // litterAt(x, z) → 0..1, fallen leaves (set by seasons.js)
export const WINTER = { x: 0, z: 0, r: 0 };
const zoneAt = (Z, x, z) => (Z.r ? 1 - sstep(Z.r * 0.62, Z.r, Math.hypot(x - Z.x, z - Z.z)) : 0);
/** the autumn walks out in the world (walks.js fills these in: it needs the landmarks, which need this file) */
export const SEASON = { autumn: null, path: null, litter: null, reeds: null, near: null, winter: null, place: null }; // winter: winter.js
/** a seasonal place's own name for the ground here (an autumn walk's), or null */
export const seasonPlace = (x, z) => (SEASON.place ? SEASON.place(x, z) : null);
export const autumnAt = (x, z) => {
  const a = zoneAt(AUTUMN, x, z);
  return SEASON.autumn && a < 1 ? Math.max(a, SEASON.autumn(x, z)) : a;
};
export const winterAt = (x, z) => {
  const a = zoneAt(WINTER, x, z);
  return SEASON.winter && a < 1 ? Math.max(a, SEASON.winter(x, z)) : a;
};
/** 0..1 on a walk's path (packed earth, or deep in leaves) */
export const pathAt = (x, z) => (SEASON.path ? SEASON.path(x, z) : 0);
/** 0..1 fallen leaves on the ground */
export const litterAt = (x, z) => Math.max(AUTUMN.litterAt ? AUTUMN.litterAt(x, z) : 0, SEASON.litter ? SEASON.litter(x, z) : 0);
/** is there autumn ground anywhere within r of (x, z)? (so its grass can sleep the rest of the time) */
export const autumnNear = (x, z, r) => (AUTUMN.r && Math.hypot(x - AUTUMN.x, z - AUTUMN.z) < AUTUMN.r + r) || !!(SEASON.near && SEASON.near(x, z, r));
/** where silver grass gathers in drifts on autumn ground (the rest is short straw grass); a whole field of it on a
 *  silver-grass walk, and none on a path */
export function reedDrift(x, z) {
  const base = sstep(0.12, 0.42, vnoise(x * 0.028 + 17, z * 0.028 - 4) + vnoise(x * 0.09 - 3, z * 0.09 + 6) * 0.25);
  if (!SEASON.reeds) return base;
  const k = SEASON.reeds(x, z, base);
  return k * (1 - pathAt(x, z));
}

export function sample(x, z) {
  const c = fbm(x * 0.0011, z * 0.0011, 4); // continents
  let h = c * 62 + 6;
  h += fbm(x * 0.009 + 31, z * 0.009 - 17, 3) * 9 * clamp(h / 10, 0, 1); // hills
  const mm = sstep(0.04, 0.28, fbm(x * 0.0017 + 400, z * 0.0017 - 250, 3)); // mountain mask
  let r = 1 - Math.abs(vnoise(x * 0.0045 + 11, z * 0.0045 + 77));
  r = r * r * r;
  h += r * 78 * mm * clamp(h / 8, 0, 1); // ridges
  // mountain flanks: spurs and eroded gullies (ridged multifractal, domain-warped), crags up high
  const hi = mm * sstep(10, 34, h);
  if (hi > 0.001) {
    const wx = x + vnoise(x * 0.006 + 3, z * 0.006) * 40, wz = z + vnoise(x * 0.006, z * 0.006 - 5) * 40;
    let sum = 0, amp = 1, f = 0.011, prev = 1;
    for (let k = 0; k < 3; k++) {
      const n = 1 - Math.abs(vnoise(wx * f + k * 13.1, wz * f - k * 7.7));
      const v = n * n * prev;
      sum += v * amp; prev = clamp(v * 1.6, 0, 1); amp *= 0.45; f *= 2.1;
    }
    h += (sum - 0.42) * 15 * hi;
    const crag = Math.max(0, vnoise(x * 0.075 + 5, z * 0.075 - 2) - 0.15);
    h += (crag * crag * 7 + vnoise(x * 0.16, z * 0.16) * 0.6) * hi * sstep(22, 42, h);
  }
  const t = fbm(x * 0.0007 + 50, z * 0.0007 - 80, 3), m = fbm(x * 0.0009 - 200, z * 0.0009 + 130, 3);
  // deserts: long wind-built dunes, and red mesas rising in steep terraces
  const dw = desertWeight(t, m) * sstep(2, 7, h) * (1 - mm);
  if (dw > 0.001) {
    const u = x * 0.82 + z * 0.57, v = -x * 0.57 + z * 0.82, wob = fbm(x * 0.004 + 21, z * 0.004 - 5, 2);
    const ph = u * 0.03 + wob * 4 + v * 0.004;
    const crest = 1 - Math.abs(Math.sin(ph)); // sharp crests, wide troughs
    // dune fields swell and fade; a second, crossing set of smaller dunes breaks up the rows
    const field = 0.55 + 0.9 * (vnoise(x * 0.0025 + 8, z * 0.0025 - 3) * 0.5 + 0.5);
    const ph2 = (x * 0.31 - z * 0.95) * 0.05 + wob * 3;
    const crest2 = 1 - Math.abs(Math.sin(ph2));
    h += (crest * crest * 4.2 * field + crest2 * crest2 * crest2 * 1.6 + fbm(x * 0.012, z * 0.012, 2) * 1.5 + vnoise(x * 0.05, z * 0.05) * 0.45) * dw;
    // mesas: ragged, gully-cut cliff edges, tiers, and a skirt of talus at the foot
    const mn = fbm(x * 0.0045 - 333, z * 0.0045 + 71, 3) + vnoise(x * 0.03, z * 0.03) * 0.03 + vnoise(x * 0.09, z * 0.09) * 0.008;
    const mesa = sstep(0.115, 0.172, mn) * 2.4 + sstep(0.17, 0.195, mn) * 8 + sstep(0.27, 0.29, mn) * 7 + sstep(0.37, 0.385, mn) * 6
      + sstep(0.2, 0.26, mn) * vnoise(x * 0.04 - 9, z * 0.04) * 1.2; // weathered, uneven tops
    h += mesa * sstep(0.45, 0.8, dw);
  }
  const rv = Math.abs(fbm(x * 0.0022 + 900, z * 0.0022 - 300, 3));
  const rw = (1 - sstep(0.012, 0.05, rv)) * (1 - mm * 0.85) * (h > -1 ? 1 : 0); // rivers
  h = mix(h, -2.6, rw);
  // everyday unevenness: low swells and hummocks on dry land, fading out at the water's edge
  const land = sstep(1, 4, h) * (1 - rw);
  h += vnoise(x * 0.09, z * 0.09) * 0.5 + (fbm(x * 0.035 + 7, z * 0.035 - 3, 2) * 1.6 + vnoise(x * 0.14, z * 0.14) * 0.35) * land;
  return {
    h,
    t, // temperature
    m, // moisture
    riv: rw > 0.5,
    x, z, // where it was taken (season regions look it up)
  };
}

export const height = (x, z) => sample(x, z).h;

function desertWeight(t, m) { return sstep(0.06, 0.22, t) * sstep(0, -0.12, m); }

/** [desert, jungle, forest] blend weights from climate */
export function weights(s) {
  return [
    sstep(0.06, 0.22, s.t) * sstep(0, -0.12, s.m),
    sstep(0.02, 0.18, s.t) * sstep(0.04, 0.2, s.m),
    sstep(-0.16, 0, s.m),
  ];
}

export function biome(s) {
  if (s.h < -0.3) return s.riv ? 'river' : 'sea';
  if (s.h < 2.2) return 'beach';
  const [d, w, f] = weights(s);
  if (WINTER.r && d < 0.5 && zoneAt(WINTER, s.x, s.z) > 0.5) return 'snow'; // the ?winter preview's ground: snowy meadow
  if (d > 0.5 && s.h < 52) return 'desert'; // mesas stay desert
  if (s.h > 56) return 'snow';
  if (s.h > 36) return 'mountain';
  if (w > 0.5) return 'jungle';
  return f > 0.5 ? 'forest' : 'meadow';
}

export const BIOME_NAME = {
  sea: 'Sea', river: 'River', beach: 'Beach', desert: 'Desert', meadow: 'Meadow',
  forest: 'Forest', jungle: 'Jungle', mountain: 'Mountain', snow: 'Snowy peak',
};

const C = {
  beach: [0.91, 0.83, 0.6], desert: [0.89, 0.71, 0.44], meadow: [0.47, 0.6, 0.33],
  forest: [0.29, 0.45, 0.23], jungle: [0.2, 0.4, 0.18], mountain: [0.5, 0.46, 0.42],
  snow: [0.95, 0.96, 0.98], deep: [0.3, 0.34, 0.3], mesa: [0.78, 0.45, 0.3],
  fallMeadow: [0.68, 0.54, 0.29], fallFloor: [0.56, 0.38, 0.2], // autumn: straw-gold grass, a floor of fallen leaves
  leafFloor: [0.62, 0.26, 0.1], path: [0.5, 0.39, 0.27], // a walk's packed-earth path
};

export function groundColor(s, x, z, o) {
  const [d, w, f] = weights(s), v = 1 + vnoise(x * 0.2, z * 0.2) * 0.07;
  const fall = autumnAt(x, z) * (1 - d) * (1 - sstep(30, 40, s.h));
  const litter = fall ? litterAt(x, z) : 0;
  const trail = fall ? pathAt(x, z) : 0;
  const snowy = winterAt(x, z) * (1 - d) * sstep(1.6, 3, s.h);
  for (let k = 0; k < 3; k++) {
    let g = mix(C.meadow[k], C.forest[k], f);
    g = mix(g, C.jungle[k], w);
    g = mix(g, C.desert[k], d);
    g = mix(g, C.mountain[k], sstep(30, 40, s.h) * (1 - d));
    g = mix(g, C.snow[k], sstep(52, 60, s.h) * (1 - d));
    g = mix(g, C.mesa[k], d * sstep(10, 18, s.h) * 0.6); // higher desert ground reddens
    if (fall) g = mix(g, mix(C.fallMeadow[k], C.fallFloor[k], Math.max(f, w, litter * 0.6)), fall * 0.85);
    if (trail) g = mix(g, C.path[k], trail * 0.9);
    if (litter) g = mix(g, C.leafFloor[k], litter * fall * 0.75); // russet under the maples
    if (snowy) g = mix(g, C.snow[k], snowy);
    g = mix(C.beach[k], g, sstep(1.4, 3, s.h));
    g = mix(g, C.deep[k], sstep(0, -14, s.h));
    o[k] = g * v;
  }
  return o;
}

/** Splat weights for the terrain shader: grass, sand, rock, snow */
export function splat(s, o, k) {
  const d = weights(s)[0];
  const sn = Math.max(sstep(52, 60, s.h), sstep(0.15, 0.6, winterAt(s.x, s.z)) * sstep(1.6, 3, s.h)) * (1 - d);
  const rk = sstep(30, 40, s.h) * (1 - sn) * (1 - d);
  const sd = clamp(Math.max(1 - sstep(1.4, 3, s.h), d) * (1 - rk - sn), 0, 1);
  o[k] = Math.max(0, 1 - sn - rk - sd);
  o[k + 1] = sd;
  o[k + 2] = rk;
  o[k + 3] = sn;
}
