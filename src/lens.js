// The sky lenses (하늘 렌즈): somewhere out in the meadows and the woods, a lake once fell upward.
//
// Each lens is the whole of a lake's water hanging in the air as one round drop, 44 m across, held to itself the way
// a raindrop is — only here nothing pulls it down, so it stays a sphere, its skin trembling with slow waves. Under it
// lies the bed it left: a round, dry saucer of cracked clay holding exactly the drop's volume, nothing growing on it.
//
// It is a lens, and it does what a lens of water must. Sunlight passing through it is gathered into a point
// (a ball lens' focus lies f = n·R / (2(n − 1)) from its middle: two radii, for water's n = 1.333), and as the sun
// goes over, that burning point walks across the bed. Every day the same way, for longer than anyone remembers: so
// across the clay runs a line of black glass, fused where the light came to a point, thin where it was sharpest
// (the focus right on the ground), wider and duller where the light was spread. Around the moving bright spot lies
// the drop's shadow, darker for the light it has taken. Under it a fine drizzle peels away from its underside and
// is gone before it reaches the ground; stand with the sun behind you and a rainbow hangs in it, 42° from the point
// opposite the sun, as a rainbow must. By night the moon makes a faint silver spot of its own. And at first light,
// when the dew lies on the cracked clay, the dew goes home: beads of it lift off the bed and rise, slowly, up into the
// drop, as if the lake were still gathering itself up out of its old bed, a little every morning (DEW).
// When the lake went up, the stones of its bed that were nearest followed it part of the way and stopped there: a
// few boulders hang over the clay at their own heights, turning very slowly, their undersides still caked with the
// lake's pale mud (STONES).
// The lake left its life in the clay too: the same small creatures that make the sea shine where it is stirred dried
// into it, and still flash when it is pressed, so by night every footstep on the bed lights up blue and fades (a
// mechanical light: triboluminescence). And the black glass, having drunk the focused sun all day, gives it back after
// dark as a faint green-blue glow, strongest at dusk and dying away toward morning (phosphorescence: GLASS_GLOW).
//
// This file has the places and the optics, no three.js (the tests ask it anything); lensView.js draws them; world.js
// shapes the bed into the land (shapeLens).
import { sstep, mix, vnoise, hash2 } from './noise.js';

export const LENS_N = 1.333; // water
export const LENS_R = 22; // m: the drop's radius
export const LENS_UP = 34; // m: its middle above the bed's rim (the bed's floor lies a further LENS_DEEP down in the middle)
export const BED_R = 70; // m: the dry bed's level floor (out to here), then its bank back into the land
export const BED_EDGE = 55;
/** m: the bed is a shallow bowl holding just the drop's water (a paraboloid of radius BED_R: V = π r² d / 2) */
export const LENS_DEEP = (2 * (4 / 3) * Math.PI * LENS_R ** 3) / (Math.PI * BED_R ** 2);

/** the lenses: x, z, the bed's rim height h (found once by a scan, tools/lens-scan.mjs, on open level ground clear of
 *  the salt flats, the falls, the swamps, the plazas, the camps and the landmarks) */
export const LENSES = [
  { id: 'south', x: 780, z: 2720, h: 21.9 }, // ~2.8 km out, in the meadows: the first most travellers see
  { id: 'east', x: 9470, z: 1630, h: 17.2 }, // ~9.6 km east
  { id: 'north', x: -5530, z: -12190, h: 15.4 }, // ~13 km north
  { id: 'west', x: -10750, z: 6220, h: 16.6 }, // ~12 km south-west, among the woods
  { id: 'far-east', x: 13500, z: -4470, h: 26.1 }, // ~14 km east-north-east, in a forest
];
for (const L of LENSES) L.cy = L.h + LENS_UP; // the drop's middle (m above sea level)

/** f: how far from the middle a ball lens of radius R brings light to a focus */
export const focalLength = (R = LENS_R, n = LENS_N) => (n * R) / (2 * (n - 1));
export const LENS_F = focalLength();

const OUT = BED_R + BED_EDGE + 10;
/** the lens whose bed reaches (x, z), or null */
export function lensHere(x, z) {
  for (const L of LENSES) { const dx = x - L.x, dz = z - L.z; if (dx * dx + dz * dz < OUT * OUT) return L; }
  return null;
}
/** the lens nearest (x, z) */
export function lensOf(x, z) {
  let best = LENSES[0], bd = Infinity;
  for (const L of LENSES) { const d = (x - L.x) ** 2 + (z - L.z) ** 2; if (d < bd) { bd = d; best = L; } }
  return best;
}
/** 0..1: near a lens (1 within ~reach/5 of its middle, nothing past reach) */
export function lensNear(x, z, reach = 400) {
  const L = lensOf(x, z), d = Math.hypot(x - L.x, z - L.z);
  return 1 - sstep(reach * 0.2, reach, d);
}

/** how far out from the middle (the bed's edge wanders a little, so it is no drawn circle) */
const bedD = (x, z, L) => Math.hypot(x - L.x, z - L.z) + vnoise(x * 0.03 + L.x * 0.001, z * 0.03 - 4) * 6;
/** the bed's floor at (x, z) inside its level part: the bowl */
export function bedFloor(x, z, L = lensOf(x, z)) {
  const d = Math.min(1, Math.hypot(x - L.x, z - L.z) / BED_R);
  return L.h - LENS_DEEP * (1 - d * d);
}
/** 0..1: how much of the dry bed's cracked clay lies here */
export function bedAt(x, z) {
  const L = lensHere(x, z);
  return L ? 1 - sstep(BED_R - 12, BED_R + 10, bedD(x, z, L)) : 0;
}

/** Shape the land at (x, z) (world.js sample: h so far): writes { h, bed } into out. Says no fast. */
export function shapeLens(x, z, h, out) {
  out.h = h; out.bed = 0;
  const L = lensHere(x, z);
  if (!L) return out;
  const d = bedD(x, z, L);
  const k = 1 - sstep(BED_R, BED_R + BED_EDGE, d);
  if (k <= 0) return out;
  out.h = mix(h, bedFloor(x, z, L), k * k * (3 - 2 * k));
  out.bed = 1 - sstep(BED_R - 12, BED_R + 10, d);
  return out;
}
/** 0..1: ground kept open (no trees, no tall grass): the bed and its bank */
export function lensClear(x, z) {
  const L = lensHere(x, z);
  return L ? 1 - sstep(BED_R + 8, BED_R + BED_EDGE, bedD(x, z, L)) : 0;
}

/* ------------------------------------------------------------------ the optics */

/** The way to the sun (or by night the moon) at time of day t, as sky.js lights the world: [x, y, z] (unit), and
 *  which it is. t: 0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk. */
export function lightDir(t) {
  const a = (t - 0.25) * Math.PI * 2, el = Math.sin(a) * 0.9 + 0.18, cx = Math.cos(a);
  const v = el >= 0 ? [cx, el, 0.4] : [-cx, -el, -0.4];
  const n = Math.hypot(v[0], v[1], v[2]);
  return { d: [v[0] / n, v[1] / n, v[2] / n], moon: el < 0, el };
}

/** The bright spot the lens L throws on its bed for light coming from dir ([x, y, z], toward the light).
 *  The light leaves the drop converging on the focus (LENS_F from the middle, straight down-light), then spreads
 *  again; where that cone meets the ground (the bed's bowl, found by a few steps) is the spot. Returns
 *  { x, y, z, d (m from the middle to the spot along the light), r (the spot's radius, m), conc (how many times the
 *  sunlight is gathered there), sr (the drop's whole shadow's radius across, m) }, or null with the light too low. */
export function lensSpot(L, dir) {
  const [lx, ly, lz] = dir;
  if (ly < 0.08) return null;
  let d = (L.cy - L.h) / ly, x = 0, z = 0, y = 0;
  for (let i = 0; i < 5; i++) { // (the bowl dips: walk the ray onto it)
    x = L.x - lx * d; z = L.z - lz * d;
    y = Math.hypot(x - L.x, z - L.z) < BED_R ? bedFloor(x, z, L) : L.h;
    d = (L.cy - y) / ly;
  }
  x = L.x - lx * d; z = L.z - lz * d;
  // the cone's radius at d, never sharper than the blur a ball lens keeps at its best focus (its spherical
  // aberration: the outer rays cross well short of the inner ones)
  const r = Math.max(LENS_R * Math.abs(d - LENS_F) / LENS_F, LENS_R * 0.06);
  const T = 0.72; // what gets through: two surfaces' reflections and the water's own absorption across it
  return { x, y, z, d, r, conc: T * (LENS_R / r) ** 2, sr: LENS_R / ly };
}

/** The glass the lens has burned into its bed, as a line of points across the day: [{ x, z, y, w (half-width, m),
 *  k (0..1 how hot it ran: the sharpest focus 1) }], in the sun's order. Glass where the light came to more than
 *  GLASS_CONC times the sun's. */
export const GLASS_CONC = 20;
export function glassTrack(L, steps = 400) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = 0.2 + (0.6 * i) / steps;
    const { d, moon } = lightDir(t);
    if (moon) continue;
    const s = lensSpot(L, d);
    if (!s || s.conc < GLASS_CONC) continue;
    pts.push({ x: s.x, z: s.z, y: s.y, w: s.r * 0.85, k: Math.min(1, Math.log(s.conc / GLASS_CONC) / Math.log(120 / GLASS_CONC)), t });
  }
  return pts;
}

/** 0..1: how hot the ground is at (x, z) under lens L now (the sun's spot there): for the dazzle when you stand in it */
export function spotHeat(L, x, z, dir) {
  const s = lensSpot(L, dir);
  if (!s) return 0;
  const q = Math.hypot(x - s.x, z - s.z);
  return (1 - sstep(s.r * 0.6, s.r * 1.1, q)) * sstep(4, 40, s.conc);
}

/** The drizzle's rainbow: a drop seen at angle a (radians) from the point opposite the light is coloured if a is near
 *  42° (red outside, violet in), and again, fainter and the other way round, near 51°; between the two the sky is
 *  darker (Alexander's band). Returns [r, g, b, k] (k: how strongly it shows). */
export function bowColour(a) {
  const deg = (a * 180) / Math.PI;
  const band = (lo, hi, flip) => {
    if (deg < lo || deg > hi) return null;
    let x = (deg - lo) / (hi - lo); // 0 at the inner edge
    if (flip) x = 1 - x;
    // violet inside → red outside
    const r = Math.max(0, Math.min(1, 1.5 - Math.abs(4 * (1 - x) - 1))), g = Math.max(0, Math.min(1, 1.5 - Math.abs(4 * (1 - x) - 2))), b = Math.max(0, Math.min(1, 1.5 - Math.abs(4 * (1 - x) - 3)));
    return [r, g, b];
  };
  const p = band(40.6, 42.4, false); if (p) return [...p, 1];
  const s = band(50.3, 53.6, true); if (s) return [...s, 0.45];
  return [0, 0, 0, 0];
}

/** 0..1: how much of the dew is rising from the bed back into the drop at time of day t (first light: ~5–8 AM) */
export const DEW = [0.2, 0.245, 0.3, 0.355];
export function dewRise(t) {
  t = ((t % 1) + 1) % 1;
  return sstep(DEW[0], DEW[1], t) * (1 - sstep(DEW[2], DEW[3], t));
}

/** the stones hanging over lens L's bed: [{ x, y (its middle), z, r (m), spin (rad/s), ph }] — the same for everyone */
export function lensStones(L) {
  const k = LENSES.indexOf(L), out = [], n = 9 + Math.floor(hash2(k, 401) * 6);
  for (let i = 0; i < n; i++) {
    const h = (s) => hash2(k * 131 + i * 7 + s, 977);
    const a = h(1) * Math.PI * 2, d = 14 + Math.sqrt(h(2)) * (BED_R - 20);
    const x = L.x + Math.cos(a) * d, z = L.z + Math.sin(a) * d, floor = bedFloor(x, z, L);
    const r = 0.8 + h(3) ** 2 * 2.8;
    // higher the nearer the middle (they followed the water up), never into the drop or down onto the clay
    const top = L.cy - LENS_R - 3 - r, low = floor + 3 + r;
    const y = mix(low, Math.max(low, top), (1 - d / BED_R) * 0.75 * h(4) + 0.15 * h(5));
    out.push({ x, y, z, r, spin: (h(6) - 0.5) * 0.06, ph: h(7) * 6.283 });
  }
  return out;
}

/** 0..1: how brightly the glass gives back the day's sun at time of day t: none by day, brightest just after the sun
 *  goes, dying away over the night (a time constant of ~5 hours) */
export function glassGlow(t) {
  t = ((t % 1) + 1) % 1;
  const since = (t - 0.76 + 1) % 1; // days since the sun went
  if (since > 0.5) return 0; // (the day: it is being charged)
  return Math.exp(-(since * 24) / 5) * sstep(0, 0.01, since);
}
/** how long a footprint's flash lasts (s) */
export const PRINT_SECS = 7;

/** fish j of lens L at time t (s): where it is (m from the drop's middle), the way it swims (unit) and how long it is
 *  (m). Each keeps to its own tilted loop round the inside, well clear of the skin; fish 0 is the old big one */
export function lensFish(L, j, t) {
  const k = LENSES.indexOf(L), h = (s) => hash2(k * 59 + j * 13 + s, 3331);
  const big = j === 0, len = big ? 6.5 : 1.1 + h(1) * 1.5;
  const r = (big ? 0.42 : 0.3 + h(2) * 0.38) * LENS_R, w = (big ? 0.05 : 0.09 + h(3) * 0.12) * (h(4) < 0.5 ? 1 : -1);
  const tilt = (h(5) - 0.5) * 0.9, a0 = h(6) * Math.PI * 2, y0 = (h(7) - 0.5) * 0.5 * LENS_R;
  const a = a0 + t * w, ct = Math.cos(tilt), st = Math.sin(tilt);
  const px = Math.cos(a) * r, pz = Math.sin(a) * r, x = px, y = y0 + pz * st * 0.5 + Math.sin(t * 0.3 + h(8) * 6) * 1.2, z = pz * ct;
  let dx = -Math.sin(a) * Math.sign(w), dz = Math.cos(a) * Math.sign(w) * ct, dy = Math.cos(a) * st * 0.5 * Math.sign(w) * 0.6;
  const n = Math.hypot(dx, dy, dz); dx /= n; dy /= n; dz /= n;
  return { x, y, z, dx, dy, dz, len };
}
