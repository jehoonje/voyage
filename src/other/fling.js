// Caught by a whirl (소용돌이에 휘말리다): it draws you in, takes you round and round, quicker and higher, and throws you.
// Which way is anyone's guess; how far, five kilometres at the least. No three.js here (the tests ask it).
//
//   spin   SPIN seconds round the whirl's middle, drawn in to it, faster and faster and up off the ground
//   fly    over the land in one great arc, FLY seconds of it: away at once, easing as it comes down
//   then the landing a lens gives you (gate.js createLanding): two bounces, a roll, and up again
import { mix, sstep } from '../noise.js';
import { land, canyonIn, whirlsNear, REACH, BASIN_R } from './land.js';

export const GRIP = 0.52; // of a whirl's radius: nearer its middle than this, it has you
export const FAR_MIN = 5000, FAR_MAX = 9000; // m
export const SPIN = 2.8, FLY = 7.2; // s
export const TOP = 620; // m: how high the arc goes
export const BACK = 84, OVER = 34; // m: where the landing takes over, before the spot you end at, and above it
const FASTEST = 17; // rad/s, by the end of the spin

const S = {};
/** somewhere to come down, FAR_MIN to FAR_MAX from (x, z), any way that has land there: { x, z, dir (the way there), d }.
 *  clear(x, z): nothing stands there */
export function pickSpot(x, z, rnd = Math.random, clear = () => true) {
  const near = []; let wet = null;
  for (let n = 0; n < 400; n++) {
    const a = rnd() * Math.PI * 2, d = mix(FAR_MIN + 60, FAR_MAX, rnd()), sx = Math.sin(a), cz = Math.cos(a), px = x + sx * d, pz = z + cz * d, r = Math.hypot(px, pz);
    if (r > REACH - 1200 || r < BASIN_R * 3) continue;
    const spot = { x: px, z: pz, dir: a, d };
    let ok = true, h0 = 0;
    for (let k = 0; ok && k <= 6; k++) { // (the way it comes in as well, where one strikes and rolls)
      const m = 60 - k * 10, h = land(px - sx * m, pz - cz * m, S).h; if (k === 0) h0 = h;
      if (h < 1.2 || S.rock > 0.2 || Math.abs(h - h0) > 9 || canyonIn(px, pz) || !clear(px - sx * m, pz - cz * m)) ok = false;
    }
    if (ok) ok = whirlsNear(px, pz, 80, near).every((w) => Math.hypot(w.x - px, w.z - pz) > w.r + 14);
    if (ok) return spot;
    if (!wet && r < REACH - 2500 && land(px, pz, S).h < -4) wet = spot;
  }
  return wet || { x: 0, z: 400, dir: Math.atan2(-x, 400 - z), d: Math.hypot(x, z - 400) }; // (never yet: the sand before the lens)
}

/** k (0..1): the share of the way gone after a share u of the time: off at once, slower and slower, still at the end */
export const flown = (u) => { const q = 1 - u; return 1 - q ** 2.7 * (1 + 2.7 * u); };
/** whirl: { x, z, r, spin }; from: { x, y, z }; to: pickSpot's, with y. floor(x, z): the ground. step(dt) → { x, y, z, phase:
 *  'spin' | 'fly' | 'done', turn (rad gone round), u (0..1 of the phase), v (m/s) } */
export function createFling(whirl, from, to, floor = () => 0) {
  const dx = from.x - whirl.x, dz = from.z - whirl.z, r0 = Math.max(1.2, Math.hypot(dx, dz)), a0 = Math.atan2(dz, dx), sgn = whirl.spin || 1, r1 = Math.min(r0, 3 + whirl.r * 0.1);
  const base = Math.max(floor(whirl.x, whirl.z), from.y - 2), up = 9 + whirl.r * 0.3, s = { t: 0, x: from.x, y: from.y, z: from.z, phase: 'spin', turn: 0, u: 0, v: 0 };
  const end = { x: to.x - Math.sin(to.dir) * BACK, z: to.z - Math.cos(to.dir) * BACK }; end.y = Math.max(floor(end.x, end.z), to.y) + OVER;
  let p0 = null, tx = 0, tz = 0, over = null;
  const arc = (u) => mix(p0.y, end.y, sstep(0, 1, u)) + TOP * 10.915 * u ** 1.5 * (1 - u) ** 2, room = (u) => 14 * Math.min(1, u * 8) * (1 - sstep(0.9, 1, u)), N = 180;
  /** how much higher the way must lie to clear what stands under it: looked at all along before setting off, and drawn as one smooth swell */
  function survey() {
    let l = Array.from({ length: N + 1 }, (_, i) => { const u = i / N, k = flown(u); return Math.max(0, floor(mix(p0.x, end.x, k), mix(p0.z, end.z, k)) + room(u) + 5 * Math.min(1, u * 8, (1 - u) * 8) - arc(u)); });
    const each = (f) => { l = l.map((_, i) => f(i)); }, W = 11, at = (i) => l[Math.max(0, Math.min(N, i))]; const wide = l.map((_, i) => { let m = 0; for (let j = -W; j <= W; j++) m = Math.max(m, at(i + j)); return m; }); l = wide;
    for (let q = 0; q < 2; q++) each((i) => { let m = 0; for (let j = -5; j <= 5; j++) m += at(i + j); return m / 11; }); over = l;
  }
  return {
    state: s, end,
    step(dt) {
      const ox = s.x, oy = s.y, oz = s.z; s.t += dt;
      if (s.t < SPIN) {
        const u = s.u = s.t / SPIN, w = 2.2 + (FASTEST - 2.2) * u ** 1.7; s.turn += w * dt;
        const a = a0 + sgn * s.turn, r = mix(r0, r1, sstep(0, 0.8, u)) * (1 + 0.5 * sstep(0.86, 1, u));
        s.x = whirl.x + Math.cos(a) * r; s.z = whirl.z + Math.sin(a) * r; s.y = mix(from.y, base, sstep(0, 0.3, u)) + up * u ** 1.8 + Math.sin(s.turn * 1.3) * 0.25 * u;
      } else {
        if (!p0) { p0 = { x: s.x, y: s.y, z: s.z }; survey(); }
        const u = s.u = Math.min(1, (s.t - SPIN) / FLY), k = flown(u); s.phase = u >= 1 ? 'done' : 'fly';
        tx = mix(p0.x, end.x, k); tz = mix(p0.z, end.z, k); const q = u * N, i = Math.min(N - 1, Math.floor(q)), y = arc(u) + mix(over[i], over[i + 1], q - i) * sstep(0, 0.07, u) * (1 - sstep(0.88, 1, u));
        s.x = tx; s.z = tz; s.y = Math.max(y, floor(tx, tz) + 0.4 * room(u)); // (over whatever stands in the way)
        s.turn += dt * mix(9, 2.4, u);
      }
      s.v = dt > 0 ? Math.hypot(s.x - ox, s.y - oy, s.z - oz) / dt : s.v;
      return s;
    },
  };
}
