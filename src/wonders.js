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
import { TREASURES } from './treasureList.js';
import { lensClear, lensNear } from './lens.js';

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
const R_FULL = 200, R_HALF = 110, R_EDGE = 120; // m along the river the valley keeps full height; its half-width, and fade
/** The falls' shape, the same for each: */
const SHAPE = {
  lift: 30,       // m: how high the tableland stands (and so the drop)
  hw: 56,         // m: half the width of the horseshoe (the falling water)
  hs: 30,         // m: how far its middle is worn back upstream
  cliff: 4,       // m: across which the rim falls away
  pl: 180,        // m: round the falls the tableland runs this far back at its full height
  upf: 100,       // m: and comes down to the land's own height over this (the river's own valley goes on: river)
  tn: 200, sn: 130, // to the north (t < 0): full height, then fading over
  ts: 105, ss: 95,  // to the south
  bl: 72,         // m: the wide upper pool runs back this far from the rim
  pool: 78,       // m: the plunge pool below
};
/** The great falls: the first ~3.6 km out west (for travellers of Lv.10 or so), five more further out (10–26 km),
 *  one each way, where a scan found a river running out to the sea through low country (tools note: the scan wanted
 *  the river below to reach the sea within ~1.5 km, ~760 m of river above the rim, dry land either side of it (the
 *  cliffs), and no swamp, desert, pit or salt flat round it).
 *  Each: C (x, z) where the river leaves the rim, D (dx, dz) the way it flows, its river traced from the rim up
 *  (every 40 m), and the shape above. They lie many km apart: whatever is asked of one place is asked of the
 *  nearest (fallsOf). */
export const FALLSES = [
  { x: -3497, z: 2109, dx: 0.9281, dz: -0.3724, legacy: true, // ~3.6 km out west
    river: [[-3497, 2109], [-3535, 2121], [-3573, 2133], [-3612, 2144], [-3651, 2151], [-3691, 2150], [-3730, 2156],
      [-3767, 2171], [-3806, 2177], [-3844, 2189], [-3878, 2210], [-3904, 2239], [-3902, 2275], [-3870, 2299], [-3833, 2312],
      [-3797, 2330], [-3790, 2363], [-3823, 2385], [-3858, 2404], [-3869, 2420]] },
  { x: -3400, z: 9140, dx: 0.9492, dz: 0.3146, // south (~10 km), among woods
    river: [[-3400, 9140], [-3439, 9129], [-3476, 9115], [-3510, 9093], [-3541, 9068], [-3573, 9045], [-3605, 9020],
      [-3624, 8985], [-3651, 8956], [-3691, 8955], [-3720, 8983], [-3737, 9020], [-3771, 9040], [-3808, 9056],
      [-3836, 9085], [-3858, 9118], [-3885, 9147], [-3908, 9181], [-3905, 9220], [-3895, 9259]] },
  { x: 8840, z: -22480, dx: -0.9836, dz: 0.1806, // north-north-east (~24 km), among woods
    river: [[8840, -22480], [8879, -22487], [8918, -22498], [8951, -22520], [8987, -22539], [9025, -22550], [9063, -22537],
      [9100, -22521], [9139, -22524], [9179, -22530], [9219, -22527], [9258, -22534], [9289, -22559], [9318, -22588],
      [9352, -22608], [9376, -22640], [9393, -22676], [9414, -22710], [9438, -22743], [9456, -22778]] },
  { x: 22760, z: 11000, dx: -0.7374, dz: 0.6755, // east-south-east (~25 km), among woods
    river: [[22760, 11000], [22796, 10983], [22809, 10945], [22791, 10909], [22753, 10898], [22713, 10896], [22681, 10871],
      [22674, 10832], [22687, 10794], [22704, 10758], [22727, 10725], [22759, 10701], [22796, 10686], [22833, 10671],
      [22872, 10661], [22911, 10652], [22949, 10638], [22985, 10621], [23022, 10606], [23059, 10593]] },
  { x: -17020, z: 17480, dx: -0.9872, dz: -0.1593, // south-west (~24 km), among woods
    river: [[-17020, 17480], [-16992, 17509], [-16952, 17509], [-16922, 17535], [-16895, 17564], [-16867, 17593], [-16837, 17619],
      [-16798, 17632], [-16764, 17651], [-16746, 17687], [-16747, 17727], [-16755, 17766], [-16764, 17805], [-16774, 17844],
      [-16753, 17878], [-16758, 17917], [-16734, 17949], [-16694, 17953], [-16654, 17958], [-16620, 17937]] },
  { x: -20560, z: -15280, dx: -0.7518, dz: -0.6594, // north-west (~26 km), by a river through the woods
    river: [[-20560, -15280], [-20531, -15252], [-20498, -15231], [-20458, -15224], [-20418, -15219], [-20379, -15210], [-20343, -15194],
      [-20306, -15209], [-20291, -15246], [-20254, -15262], [-20216, -15250], [-20197, -15215], [-20197, -15175], [-20195, -15135],
      [-20197, -15095], [-20199, -15055], [-20218, -15020], [-20245, -14991], [-20261, -14954], [-20245, -14917]] },
].map(prepFalls);
export const FALLS = FALLSES[0];
export function prepFalls(G) { // (exported for tools: a scan tries out places)
  Object.assign(G, SHAPE);
  const l = Math.hypot(G.dx, G.dz); G.dx /= l; G.dz /= l;
  G.arc = [0];
  for (let i = 1; i < G.river.length; i++) G.arc.push(G.arc[i - 1] + Math.hypot(G.river[i][0] - G.river[i - 1][0], G.river[i][1] - G.river[i - 1][1]));
  G.len = G.arc[G.arc.length - 1];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, s0 = 0, t0 = 0, t1 = 0;
  for (const [x, z] of G.river) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    const ox = x - G.x, oz = z - G.z, s = ox * G.dx + oz * G.dz, t = -ox * G.dz + oz * G.dx;
    s0 = Math.min(s0, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t);
  }
  const m = R_HALF + R_EDGE;
  G.rb = [x0 - m, x1 + m, z0 - m, z1 + m]; // its river's box, valley and all
  G.S0 = Math.min(-(G.pl + G.upf), s0 - m) - 4; G.S1 = G.pool + 12;
  G.T0 = Math.min(-(G.tn + G.sn), t0 - m) - 4; G.T1 = (G.legacy ? G.ts + G.ss + R_EDGE : Math.max(G.ts + G.ss + R_EDGE, t1 + m)) + 4; // (the first kept as it was cut in 1.3)
  return G;
}
let F = FALLSES[0], WATER_UP = F.lift + 0.4; // the falls asked of just now; the upper river's surface, at full height
/** the great falls nearest (x, z) */
export function fallsOf(x, z) {
  let best = FALLSES[0], bd = Infinity;
  for (const G of FALLSES) { const d = (x - G.x) ** 2 + (z - G.z) ** 2; if (d < bd) { bd = d; best = G; } }
  return best;
}
let FW = FALLSES[0]; // the falls fallsWorld goes by (useFalls)
/** fallsWorld goes by these falls from now on (the rest pick the nearest for themselves) */
export function useFalls(G) { FW = G; return setF(G); }
function setF(G) { F = G; WATER_UP = F.lift + 0.4; return G; }
const pick = (x, z) => setF(fallsOf(x, z));
/** the first falls' river (1.3 and before: the only one) */
export const RIVER = FALLS.river, RIVER_LEN = FALLS.len;

/** the falls' frame: [s, t] */
export function fallsFrame(x, z) {
  pick(x, z);
  const ox = x - F.x, oz = z - F.z;
  return [ox * F.dx + oz * F.dz, -ox * F.dz + oz * F.dx];
}
/** back to the world: [x, z] */
export function fallsWorld(s, t, G = FW) { return [G.x + G.dx * s - G.dz * t, G.z + G.dz * s + G.dx * t]; }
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
export const rimSlope = (t) => (Math.abs(t) <= F.hw ? (2 * F.hs * t) / (F.hw * F.hw) : 0);

/* The river that feeds each of the falls (its .river), from its mouth up to the rim: its course as the land's own
   river runs. Its valley is raised with the tableland, rising slowly from the far end, so the river runs up there all
   the way to the falls; over the rim it drops into the pool and on into the sea again. */
const near = { d: 0, a: 0, tx: 0, tz: 0 };
/** the nearest point of the river's course: near.d (m off it), near.a (m along it from the rim), near.tx/tz (the
 *  way it flows there, toward the falls) */
function riverNear(x, z) {
  let bd = Infinity;
  const RV = F.river;
  for (let i = 1; i < RV.length; i++) {
    const ax = RV[i - 1][0], az = RV[i - 1][1], bx = RV[i][0], bz = RV[i][1];
    const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
    const k = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
    const px = ax + ex * k - x, pz = az + ez * k - z, d = px * px + pz * pz;
    if (d < bd) { bd = d; const l = Math.sqrt(l2); near.a = F.arc[i - 1] + k * l; near.tx = -ex / l; near.tz = -ez / l; }
  }
  near.d = Math.sqrt(bd);
  return near;
}
/** 0..1: how raised the river's valley is here: full by the falls, down to nothing at its mouth on the bay */
function valley(x, z) {
  const RB = F.rb;
  if (x < RB[0] || x > RB[1] || z < RB[2] || z > RB[3]) return 0;
  const n = riverNear(x, z);
  if (n.d > R_HALF + R_EDGE) return 0;
  return (1 - sstep(R_HALF, R_HALF + R_EDGE, n.d)) * (1 - Math.max(0, Math.min(1, (n.a - R_FULL) / (F.len - R_FULL))));
}

/** 0..1: how raised the tableland is here (round the falls, and up the river's valley), the rim cut sharp */
function tableland(x, z, s, t) {
  const u = s - rimEdge(t);
  const mC = sstep(0, -cliffW(t), u);
  if (!mC) return 0;
  const mU = 1 - sstep(F.pl, F.pl + F.upf, -s);
  const mT = t < 0 ? 1 - sstep(F.tn, F.tn + F.sn, -t) : 1 - sstep(F.ts, F.ts + F.ss, t);
  return mC * Math.max(mU * mT, valley(x, z));
}
/** the lip: where the water leaves the rock, across the falls (a little back from where the ground has all fallen away) */
export const lipS = (t) => rimS(t) - F.cliff + 0.5;
const inFalls = (t) => Math.max(-F.hw, Math.min(F.hw, t)); // the nearest of the falling water, across
/** the way the water runs at (x, z) up top, toward the falls: [dx, dz] (along the river; straight for the rim
 *  across the wide pool; and the last of the way square over the lip, all round the horseshoe) */
export function fallsFlow(x, z) {
  const [s, t] = fallsFrame(x, z); // (and the nearest falls picked)
  const c = inFalls(t), n = riverNear(x, z), k = sstep(50, 125, n.a) * (1 - sstep(-60, -20, s - rimS(c)) * (1 - sstep(F.hw + 8, F.hw + 40, Math.abs(t)))); // (a bend of the river that passes behind a dry cliff goes its own way)
  let fx = F.dx * (1 - k) + n.tx * k, fz = F.dz * (1 - k) + n.tz * k;
  const over = sstep(-30, -5, s - lipS(c)) * 0.9;
  if (over > 0) { // (s along D, t across it: fallsWorld)
    const q = rimSlope(c * 0.96), l = Math.hypot(1, q), a = 1 / l, b = -q / l;
    fx = fx * (1 - over) + (F.dx * a - F.dz * b) * over; fz = fz * (1 - over) + (F.dz * a + F.dx * b) * over;
  }
  const l = Math.hypot(fx, fz) || 1;
  return [fx / l, fz / l];
}

/* How fast the water goes (m/s): the one measure for what you see (wondersView.js draws the ripples and the foam running
   at it) and what carries you (fallsCurrent). */
export const LIP_V = 2.6;                 // over the lip
const CALM_V = 0.5, HURRY = 26;           // across the wide pool up top; it gathers pace over the last this many m
const FOOT_V = 4.6, POOL_V = 1.0, FOOT_R = 17; // below: where the falling water comes down, the pool further out, and how the one eases into the other
export const BRINK = 6; // m back from the lip: so near it the water has you
/** m/s: the water up on the tableland at (x, z): easy across the wide pool, quick down the rapids, quicker and quicker
 *  over the last of the way to the lip */
export function fallsSpeed(x, z) {
  const [fx, fz] = fallsFlow(x, z), [s, t] = fallsFrame(x, z);
  const drop = Math.abs(level(x - fx * 6, z - fz * 6) - level(x, z)) / 6; // (the river's surface sloping)
  const back = Math.max(0, lipS(inFalls(t)) - s) + Math.max(0, Math.abs(t) - F.hw) * 1.5;
  return CALM_V + Math.min(1.7, drop * 22) + (LIP_V - CALM_V) * (1 - sstep(0, HURRY, back)) ** 1.5;
}
/** the river's surface up on the tableland as it lies, before it draws down to the lip (over the rim's edge: as high as
 *  just back from it — it is the rock that falls away there, the water runs level on to the lip) */
function level(x, z) {
  const ox = x - F.x, oz = z - F.z, t = -ox * F.dz + oz * F.dx, edge = rimEdge(t) - cliffW(t) - 0.02;
  let s = ox * F.dx + oz * F.dz;
  if (s > edge) { x -= F.dx * (s - edge); z -= F.dz * (s - edge); s = edge; }
  return WATER_UP * tableland(x, z, s, t);
}
/** m/s: the pool below, out m from the falling water: 0..FOOT_V, hardest just out from it, slack behind it */
export const poolSpeed = (out) => (out < 2.5 ? 0.5 + (FOOT_V - 0.5) * sstep(-0.5, 2.5, out) : POOL_V + (FOOT_V - POOL_V) * Math.exp(-(out - 2.5) / FOOT_R));
/** below, the way the water leaves the foot of the falls at t (square out from the rim; past the horseshoe's ends turning
 *  to run straight off downstream): [along s, along t] */
export function poolOut(t) {
  const q = rimSlope(inFalls(t)) * (1 - sstep(F.hw - 12, F.hw + 30, Math.abs(t))), l = Math.hypot(1, q);
  return [1 / l, -q / l];
}
/** below, how the way it runs turns: 0 square out from the falling water, 1 all the river's way downstream */
export const poolTurn = (out) => sstep(2, F.pool * 0.55, out);

const LEDGE = TREASURES.droplet; // a ledge of rock behind the first falls' water, with a treasure on it
/** The current at (x, z): out[0], out[1] (m/s, in the world). Returns 2 in the pool below the falls (it carries off
 *  whoever swims there, and the boats, down toward the sea: hardest by the falling water), 1 in the river and the wide
 *  pool up on the tableland (weaker; one wades there), 3 up there in the last few metres before the lip, 0 anywhere else. */
export function fallsCurrent(x, z, out) {
  out[0] = out[1] = 0;
  const G = pick(x, z), ox = x - G.x, oz = z - G.z;
  if (ox * ox + oz * oz > 1e6) return 0;
  const s = ox * G.dx + oz * G.dz, t = -ox * G.dz + oz * G.dx, c = inFalls(t), u = s - rimS(c);
  if (u > -1) { // below
    const side = 1 - sstep(G.hw + 14, G.hw + 40, Math.abs(t)), down = 1 - sstep(G.pool, G.pool + 90, u);
    let v = poolSpeed(u) * side * down * (1 - 0.4 * sstep(G.hw * 0.7, G.hw + 6, Math.abs(t)));
    if (v < 0.02) return 0;
    v *= 1 - 0.97 * (1 - sstep(3.4, 6.5, Math.hypot(x - LEDGE.x, z - LEDGE.z))); // (in the lee of the ledge behind the falling water: treasureList.js)
    const n = poolOut(t), k = poolTurn(u);
    let a = n[0] * (1 - k) + k, b = n[1] * (1 - k) - (t > 0 ? 1 : -1) * 0.25 * k * sstep(G.hw * 0.4, G.hw, Math.abs(t)); // (drawing in a little toward the way out)
    const m = Math.hypot(a, b) || 1; a /= m; b /= m;
    out[0] = (G.dx * a - G.dz * b) * v; out[1] = (G.dz * a + G.dx * b) * v;
    return 2;
  }
  if (level(x, z) < 0.25) return 0;
  const f = fallsFlow(x, z), v = fallsSpeed(x, z);
  out[0] = f[0] * v; out[1] = f[1] * v;
  return lipS(c) - s < BRINK && Math.abs(t) < G.hw ? 3 : 1;
}
/** 0..1: the wide pool above the rim, a ragged shore round it */
function upperPool(x, z, s, t) {
  // (by the rim its shore comes in to the ends of the falling water: no water left standing at the edge of a dry cliff)
  const u = s - rimS(t), q = sstep(-24, -7, u), at = Math.abs(t) + (vnoise(x * 0.05 + 3, z * 0.05 - 1) * 6) * (1 - q * 0.8) + 8 * q;
  return (1 - sstep(F.hw - 2, F.hw + 12, at)) * sstep(-(F.bl + 14), -F.bl + vnoise(x * 0.04, z * 0.04) * 8, u);
}

/** The water up on the tableland at (x, z): its surface height, or -1 where there is none to speak of. The
 *  river comes down off it in a long run of rapids upstream (the surface sloping with the land), lies level across
 *  the top, draws down as it quickens over the last few metres, and spills over the lip. */
export const DRAW = 0.38, DRAW_R = 7; // m: how far it draws down, over how long
export function fallsWater(x, z) {
  const [s, t] = fallsFrame(x, z);
  if (s < F.S0 || s > 0.5 || t < F.T0 || t > F.T1) return -1;
  if (Math.abs(t) < F.hw && s <= lipS(t) && s > lipS(t) - DRAW_R - 1) return level(x, z) - drawn(s, t);
  const m = tableland(x, z, s, t);
  return m > 0.002 ? (WATER_UP - drawn(s, t)) * m : -1;
}
/** how far the surface is drawn down here (m) */
function drawn(s, t) {
  const back = lipS(inFalls(t)) - s;
  if (back > DRAW_R) return 0;
  return DRAW * (1 - Math.max(0, back) / DRAW_R) ** 2 * (1 - sstep(F.hw, F.hw + 8, Math.abs(t)));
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
  // the great falls (the nearest)
  pick(x, z);
  const dx = x - F.x, dz = z - F.z;
  const s = dx * F.dx + dz * F.dz;
  if (s < F.S0 || s > F.S1) return out;
  const t = -dx * F.dz + dz * F.dx;
  if (t < F.T0 || t > F.T1) return out;
  const m = tableland(x, z, s, t);
  if (m > 0) {
    // the land raised to a tableland a little above the river's surface, its own swells kept at a third of their
    // height (a hill stands up out of it; the sea and the lagoons are left where they were)
    const keep = Math.max(sstep(-1.5, 2.5, h), sstep(0.02, 0.2, rw)); // (a river's own low banks do go up)
    // (close to the river the land comes down in a long low bank to it, not a step: the river's course, RIVER)
    const RB = F.rb, dR = x > RB[0] && x < RB[1] && z > RB[2] && z < RB[3] ? riverNear(x, z).d : 999;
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
  if (ue > -10 && ue < 18 && at > F.hw + 12 && out.h > 0.3) { // (on dry land only: never a shelf in the pool)
    const mT = t < 0 ? 1 - sstep(F.tn, F.tn + F.sn, -t) : 1 - sstep(F.ts, F.ts + F.ss, t);
    // (heaped up against the face, and on up it as the face rises out of it: it used to stop half a metre into the
    // cliff, which left a slot behind its crest, metres deep and a body wide — one walked up the scree and into the cliff)
    const reach = 9 + vnoise(x * 0.05 + 7, z * 0.05) * 5, k = ue > 0 ? Math.max(0, 1 - ue / reach) : Math.sqrt(1 - sstep(0, -cliffW(t), ue));
    const scree = F.lift * 0.3 * mT * k * k * sstep(F.hw + 12, F.hw + 40, at) * (0.75 + vnoise(x * 0.3, z * 0.3) * 0.35);
    if (scree > 0) { const k2 = sstep(0.3, 2.5, out.h); out.h += scree * k2; out.lift += scree * 0.4 * k2; }
  }
  return out;
}

/** 0..1: ground kept open round the falls (the rim, the pool's banks, the shore of the pool up top), so the falls
 *  can be seen and walked up to: the woods and the tall grass stand back from it */
export function wonderClear(x, z) {
  const lc = lensClear(x, z); // (a sky lens' dry bed: lens.js; past 1 on the bed itself, so not one tree stands on the clay)
  if (lc > 0) return lc * 1.2;
  pick(x, z);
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
  pick(x, z);
  const RB = F.rb;
  const dx = x - F.x, dz = z - F.z, dh = Math.sqrt(dx * dx + dz * dz);
  let k = dh < FLORA_R + 50 ? 1 - sstep(FLORA_R, FLORA_R + 50, dh) : 0;
  if (k < 1 && x > RB[0] && x < RB[1] && z > RB[2] && z < RB[3]) {
    const n = riverNear(x, z);
    if (n.a < F.len - 40) k = Math.max(k, 1 - sstep(FLORA_BANK, FLORA_BANK + 35, n.d));
  }
  return k;
}
/** m from the river's course above the falls (Infinity far from it) */
export function riverDist(x, z) {
  pick(x, z);
  const RB = F.rb;
  if (x < RB[0] || x > RB[1] || z < RB[2] || z > RB[3]) return Infinity;
  return riverNear(x, z).d;
}

/** a wonder's own name for the ground here, or null */
export function wonderPlace(x, z) {
  return fallsNear(x, z, 80) > 0.5 ? 'Great falls' : lensNear(x, z, 200) > 0.5 ? 'Sky lens' : null;
}

/** 0..1: how far the great falls run backward at time of day t. At first light, for a little while, the water remembers
 *  the lake that fell into the sky (lens.js): the dew rises into the lenses, and the great falls slow, stop and run
 *  upward over their rim, the spray sinking back into the pool, before they turn again and fall as they should. */
export const FALLS_UP = [0.232, 0.244, 0.262, 0.274];
export function fallsUpward(t) {
  t = ((t % 1) + 1) % 1;
  return sstep(FALLS_UP[0], FALLS_UP[1], t) * (1 - sstep(FALLS_UP[2], FALLS_UP[3], t));
}
