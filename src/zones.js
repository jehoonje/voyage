// Hunting grounds (위험지역): wild country where wolves run in packs and bears roam, and where the deer and boar are
// thick. They are worked out from the terrain alone, so every player has the same ones: on a 1.5 km grid, about half
// the cells hold one — a rough circle 170–300 m across, on dry land, well away from the plazas where everyone starts.
// Below Lv.6 their edge turns you back; from Lv.6, with a rifle, you may hunt in them (hunting.js), and the
// predators there will come for you.
import { land as sample, biome } from './world.js';
import { hash2 } from './noise.js';
import { campsNear } from './hubs.js';
import { swampField } from './swamp.js';
import { blossomField } from './blossom.js';
import { FIRE_ZONE, inFire, fireNear } from './volcano.js';
export { FIRE_ZONE };

export const HUNT_LVL = 6;
export const ZONE_GRID = 1500;
const MARGIN = 360, PLAZA_CLEAR = 750;
const NAMES = ['Wolf Hollow', 'Bear Ridge', 'Howling Dell', 'Grey Woods', 'Thornback Wilds', 'Fang Valley', 'Blackwood', 'Hunter’s Reach'];
const DRY = new Set(['meadow', 'forest', 'jungle', 'mountain', 'beach', 'desert', 'snow']);
/** the swamps' dangerous corners (swamp.js, out past the hunting grounds nearest the plazas): crocodiles lie in the pools, herons wade the
 *  shallows (swampLife.js). The same rules as any hunting ground: Lv.6 to go in, and you can be hurt there. */
const SWAMP_NAMES = ['Gator Mire', 'Crocodile Fen', 'Black Bog', 'Heron Marsh', 'Jaws Slough', 'Sunken Wood'];
/** the sea's dangerous waters (kind 'sea'): open water well offshore where sharks hunt (seaLife.js). The same rules again:
 *  Lv.6 to swim in, and you can be hurt there; at sea the harpoon gun takes the rifle's place (hunting.js). */
const SEA_NAMES = ['Shark Deep', 'Hammerhead Reach', 'Grey Fin Waters', 'Bluewater Drop', 'Jaws Shoal', 'Riptide Deep'];
const SEA_CLEAR = 600;

const cache = new Map();
/** the hunting ground of grid cell (i, j), or null: { key, x, z, r, name } */
export function zoneOf(i, j) {
  const key = i + ',' + j;
  if (cache.has(key)) return cache.get(key);
  let z = null;
  if (hash2(i * 7 + 3, j * 11 - 5) < 0.52) {
    const x = (i + 0.5) * ZONE_GRID + (hash2(i * 13 - 1, j * 5 + 9) - 0.5) * (ZONE_GRID - 2 * MARGIN);
    const zz = (j + 0.5) * ZONE_GRID + (hash2(i * 3 + 17, j * 19 - 4) - 0.5) * (ZONE_GRID - 2 * MARGIN);
    const r = 170 + hash2(i - 8, j + 21) * 130;
    if (fireNear(x, zz, r)) {
      // the burning ring (volcano.js): all of it is one danger zone of its own, and nothing hunts there (zoneAt)
    } else if (blossomField(x, zz) > 0 || blossomField(x + r, zz) > 0 || blossomField(x - r, zz) > 0 || blossomField(x, zz + r) > 0 || blossomField(x, zz - r) > 0) {
      // the blossom hills (blossom.js): no wolves or crocodiles there
    } else if (land(x, zz, r) && !campsNear(x, zz, PLAZA_CLEAR + r).length) {
      z = { key, x, z: zz, r, name: NAMES[Math.floor(hash2(i + 41, j - 3) * NAMES.length)] };
    } else if (swampField(x, zz) > 0 && boggy(x, zz, r * 0.8)) {
      z = { key, x, z: zz, r: r * 0.8, kind: 'swamp', name: SWAMP_NAMES[Math.floor(hash2(i + 41, j - 3) * SWAMP_NAMES.length)] };
    } else if (deep(x, zz, r * 0.75) && !campsNear(x, zz, SEA_CLEAR + r).length) {
      z = { key, x, z: zz, r: r * 0.75, kind: 'sea', name: SEA_NAMES[Math.floor(hash2(i + 41, j - 3) * SEA_NAMES.length)] };
    }
  }
  cache.set(key, z);
  return z;
}
/** most of the circle is dry ground (a lake or a bay in it is fine) */
function land(x, z, r) {
  if (sample(x, z).h < 2) return false;
  let dry = 0;
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6;
    for (const f of [0.45, 0.85]) { const s = sample(x + Math.sin(a) * r * f, z + Math.cos(a) * r * f); if (s.h > 0.6 && DRY.has(biome(s))) dry++; }
  }
  return dry >= 18;
}

/** most of the circle is swamp, with open water in it (where the crocodiles lie) */
function boggy(x, z, r) {
  let sw = 0, wet = 0;
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6;
    for (const f of [0, 0.45, 0.85]) {
      const s = sample(x + Math.sin(a) * r * f, z + Math.cos(a) * r * f);
      if (s.swamp > 0.5) sw++;
      if (s.swamp > 0.5 && s.h < -0.3) wet++;
    }
  }
  return sw >= 26 && wet >= 4;
}

/** open sea all round, deep in the middle (where the sharks hunt) */
function deep(x, z, r) {
  if (sample(x, z).h > -7) return false;
  let wet = 0;
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6;
    for (const f of [0.5, 1]) { const s = sample(x + Math.sin(a) * r * f, z + Math.cos(a) * r * f); if (s.h < -2 && biome(s) === 'sea') wet++; }
  }
  return wet >= 22;
}

/** every hunting ground whose edge comes within d of (x, z) */
export function zonesNear(x, z, d = 0) {
  const out = [], reach = d + 300;
  const i0 = Math.floor((x - reach) / ZONE_GRID), i1 = Math.floor((x + reach) / ZONE_GRID);
  const j0 = Math.floor((z - reach) / ZONE_GRID), j1 = Math.floor((z + reach) / ZONE_GRID);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const zn = zoneOf(i, j);
    if (zn && Math.hypot(zn.x - x, zn.z - z) < zn.r + d) out.push(zn);
  }
  return out;
}
/** the hunting ground (x, z) stands in, or null; or the burning ring (FIRE_ZONE, kind 'volcano': no circle, but a belt) */
export function zoneAt(x, z) {
  if (inFire(x, z)) return FIRE_ZONE;
  const i = Math.floor(x / ZONE_GRID), j = Math.floor(z / ZONE_GRID);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const zn = zoneOf(i + di, j + dj);
    if (zn && (zn.x - x) ** 2 + (zn.z - z) ** 2 < zn.r * zn.r) return zn;
  }
  return null;
}
/** the blossom hills (blossom.js), curled up or not: nobody hunts there, on land or at sea; what lives there is only to look at (jehoon, Dec 30) */
export const noHunt = (x, z) => blossomField(x, z) > 0;
/** how far into a hunting ground (x, z) is: 1 inside it, easing to 0 over its last 40 m out to the edge (for thinning
 *  its woods, chunks.js) */
export function huntDepth(x, z) {
  const zn = zoneAt(x, z);
  if (!zn || zn.ring) return 0;
  const t = Math.min(1, (zn.r - Math.hypot(zn.x - x, zn.z - z)) / 40);
  return t * t * (3 - 2 * t);
}
/** the hunting ground nearest to (x, z) (searching a few cells out), with its distance to the edge */
export function nearestZone(x, z) {
  let best = null, bd = Infinity;
  for (const zn of zonesNear(x, z, ZONE_GRID * 2)) {
    const d = Math.hypot(zn.x - x, zn.z - z) - zn.r;
    if (d < bd) { bd = d; best = zn; }
  }
  return best ? { zone: best, d: bd } : null;
}
