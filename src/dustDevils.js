// Dust devils (모래 회오리): on a clear afternoon the desert and the salt flats bake, the air against them grows far
// hotter than the air a few metres up, and it rises not in a sheet but in spinning columns. A dust devil is that: a
// thermal with a twist, sucking hot air in along the ground, spinning it up (the inflow spins faster as it closes in,
// as a skater pulls in her arms), and throwing the sand it picked up a hundred metres and more into the sky. It walks
// with the wind for a minute or three, leaning, and dies when it runs out of hot ground or the sun goes lower.
//
// And in this world: under a sky lens, where the drop gathers the sun into a spot many times hotter than the desert,
// the ground boils air upward hard enough to spin up a devil of its own from the spot — small, quick and tight, full
// of the bed's glass grit, glittering — that wanders off across the bed and dies on the cooler sand around it.
//
// Everything here comes from the shared clock and the world's hash, so every player sees the same devils walking the
// same way. The air inside matters too: a paraglider over a devil is carried up (pilots look for them: the dust marks
// a thermal), and the swirl pushes you about on foot. No three.js here (dustDevilsView.js draws them).
import { hash2, sstep } from './noise.js';
import { sample, biome } from './world.js';
import { LENSES, lensSpot, lightDir } from './lens.js';

export const DAY_SECS = 960; // real seconds per shared day (sky.js DAY_LENGTH; tools/dust-devil-test.mjs checks they agree)
export const CELL = 500; // m: the ground is cut into cells, each with its chance of a devil every slot
export const SLOT = 60; // s: a new chance every slot (a devil can live into the next two). The shared day is 16 minutes long, so the sun
// swings fast, but a devil keeps a real one's pace: a minute or two of life, walking a few metres a second
export const MAX_LIFE = 2.2 * SLOT; // (born within the first 0.8 of a slot: always gone before the slot after next ends)
const P_DEVIL = 0.7; // a cell's chance of a devil in a slot, on the hottest ground at the hottest time

/** 0..1: how hot the ground runs at time of day t (the afternoon; nothing in the morning or after mid-afternoon) */
export const afternoon = (t) => sstep(0.42, 0.5, t) * (1 - sstep(0.64, 0.72, t));

/** 0..1: ground that grows devils — bare, dry, flat and light: the desert's sand and the salt flats */
export function devilGround(x, z) {
  const s = sample(x, z), b = biome(s);
  return b === 'desert' || b === 'salt' ? 1 : b === 'beach' ? 0.25 : 0;
}

/** the day's wind, shared (radians the way it blows toward, m/s): one heading a day, veering a little through it */
export function windOf(day) {
  const n = Math.floor(day);
  return { a: hash2(n, 4471) * Math.PI * 2 + Math.sin(day * Math.PI * 6) * 0.35, v: 2.2 + 2.4 * hash2(n, 4473) };
}

const memo = new Map();
function cellGround(i, j) { // the middle of a cell: its ground, remembered (sample is the costly part)
  const key = i * 100003 + j;
  let g = memo.get(key);
  if (g === undefined) {
    g = devilGround((i + 0.5) * CELL, (j + 0.5) * CELL);
    if (memo.size > 4000) memo.clear();
    memo.set(key, g);
  }
  return g;
}

/** The devil born in cell (i, j) in slot k, or null. { id, x0, z0, birth (s), life (s), R (core radius, m), H (its
 *  dust's height, m), V (the spin at the core's edge, m/s; its sign the way it turns), w (the updraft at its heart,
 *  m/s), glint (0..1: glass grit in it), lean (m sideways per m up, with the wind), ph } */
export function devilOf(i, j, k) {
  const r = hash2(i * 31 + k * 7, j * 17 - k * 13);
  const g = cellGround(i, j);
  if (g <= 0) return null;
  const birth = k * SLOT + hash2(i - k, j + 3 * k) * SLOT * 0.8;
  const t = (birth / DAY_SECS) % 1; // (secs here count from the shared day's own start: clock.js worldDay × DAY_SECS)
  if (r >= P_DEVIL * g * afternoon(t)) return null;
  const q = (a) => hash2(i * 7 + k * 3 + a, j * 11 - k * 5 - a);
  const R = 2.5 + 4.5 * q(1) ** 1.5;
  return {
    id: `d${i}:${j}:${k}`,
    x0: (i + 0.1 + 0.8 * q(2)) * CELL, z0: (j + 0.1 + 0.8 * q(3)) * CELL,
    birth, life: 50 + (MAX_LIFE - 55) * q(4) ** 1.4,
    R, H: 40 + R * 18 + 60 * q(5), V: (q(6) < 0.5 ? -1 : 1) * (7 + 8 * q(7)), w: 3 + 3.5 * q(8),
    glint: 0, lean: 0.12 + 0.12 * q(9), ph: q(10) * 6.283,
  };
}

/** The devil a lens throws up from its hot spot in slot k, or null: born where the spot was, while it burned hot. */
export function lensDevilOf(n, k) {
  const L = LENSES[n];
  const birth = k * SLOT + hash2(n * 97 + k, k * 5 - n) * SLOT * 0.6;
  const t = (birth / DAY_SECS) % 1;
  const { d, moon } = lightDir(t);
  if (moon) return null;
  const s = lensSpot(L, d);
  if (!s || s.conc < 40 || hash2(n * 13 - k, k + n * 29) > 0.75) return null; // (a spot that hot nearly always spins one up)
  const q = (a) => hash2(n * 41 + k * 3 + a, k * 7 - n - a);
  const R = 1.4 + 1.6 * q(1);
  return {
    id: `L${n}:${k}`, x0: s.x, z0: s.z, birth, life: 40 + 70 * q(2),
    R, H: 30 + R * 14 + 30 * q(3), V: (q(4) < 0.5 ? -1 : 1) * (9 + 7 * q(5)), w: 4 + 3 * q(6),
    glint: 1, lean: 0.08 + 0.08 * q(7), ph: q(8) * 6.283, lens: n,
  };
}

/** Where devil dv is at time secs and how strong: { x, z, k (0..1: spun up and dying away, and gone off hot ground),
 *  age } or null when it isn't alive. */
export function devilAt(dv, secs, day = secs / DAY_SECS) {
  const age = secs - dv.birth;
  if (age < 0 || age > dv.life) return null;
  const w = windOf(day), sp = w.v * (dv.glint ? 0.55 : 0.85); // (it walks a little slower than the wind)
  const ux = Math.sin(w.a), uz = Math.cos(w.a);
  const wob = Math.sin(age * 0.06 + dv.ph) * 22 + Math.sin(age * 0.17 + dv.ph * 2) * 6; // wandering off the line
  const x = dv.x0 + ux * sp * age + uz * wob, z = dv.z0 + uz * sp * age - ux * wob;
  let k = sstep(0, dv.life * 0.15, age) * (1 - sstep(dv.life * 0.7, dv.life, age));
  if (!dv.glint) k *= devilGround(x, z); // (walked off onto cooler ground: gone)
  else k *= 1 - sstep(60, 110, Math.hypot(x - LENSES[dv.lens].x, z - LENSES[dv.lens].z)); // (off the hot bed)
  return k > 0.003 ? { x, z, k, age } : null;
}

/** All the devils alive within reach of (x, z) at shared day `day` (fractional days, clock.js worldDay):
 *  [{ ...devil, x, z, k, age, d (m away) }], nearest first. */
export function devilsNear(x, z, day, reach = 1600, out = []) {
  out.length = 0;
  const secs = day * DAY_SECS, k0 = Math.floor(secs / SLOT);
  const n = Math.ceil((reach + 900) / CELL), ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
  for (let k = k0 - 2; k <= k0; k++) {
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const dv = devilOf(i, j, k);
      if (!dv) continue;
      const at = devilAt(dv, secs, day);
      if (!at) continue;
      const d = Math.hypot(at.x - x, at.z - z);
      if (d <= reach) out.push({ ...dv, ...at, d });
    }
    for (let m = 0; m < LENSES.length; m++) {
      if (Math.hypot(LENSES[m].x - x, LENSES[m].z - z) > reach + 300) continue;
      const dv = lensDevilOf(m, k);
      if (!dv) continue;
      const at = devilAt(dv, secs, day);
      if (!at) continue;
      const d = Math.hypot(at.x - x, at.z - z);
      if (d <= reach) out.push({ ...dv, ...at, d });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

/* ------------------------------------------------------------------ the air in it */

/** The spin at r m from the middle (a Rankine vortex: turning as one body inside the core, then falling off as 1/r,
 *  so the fastest wind is at the core's edge): m/s, signed as V. */
export function swirl(r, R, V) { return r < R ? (V * r) / R : (V * R) / r; }

/** The updraft at r m from the middle, h m above the ground: strongest in the heart, the column widening as it rises,
 *  and the thermal going on well above the dust you can see; a ring of gently sinking air round it. m/s. */
export function updraft(r, h, dv) {
  const Rh = dv.R * (1.6 + (1.4 * Math.max(0, h)) / dv.H);
  const up = dv.w * Math.exp(-((r / Rh) ** 2)) * (h < dv.H * 2.5 ? 1 : Math.exp(-(h - dv.H * 2.5) / 80));
  const ring = -0.35 * Math.exp(-(((r - 3 * Rh) / (1.5 * Rh)) ** 2));
  return up + ring;
}

/** The lift a paraglider at (x, y, z) finds from the devils in list (devilsNear's), m/s, each as strong as it is spun up */
export function devilLift(list, x, y, z) {
  let w = 0;
  for (const dv of list) {
    const r = Math.hypot(x - dv.x, z - dv.z);
    if (r > dv.R * 30) continue;
    w += updraft(r, y - sample(dv.x, dv.z).h, dv) * dv.k;
  }
  return Math.max(-0.6, Math.min(7, w));
}

/** The push on someone standing at (x, z) on the ground: { x, z } m/s of wind — round the devil, and a little in
 *  toward it along the ground (the inflow that feeds it). */
export function devilPush(list, x, z, out = { x: 0, z: 0 }) {
  out.x = 0; out.z = 0;
  for (const dv of list) {
    const dx = x - dv.x, dz = z - dv.z, r = Math.hypot(dx, dz);
    if (r > dv.R * 8 || r < 1e-3) continue;
    const t = swirl(r, dv.R, dv.V) * dv.k, inflow = -0.25 * Math.abs(dv.V) * dv.k * Math.min(1, r / dv.R) * Math.exp(-r / (dv.R * 4));
    out.x += (-dz / r) * t + (dx / r) * inflow;
    out.z += (dx / r) * t + (dz / r) * inflow;
  }
  return out;
}
