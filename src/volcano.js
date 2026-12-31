// The burning ring (활화산 지대) and the desert round it. Thirty kilometres out from the plazas, whichever way one goes, the
// land burns: a belt five kilometres deep of black ash, broken rock and running lava, great volcanoes standing one after
// another all the way round. Past it lie five kilometres of open desert; past that the land is again as it was.
//
//   ringAt        how much of either (x, z) is in (its edges wander, and come in over some hundreds of metres)
//   volcanoesNear the great ones: { x, z, H, R, rc (its crater), streams }; conesNear: the small black cinder cones
//   shapeRing     the ground of the belt (world.js sample asks, last of all): where the sea was there is a dead floor of
//                 cracked mud and salt with a few red pools; plains of ash; ranges of bare rock; the cones; and the lava,
//                 down the flanks from the craters and along what were the land's rivers
//   lavaAt        how far in from the edge of the lava a place is, m (< 0: that far off it)
//   wayOut        where one comes to who has fallen in there: outside, at the nearer edge
//
// Pure functions of (x, z) like the rest of the land, the same for everyone. No three.js here (the tests ask it anything).
import { vnoise, fbm, hash2, sstep, mix, clamp } from './noise.js';

export const FIRE_FROM = 30000, FIRE_TO = 35000, SAND_TO = 40000; // m from the middle of the plazas (the origin)
const EDGE = 260; // m: half the way its edges take to come in
const WOB = 260; // m: and how far they wander
/** the whole of it is a danger zone (zones.js): what it is called */
export const FIRE_ZONE = { key: 'volcano', kind: 'volcano', name: 'The Burning Ring', ring: [FIRE_FROM, FIRE_TO] };
/** health lost a second standing in lava; how far in from its edge it burns one (m) */
export const LAVA_HURT = 26, LAVA_IN = 0.35;

const RI = { fire: 0, sand: 0, r: 0 };
/** into out: fire 0..1 (the belt), sand 0..1 (the desert round it) */
export function ringAt(x, z, out = RI) {
  out.fire = 0; out.sand = 0;
  const r2 = x * x + z * z;
  if (r2 < 29200 * 29200 || r2 > 40900 * 40900) return out;
  const r = Math.sqrt(r2), rr = r + vnoise(x * 0.0011 + 13, z * 0.0011 - 5) * WOB + vnoise(x * 0.006, z * 0.006 + 9) * 46;
  out.r = r;
  out.fire = sstep(FIRE_FROM - EDGE, FIRE_FROM + EDGE, rr) * (1 - sstep(FIRE_TO - EDGE, FIRE_TO + EDGE, rr));
  out.sand = sstep(FIRE_TO - EDGE * 1.4, FIRE_TO + EDGE * 0.4, rr) * (1 - sstep(SAND_TO - EDGE, SAND_TO + EDGE, rr));
  return out;
}
/** well inside it (the danger zone's own edge) */
export const inFire = (x, z) => ringAt(x, z).fire > 0.5;
/** anything of it within d of (x, z)? */
export const fireNear = (x, z, d) => { const r = Math.hypot(x, z); return r > FIRE_FROM - EDGE - WOB - 60 - d && r < FIRE_TO + EDGE + WOB + 60 + d; };

/* ---------- the great volcanoes ---------- */
export const VOLCANOES = 60, TURN = (Math.PI * 2) / VOLCANOES; // all round: one every 3.4 km or so
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const made = new Map();
/** the k-th round the ring */
export function volcanoOf(k) {
  k = ((k % VOLCANOES) + VOLCANOES) % VOLCANOES;
  let v = made.get(k); if (v) return v;
  const h = (s) => hash2(k * 37 + s * 11, s * 53 - k * 7);
  const a = (k + 0.5 + (h(1) - 0.5) * 0.34) * TURN, r = 32520 + (h(2) - 0.5) * 900, H = 390 + 170 * h(3), R = H * (2.3 + 0.35 * h(4));
  v = { k, a, x: Math.sin(a) * r, z: Math.cos(a) * r, H, R, rc: 58 + 34 * h(5), seed: k * 7.13 + 3, streams: [], big: h(6) }; // (big: how hard it is at it just now, 0..1)
  const n = 4 + Math.floor(h(7) * 2.4), a0 = h(8) * 6.283;
  for (let i = 0; i < n; i++) v.streams.push({ a: a0 + (i + (h(20 + i) - 0.5) * 0.5) * (6.283 / n), w: 7 + 6 * h(30 + i), b1: 0.16 + 0.2 * h(40 + i), p1: h(50 + i) * 6.283, l1: 190 + 170 * h(60 + i), b2: 0.05 + 0.05 * h(70 + i), p2: h(80 + i) * 6.283, drift: (h(90 + i) - 0.5) * 0.5, end: R * (1.05 + 0.42 * h(100 + i)) });
  made.set(k, v); return v;
}
/** the way a stream points at r metres from the middle */
export const streamAngle = (q, r) => { const t = sstep(60, 420, r); return q.a + (q.b1 * Math.sin(r / q.l1 + q.p1) + q.b2 * Math.sin(r / 61 + q.p2)) * t + q.drift * (r / q.end); };
/** half its width there, m: it widens as the ground flattens, spreads into a tongue, and stops */
export const streamHalf = (q, r) => (q.w * (0.62 + 0.75 * sstep(200, q.end * 0.8, r)) + 15 * sstep(q.end * 0.72, q.end * 0.9, r)) * Math.sqrt(Math.max(0, 1 - sstep(q.end * 0.9, q.end, r)));
export function volcanoesNear(x, z, R, out = []) {
  out.length = 0; if (!fireNear(x, z, R + 1600)) return out;
  const k = Math.floor(Math.atan2(x, z) / TURN), n = Math.ceil((R + 1700) / 3000);
  for (let d = -n; d <= n; d++) { const v = volcanoOf(k + d); if (Math.hypot(v.x - x, v.z - z) < R + v.R) out.push(v); }
  return out;
}

/* ---------- the small black cones ---------- */
export const CONE_CELL = 760;
const cones = new Map();
export function coneAt(i, j) {
  const key = i * 131072 + j; let c = cones.get(key); if (c !== undefined) return c; c = null;
  if (hash2(i * 29 + 5, j * 43 - 3) < 0.5) {
    const x = (i + 0.3 + 0.4 * hash2(i + 7, j - 19)) * CONE_CELL, z = (j + 0.3 + 0.4 * hash2(i - 31, j + 3)) * CONE_CELL, s = hash2(i * 3 - 1, j * 5 + 2), R = 90 + 120 * s;
    let clear = ringAt(x, z).fire > 0.98;
    if (clear) for (const v of volcanoesNear(x, z, 0, [])) if (Math.hypot(v.x - x, v.z - z) < v.R * 0.72 + R) clear = false;
    if (clear) c = { x, z, R, H: R * (0.4 + 0.12 * hash2(i, j + 77)), seed: s * 40, red: hash2(i + 3, j + 8) };
  }
  if (cones.size > 4000) cones.clear();
  cones.set(key, c); return c;
}

/* ---------- the ground ---------- */
const VN = [], STR = { d: -99, y: 0 };
let vx = 1e9, vz = 1e9; // (the volcanoes about the last place asked: asked again for each point of a chunk)
function about(x, z) { if ((x - vx) ** 2 + (z - vz) ** 2 > 90000) { vx = x; vz = z; volcanoesNear(x, z, 1500, VN); } return VN; }
/** a great volcano's own height at r metres from its middle, the way (sx, cz) (unit); without its lava */
function coneHeight(v, r, sx, cz) {
  const s = r / v.R; if (s >= 1.15) return 0;
  const up = Math.max(0, 1 - s), broad = v.H * (0.7 * up ** 2.35 + 0.3 * up * up);
  // furrows running down it, deeper lower down, and the ribs between them
  const f = Math.abs(vnoise(sx * 5.2 + v.seed, cz * 5.2 + r * 0.0011)), g = Math.abs(vnoise(sx * 13 - v.seed, cz * 13 + r * 0.003)), k = sstep(0.06, 0.24, s) * sstep(1.1, 0.55, s);
  return broad + ((f - 0.3) * 26 + (g - 0.3) * 9) * k * (v.H / 440);
}
/** how far out the crater's ragged rim is, the way (sx, cz) */
export const rimOf = (v, sx, cz) => v.rc * (1 + 0.1 * vnoise(sx * 3 + v.seed, cz * 3));
const CR = { h: 0, lake: -99 };
/** shape the crater at r into what the flank there would be (h) */
function crater(v, r, sx, cz, h) {
  const rim = rimOf(v, sx, cz), out = CR; out.h = h; out.lake = -99;
  if (r > rim * 1.9) return out;
  const top = coneHeight(v, rim, sx, cz) + vnoise(sx * 7 + v.seed, cz * 7) * 7 + vnoise(sx * 19, cz * 19 - v.seed) * 3; // (its rim: ragged)
  let low = 0; for (const q of v.streams) low = Math.max(low, 1 - sstep(0.05, 0.3, Math.abs(wrap(Math.atan2(sx, cz) - q.a)))); // (broken down where the lava runs over it)
  const lip = top - low * 13, level = v.H * 0.72;
  if (r > rim) { const k = sstep(rim * 1.9, rim, r); out.h = mix(h, Math.min(h, lip + (rim - r) * 0.35), k * low) + (1 - low) * 5 * sstep(rim * 1.45, rim, r); }
  else { const t = r / rim; out.h = Math.max(level, mix(level - 26, lip + 5 * (1 - low), sstep(0.52, 1, t) ** 1.1)); }
  out.lake = rim * 0.745 - r + vnoise(sx * 6, cz * 6 + v.seed) * 3; if (r > rim) out.lake = -99;
  if (out.lake > 0) out.h = level;
  return out;
}

const RG = { h: 0, lava: -99, flow: -99, dead: 0, salt: 0, rock: 0, red: 0, plain: 0 };
/**
 * The belt's ground at (x, z). c: the continents' noise there (world.js sample); rv: how near the land's river would run
 * (0: its middle). Into out: h; lava (m in from its edge, < 0 off it); dead 0..1 (what was the sea's floor); salt 0..1;
 * rock 0..1 (bare rock); red 0..1 (cinders burnt red)
 */
export function shapeRing(x, z, c, rv, out = RG) {
  const was = c * 62 + 6; // the land as it would be, without its hills
  const plain = was > 3 ? 3 + 22 * (1 - Math.exp(-(was - 3) / 40)) : 0.95 + 2.05 * Math.exp((was - 3) / 5.2);
  let dead = 1 - sstep(-4, 2.5, was + vnoise(x * 0.01, z * 0.01) * 3);
  const vs = about(x, z);
  let far = 9, big = 0; // (how far from the nearest great one, by its own breadth; how high they stand here)
  let lava = -99, lvl = 0, lake = -99;
  STR.d = -99;
  for (let i = 0; i < vs.length; i++) {
    const v = vs[i], dx = x - v.x, dz = z - v.z, r = Math.hypot(dx, dz) || 1e-6;
    far = Math.min(far, r / v.R);
    if (r > v.R * 1.6) continue;
    const sx = dx / r, cz = dz / r; let h = coneHeight(v, r, sx, cz);
    if (r < v.rc * 2.2) { const q = crater(v, r, sx, cz, h); h = q.h; if (q.lake > lake) lake = q.lake; }
    big = Math.max(big, h);
    if (r > v.rc * 0.9) { const a = Math.atan2(sx, cz);
      for (let k = 0; k < v.streams.length; k++) {
        const q = v.streams[k]; if (r > q.end) continue;
        const w = streamHalf(q, r), off = Math.abs(wrap(a - streamAngle(q, r))) * r; if (off > w + 40) continue;
        const bend = ((streamAngle(q, r + 4) - streamAngle(q, r - 4)) / 8) * r, d = w - off / Math.sqrt(1 + bend * bend);
        if (d > STR.d) STR.d = d;
      } }
  }
  lava = Math.max(lava, STR.d); dead *= 1 - sstep(5, 20, big);
  // the land's rivers run with lava here, out on the plains (the dead sea's floor has only its pools)
  const river = (0.021 - rv) / 0.0031 * 0.9;
  const low = sstep(0.72, 1.15, far);
  if (low > 0) lava = Math.max(lava, Math.min(river, 14) - (1 - low) * 60);
  if (lava > -30) lava += vnoise(x * 0.07, z * 0.07) * 1.7 + vnoise(x * 0.23, z * 0.23) * 0.7; // (its edge: lobes, and toes)
  const calm = sstep(-46, -9, lava); // (near the lava the ground lies level with it)

  // ranges of bare rock, jagged; none under a great volcano, nor on the old sea's floor
  const mask = sstep(0.02, 0.26, fbm(x * 0.0013 + 77, z * 0.0013 - 41, 3)) * sstep(0.95, 1.5, far) * (1 - dead * 0.85) * (1 - calm);
  let range = 0;
  if (mask > 0.003) {
    let s = 0, a = 1, f = 0.0052, w = 1;
    const ux = x + vnoise(x * 0.008, z * 0.008) * 26, uz = z + vnoise(x * 0.008 + 7, z * 0.008) * 26;
    for (let k = 0; k < 5; k++) { const c1 = Math.cos(k * 1.1 + 0.5), s1 = Math.sin(k * 1.1 + 0.5); let n = 1 - Math.abs(vnoise((ux * c1 - uz * s1) * f + k * 17.3, (ux * s1 + uz * c1) * f - k * 9.1)); n = n * n * w; w = clamp(n * 1.7, 0, 1); s += n * a; a *= 0.48; f *= 2.13; } // (each size turned its own way)
    range = Math.max(0, s - 0.42) * 88 * mask;
  }
  // hillocks of ash, lumps and slabs of old lava underfoot
  const lumps = (Math.abs(vnoise(x * 0.041 + 3, z * 0.041)) * 2.6 + (1 - Math.abs(vnoise(x * 0.13, z * 0.13 + 5))) ** 3 * 0.75 + vnoise(x * 0.31, z * 0.31) * 0.16) * (1 - dead * 0.86) * (1 - calm * 0.75) * sstep(9, 1, big * 0.05);
  const drift = (vnoise(x * 0.012 + 40, z * 0.012 - 9) * 0.5 + 0.5) * 5.5 * (1 - dead) * (1 - calm);
  let h = plain + Math.max(0, big) + range + lumps + drift;

  // the cinder cones: smooth, black (or burnt red), a dimple in the top
  let red = 0, cone = 0;
  if (far > 0.7) {
    const i = Math.floor(x / CONE_CELL), j = Math.floor(z / CONE_CELL), q = coneAt(i, j); // (none leaves its cell)
    if (q) { const d = Math.hypot(x - q.x, z - q.z) * (1 + 0.07 * vnoise(x * 0.02 + q.seed, z * 0.02)), s = d / q.R;
      if (s < 1.25) { const up = q.H * 1.12 * Math.max(0, 1 - s) ** 1.12, dip = s < 0.24 ? q.H * 0.2 * (1 - (s / 0.24) ** 2) : 0; cone = Math.max(0, up - q.H * 0.1 * sstep(0.3, 0, s) - dip) * (1 - calm * 0.8); h += cone; red = q.red > 0.55 ? sstep(1, 0.35, s) : 0; } }
  }
  // the old sea's floor: level, and here and there low enough to hold a pool
  let salt = 0;
  if (dead > 0) {
    const p = vnoise(x * 0.0066 + 19, z * 0.0066 - 3) + vnoise(x * 0.021 - 4, z * 0.021) * 0.42 + vnoise(x * 0.07, z * 0.07) * 0.1, pool = sstep(0.4, 0.62, p) * sstep(0.6, 0.95, dead) * (1 - sstep(0.5, 6, Math.max(big, range, cone))) * (1 - calm);
    h = mix(h, -0.42 - 0.35 * sstep(0.62, 0.9, p), pool);
    salt = clamp(sstep(0.12, 0.4, p) * (0.55 + 0.45 * vnoise(x * 0.04, z * 0.04)) + 0.35 * sstep(0.1, 0.5, vnoise(x * 0.0042 - 60, z * 0.0042 + 8)), 0, 1) * sstep(0.35, 0.9, dead);
  }
  // the lava lies in a bed a little under the ground about it, between banks it has thrown up
  if (lava > -26) {
    const bed = plain + Math.max(0, big) - 1.1, k = sstep(-8.5, -0.2, lava), bank = Math.exp(-(((lava + 7.5) / 3.6) ** 2)) * 0.9;
    h = mix(h, bed, k) + bank * (1 - k * 0.8);
    lvl = k;
  }
  out.flow = Math.max(STR.d, lake); // (a volcano's own: from afar volcanoView.js draws those)
  if (lake > lava) lava = lake;
  if (lava > 0 && h < 0.35) h = 0.35; // (never under what water there is)
  out.h = h; out.lava = clamp(lava, -40, 40); out.dead = dead * (1 - lvl); out.salt = salt * (1 - lvl);
  out.rock = clamp(Math.max(sstep(4, 22, range), 0.75 * sstep(0.16, 0.42, big / 420) * (0.55 + 0.45 * vnoise(x * 0.02, z * 0.02))), 0, 1) * (1 - lvl);
  out.red = clamp(red * 0.9 + sstep(150, 330, big) * 0.45 * (0.5 + vnoise(x * 0.013 + 5, z * 0.013)), 0, 1); out.plain = plain;
  return out;
}

/* ---------- out of it ---------- */
/** where one comes to: outside the belt, at the edge nearer to (x, z), a little beyond it; good(x, z): dry, level ground.
 *  { x, z, face (away from the fire) } */
export function wayOut(x, z, good = () => true) {
  const r = Math.hypot(x, z) || 1, a0 = Math.atan2(x, z), inner = r < (FIRE_FROM + FIRE_TO) / 2, dir = inner ? -1 : 1;
  let best = null;
  for (let k = 0; k < 140; k++) {
    const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.0016, base = inner ? FIRE_FROM : FIRE_TO;
    for (let d = 420; d < 1500; d += 90) {
      const q = base + dir * d, px = Math.sin(a) * q, pz = Math.cos(a) * q;
      if (ringAt(px, pz).fire > 0.001) continue;
      if (!best) best = { x: px, z: pz, face: inner ? a + Math.PI : a };
      if (good(px, pz)) return { x: px, z: pz, face: inner ? a + Math.PI : a };
    }
  }
  return best;
}
