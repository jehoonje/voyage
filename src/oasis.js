// The desert's oases (오아시스, the spring you drink from): pools of still water cut into level desert ground, each its
// own size and shape — a round pool, a long one lying with the wind, one with a lobe — fringed with damp dark sand and
// a green bank, palms and scrub round it (chunks.js), the water itself drawn by oasisView.js. jehoon asked for them ten
// times the little spring they were, each different, made here rather than from an asset.
//
// Where they are is the same for everyone: three chances in four in each 400 m square, at a hashed point, kept only where the
// land is desert and level enough to hold water (the ground round the pool must stand above its water everywhere, so
// no water ever hangs over a slope). Their size, outline and depth come from the same hash.
//
// world.js asks carveOasis() for every point of the land; to judge a site it needs the land without oases, which it
// passes in as raw(x, z) (sample with the oases left out) — worked out once a square and kept.
import { hash2, vnoise, sstep } from './noise.js';

export const OASIS_GRID = 400;
const CHANCE = 0.75;
const sites = new Map(), NONE = null;

/** the oasis in square (ci, cj), or null: { x, z, R, a (stretch), ang, L (water level), seed }.
 *  raw(x, z) → { h, desert (bool), flatOk } is the land without oases (world.js) */
export function oasisSite(ci, cj, raw) {
  const key = ci * 100003 + cj;
  if (sites.has(key)) return sites.get(key);
  sites.set(key, NONE); // (no oasis while it is being judged: raw() must not find this one)
  let out = NONE;
  if (hash2(ci * 17 + 3, cj * 29 - 11) < CHANCE) {
    const R = 7 + hash2(ci * 3 + 1, cj * 5 - 2) * 11; // 7–18 m across the long way's half: ten times the old little spring, give or take
    const a = 1 + hash2(ci - 3, cj * 7 + 9) * 0.7, ang = hash2(ci * 11, cj - 21) * Math.PI;
    // a few hashed points in the square, the first level enough to hold water: dunes and mesas mostly are not
    for (let tr = 0; tr < 10 && !out; tr++) {
      const x = (ci + 0.15 + hash2(ci + 7 + tr * 13, cj - 13) * 0.7) * OASIS_GRID, z = (cj + 0.15 + hash2(ci - 19, cj + 5 + tr * 17) * 0.7) * OASIS_GRID;
      const c = raw(x, z);
      if (!c.desert) continue;
      // the ground round it: all of it must stand above the water, and not too far above (a pool in a hollow, not a well)
      let lo = c.h, hi = c.h, ok = true;
      for (let k = 0; k < 12 && ok; k++) {
        const t = (k / 12) * 6.283, rr = R * a * 1.5;
        const s = raw(x + Math.cos(t) * rr, z + Math.sin(t) * rr);
        if (!s.desert) ok = false;
        lo = Math.min(lo, s.h); hi = Math.max(hi, s.h);
      }
      if (ok && hi - lo < 3.2) out = { x, z, R, a, ang, L: lo - 0.35, seed: hash2(ci + 41, cj + 43) * 100 };
    }
  }
  sites.set(key, out);
  return out;
}

/** (scaled) how far into an oasis: < 1 inside its water, its outline wandering — a lobe here, a bay there */
export function oasisK(o, x, z) {
  const dx = x - o.x, dz = z - o.z, c = Math.cos(o.ang), s = Math.sin(o.ang);
  const u = (dx * c + dz * s) / o.a, v = -dx * s + dz * c; // (stretched along its length)
  const d = Math.hypot(u, v);
  const wob = vnoise(x * 0.07 + o.seed, z * 0.07 - o.seed) * 0.28 + vnoise(x * 0.18 - o.seed, z * 0.18) * 0.08;
  return d / o.R + wob;
}

/** the oases near (x, z): those in its square and the squares round it */
export function oasesNear(x, z, raw) {
  const ci = Math.floor(x / OASIS_GRID), cj = Math.floor(z / OASIS_GRID), out = [];
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const o = oasisSite(ci + i, cj + j, raw);
    if (o && Math.abs(x - o.x) < o.R * o.a * 3 + 20 && Math.abs(z - o.z) < o.R * o.a * 3 + 20) out.push(o);
  }
  return out;
}

/** Cut the oases into the finished desert ground (world.js): out.h; out.oasis (0..1 the pool and its bank: damp sand,
 *  a green bank, no dunes' sand), out.wet (1 under its water), out.L (its water's height) */
export function carveOasis(x, z, h, raw, out) {
  out.h = h; out.oasis = 0; out.wet = 0; out.L = 0;
  for (const o of oasesNear(x, z, raw)) {
    const k = oasisK(o, x, z);
    if (k > 2.6) continue;
    const bed = o.L - 0.25 - 1.3 * (1 - sstep(0, 0.9, k)); // ~1.5 m deep in the middle, shelving to the edge
    const bank = 1 + Math.max(7, o.R * 0.7) / o.R; // the bank eases back up to the land over ~7 m
    const nh = h + (bed - h) * (1 - sstep(0.85, bank, k));
    if (nh < out.h) out.h = nh;
    const w = 1 - sstep(1, bank + 0.35, k);
    if (w > out.oasis) { out.oasis = w; out.L = o.L; }
    if (out.h < o.L) out.wet = 1;
  }
  return out;
}
