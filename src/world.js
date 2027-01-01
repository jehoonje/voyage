// World generation: height, climate, biome and ground colour for any (x, z).
import { vnoise, fbm, clamp, mix, sstep } from './noise.js';
import { shapeWonders, wonderPlace, fallsDist, FALLSES } from './wonders.js';
import { shapeSwamp } from './swamp.js';
import { shapeLens, lensOf } from './lens.js';
import { blossomField, shapeBlossom, carvePonds, blossomPlace, petalsAt, flowerDrifts, flowerPatch, swardAt, pathHere } from './blossom.js';
import { reefField, boulderField, reefDepth, REEF_AT, meadowField } from './seaFields.js';
import { carveOasis, oasesNear } from './oasis.js';
import { ringAt, shapeRing } from './volcano.js';
import { greatMesaAt } from './greatMesas.js';
import { greatMeadowAt, makeLea, leaGold, leaDaisy, LEA_FROM } from './greatMeadows.js';
import { bankWays } from './bankWays.js';
import { crossings } from './plazaCrossings.js';
import { LOOP, weave, other } from './curl/loop.js';

export const WATER_LEVEL = 0;

/** season regions: for now circles (the ?autumn / ?winter preview, seasons.js); later the rings of the world.
 *  Each is all-in to 62 % of its radius and fades back to the land's own season at its edge. */
export const AUTUMN = { x: 0, z: 0, r: 0, litterAt: null }; // litterAt(x, z) → 0..1, fallen leaves (set by seasons.js)
export const WINTER = { x: 0, z: 0, r: 0 };
const zoneAt = (Z, x, z) => (Z.r ? 1 - sstep(Z.r * 0.62, Z.r, Math.hypot(x - Z.x, z - Z.z)) : 0);
/** the autumn walks out in the world (walks.js fills these in: it needs the landmarks, which need this file) */
export const SEASON = { autumn: null, path: null, litter: null, reeds: null, near: null, winter: null, place: null }; // winter: winter.js
/** a seasonal place's own name for the ground here (an autumn walk's), or null */
export const seasonPlace = (x, z) => blossomPlace(x, z) || wonderPlace(x, z) || (SEASON.place ? SEASON.place(x, z) : null);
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

/** Ways out of the river pools sunk in steep ground. Here and there a river dips into a round pit or a short stretch
 *  of gorge that joins no other water, with banks too steep to climb: whoever fell in could only swim in circles. Each
 *  of these (all 31 of them within 12 km of the middle, found by a flood-fill scan; tools/pits-test.mjs checks the way out) gets a path cut into its bank,
 *  climbing gently (0.55) from the water's edge to walkable ground above. Nothing outside these narrow paths changes.
 *  [x, z at the water's edge, dx, dz (the way up, unit), length (m)] */
export const PIT_RAMPS = [
  [-1325,4310,0.7299,0.6836,77],
  [-1096,4720,0.1985,-0.9801,62],
  [-1555,4396,0.9007,0.4345,82],
  [-1090,4516,0.744,-0.6682,64],
  [9063,4966,0.7981,-0.6025,54],
  [9139,5107,0.1566,0.9877,57],
  [7327,5055,0.9939,-0.1102,46],
  [7262,4952,-0.9744,-0.2248,113],
  [-9196,-894,-0.4563,-0.8899,41],
  [-9177,-1027,0.0311,-0.9995,55],
  [-1625,-1737,-0.2498,0.9683,78],
  [-1726,-1763,-0.2583,-0.9661,74],
  [4924,10770,-0.2935,0.956,49],
  [5251,11048,0.5036,0.864,79],
  [5119,10706,0.5403,0.8415,67],
  [6269,-7582,0.405,0.9143,87],
  [8327,-3547,-0.6897,0.7241,57],
  [8313,-3629,0.9836,-0.1803,43],
  [-96,-8851,-0.9822,0.1877,21],
  [6838,-10062,0.4823,-0.876,78],
  [7253,-1829,-0.9705,0.2412,50],
  [3363,8496,0.811,0.585,40],
  [8455,-9371,0.995,-0.1003,24],
  [9110,4855,0.9184,0.3956,77],
  [7766,7601,-0.974,-0.2265,25],
  [-6556,-5670,-0.7965,-0.6046,43],
  [-6600,-5627,-0.447,-0.8945,40],
  [-7535,3720,-0.034,0.9994,62],
  [11781,-4172,0.8558,-0.5173,46],
  [6864,-6043,-0.5146,0.8574,33],
  [2568,-9689,-0.7672,0.6413,80],
  [3900,5625,-0.9975,0.0712,30],
  [-11947,9147,-0.9993,-0.0365,28],
  [306,-364,-0.7201,0.6938,37],
  [3951,3566,0.871,0.4914,59],
  [10414,3793,-0.3563,0.9344,42],
  [-11225,8787,0.7137,0.7005,81],
  [-5891,-1304,0.962,-0.2731,43],
  [-8067,-8895,0.328,0.9447,79],
  [5931,-7786,0.5135,-0.8581,49],
  [-394,941,-0.4593,-0.8883,54],
  [9992,-1567,0.2832,0.9591,62],
];
/** the ramps sorted into 512 m squares, each holding every ramp that could matter anywhere in it (within 360 m, or
 *  its own length and a little), so a point looks only at the few near it, not all of them, every time */
const RAMP_CELL = 512, RAMP_GRID = new Map(), NO_RAMPS = [];
for (const r of PIT_RAMPS) {
  const reach = Math.max(360, r[4] + 8);
  for (let i = Math.floor((r[0] - reach) / RAMP_CELL); i <= Math.floor((r[0] + reach) / RAMP_CELL); i++)
    for (let j = Math.floor((r[1] - reach) / RAMP_CELL); j <= Math.floor((r[1] + reach) / RAMP_CELL); j++) {
      const k = i * 100003 + j; if (!RAMP_GRID.has(k)) RAMP_GRID.set(k, []); RAMP_GRID.get(k).push(r);
    }
}
const rampsNear = (x, z) => RAMP_GRID.get(Math.floor(x / RAMP_CELL) * 100003 + Math.floor(z / RAMP_CELL)) || NO_RAMPS;
/** within 160 m of a pit mine's ramp (its pit and banks): the swamps leave it be */
/** 1 within 120 m of a pit mine's ramp, fading to 0 by 160 m (cliffShape.js: its banks left as they are) */
export function pitFade(x, z) {
  let f = 0;
  for (const r of rampsNear(x, z)) { const d = Math.max(Math.abs(x - r[0]), Math.abs(z - r[1])); if (d < 160) f = Math.max(f, 1 - sstep(120, 160, d)); }
  return f;
}
/** 0 within 220 m of a pit mine's ramp, 1 past 360 m: the great dunes keep away (the ramps fit the land as it was) */
function pitCalm(x, z) {
  let f = 1;
  for (const r of rampsNear(x, z)) { const d = Math.max(Math.abs(x - r[0]), Math.abs(z - r[1])); if (d < 360) f = Math.min(f, sstep(220, 360, d)); }
  return f;
}
export function nearPit(x, z) {
  for (const r of rampsNear(x, z)) if (Math.abs(x - r[0]) < 160 && Math.abs(z - r[1]) < 160) return true;
  return false;
}
const RAMP_G = 0.55, RAMP_H0 = -0.9, RAMP_W = 2.2, RAMP_B = 2.5;
function pitRamps(x, z, h) {
  const R = rampsNear(x, z);
  for (let i = 0; i < R.length; i++) {
    const r = R[i], L = r[4];
    if (Math.abs(x - r[0]) > L + 8 || Math.abs(z - r[1]) > L + 8) continue;
    const ox = x - r[0], oz = z - r[1];
    const s = ox * r[2] + oz * r[3];
    if (s < -3 || s > L + 4) continue;
    const t = Math.abs(-ox * r[3] + oz * r[2]);
    if (t >= RAMP_W + RAMP_B) continue;
    // a level-across roadbed: cut into the bank, built up where the bank falls away, eased into the ground above
    h = mix(h, RAMP_H0 + RAMP_G * s, (1 - sstep(RAMP_W, RAMP_W + RAMP_B, t)) * (1 - sstep(L, L + 4, s)));
  }
  return h;
}

const W = { h: 0, riv: false, lift: 0, salt: 0 };
const SW = { h: 0, swamp: 0, marsh: 0 };
const LB = { h: 0, bed: 0 };
const BW = { h: 0, way: 0 };
const PD = { h: 0, pond: 0 };
const OA = { h: 0, oasis: 0, wet: 0, L: 0 };
const BR = { fire: 0, sand: 0, r: 0 }, BG = { h: 0, lava: -99, flow: -99, dead: 0, salt: 0, rock: 0, red: 0 };
// the land as it would be with no oases (oasis.js judges a site by it): sample() with them left out
let noOasis = false;
const rawLand = (x, z) => { const was = noOasis; noOasis = true; const s = land(x, z); noOasis = was; return { h: s.h, desert: biome(s) === 'desert' && !s.salt && !s.swamp && !s.lift && !s.bed }; };
/** the oases near (x, z) (oasis.js): { x, z, R, a, ang, L } */
export const oasesAround = (x, z) => oasesNear(x, z, rawLand);
const GMS = { k: 0, h: 0, rise: 0, river: 0, top: 0 }; // (greatMesas.js's answer, reused)
const LEA = makeLea(); // (greatMeadows.js's, too)
/** The ground at (x, z). While the blossom hills stand curled up into a ring its two ends pass into each other (curl/loop.js); `land` is
 *  the true land always: for the map, what is seen far off, and whatever keeps what it once worked out */
export function sample(x, z) { return LOOP.on || LOOP.deep ? weave(land, x, z) : land(x, z); }
export function land(x, z) {
  const bf = blossomField(x, z); // the blossom hills (blossom.js): always spring there, soft hills, no desert, few peaks
  const c = fbm(x * 0.0011, z * 0.0011, 4); // continents
  let h = c * 62 + 6;
  h += fbm(x * 0.009 + 31, z * 0.009 - 17, 3) * 9 * clamp(h / 10, 0, 1); // hills
  ringAt(x, z, BR); // the burning ring and the desert round it, thirty kilometres out (volcano.js)
  const fire = BR.fire, sand = BR.sand;
  let mm = sstep(0.04, 0.28, fbm(x * 0.0017 + 400, z * 0.0017 - 250, 3)) * (1 - 0.75 * bf); // mountain mask (low, in the blossom hills)
  if (sand > 0) mm *= 1 - 0.85 * sand;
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
  let t = fbm(x * 0.0007 + 50, z * 0.0007 - 80, 3); const m0 = fbm(x * 0.0009 - 200, z * 0.0009 + 130, 3);
  let m = bf ? mix(m0, Math.max(m0, 0.1), bf) : m0; // (the blossom hills: never desert)
  if (sand > 0 || fire > 0) { // (hot and dry, both; and in the desert belt no sea: its floor is sand like the rest)
    const k = Math.max(sand, fire); t = mix(t, 0.42, k); m = mix(m, -0.42, k);
    if (sand > 0) h = mix(h, 9 + (h > 0 ? 24 * (1 - Math.exp(-h / 30)) : 2.5 * (Math.exp(h / 20) - 1)), sand);
  }
  // deserts: long wind-built dunes, and red mesas rising in steep terraces
  const dw = desertWeight(t, m) * sstep(2, 7, h) * (1 - mm);
  let dune = 0; // (how much the great dunes raise the sand here)
  let duneF = -1, duneSea = 0, mesaRise = 0; // (where on its wave the sand lies, 0 trough .. 0.66 crest .. 1 foot of the slip face, and how much of a sand sea this is: for the sand's colour only)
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
    const mesaH = mesa * sstep(0.45, 0.8, dw);
    h += mesaH;
    mesaRise = mesaH;
    // great dunes, wide sand seas of them as in the Sahara: tall sand hills, a long gentle back to the wind and a steeper slip face
    // on the lee side, their crests bowed by the wind (sand seas between the plains of small ripples)
    let sea = sstep(0.42, 0.6, vnoise(x * 0.0011 + 40, z * 0.0011 - 77) * 0.5 + 0.5 + wob * 0.02) * sstep(0.5, 0.9, dw) ; // (where a dune meets a mesa the sand banks up against its foot and spills over its edge, as it does in the Sahara: never a wall of sand cut off where the dune would stop)
    if (sea > 0.001) sea *= pitCalm(x, z); // (nor round a pit mine: its ramps were laid on the land as it was)
    if (sea > 0.001) {
      const p = u * 0.003 + wob * 0.06 + vnoise(x * 0.0006 - 5, z * 0.0006 + 12) * 0.45 + vnoise(x * 0.0019 - 5, z * 0.0019 + 12) * 0.06, f = p - Math.floor(p); // (some 330 m crest to crest; the rows bowed by broad, slow warps only, so no stretch of a slip face gets squeezed steeper)
      const back = sstep(0, 0.66, f), lee = sstep(1, 0.66, f), prof = f < 0.66 ? back * back * (1.6 - 0.6 * back) : lee; // (the slip face a third of it: tall dunes stand no steeper than sand will lie)
      dune = Math.max(0, prof * (24 + 16 * (vnoise(x * 0.0023 + 3, z * 0.0023 - 9) * 0.5 + 0.5)) * sea - mesaH); // (Sahara-like, jehoon Dec 24: 24 to 40 m; over a mesa only what rises above it)
      h += dune;
      duneF = f; duneSea = sea;
    }
  }
  // the great mesas past the burning ring (greatMesas.js): the valley floor and its tablelands in the place of the dunes
  greatMesaAt(x, z, h, GMS);
  const gmesa = GMS.k;
  if (gmesa > 0) { h = GMS.h; mesaRise = Math.max(mesaRise * (1 - gmesa), GMS.rise); dune *= 1 - gmesa; duneSea *= 1 - gmesa; if (gmesa > 0.5) duneF = -1; }
  // the sea floor offshore: deeper, and shaped (seaDeepen); the shore and the shallows stay as they were
  SEA.rock = 0;
  const deepen = h < -1 ? seaDeepen(x, z, h) : 0;
  h -= deepen;
  h = shapeBlossom(x, z, h, bf); // the blossom hills' low banks lifted, and their rolling swells
  const rv = Math.abs(fbm(x * 0.0022 + 900, z * 0.0022 - 300, 3));
  const rw = Math.max((1 - sstep(0.012, 0.05, rv)) * (1 - mm * 0.85) * (h > -1 ? 1 : 0) * (1 - sand), gmesa ? GMS.river : 0); // rivers (and the mesa country's own)
  h = mix(h, -2.6, rw);
  // everyday unevenness: low swells and hummocks on dry land, fading out at the water's edge
  const land = sstep(1, 4, h) * (1 - rw);
  h += vnoise(x * 0.09, z * 0.09) * 0.5 + (fbm(x * 0.035 + 7, z * 0.035 - 3, 2) * 1.6 + vnoise(x * 0.14, z * 0.14) * 0.35) * land;
  // the swamps, out past the hunting grounds nearest the plazas (swamp.js); the pit mines' ramps are cut after
  if (nearPit(x, z)) { SW.swamp = 0; SW.marsh = 0; } else { shapeSwamp(x, z, h, desertWeight(t, m), rw, SW); h = SW.h; } // (a pit mine and its banks stay as they are)
  PD.pond = 0;
  if (bf > 0) { carvePonds(x, z, h, PD); h = PD.h; } // the blossom hills' ponds, cut into the finished ground (blossom.js)
  h = pitRamps(x, z, h);
  bankWays(x, z, h, BW); crossings(x, z, BW); h = BW.h; // the ways up out of the gorges by the plazas (bankWays.js), and the ground at the ends of the bridges over them (plazaCrossings.js)
  shapeWonders(x, z, h, rw, rw > 0.5, W); // the salt flat and the great falls (wonders.js)
  if (W.lift || W.salt) { SW.swamp = 0; SW.marsh = 0; } // (no swamp where a wonder has shaped the land)
  shapeLens(x, z, W.h, LB); // a sky lens' dry bed (lens.js)
  const out = {
    h: LB.h,
    t, // temperature
    m, // moisture
    riv: W.riv,
    rw, // 0..1 how much of a river's bed this is (its banks the low end): for the banks' colour
    x, z, // where it was taken (season regions look it up)
    lift: W.lift, // how much higher the land stands here than it would (the falls' tableland): biome() goes by the ground under it
    salt: W.salt, // 0..1 the salt flat's white crust
    swamp: SW.swamp, // 0..1 a swamp (swamp.js)
    bloom: bf, // 0..1 the blossom hills (blossom.js)
    pond: PD.pond, // 0..1 one of their ponds and its bank: still water, a mossy bank (no sand, no surf)
    marsh: SW.marsh, // 0..1 swamp country's low ground: mud and moss rather than sand
    deepen, // how much deeper the sea floor lies here than in 1.1.1 and before (m; < 0 where a rock stands up off it)
    seaRock: SEA.rock, // 0..1 bare rock on the sea floor (a reef's old coral rock, a ridge, a ledged wall): the ground shows rock
    bed: LB.bed, // 0..1 the dry, cracked clay under a sky lens (lens.js)
    dune, // metres the great dunes raise the sand here
    duneF, // -1 off the sand seas, else where on its dune the sand lies (0 trough, 0.66 crest, 1 foot of the slip face)
    duneSea, // 0..1 how much of a sand sea this is
    mesaRise, // metres a red mesa's tiers raise the ground here (for the strata's colour only)
    gmesa, // 0..1 the great mesa country past the burning ring (greatMesas.js): desert however high it stands
    gmTop: gmesa ? GMS.top : 0, // 0..1 up on one of its flat tops
    oasis: 0, // 0..1 an oasis and its bank: damp sand, a green bank (oasis.js)
    way: BW.way, // 0..1 a trodden path: up out of a gorge by a plaza (bankWays.js), or to a bridge there (plazaCrossings.js)
    wet: 0, // 1 under an oasis's water (nothing grows there)
    oasisL: 0, // the height of that oasis's water
    lea: 0, fir: 0, daisy: 0, fold: 0, wind: 0, lawn: 0, wood: 0, // 0..1 the great meadows past the mesas (greatMeadows.js), what kind of place in them this is, and (wind) how long the grass stands
  };
  out.fire = 0; out.lava = -99; out.flow = -99; out.dead = 0; out.crust = 0; out.bare = 0; out.red = 0;
  if (fire > 0) { // the burning ring (volcano.js): its own ground, in the place of all that
    shapeRing(x, z, c, rv, BG); out.h = mix(out.h, BG.h, fire);
    out.fire = fire; // 0..1 how much of the ring this is
    out.lava = fire > 0.6 ? BG.lava : Math.min(BG.lava, -2 - (0.6 - fire) * 30); // m in from the lava's edge (< 0: off it)
    out.flow = BG.flow; out.dead = BG.dead; out.crust = BG.salt; out.bare = BG.rock; out.red = BG.red; // 0..1 the dead sea's floor; salt on it; bare rock; cinders burnt red
    const k = 1 - fire; out.deepen *= k; out.seaRock *= k; out.swamp *= k; out.marsh *= k; out.pond *= k; out.dune *= k; out.duneSea = 0; out.duneF = -1; if (fire > 0.5) out.riv = false;
    return out;
  }
  // the great meadows past the mesas (greatMeadows.js), smooth hills in the place of all that lay there
  if (x * x + z * z > LEA_FROM * LEA_FROM && greatMeadowAt(x, z, out.h, LEA).k > 0) {
    const a = LEA.k, b = 1 - a;
    out.h = LEA.h; out.lea = a * sstep(0.25, 1.1, LEA.h); out.fir = LEA.fir; out.daisy = LEA.daisy; out.fold = LEA.fold; out.wind = LEA.long; out.lawn = LEA.lawn; out.wood = LEA.wood; // (by the water the shore's own sand and the bed are the common ground's)
    out.t = mix(t, -0.05, a); out.m = mix(m, -0.3, a); // (open meadow: neither desert nor wood)
    out.rw *= b; out.lift *= b; out.salt *= b; out.swamp *= b; out.marsh *= b; out.deepen *= b; out.seaRock *= b; out.bed *= b; out.dune *= b; out.duneSea *= b; out.mesaRise *= b; out.gmesa *= b; out.gmTop *= b;
    if (a > 0.5) { out.riv = LEA.river > 0.5; out.duneF = -1; }
    return out;
  }
  // the desert's oases (oasis.js), cut last. (Judging a site the first time samples the land again, which reuses this
  // module's scratch objects: everything above is already copied out into out)
  if (!noOasis && desertWeight(t, m) > 0.4 && !out.lift && !out.salt && !gmesa) { // (none up on a mesa)
    OA.oasis = 0; OA.wet = 0; OA.L = 0;
    carveOasis(x, z, out.h, rawLand, OA);
    out.h = OA.h; out.oasis = OA.oasis; out.wet = OA.wet; out.oasisL = OA.L;
  }
  return out;
}

/**
 * The sea floor, offshore (from the 1.2 update; the versions before had the bare slope of the continents).
 * How much deeper (m) it lies here than the continents alone would put it; negative where a rock stands up off it.
 * Under 3 m nothing changes: the beaches and the shallows are as they were. Out from there:
 *   · everything half as deep again, and a drop-off — a steep wall falling some 16 m — where the shelf ends
 *   · far out, the deep: past ~26 m (as it was) it falls away to well over 100 m
 *   · canyons running out across the shelf
 *   · mounds, and rocky outcrops and pinnacles standing up off the floor (never breaking the surface: 2 m under at most)
 *   · the reefs' rock: where the reef field runs high (seaFields.js) the floor heaves up into a lumpy mass of old
 *     coral rock, knobs and ridges a few metres across (ridged noise), the living reef on top (seaFlora.js); sand
 *     runs in the channels between
 *   · rocky ground elsewhere (the boulder fields, the outcrops) broken by ridges, not swelling smoothly
 *   · the walls and the steeper slopes out past 12 m stepped into ledges (terraced), not one smooth fall
 * Sets SEA.rock (0..1): how much of it is bare rock (the ground shows rock there: splat()).
 */
const SEA = { rock: 0 };
const ridge = (v) => { const r = 1 - Math.abs(v); return r * r; };
export function seaDeepen(x, z, h) {
  const d = -h;
  const k = sstep(3, 14, d);
  SEA.rock = 0;
  if (k <= 0) return 0;
  const wob = vnoise(x * 0.004 + 71, z * 0.004 - 19) * 3;
  let extra = d * 0.5 * k;
  extra += sstep(14, 14.9, d + wob) * 16; // the drop-off
  extra += sstep(26, 46, d) * 24; // the deep
  const cn = 1 - Math.abs(vnoise(x * 0.0035 - 140, z * 0.0035 + 66));
  extra += cn ** 8 * 20 * k; // canyons
  // ledges: what lies out past 12 m stepped (a step every 3.5 m: a short steep fall, then a shelf), more so on walls
  const dd = d + extra, st = 3.5, q = (dd + vnoise(x * 0.05 - 3, z * 0.05 + 8) * 1.2) / st, fq = q - Math.floor(q);
  const terr = (Math.floor(q) + sstep(0.55, 0.95, fq)) * st - vnoise(x * 0.05 - 3, z * 0.05 + 8) * 1.2;
  const tk = sstep(12, 18, dd) * (0.45 + 0.4 * sstep(0.1, 0.5, cn ** 8 + sstep(14, 14.9, d + wob) * (1 - sstep(26, 30, d))));
  extra += (terr - dd) * tk;
  extra -= fbm(x * 0.02 + 9, z * 0.02 - 4, 3) * 3.5 * k; // mounds and hollows
  const crag = Math.max(0, vnoise(x * 0.03 + 3, z * 0.03 + 91) - 0.32);
  extra -= (crag * crag * 26 + Math.max(0, vnoise(x * 0.11 - 7, z * 0.11 + 2) - 0.2) * 1.6) * k; // outcrops, pinnacles, boulders
  // rocky ground: knobbed and ridged (the boulder fields, round the outcrops)
  const rocky = Math.max(sstep(0.56, 0.7, boulderField(x, z)), sstep(0.02, 0.12, crag)) * k;
  if (rocky > 0.001) extra -= (ridge(vnoise(x * 0.09 + 17, z * 0.09 - 23)) * 2.2 + ridge(vnoise(x * 0.21 - 5, z * 0.21 + 31)) * 0.8 - 0.9) * rocky;
  // the reefs' rock
  const reef = sstep(REEF_AT - 0.06, REEF_AT + 0.16, reefField(x, z)) * reefDepth(d + extra) * sstep(3, 7, d);
  if (reef > 0.001) {
    const l1 = ridge(vnoise(x * 0.13 + 5, z * 0.13 - 3)), l2 = ridge(vnoise(x * 0.26 - 8, z * 0.26 + 4));
    extra -= (1.4 + l1 * 3.2 + l2 * 1.1 + vnoise(x * 0.05 + 2, z * 0.05 - 9) * 0.8) * reef;
  }
  SEA.rock = Math.min(1, Math.max(reef * 1.15, rocky * 0.8, tk * sstep(0.5, 0.62, fq) * (1 - sstep(0.94, 1, fq)) * sstep(14, 20, d + extra))); // (a ledge's fall is rock; its shelf, sand and silt)
  if (h - extra > -2.5) extra = h + 2.5; // (never an island: 2 m under at the least, after the ground's small unevenness)
  return extra;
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

/** how snowed-over a peak is (0..1), out of the mountains' height and the climate: a peak in desert country stays
 *  bare rock. The one measure for both what the ground shows (groundColor, splat) and what counts as a snowy peak
 *  (biome): so a place is never called snowy (icy footing, igloos, the cold, its name) where no snow can be seen */
export const peakSnow = (s, d = weights(s)[0]) => (s.fire > 0 ? sstep(52, 60, s.h) * (1 - d) * (1 - sstep(0, 0.3, s.fire)) : sstep(52, 60, s.h) * (1 - d) * (1 - (s.lea || 0)));

export function biome(s) {
  const lh = s.lift ? s.h - s.lift : s.h; // (up on the falls' tableland: the ground it stands on)
  if (s.fire > 0.5) return 'volcano'; // the burning ring, all of it: its ash, its rock, its lava, its red pools (volcano.js)
  if (s.lea > 0.5 && lh > 0.6) return 'meadow'; // the great meadows past the mesas, however high their hills (greatMeadows.js)
  if (((s.swamp > 0.5 && lh > -1.2) || (s.marsh > 0.5 && lh > -0.3)) && lh < 3) return 'swamp'; // (its pools too: shallow still water; its rising edge is the land round it)
  if (lh < -0.3) return s.riv ? 'river' : 'sea';
  if (s.salt > 0.5) return 'salt';
  if (lh < (s.bloom > 0.5 ? 0.9 : 2.2)) return 'beach'; // (the blossom hills: green to the water's edge)
  const [d, w, f] = weights(s);
  if (WINTER.r && d < 0.5 && zoneAt(WINTER, s.x, s.z) > 0.5) return 'snow'; // the ?winter preview's ground: snowy meadow
  if (d > 0.5 && s.h < 52) return 'desert'; // mesas stay desert
  if (s.gmesa > 0.5) return 'desert'; // and the great mesas past the ring, however high (greatMesas.js)
  if (peakSnow(s, d) > 0.6) return 'snow'; // (where the snow plainly shows: a desert's high ground is bare, a mountain)
  if (lh > 36) return 'mountain';
  if (s.bloom > 0.5) return 'meadow'; // the blossom hills: a flowering meadow under cherries (their own trees)
  if (w > 0.5) return 'jungle';
  return f > 0.5 ? 'forest' : 'meadow';
}

export const BIOME_NAME = {
  sea: 'Sea', river: 'River', beach: 'Beach', desert: 'Desert', meadow: 'Meadow',
  forest: 'Forest', jungle: 'Jungle', mountain: 'Mountain', snow: 'Snowy peak', salt: 'Salt flat', swamp: 'Swamp', volcano: 'Volcanic land',
};

const C = {
  beach: [0.91, 0.83, 0.6], beachGold: [0.93, 0.77, 0.5], beachShell: [0.95, 0.92, 0.82], wrack: [0.3, 0.26, 0.17], desert: [0.89, 0.71, 0.44], erg: [0.9, 0.6, 0.33], reg: [0.55, 0.42, 0.3], clayPan: [0.9, 0.83, 0.7], interdune: [0.82, 0.69, 0.5], duneCrest: [0.95, 0.75, 0.48], slipFace: [0.88, 0.52, 0.27], meadow: [0.47, 0.6, 0.33], dryMeadow: [0.66, 0.6, 0.36],
  forest: [0.29, 0.45, 0.23], jungle: [0.2, 0.4, 0.18], mountain: [0.5, 0.46, 0.42], gravel: [0.55, 0.52, 0.46], silt: [0.36, 0.32, 0.26], rockCool: [0.41, 0.42, 0.44], rockWarm: [0.58, 0.48, 0.37], alpine: [0.42, 0.48, 0.3],
  snow: [0.95, 0.96, 0.98], snowBlue: [0.89, 0.93, 1.0], snowWarm: [0.99, 0.97, 0.93], deep: [0.3, 0.34, 0.3], sprayMoss: [0.2, 0.36, 0.12], deepSand: [0.52, 0.5, 0.42], deepSilt: [0.24, 0.27, 0.25], seagrassBed: [0.25, 0.3, 0.16], mesa: [0.78, 0.45, 0.3], mesaFloor: [0.74, 0.47, 0.32], mesaCream: [0.88, 0.7, 0.5], mesaDeep: [0.6, 0.27, 0.17],
  fallMeadow: [0.68, 0.54, 0.29], fallFloor: [0.56, 0.38, 0.2], // autumn: straw-gold grass, a floor of fallen leaves
  leafFloor: [0.62, 0.26, 0.1], path: [0.5, 0.39, 0.27], // a walk's packed-earth path
  salt: [0.93, 0.93, 0.91], saltClay: [0.66, 0.56, 0.43], saltRind: [0.82, 0.8, 0.75], // the salt flat
  bed: [0.7, 0.62, 0.52], bedRing: [0.55, 0.47, 0.38], bedCrust: [0.88, 0.86, 0.8], // a sky lens' dry lake bed: pale cracked clay
  swamp: [0.25, 0.29, 0.15], mud: [0.27, 0.22, 0.14], peat: [0.2, 0.17, 0.11], sphagnum: [0.45, 0.5, 0.2], ironSeep: [0.5, 0.28, 0.12], // a swamp's dark moss, and the mud round its pools
  // the burning ring: black ash, dark rock, cinders burnt red, the dead sea's cracked mud and its salt, and lava (over 1: farland.js makes it glow)
  ash: [0.07, 0.066, 0.071], lavaRock: [0.135, 0.118, 0.117], cinder: [0.3, 0.105, 0.07], deadMud: [0.36, 0.25, 0.195], crust: [0.5, 0.43, 0.39], lava: [1.9, 0.42, 0.06],
  // the blossom hills: fresh spring grass, the colours of the wildflower drifts, petals, pale warm stone up high
  spring: [0.6, 0.74, 0.36], spring2: [0.7, 0.8, 0.42], petal: [0.95, 0.8, 0.86], stone: [0.68, 0.64, 0.58],
  fPink: [0.88, 0.56, 0.7], fWhite: [0.92, 0.92, 0.86], fBlue: [0.52, 0.52, 0.86], fRed: [0.9, 0.5, 0.32], bank: [0.3, 0.38, 0.17], leaFir: [0.37, 0.5, 0.21], leaGold: [0.78, 0.66, 0.3], leaDaisy: [0.37, 0.495, 0.21], leaFold: [0.335, 0.485, 0.2], leaLawn: [0.36, 0.525, 0.195], leaFloor: [0.21, 0.3, 0.13], daisyWhite: [0.93, 0.93, 0.88], oMud: [0.4, 0.33, 0.21], oBank: [0.35, 0.5, 0.19], sward: [0.36, 0.52, 0.16],
};

/** how sun-dried the open meadow is here (0..1): straw-coloured patches some tens of metres wide, ragged at the edges,
 *  gathered in some stretches of the land and rare in others. The ground and the grass on it (grass.js) both go by it */
export function meadowDry(x, z) {
  const broad = vnoise(x * 0.0065 + 31, z * 0.0065 - 8), patch = vnoise(x * 0.035 + 7, z * 0.035 - 3), fray = vnoise(x * 0.16 - 5, z * 0.16 + 2);
  return sstep(0.02, 0.62, patch * 0.75 + broad * 0.4 + fray * 0.16);
}

/** 1 where a pattern of wavelength wl (m) shows at points step m apart, 0 where it would only speckle */
const fineAt = (wl, step) => sstep(wl * 0.6, wl * 0.25, step);
/** within 500 m of one of the great falls (a quick look before the exact distance) */
const FALLS_XZ = Float64Array.from(FALLSES.flatMap((G) => [G.x, G.z]));
function nearFalls(x, z) { for (let i = 0; i < FALLS_XZ.length; i += 2) if (Math.abs(x - FALLS_XZ[i]) < 500 && Math.abs(z - FALLS_XZ[i + 1]) < 500) return true; return false; }
/** how far the lava's light reaches into the ground's colour at a sheet this coarse (farland.js sets it: m) */
export const LAVA_LOOK = { wide: 0, rivers: false }; // (rivers: only what runs on the plains; the volcanoes' own streams are drawn by volcanoView.js)
function fireColor(s, x, z, o) {
  const v = 1 + vnoise(x * 0.2, z * 0.2) * 0.12, a = vnoise(x * 0.017, z * 0.017) * 0.5 + 0.5, lv = LAVA_LOOK.wide > 0 ? sstep(-LAVA_LOOK.wide, LAVA_LOOK.wide * 0.25, LAVA_LOOK.rivers && s.flow > s.lava - 6 ? -99 : s.lava) : 0;
  for (let k = 0; k < 3; k++) {
    let g = mix(C.ash[k], C.lavaRock[k], Math.max(s.bare, a * 0.55));
    g = mix(g, C.cinder[k], s.red); g = mix(g, C.deadMud[k], s.dead); g = mix(g, C.crust[k], s.crust * 0.85);
    o[k] = mix(g * v, C.lava[k], lv);
  }
  return o;
}
/** the great meadows' own ground (greatMeadows.js): the grass that stands there, seen as a field of it is */
function leaColor(s, x, z, o, step) {
  const open = Math.max(0, 1 - s.lawn), gold = leaGold(x, z, s) * 0.8, white = step > 8 ? leaDaisy(x, z, s) * 0.3 : 0, v = 1 + vnoise(x * 0.02 + 9, z * 0.02) * 0.05; // (the daisies: from afar only a paler hillside; near by the ground's own specks, leaGround.js)
  for (let k = 0; k < 3; k++) {
    let g = open * C.leaFold[k] + s.lawn * C.leaLawn[k];
    g = mix(g, C.leaFir[k], s.fir * 0.8 * open); g = mix(g, C.leaDaisy[k], s.daisy * open); g = mix(g, C.leaFloor[k], s.wood);
    g = mix(g, C.leaGold[k], gold); g = mix(g, C.daisyWhite[k], white);
    o[k] = g * v;
  }
  return o;
}
const FC = [0, 0, 0];
const TWO = [0, 0, 0];
export function groundColor(s, x, z, o, step = 1.5) {
  tinted(s, x, z, o, step); if (!LOOP.on && !LOOP.deep) return o; const q = other(x, z); if (!q || q.k <= 0) return o;
  const { k } = q; tinted(land(q.x, q.z), q.x, q.z, TWO, step); for (let i = 0; i < 3; i++) o[i] += (TWO[i] - o[i]) * k; return o; // (the ring's seam)
}
/** the true land's own colour (`land`, above) */
export const trueColor = (s, x, z, o, step = 1.5) => tinted(s, x, z, o, step);
function tinted(s, x, z, o, step) {
  // step: metres between the points this colours (the near ground 1.5; the far sheets 24 and 64, the map coarser): a
  // pattern finer than the points can carry is drawn as its average there, not as speckle (farland.js, map.js)
  if (s.fire >= 1) return fireColor(s, x, z, o);
  const [d, w, f] = weights(s), v = 1 + vnoise(x * 0.2, z * 0.2) * 0.07;
  const sh = s.lift ? s.h - s.lift : s.h; // (the falls' tableland: coloured as the ground it was raised from)
  const fall = autumnAt(x, z) * (1 - d) * (1 - sstep(30, 40, sh));
  const litter = fall ? litterAt(x, z) : 0;
  const trail = fall ? pathAt(x, z) : 0;
  const way = s.way || 0; // (a trodden path up out of a gorge: bare earth, the snow on it worn away)
  const snowy = winterAt(x, z) * (1 - d) * sstep(1.6, 3, sh) * (1 - 0.85 * way);
  // the blossom hills (blossom.js): the spring meadow, its wildflower drifts, petals under the cherries, the avenue
  const bl = s.bloom ? s.bloom * sstep(0.5, 2.2, sh) * (1 - sstep(28, 40, sh)) : 0;
  const open = (1 - f) * (1 - d) * (1 - w) * (1 - bl) * (1 - sstep(24, 34, sh)), dry = open > 0.02 ? meadowDry(x, z) * open * 0.42 : 0;
  let fd = null, ft = 0, pet = 0, ap = 0, sv = 0, sw = 0;
  const rb = (s.rw > 0 ? sstep(0, 0.3, s.rw) : 0) * (1 - d * 0.8) * (1 - (s.bloom || 0)) * (1 - Math.max(s.swamp || 0, s.marsh || 0));
  const rsand = rb > 0.01 ? sstep(0.45, 0.7, vnoise(x * 0.03 + 21, z * 0.03 - 8) * 0.5 + 0.5) : 0; // (sandy bars here and there)
  // snow is never one white: wind lays it in long drifts, their hollows taking the sky's blue, their crests a warmer white (colour only)
  const sfull = sstep(0.75, 1, Math.max(peakSnow(s, d), snowy));
  let sdr = 0, swm = 0;
  if (sfull > 0) { sdr = mix(0.45, sstep(0.3, 0.75, vnoise(x * 0.045 + 7, z * 0.012 - 3) * 0.5 + 0.5 + vnoise(x * 0.11, z * 0.11 + 5) * 0.1), fineAt(22, step)), swm = sstep(0.55, 0.85, vnoise(x * 0.02 - 13, z * 0.02 + 2) * 0.5 + 0.5); } // (only where the snow lies thick enough to show them)
  let bogA = 0, bogB = 0, bogC = 0;
  if (s.marsh) {
    bogA = sstep(0.4, 0.7, vnoise(x * 0.03 + 41, z * 0.03 - 17) * 0.5 + 0.5); // (peat in broad patches)
    bogB = mix(0.2, sstep(0.6, 0.8, vnoise(x * 0.08 - 9, z * 0.08 + 33) * 0.5 + 0.5 + vnoise(x * 0.2, z * 0.2) * 0.06), fineAt(12, step)); // (moss cushions a few metres across)
    bogC = mix(0.15, sstep(0.62, 0.8, vnoise(x * 0.05 + 3, z * 0.05 + 71) * 0.5 + 0.5), fineAt(20, step)); // (iron seeps here and there)
  }
  const dpl = d * (1 - sstep(1, 6, s.dune || 0)) * (1 - sstep(0.5, 3, s.mesaRise || 0)) * (1 - (s.oasis || 0)) * (1 - (s.salt || 0)) * sstep(2, 4, sh);
  let regA = 0, panA = 0;
  if (dpl > 0.01) {
    regA = sstep(0.5, 0.72, vnoise(x * 0.006 + 88, z * 0.006 - 41) * 0.5 + 0.5 + vnoise(x * 0.03, z * 0.03 + 7) * 0.08); // (gravel plains a few hundred metres across)
    panA = sstep(0.74, 0.86, vnoise(x * 0.014 - 5, z * 0.014 + 63) * 0.5 + 0.5); // (clay pans, rarer and smaller)
  }
  const sgr = sh < -1 && !s.riv ? sstep(0.52, 0.66, meadowField(x, z)) * sstep(1.3, 3, -sh) * (1 - sstep(9, 13, -sh)) * (1 - (s.seaRock || 0)) * 0.7 : 0;
  let bGold = 0, bShell = 0, wrk = 0;
  const marshW = s.marsh ? Math.max(s.swamp || 0, s.marsh * (1 - sstep(2.2, 3.2, sh))) : 0;
  if (sh < 3 && sh > -1 && !rb && marshW < 1) { // (where a swamp's moss covers it all, no beach shows)
    const bn = vnoise(x * 0.0025 - 61, z * 0.0025 + 19) * 0.5 + 0.5; // (one beach to the next, ~400 m)
    bGold = sstep(0.55, 0.75, bn); bShell = sstep(0.45, 0.25, bn);
    wrk = (1 - sstep(0.1, 0.2, Math.abs(sh - 1.15))) * sstep(0.45, 0.6, vnoise(x * 0.18 + 5, z * 0.18 - 3) * 0.5 + 0.5) * (1 - d) * (1 - (s.marsh || 0)) * 0.55 * fineAt(6, step); // (in clumps along the line, gaps between; too thin to show from afar)
  }
  const dpf = sh < -12 && !s.riv ? sstep(-12, -18, sh) * (1 - (s.seaRock || 0)) : 0;
  const dpS = dpf > 0.01 ? sstep(0.35, 0.65, vnoise(x * 0.012 + 33, z * 0.012 - 71) * 0.5 + 0.5 + vnoise(x * 0.06 - 2, z * 0.06 + 5) * 0.1) : 0;
  let bedRingK = 0;
  if (s.bed) { const LZ = lensOf(x, z), lr = LZ ? Math.hypot(x - LZ.x, z - LZ.z) : 0; bedRingK = mix(0.3, sstep(0.55, 0.72, vnoise(lr * 0.16 + 3, 11.7) * 0.5 + 0.5), fineAt(7, step)); } // (rings round the bed's middle, ~6 m apart, as the shore drew in)
  let spray = 0, sprayM = 0;
  if (!s.lift && sh > -0.3 && sh < 30 && nearFalls(x, z)) { // (a quick look first: the falls lie many km apart)
    const fd = fallsDist(x, z);
    if (fd < 110) { spray = 1 - sstep(25, 110, fd); sprayM = mix(0.5, sstep(0.4, 0.6, vnoise(x * 0.09 + 13, z * 0.09 - 6) * 0.5 + 0.5), fineAt(11, step)); }
  }
  const mtn = sstep(30, 40, sh) * (1 - d) * (1 - (s.bloom || 0));
  let mt1 = 0, mt2 = 0, mt3 = 0;
  if (mtn > 0.01) {
    if (sh > 34 && s.h < 60) mt1 = sstep(0.3, 0.7, vnoise(x * 0.011 + 17, z * 0.011 - 23) * 0.5 + 0.5 + vnoise(x * 0.05, z * 0.05 + 9) * 0.12); // (patches some 90 m across, ragged edges)
    if (sh < 44) mt2 = mix(0.3, sstep(0.55, 0.75, vnoise(x * 0.04 - 31, z * 0.04 + 6) * 0.5 + 0.5), fineAt(25, step)); // (turf in clumps)
    if (sh > 45 && s.h < 60) mt3 = sstep(0.58, 0.72, vnoise(x * 0.022 + 51, z * 0.022 - 4) * 0.5 + 0.5 + (vnoise(x * 0.09, z * 0.09 - 3) * 0.08)); // (snow patches)
  }
  if (bl > 0.01) {
    fd = flowerDrifts(x, z); ft = flowerPatch(x, z) * 0.22; pet = petalsAt(x, z) * 0.75; ap = pathHere(x, z); sw = swardAt(x, z) * 0.85;
    sv = vnoise(x * 0.05 + 4, z * 0.05 - 2) * 0.5 + 0.5;
  }
  // (the weights below are the same for red, green and blue: worked out once, not three times)
  const mtnW = sstep(30, 40, sh) * (1 - d), ergW = sstep(2, 14, s.dune || 0), mesaW = d * sstep(10, 18, sh) * 0.6 * (1 - ergW);
  const rockW = mtn * sstep(34, 42, sh) * (1 - sstep(52, 60, s.h)) * 0.75, turfW = mtn * mt2 * (1 - sstep(36, 44, sh)) * 0.6, oldSnowW = mtn * mt3 * sstep(45, 52, sh) * (1 - sstep(52, 60, s.h)) * 0.85;
  let bedsB = 0, bedsW = 0;
  if (s.mesaRise > 0.5) { const bt = sh * 0.2 + vnoise(x * 0.008 + 3, z * 0.008 - 5) * 0.6; bedsB = sstep(0.3, 0.7, mix(0.5, vnoise(bt, 7.3) * 0.5 + 0.5, fineAt(8, step))); bedsW = d * sstep(0.5, 4, s.mesaRise) * (1 - ergW) * 0.62; }
  // the great mesas past the ring (greatMesas.js): red rock through and through, the valley floor between them a red-orange
  // sand and soil, as in canyon country (not the pale sand of the dunes)
  const gmK = s.gmesa || 0, gmRock = gmK * sstep(3, 14, s.mesaRise || 0);
  if (gmK > 0) bedsW = Math.max(bedsW, gmRock * 0.82) * (1 - (s.gmTop || 0) * 0.85); // (the beds show in the walls; the tops are the one caprock)
  let duneDs = 0, crestW = 0, slipW = 0;
  if (s.duneF >= 0) { duneDs = d * (s.duneSea || 0); crestW = duneDs * ergW * mix(0.1, 1 - sstep(0, 0.07, Math.abs(s.duneF - 0.66)), fineAt(40, step)) * 0.5; slipW = duneDs * ergW * sstep(0.68, 0.76, s.duneF) * 0.32; }
  const peakW = peakSnow(s, d), beachW = sstep(1.4, 3, sh), deepW = sstep(0, -14, sh);
  for (let k = 0; k < 3; k++) {
    const snowK = sfull > 0 ? mix(mix(C.snow[k], C.snowBlue[k], sdr * 0.55 * sfull), C.snowWarm[k], swm * (1 - sdr) * 0.5 * sfull) : C.snow[k]; // (thin snow at its edge stays plain white)
    let g = mix(C.meadow[k], C.forest[k], f);
    if (dry) g = mix(g, C.dryMeadow[k], dry);
    g = mix(g, C.jungle[k], w);
    g = mix(g, C.desert[k], d);
    g = mix(g, C.mountain[k], mtnW);
    if (mtn > 0.01) { // the mountain's own stone, as on a real range (colour only): cool grey and warm iron-brown rock in broad patches,
      // tufts of alpine turf at its lower edge, and old snow lingering in hollows a little below the snowline
      g = mix(g, mix(C.rockCool[k], C.rockWarm[k], mt1), rockW); // (the bare rock: the lower slopes keep their own ground; under the snowcap, the snow's)
      g = mix(g, C.alpine[k], turfW);
      g = mix(g, snowK, oldSnowW);
    }
    g = mix(g, C.mesaFloor[k], gmK * (1 - gmRock) * 0.75); // (the great mesas' valley floor)
    g = mix(g, C.mesa[k], Math.max(mesaW, gmRock * 0.85)); // higher desert ground reddens (the great dunes: sand, not rock, however high they stand)
    if (dpl > 0.01) { // the open desert between dunes and mesas, as in the Sahara (colour only): broad plains of dark, wind-polished
      // gravel (reg), and here and there a pale crusted clay pan where rain once stood
      g = mix(g, C.reg[k], dpl * regA * 0.6);
      g = mix(g, C.clayPan[k], dpl * panA * (1 - regA) * 0.65);
    }
    if (bedsW > 0) g = mix(g, mix(C.mesaCream[k], C.mesaDeep[k], bedsB), bedsW); // a mesa's walls show their beds: cream and deep red sandstone in level bands, ~5 m thick, a little wavy (colour only; from afar they average out)
    g = mix(g, C.erg[k], d * ergW * 0.75); // the sand seas' own colour: a deeper, warmer gold-orange, as the Sahara's ergs are
    if (duneDs > 0) { // the dune's own light, as in the Sahara (colour only): the flat corridors between the dunes paler, greyer,
      // packed and stony; a sharp crest the wind keeps scouring pale; the slip face of loose sand just slid a richer orange
      g = mix(g, C.interdune[k], duneDs * (1 - ergW) * 0.55);
      g = mix(g, C.duneCrest[k], crestW);
      g = mix(g, C.slipFace[k], slipW);
    }
    g = mix(g, snowK, peakW); // (and the snow lies over it, white)
    if (fall) g = mix(g, mix(C.fallMeadow[k], C.fallFloor[k], Math.max(f, w, litter * 0.6)), fall * 0.85);
    if (trail) g = mix(g, C.path[k], trail * 0.9);
    if (litter) g = mix(g, C.leafFloor[k], litter * fall * 0.75); // russet under the maples
    if (way) g = mix(g, C.path[k], way * 0.8);
    if (snowy) g = mix(g, snowK, snowy);
    if (s.salt) { // the salt flat's white crust; round its edge, as on a real playa, the ground goes from a brown clay crust
      // through a dirty grey-white rind to the pure salt (colour only)
      const edge = mix(C.saltClay[k], C.saltRind[k], sstep(0.35, 0.75, s.salt));
      g = mix(g, mix(edge, C.salt[k], sstep(0.75, 0.97, s.salt)), sstep(0, 0.4, s.salt));
    }
    if (s.bed) { // the clay a lake left when it fell into the sky (lens.js); as a lake that dried does, rings round its bowl where the
      // water stood a while as it fell, and a white crust of what it left at its old shore (colour only)
      const rim = sstep(0.15, 0.45, s.bed) * (1 - sstep(0.55, 0.85, s.bed));
      let bc = mix(C.bed[k], C.bedRing[k], bedRingK * 0.8);
      bc = mix(bc, C.bedCrust[k], rim * 0.65);
      g = mix(g, bc, s.bed);
    }
    if (rb > 0.01) { // a river's banks are no sea beach: grey-brown gravel bars and pebbles, sandy in patches, and dark wet silt at the water
      const bank = mix(mix(C.gravel[k], C.beach[k], rsand * 0.6), C.silt[k], (1 - sstep(0.12, 0.55, sh)) * 0.85);
      g = mix(g, mix(g, bank, 1 - beachW), rb); // (only the low ground that would have been beach)
    }
    // a sea beach (colour only): each its own sand, warm gold on one, near-white shell sand on another, and along the
    // top of the wet sand the line of dark weed and drift the high tide left
    if (beachW < 1) {
      let bk = mix(mix(C.beach[k], C.beachGold[k], bGold * 0.6), C.beachShell[k], bShell * 0.6);
      bk = mix(bk, C.wrack[k], wrk);
      g = mix(bk, g, beachW + (1 - beachW) * rb);
    } // (the sea's beaches as they were)
    if (s.marsh) { // a swamp: moss, mud at the water (no sand); the moss in its own patches as a real bog's is (colour only):
      // dark peat, bright cushions of sphagnum, and rust-orange iron seeps where the water stands at the mud's edge
      let moss = mix(mix(C.swamp[k], C.peat[k], bogA * 0.7), C.sphagnum[k], bogB * 0.55);
      const mud = mix(C.mud[k], C.ironSeep[k], bogC * (1 - sstep(0.1, 0.45, s.h)) * 0.6);
      g = mix(g, mix(mud, moss, sstep(0.05, 0.5, s.h)), Math.max(s.swamp, s.marsh * (1 - sstep(2.2, 3.2, sh))));
    }
    if (fd) {
      let sp = mix(C.spring[k], C.spring2[k], sv);
      sp = mix(sp, C.sward[k], sw); // (under the long grass, its own deeper green: the tufts read as one mass)
      sp = mix(sp, C.fPink[k], fd[0] * ft); sp = mix(sp, C.fWhite[k], fd[1] * ft); sp = mix(sp, C.fBlue[k], fd[2] * ft * 0.8); sp = mix(sp, C.fRed[k], fd[3] * ft * 0.6);
      sp = mix(sp, C.petal[k], pet);
      if (ap) sp = mix(sp, mix(C.path[k], C.petal[k], 0.25), ap * 0.92);
      g = mix(g, sp, bl);
    }
    if (s.pond) g = mix(g, mix(C.mud[k], C.bank[k], sstep(-0.2, 0.6, sh)), s.pond * (1 - sstep(0.6, 1.8, sh))); // a pond: mud under the water, a mossy bank
    if (s.oasis) { // an oasis: dark wet mud under the water and at its edge, a green bank, then damp sand back to the dunes
      const oh = s.h - s.oasisL;
      g = mix(g, mix(C.oMud[k], C.oBank[k], sstep(0.05, 0.5, oh)), s.oasis * (1 - sstep(0.9, 2.2, oh))); // (lighter than a swamp's: wet sand under clear desert water, a bank in full sun)
      g = mix(g, C.oMud[k], s.oasis * 0.22 * (1 - sstep(2.2, 3.5, oh)) * sstep(0.9, 2.2, oh)); // (damp sand, a little darker)
    }
    if (spray > 0.01) { // round the foot of the great falls, where the spray never stops (colour only): the ground dark and wet,
      // and thick bright moss in patches, as below every big waterfall
      g = mix(g, g * 0.72, spray * 0.8);
      g = mix(g, C.sprayMoss[k], spray * sprayM * 0.7);
    }
    if (s.bloom && sh > 28) g = mix(g, C.stone[k], s.bloom * sstep(28, 40, sh) * 0.75); // the high rock: pale warm stone
    if (sgr > 0.01) g = mix(g, C.seagrassBed[k], sgr); // under a seagrass meadow the floor is its dark olive mat, as from a boat one sees it (colour only)
    g = mix(g, C.deep[k], deepW);
    if (dpf > 0.01) g = mix(g, mix(C.deepSilt[k], C.deepSand[k], dpS), dpf * 0.6); // the deep floor as a diver finds it (colour only): pale sand plains, dark silt in the hollows
    o[k] = g * v;
  }
  if (s.lea > 0) { leaColor(s, x, z, FC, step); for (let k = 0; k < 3; k++) o[k] = mix(o[k], FC[k], s.lea); }
  if (s.fire > 0) { fireColor(s, x, z, FC); for (let k = 0; k < 3; k++) o[k] = mix(o[k], FC[k], s.fire); }
  return o;
}

/** Splat weights for the terrain shader: grass, sand, rock, snow */
export function splat(s, o, k) {
  if (s.fire > 0.5) { o[k] = 0; o[k + 1] = 1 - s.bare; o[k + 2] = s.bare; o[k + 3] = 0; return; } // (sand and rock: what they look like there is the ring's own, terrainMaterial.js)
  const d = weights(s)[0], sh = s.lift ? s.h - s.lift : s.h;
  const sn = Math.max(peakSnow(s, d), sstep(0.15, 0.6, winterAt(s.x, s.z)) * sstep(1.6, 3, sh) * (1 - d) * (1 - 0.85 * (s.way || 0)), s.salt || 0); // (salt: white as snow)
  const rk = Math.max(sstep(30, 40, sh) * (1 - sn) * (1 - d) * (1 - (s.lea || 0)), s.seaRock || 0, (s.gmesa || 0) * sstep(8, 30, s.mesaRise || 0)); // (the great mesas: bare red rock, tops and walls: greatMesas.js)
  const sd = clamp(Math.max(1 - sstep(1.4, 3, sh), d, (s.bed || 0) * 0.85, (s.way || 0) * 0.8) * (1 - rk - sn) * (1 - Math.max(s.swamp || 0, s.marsh || 0)) * (1 - (s.bloom || 0) * sstep(0.4, 1.6, sh)) * (1 - Math.max(s.pond || 0, (s.oasis || 0) * 0.85)), 0, 1); // (a swamp's low ground is mud and moss, not sand; a lens' bed is bare clay; the blossom hills are green to the water)
  o[k] = Math.max(0, 1 - sn - rk - sd);
  o[k + 1] = sd;
  o[k + 2] = rk;
  o[k + 3] = sn;
}
