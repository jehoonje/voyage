// Three calls (세 번의 메아리): how a sky lens is opened, and how it takes you in. No three.js here (the tests ask it).
//
//   once      the lens answers: it flashes, the once
//   twice     (before the first has died away, WINDOW) it flashes again and again, quicker and brighter
//   thrice    it stops only answering: it pulls. You come off the ground slowly, unsteadily, sinking back a little and
//             lifting again (RISE seconds of it); then you go, and the nearer the lens the faster, all the way to its skin
//
// The same on either side: at home the lens is water and the other land shows in it for a moment; over there it is
// silver, and home lies on its skin.
import { sstep, mix, clamp } from '../noise.js';

export const NEAR = 118; // m from the lens' middle, over the ground: "before the lens"
export const WINDOW = 24; // s: a call later than this after the last is a first one again
export const CALLS = 3;

/** counts the calls. call(t): which one this is (1, 2, 3), t in seconds; after the third it starts afresh */
export function createGate() {
  let n = 0, last = -1e9;
  return {
    call(t) { n = t - last > WINDOW ? 1 : n + 1; last = t; const k = n; if (n >= CALLS) { n = 0; last = -1e9; } return k; },
    /** how many calls it has heard that still count */
    heard(t) { return t - last > WINDOW ? 0 : n; },
    /** seconds left to call again in (0: none pending) */
    left(t) { return n && t - last <= WINDOW ? WINDOW - (t - last) : 0; },
    reset() { n = 0; last = -1e9; },
  };
}

const pulse = (t, at, up, down) => (t < at ? 0 : t < at + up ? (t - at) / up : Math.exp(-(t - at - up) / down));
/** the second answer's flashes: [when (s), how bright] */
export const FLASHES = [[0, 0.55], [0.34, 0.66], [0.62, 0.78], [0.86, 0.9], [1.08, 1], [1.62, 0.8]];
/** 0..1: how bright the lens stands t seconds after it heard the n-th call */
export function flashAt(n, t) {
  if (t < 0) return 0;
  if (n === 1) return 0.85 * pulse(t, 0, 0.09, 0.34);
  if (n === 2) { let k = 0; for (const [at, p] of FLASHES) k = Math.max(k, p * pulse(t, at, 0.05, 0.11)); return k; }
  return 0.34 + 0.66 * pulse(t, 0, 0.08, 0.5) + 0.1 * Math.sin(t * 9) * Math.exp(-t * 0.5) + 0.3 * sstep(2, 9, t); // (and it stays lit while it pulls, brighter all the way)
}

/* ---------- the pull ---------- */
export const RISE = 3.2; // s: coming off the ground
export const RISE_H = 2.5; // m: how high, by then
/** the share of the way gone after a share u of the time: slow away (l: as fast as you were already rising), then
 *  faster and faster, fastest at the very end */
export const HASTE = 0.58;
export const gone = (u, l = 0) => l * u + (1 - l) * ((1 - HASTE) * u ** 2.3 + HASTE * u ** 7.5);

/** from: { x, y, z } your feet; lens: { x, z, cy, r }. step(dt) → where your feet are now, and how it stands */
export function createPull(from, lens) {
  const p0 = { ...from };
  const lx = p0.x - lens.x, lz = p0.z - lens.z, ll = Math.hypot(lx, lz) || 1e-3; // away from the lens, over the ground
  const away = ll > 2 ? { x: lx / ll, z: lz / ll } : { x: 0, z: 1 };
  const p1 = { x: p0.x, y: p0.y + RISE_H, z: p0.z };
  // where you go in: the side of it that faces you
  let nx = p1.x - lens.x, ny = p1.y - lens.cy, nz = p1.z - lens.z; { const n = Math.hypot(nx, ny, nz); nx /= n; ny /= n; nz /= n; }
  const skin = { x: lens.x + nx * lens.r * 0.97, y: lens.cy + ny * lens.r * 0.97, z: lens.z + nz * lens.r * 0.97 };
  const D = Math.hypot(skin.x - p1.x, skin.y - p1.y, skin.z - p1.z);
  const mid = { x: mix(p1.x, skin.x, 0.3), y: mix(p1.y, skin.y, 0.5) + D * 0.08, z: mix(p1.z, skin.z, 0.3) }; // (up first, then across)
  const LONG = Math.min(6.4, 2.7 + D / 20), IN = 0.22, FIRST = Math.min(0.2, (1.25 * LONG) / D); // s: the way there; and on through the skin
  const s = { t: 0, x: p0.x, y: p0.y, z: p0.z, v: 0, u: 0, d: D, phase: 'rise', lift: 0, stretch: 0, shown: 1, done: false, away, skin, D, long: LONG };
  const at = (k, o) => { const a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k; o.x = a * p1.x + b * mid.x + c * skin.x; o.y = a * p1.y + b * mid.y + c * skin.y; o.z = a * p1.z + b * mid.z + c * skin.z; return o; };
  return {
    state: s,
    /** seconds it takes, all of it */
    get total() { return RISE + LONG + IN; },
    step(dt) {
      if (s.done) return s;
      const ox = s.x, oy = s.y, oz = s.z;
      s.t += dt;
      if (s.t < RISE) {
        const u = s.t / RISE;
        // up, and twice nearly down again: the ground has not quite let go
        const lift = RISE_H * u ** 1.9 + 0.2 * Math.sin(s.t * 3.1) * u * (1 - u) * 2 - 0.3 * Math.exp(-(((s.t - 1.35) / 0.22) ** 2)) * u;
        s.phase = 'rise'; s.lift = u;
        s.x = p0.x + Math.sin(s.t * 2.3) * 0.16 * u * (1 - u) * 4; s.z = p0.z + Math.sin(s.t * 1.7 + 1) * 0.13 * u * (1 - u) * 4;
        s.y = p0.y + Math.max(0, lift);
      } else if (s.t < RISE + LONG) {
        const u = (s.t - RISE) / LONG, k = gone(u, FIRST);
        s.phase = 'pull'; s.u = u; s.lift = 1;
        at(k, s);
        // swung about on the way, less and less as it takes hold (nothing at either end)
        const w = Math.sin(Math.min(1, u * 1.25) * Math.PI) ** 2 * 0.4 * (1 - k), a = s.t * 2.4;
        s.x += Math.cos(a) * w * away.z; s.z += -Math.cos(a) * w * away.x; s.y += Math.sin(a * 0.8) * w * 0.5;
        s.stretch = sstep(0.8, 1, u);
      } else {
        const q = (s.t - RISE - LONG) / IN; // through the skin, at the speed you had, and gone
        s.phase = 'in'; s.u = 1; s.stretch = 1; s.shown = Math.max(0, 1 - q * 1.4);
        const far = q * lens.r * 0.6;
        s.x = skin.x - nx * far; s.y = skin.y - ny * far; s.z = skin.z - nz * far;
        if (q >= 1) { s.done = true; s.shown = 0; }
      }
      s.v = dt > 0 ? Math.hypot(s.x - ox, s.y - oy, s.z - oz) / dt : s.v;
      s.d = Math.hypot(s.x - skin.x, s.y - skin.y, s.z - skin.z);
      return s;
    },
  };
}

/* ---------- and you with it: the eye goes in after the body ---------- */
export const PLUNGE_T = 0.95; // s, from where the camera hangs behind you to the lens' very skin
export const PLUNGE_NEAR = 1.0; // m from the skin at the end: at the lens' size, all one sees (EYE_WIDE)
export const EYE_WIDE = 100; // degrees, the view's height by then
/** the view's height (degrees) a share k of the way in, from fov at the start: opened no faster than the lens comes up,
 *  so it only ever fills more of the screen */
export const plungeEye = (fov, k) => fov + (EYE_WIDE - fov) * k ** 2.4;
/** from: { x, y, z } the camera; lens: { x, z, cy, r }. step(dt) → where it is now; k: 0..1 of the way */
export function createPlunge(from, lens) {
  let nx = from.x - lens.x, ny = from.y - lens.cy, nz = from.z - lens.z; const D = Math.hypot(nx, ny, nz) || 1; nx /= D; ny /= D; nz /= D;
  const end = Math.min(D, lens.r + PLUNGE_NEAR), s = { t: 0, k: 0, u: 0, x: from.x, y: from.y, z: from.z, done: false };
  return {
    state: s,
    step(dt) {
      s.t += dt; const u = s.u = Math.min(1, s.t / PLUNGE_T), k = s.k = 0.2 * u + 0.8 * u ** 2.8, d = D + (end - D) * k;
      s.x = lens.x + nx * d; s.y = lens.cy + ny * d; s.z = lens.z + nz * d; s.done = u >= 1;
      return s;
    },
  };
}

/* ---------- the way out: flung, and head over heels along the ground ---------- */
// spat out of the lens in a long arc, you hit the ground, bounce off it twice, each lower than the last, roll on until
// it lets go of you, lie there a moment flat on your back, and get up
export const FLUNG = 1.7, HOPS = [[0.6, 11, 1.7], [0.42, 6.5, 0.6]], ROLL = [1.15, 8]; // s; each bounce [s, m on, m up]; the roll [s, m]
export const LIE = 0.65, RISE_UP = 1.15; // s: on your back; and back on your feet
export const OUT_T = FLUNG + HOPS[0][0] + HOPS[1][0] + ROLL[0] + LIE + RISE_UP; // s, all of it
const RUNOUT = HOPS[0][1] + HOPS[1][1] + ROLL[1]; // m from the first thump to where you lie
const TURNS = [1, 1, 0.75, 1.25]; // times over: in the air, in each bounce, in the roll (a whole number of them together)
/** lens: { x, z, cy, r }; to: { x, y, z } where you end; floor(x, z): the ground. step(dt) → where the feet are, spin
 *  (how far over you have gone, rad), phase ('air' | 'hop' | 'roll' | 'lie' | 'rise'), thump (where it first strikes), hits (times you have struck the
 *  ground) and hard (how hard the last, 0..1); k: 0..1 of the way */
export function createLanding(lens, to, floor = () => to.y) {
  let nx = to.x - lens.x, nz = to.z - lens.z; const dl = Math.hypot(nx, nz); if (dl > 0.5) { nx /= dl; nz /= dl; } else { nx = 0; nz = 1; }
  // out of its underside, far enough back that the flight goes on outward
  const q = clamp(dl - RUNOUT - 12, -lens.r * 0.86, lens.r * 0.86), down = Math.sqrt(lens.r ** 2 - q * q) * 0.95;
  const a = { x: lens.x + nx * q, y: lens.cy - down, z: lens.z + nz * q };
  const at = (m) => ({ x: to.x - nx * m, z: to.z - nz * m }), h0 = at(RUNOUT); h0.y = floor(h0.x, h0.z);
  const G = 26, vy = (h0.y - a.y) / FLUNG + (G * FLUNG) / 2;
  const marks = [FLUNG]; for (const [t] of HOPS) marks.push(marks[marks.length - 1] + t); // when it strikes the ground
  const rolled = marks[2] + ROLL[0], lain = rolled + LIE;
  const s = { t: 0, x: a.x, y: a.y, z: a.z, k: 0, phase: 'air', spin: 0, hits: 0, hard: 0, u: 0, done: false, dir: Math.atan2(nx, nz), thump: h0 };
  const put = (m, up) => { const p = at(m); s.x = p.x; s.z = p.z; s.y = floor(p.x, p.z) + up; };
  return {
    state: s,
    step(dt) {
      s.t += dt; const t = s.t; s.k = Math.min(1, t / OUT_T); s.hits = t < marks[0] ? 0 : t < marks[1] ? 1 : t < marks[2] ? 2 : 3; s.hard = [0, 1, 0.55, 0.3][s.hits];
      let turns = 0;
      if (t < FLUNG) { const u = s.u = t / FLUNG; s.phase = 'air'; s.x = mix(a.x, h0.x, u); s.z = mix(a.z, h0.z, u); s.y = Math.max(floor(s.x, s.z), a.y + vy * t - (G / 2) * t * t); turns = TURNS[0] * u; }
      else if (t < marks[2]) { const i = t < marks[1] ? 0 : 1, [len, on, up] = HOPS[i], u = s.u = (t - marks[i]) / len; s.phase = 'hop'; put(RUNOUT - (i ? HOPS[0][1] : 0) - on * u, 4 * up * u * (1 - u)); turns = TURNS[0] + (i ? TURNS[1] : 0) + TURNS[i + 1] * u; }
      else if (t < rolled) { const u = s.u = (t - marks[2]) / ROLL[0], e = 1 - (1 - u) ** 2; s.phase = 'roll'; put(ROLL[1] * (1 - e), 0.12 * Math.abs(Math.sin(u * 9)) * (1 - u)); turns = TURNS[0] + TURNS[1] + TURNS[2] + TURNS[3] * e; }
      else { s.phase = t < lain ? 'lie' : 'rise'; s.u = t < lain ? (t - rolled) / LIE : Math.min(1, (t - lain) / RISE_UP); put(0, 0); turns = 4; }
      s.spin = turns * Math.PI * 2;
      if (t >= OUT_T) { s.done = true; s.x = to.x; s.y = to.y; s.z = to.z; }
      return s;
    },
  };
}
