// Two great places shaped into the land itself, the same for every player (world.js asks here for every point):
//
//   · the salt flat (소금사막): a wide white basin among the red mesas east of the plazas. Every evening a shower
//     comes in before dark and leaves a thin sheet of water on it; all night the stars and the Milky Way lie in it
//     as in a mirror, and the sunrise too; as the morning comes on, the water slowly dries off into white crust again;
//   · the great falls (큰 폭포): west of the plazas a river runs out over a raised tableland and drops off its rim in a
//     wide horseshoe, into a pool that opens to the sea.
//
// Where they are was found once by a scan of the terrain (fixed here like the pit ramps in world.js); the shapes are
// pure functions of (x, z), so nothing needs to be worked out at start. wondersView.js draws the water, the sky's
// reflection, the falls and the mist; this file has no three.js in it, so the tests can ask it anything.
import { vnoise, sstep, mix } from './noise.js';

/* ------------------------------------------------------------------ salt flat */

/** the salt flats: middle, radius of the level white ground, width of the edge back to the land, its height. The
 *  first (SALT) ~9 km out east, a long way for travellers of Lv.20 or so; four more further out (13–23 km), one each
 *  way, where a scan found wide open ground (a few, far fewer than the swamps: each one is a journey) */
export const SALTS = [
  { x: 9160, z: -3800, r: 360, edge: 110, h: 16 },
  { x: 17357, z: 7728, r: 340, edge: 120, h: 22 }, // east-south-east, in the red desert (~19 km)
  { x: -1359, z: 12929, r: 320, edge: 130, h: 20 }, // south, among meadows (~13 km)
  { x: -18954, z: 1325, r: 330, edge: 130, h: 21 }, // west (~19 km)
  { x: 15390, z: -17092, r: 320, edge: 130, h: 20 }, // far north-east, in the jungle's edge (~23 km)
];
export const SALT = SALTS[0];
const outOf = (S) => S.r + S.edge + 45; // nothing of a flat reaches past this
/** the salt flat nearest (x, z) (by its rim) */
export function saltOf(x, z) {
  let best = SALTS[0], bd = Infinity;
  for (const S of SALTS) { const d = Math.hypot(x - S.x, z - S.z) - S.r; if (d < bd) { bd = d; best = S; } }
  return best;
}
/** the salt flat whose ground reaches (x, z), or null */
function saltHere(x, z) {
  for (const S of SALTS) { const dx = x - S.x, dz = z - S.z, o = outOf(S); if (dx * dx + dz * dz < o * o) return S; }
  return null;
}

/** how far in (the edge wanders, so it is no circle): negative inside the level ground (of the nearest flat, or S) */
export function saltD(x, z, S = saltOf(x, z)) {
  const dx = x - S.x, dz = z - S.z;
  return Math.sqrt(dx * dx + dz * dz) + vnoise(x * 0.007 + 5, z * 0.007 - 9) * 42 - S.r;
}
/** 0..1: how much of a salt flat's crust lies here (1 on the level white ground) */
export function saltAt(x, z) {
  const S = saltHere(x, z);
  return S ? 1 - sstep(-30, 18, saltD(x, z, S)) : 0;
}
/** 0..1: how close to a salt flat (1 on it, nothing beyond ~600 m out): its sky, its weather */
export function saltNear(x, z) {
  const S = saltOf(x, z), d = Math.hypot(x - S.x, z - S.z);
  return 1 - sstep(S.r, S.r + 600, d);
}

/** How much water stands on the salt flat at time of day t (0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk), 0..1.
 *  Dry and white through the day; a shower before dark (SALT_RAIN) lays the water down, it lies all night and
 *  through the sunrise, and dries off slowly as the morning comes on. The same for everyone (the world's clock). */
export const SALT_RAIN = [0.625, 0.722];
export const SALT_DRY = [0.27, 0.43];
export function saltFlood(t) {
  t = ((t % 1) + 1) % 1;
  if (t >= SALT_RAIN[0] + 0.005) return sstep(SALT_RAIN[0] + 0.005, SALT_RAIN[1], t); // filling while it rains, full at dusk
  if (t < SALT_DRY[0]) return 1; // all night, and the sunrise
  return 1 - sstep(SALT_DRY[0], SALT_DRY[1], t); // the morning dries it
}
/** the weather the salt flat keeps at time t: the evening shower, then clear skies all night and through the
 *  sunrise (stars and a sunrise to see in the water); the rest of the day the sky does as it likes (null) */
export function saltWeather(t) {
  t = ((t % 1) + 1) % 1;
  if (t >= SALT_RAIN[0] && t < SALT_RAIN[1]) return 'rain';
  if (t >= SALT_RAIN[1] || t < 0.4) return 'clear';
  return null;
}

/* ---------------------------------------------------------------- great falls */

/** The falls: C is where the river leaves the rim (the middle of the horseshoe's mouth), D the way it flows
 *  (downstream, toward the pool and the sea). In the falls' own frame, s runs along D (negative: up on the
 *  tableland) and t across it (along N = D turned a quarter to the left). */
export const FALLS = {
  x: -3497, z: 2109, dx: 0.9281, dz: -0.3724, // ~3.6 km out west: for travellers of Lv.10 or so
  lift: 30,       // m: how high the tableland stands (and so the drop)
  hw: 56,         // m: half the width of the horseshoe (the falling water)
  hs: 30,         // m: how far its middle is worn back upstream
  cliff: 4,       // m: across which the rim falls away
  pl: 180,        // m: round the falls the tableland runs this far back at its full height
  upf: 100,       // m: and comes down to the land's own height over this (the river's own valley goes on: RIVER)
  tn: 200, sn: 130, // to the north (t < 0): full height, then fading over
  ts: 105, ss: 95,  // to the south
  bl: 72,         // m: the wide upper pool runs back this far from the rim
  pool: 78,       // m: the plunge pool below
};
{ const l = Math.hypot(FALLS.dx, FALLS.dz); FALLS.dx /= l; FALLS.dz /= l; }
const F = FALLS, WATER_UP = F.lift + 0.4; // the upper river's surface, at full height

/** the falls' frame: [s, t] */
export function fallsFrame(x, z) {
  const ox = x - F.x, oz = z - F.z;
  return [ox * F.dx + oz * F.dz, -ox * F.dz + oz * F.dx];
}
/** back to the world: [x, z] */
export function fallsWorld(s, t) { return [F.x + F.dx * s - F.dz * t, F.z + F.dz * s + F.dx * t]; }
/** where the rim is, across the falls (the horseshoe worn back in the middle) */
export function rimS(t) {
  const a = t / F.hw;
  return Math.abs(a) < 1 ? -F.hs * (1 - a * a) : 0;
}
/** The cliff's own edge, as the rock has broken away: the rim worn back unevenly along the dry cliffs either side
 *  (a few metres in and out), smooth where the water goes over (the horseshoe stays clean) */
const wob = (t, f, k) => vnoise(t * f + k, k * 0.37) + vnoise(t * f * 2.7 - k, k) * 0.35;
const dry = (t) => sstep(F.hw + 2, F.hw + 16, Math.abs(t)); // 0 where the falls go over, 1 along the dry cliffs
export const rimEdge = (t) => rimS(t) - (wob(t, 0.045, 3.1) * 3.2 + 1.2) * dry(t);
/** how wide the drop is across (m): near sheer in places, a broken slope in others; 4 m where the water goes over */
export const cliffW = (t) => mix(F.cliff, 3 + 7 * (wob(t, 0.03, 11.7) * 0.5 + 0.5) ** 2, dry(t));
/** d(rimS)/dt */
export const rimSlope = (t) => (Math.abs(t) < F.hw ? (2 * F.hs * t) / (F.hw * F.hw) : 0);

/** The river that feeds the falls, from its mouth on the sea bay up the coast (north-west of the falls) to the rim:
 *  its course as the land's own river runs (traced once; [x, z] every 40 m, rim first). Its valley is raised with
 *  the tableland, rising slowly from the bay, so the river runs up there all the way to the falls; over the rim it
 *  drops into the pool and on into the sea again. */
export const RIVER = [[-3497, 2109], [-3535, 2121], [-3573, 2133], [-3612, 2144], [-3651, 2151], [-3691, 2150], [-3730, 2156],
  [-3767, 2171], [-3806, 2177], [-3844, 2189], [-3878, 2210], [-3904, 2239], [-3902, 2275], [-3870, 2299], [-3833, 2312],
  [-3797, 2330], [-3790, 2363], [-3823, 2385], [-3858, 2404], [-3869, 2420]];
const R_FULL = 200, R_HALF = 110, R_EDGE = 120; // m along the river the valley keeps full height; its half-width, and fade
const R_ARC = [0];
for (let i = 1; i < RIVER.length; i++) R_ARC.push(R_ARC[i - 1] + Math.hypot(RIVER[i][0] - RIVER[i - 1][0], RIVER[i][1] - RIVER[i - 1][1]));
export const RIVER_LEN = R_ARC[R_ARC.length - 1];
const RB = (() => { // its box, valley and all
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of RIVER) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const m = R_HALF + R_EDGE;
  return [x0 - m, x1 + m, z0 - m, z1 + m];
})();
const near = { d: 0, a: 0, tx: 0, tz: 0 };
/** the nearest point of the river's course: near.d (m off it), near.a (m along it from the rim), near.tx/tz (the
 *  way it flows there, toward the falls) */
function riverNear(x, z) {
  let bd = Infinity;
  for (let i = 1; i < RIVER.length; i++) {
    const ax = RIVER[i - 1][0], az = RIVER[i - 1][1], bx = RIVER[i][0], bz = RIVER[i][1];
    const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
    const k = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
    const px = ax + ex * k - x, pz = az + ez * k - z, d = px * px + pz * pz;
    if (d < bd) { bd = d; const l = Math.sqrt(l2); near.a = R_ARC[i - 1] + k * l; near.tx = -ex / l; near.tz = -ez / l; }
  }
  near.d = Math.sqrt(bd);
  return near;
}
/** 0..1: how raised the river's valley is here: full by the falls, down to nothing at its mouth on the bay */
function valley(x, z) {
  if (x < RB[0] || x > RB[1] || z < RB[2] || z > RB[3]) return 0;
  const n = riverNear(x, z);
  if (n.d > R_HALF + R_EDGE) return 0;
  return (1 - sstep(R_HALF, R_HALF + R_EDGE, n.d)) * (1 - Math.max(0, Math.min(1, (n.a - R_FULL) / (RIVER_LEN - R_FULL))));
}

const [RS0, RT0] = (() => { let s0 = 0, t0 = 0; for (const [x, z] of RIVER) { const [s, t] = fallsFrame(x, z); s0 = Math.min(s0, s); t0 = Math.min(t0, t); } return [s0, t0]; })();
const S0 = Math.min(-(F.pl + F.upf), RS0 - R_HALF - R_EDGE) - 4, S1 = F.pool + 12;
const T0 = Math.min(-(F.tn + F.sn), RT0 - R_HALF - R_EDGE) - 4, T1 = F.ts + F.ss + R_EDGE + 4;
/** 0..1: how raised the tableland is here (round the falls, and up the river's valley), the rim cut sharp */
function tableland(x, z, s, t) {
  const u = s - rimEdge(t);
  const mC = sstep(0, -cliffW(t), u);
  if (!mC) return 0;
  const mU = 1 - sstep(F.pl, F.pl + F.upf, -s);
  const mT = t < 0 ? 1 - sstep(F.tn, F.tn + F.sn, -t) : 1 - sstep(F.ts, F.ts + F.ss, t);
  return mC * Math.max(mU * mT, valley(x, z));
}
/** the way the water runs at (x, z) up top, toward the falls: [dx, dz] (along the river; straight for the rim
 *  across the wide pool) */
export function fallsFlow(x, z) {
  const [s, t] = fallsFrame(x, z);
  const n = riverNear(x, z), k = sstep(90, 200, n.a) * (1 - sstep(-60, -20, s - rimS(Math.max(-F.hw, Math.min(F.hw, t)))));
  const fx = F.dx * (1 - k) + n.tx * k, fz = F.dz * (1 - k) + n.tz * k, l = Math.hypot(fx, fz) || 1;
  return [fx / l, fz / l];
}
/** 0..1: the wide pool above the rim, a ragged shore round it */
function upperPool(x, z, s, t) {
  const u = s - rimS(t), at = Math.abs(t) + vnoise(x * 0.05 + 3, z * 0.05 - 1) * 6;
  return (1 - sstep(F.hw - 2, F.hw + 12, at)) * sstep(-(F.bl + 14), -F.bl + vnoise(x * 0.04, z * 0.04) * 8, u);
}

/** The water up on the tableland at (x, z): its surface height, or -1 where there is none to speak of. The
 *  river comes down off it in a long run of rapids upstream (the surface sloping with the land), lies level across
 *  the top, and spills over the rim. */
export function fallsWater(x, z) {
  const [s, t] = fallsFrame(x, z);
  if (s < S0 || s > 0.5 || t < T0 || t > T1) return -1;
  const m = tableland(x, z, s, t);
  return m > 0.002 ? WATER_UP * m : -1;
}
/** m from the falling water (the curtain along the rim) */
export function fallsDist(x, z) {
  const [s, t] = fallsFrame(x, z);
  return Math.hypot(Math.max(0, Math.abs(t) - F.hw), s - rimS(Math.max(-F.hw, Math.min(F.hw, t))));
}
/** 0..1: near the falls (for the place's name, its roar, its mist): 1 within ~120 m of the rim's middle */
export function fallsNear(x, z, reach = 600) {
  const [s, t] = fallsFrame(x, z);
  const d = Math.hypot(Math.max(0, Math.abs(t) - F.hw), s);
  return 1 - sstep(120, 120 + reach, d);
}

/* ------------------------------------------------------------- terrain hooks */

/** Shape the land at (x, z): h is the height so far, rw how much of a river is here (0..1), riv the river flag.
 *  Writes the result into out: { h, riv, lift (how much higher the land stands than it would; biome() looks at
 *  the ground under that), salt (0..1) }. Called by world.js sample() for every point: it says no fast. */
export function shapeWonders(x, z, h, rw, riv, out) {
  out.h = h; out.riv = riv; out.lift = 0; out.salt = 0;
  // the salt flat: the basin levelled out, its rim worked back into the land round it
  const SF = saltHere(x, z);
  if (SF) {
    const d = saltD(x, z, SF);
    const k = 1 - sstep(0, SF.edge, d);
    if (k > 0) {
      out.h = mix(h, SF.h, k);
      out.riv = riv && k < 0.5;
      out.salt = 1 - sstep(-30, 18, d);
    }
    return out;
  }
  // the great falls
  const dx = x - F.x, dz = z - F.z;
  const s = dx * F.dx + dz * F.dz;
  if (s < S0 || s > S1) return out;
  const t = -dx * F.dz + dz * F.dx;
  if (t < T0 || t > T1) return out;
  const m = tableland(x, z, s, t);
  if (m > 0) {
    // the land raised to a tableland a little above the river's surface, its own swells kept at a third of their
    // height (a hill stands up out of it; the sea and the lagoons are left where they were)
    const keep = Math.max(sstep(-1.5, 2.5, h), sstep(0.02, 0.2, rw)); // (a river's own low banks do go up)
    // (close to the river the land comes down in a long low bank to it, not a step: the river's course, RIVER)
    const dR = x > RB[0] && x < RB[1] && z > RB[2] && z < RB[3] ? riverNear(x, z).d : 999;
    const top = WATER_UP + 0.7 + sstep(10, 55, dR) * (0.5 + Math.max(0, h - 1.5) * 0.35);
    const ground = mix(h, Math.max(h, top), m * keep), lift = ground - h;
    // the river and the wide pool up top: a shallow bed you wade, just under the water's surface
    const kc = Math.max(sstep(0.08, 0.62, rw), upperPool(x, z, s, t)); // (a wide easy bank down to it, not a step)
    if (kc > 0) {
      const wl = WATER_UP * m, bed = mix(h, wl - 0.8, sstep(0, 0.12, m));
      out.h = mix(ground, bed, kc);
      out.lift = mix(lift, wl, kc);
      out.riv = riv || kc > 0.5;
    } else {
      out.h = ground; out.lift = lift;
    }
  }
  // the plunge pool at the foot of the rim, deep, opening downstream into the river and the sea
  const u = s - rimS(t);
  if (u > -1 && u < F.pool) {
    const p = sstep(-1, 2, u) * (1 - sstep(F.pool * 0.55, F.pool, u)) * (1 - sstep(F.hw + 8, F.hw + 34, Math.abs(t) + vnoise(x * 0.06, z * 0.06) * 6));
    if (p > 0) {
      const bed = mix(-6, -2.6, sstep(4, F.pool, u));
      out.h = mix(out.h, Math.min(out.h, bed), p);
      if (p > 0.5) out.riv = true;
    }
  }
  // a skirt of fallen rock at the foot of the dry cliffs: steep against the face, spreading out onto the land
  const ue = s - rimEdge(t), at = Math.abs(t);
  if (ue > -0.5 && ue < 18 && at > F.hw + 12 && out.h > 0.3) { // (on dry land only: never a shelf in the pool)
    const mT = t < 0 ? 1 - sstep(F.tn, F.tn + F.sn, -t) : 1 - sstep(F.ts, F.ts + F.ss, t);
    const reach = 9 + vnoise(x * 0.05 + 7, z * 0.05) * 5, k = Math.max(0, 1 - ue / reach);
    const scree = F.lift * 0.3 * mT * k * k * sstep(F.hw + 12, F.hw + 40, at) * (0.75 + vnoise(x * 0.3, z * 0.3) * 0.35);
    if (scree > 0) { const k2 = sstep(0.3, 2.5, out.h); out.h += scree * k2; out.lift += scree * 0.4 * k2; }
  }
  return out;
}

/** 0..1: ground kept open round the falls (the rim, the pool's banks, the shore of the pool up top), so the falls
 *  can be seen and walked up to: the woods and the tall grass stand back from it */
export function wonderClear(x, z) {
  const dx = x - F.x, dz = z - F.z;
  if (dx * dx + dz * dz > 330 * 330) return 0;
  const [s, t] = fallsFrame(x, z);
  const u = s - rimS(Math.max(-F.hw, Math.min(F.hw, t)));
  // a wide open fan below the falls (where you look up at them from), the rim and the pool up top
  const below = (1 - sstep(F.hw + 60, F.hw + 120, Math.abs(t))) * sstep(-40, -10, u) * (1 - sstep(F.pool + 60, F.pool + 110, u));
  const above = (1 - sstep(F.hw + 25, F.hw + 60, Math.abs(t))) * sstep(-(F.bl + 60), -(F.bl + 20), u);
  return Math.max(below, above);
}

/** 0..1: the green banks round the great falls and up its river, where the riverside wood of wonderFlora.js grows
 *  (alders and birches, dogwood, ferns) and the land's own trees give way to it (chunks.js) */
export const FLORA_R = 240, FLORA_BANK = 60;
export function floraGround(x, z) {
  const dx = x - F.x, dz = z - F.z, dh = Math.sqrt(dx * dx + dz * dz);
  let k = dh < FLORA_R + 50 ? 1 - sstep(FLORA_R, FLORA_R + 50, dh) : 0;
  if (k < 1 && x > RB[0] && x < RB[1] && z > RB[2] && z < RB[3]) {
    const n = riverNear(x, z);
    if (n.a < RIVER_LEN - 40) k = Math.max(k, 1 - sstep(FLORA_BANK, FLORA_BANK + 35, n.d));
  }
  return k;
}
/** m from the river's course above the falls (Infinity far from it) */
export function riverDist(x, z) {
  if (x < RB[0] || x > RB[1] || z < RB[2] || z > RB[3]) return Infinity;
  return riverNear(x, z).d;
}

/** a wonder's own name for the ground here, or null */
export function wonderPlace(x, z) {
  return fallsNear(x, z, 80) > 0.5 ? 'Great falls' : null;
}
