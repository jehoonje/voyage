// Falling stars (별똥별), and some nights a shower of them (별비).
//
// In a world where a lake fell up, it seems only fair that the stars should fall down. Every clear night a few
// sporadic meteors cross the sky; and one night in four or so (the same nights for everyone: it goes by the world's
// shared clock) the sky passes through an old comet's dust and they come thick and fast, all of them streaming out of
// one point high in the east — the radiant, as a real shower's meteors do, being parallel tracks seen in
// perspective. They burn ~100 km up for a fraction of a second; most are white, some green (magnesium, nickel), some
// orange-yellow (sodium); near the horizon they are dimmer and redder through the longer air. Now and then a fireball,
// slow and bright, leaves a glowing train hanging behind it for a few seconds, green fading to red as it cools.
//
// Each meteor is worked out from the clock alone (a hash of its time slot), so every player sees the same ones at the
// same moments. No three.js here; meteorsView.js draws them.
import { hash2 } from './noise.js';
import { DAY_LENGTH } from './sky.js';

/** which night a moment belongs to: from dusk to the next dusk (day: the shared clock in days, fractional) */
export const nightOf = (day) => Math.floor(day + 0.25);
/** one night in about four is a shower night */
export const SHOWER_P = 0.26;
export const isShowerNight = (n) => hash2(n, 9177) < SHOWER_P;
/** the radiant: the point the shower streams out of (a unit direction: east-ish, two-thirds of the way up) */
export const RADIANT = (() => { const v = [0.55, 0.72, -0.42], l = Math.hypot(...v); return v.map((x) => x / l); })();

const SLOT = { shower: 2.4, sporadic: 34 }; // s: one meteor at most per slot
const P = { shower: 0.72, sporadic: 0.9 };
const COLOURS = [[1, 0.97, 0.92], [1, 0.97, 0.92], [1, 0.97, 0.92], [0.62, 1, 0.7], [1, 0.82, 0.5], [0.8, 0.88, 1]];

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** turn unit v toward unit axis-orthogonal direction w by angle a (radians), on the great circle through both */
const turn = (v, w, a) => norm([v[0] * Math.cos(a) + w[0] * Math.sin(a), v[1] * Math.cos(a) + w[1] * Math.sin(a), v[2] * Math.cos(a) + w[2] * Math.sin(a)]);

/** the meteor of slot k of a kind, or null: { t0 (s, when it lights), dur (s), train (s its train hangs), a, b (unit
 *  directions: where it starts and ends), mag (0..1 brightness), col [r, g, b], fire (a fireball) } */
export function meteorOf(kind, k) {
  if (hash2(k, kind === 'shower' ? 311 : 733) > P[kind]) return null;
  const h = (s) => hash2(k * 7 + s, kind === 'shower' ? 41 : 97);
  const fire = h(1) < (kind === 'shower' ? 0.035 : 0.06);
  let a, dir;
  if (kind === 'shower') {
    // starting somewhere 10–44° from the radiant, running straight away from it
    const side = norm(cross(RADIANT, [0, 1, 0])), up = cross(side, RADIANT), az = h(2) * Math.PI * 2;
    const w = norm([side[0] * Math.cos(az) + up[0] * Math.sin(az), side[1] * Math.cos(az) + up[1] * Math.sin(az), side[2] * Math.cos(az) + up[2] * Math.sin(az)]);
    a = turn(RADIANT, w, (10 + h(3) * 34) * Math.PI / 180);
    const c = a[0] * RADIANT[0] + a[1] * RADIANT[1] + a[2] * RADIANT[2];
    dir = norm([a[0] * c - RADIANT[0], a[1] * c - RADIANT[1], a[2] * c - RADIANT[2]]); // (along the great circle, away from the radiant)
  } else {
    const az = h(2) * Math.PI * 2, el = 0.25 + h(3) * 1.0;
    a = norm([Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)]);
    const t1 = norm(cross(a, [0, 1, 0])), t2 = cross(a, t1), b = h(4) * Math.PI * 2;
    dir = norm([t1[0] * Math.cos(b) + t2[0] * Math.sin(b), t1[1] * Math.cos(b) + t2[1] * Math.sin(b), t1[2] * Math.cos(b) + t2[2] * Math.sin(b)]);
  }
  const len = ((fire ? 22 : 7) + h(5) * (fire ? 20 : 18)) * Math.PI / 180;
  const b = turn(a, dir, len);
  const col = fire ? [0.75, 1, 0.78] : COLOURS[Math.floor(h(6) * COLOURS.length)];
  return {
    t0: (k + h(7) * 0.8) * SLOT[kind], dur: fire ? 1.6 + h(8) * 1.4 : 0.25 + h(8) * 0.75, train: fire ? 4 + h(9) * 4 : h(9) < 0.25 ? 0.6 : 0,
    a, b, mag: fire ? 1 : 0.35 + h(10) ** 2 * 0.65, col, fire,
  };
}

/** How thick the shower runs at time of night (t: the time of day 0..1): none by day, building through the evening
 *  to its height in the small hours (as a real shower does, when your side of the world faces into the dust) */
export function showerRate(t) {
  const n = t < 0.5 ? t + 1 : t; // (0.75 dusk … 1.25 dawn)
  if (n < 0.78 || n > 1.22) return 0;
  return Math.min(1, Math.sin(((n - 0.78) / 0.44) * Math.PI) * 1.4);
}

/** the meteors alight (or their trains still hanging) at the shared clock's day `day` (fractional days), at time of
 *  day t: [{ ...meteor, age (s since it lit) }] */
export function meteorsAt(day, t, out = []) {
  out.length = 0;
  const T = day * DAY_LENGTH, shower = isShowerNight(nightOf(day)), rate = showerRate(t);
  for (const kind of ['sporadic', 'shower']) {
    if (kind === 'shower' && (!shower || rate <= 0)) continue;
    const k0 = Math.floor(T / SLOT[kind]);
    for (let k = k0 - 5; k <= k0; k++) {
      const m = meteorOf(kind, k);
      if (!m) continue;
      if (kind === 'shower' && hash2(k, 5051) > rate) continue; // (thinner at the shower's edges)
      const age = T - m.t0;
      if (age >= 0 && age < m.dur + m.train) out.push({ ...m, age });
    }
  }
  return out;
}
