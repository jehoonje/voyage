// Three calls (세 번의 메아리): how a sky lens is opened, and how it takes you in. No three.js here (the tests ask it).
//
//   once      the lens answers: it flashes, the once
//   twice     (before the first has died away, WINDOW) it flashes again and again, quicker and brighter
//   thrice    it stops only answering: it pulls. You come off the ground slowly, unsteadily, sinking back a little and
//             lifting again (RISE seconds of it); then you go, and the nearer the lens the faster, all the way to its skin
//
// The same on either side: at home the lens is water and the other land shows in it for a moment; over there it is
// silver, and home lies on its skin.
import { sstep, mix } from '../noise.js';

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
export const PLUNGE_T = 1.15; // s, from where the camera hangs behind you to the lens' very skin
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

/* ---------- the way out, on the other side ---------- */
export const OUT_T = 4.6; // s from the skin to the ground
/** lens: { x, z, cy, r }; to: { x, y, z } where your feet come down. step(dt) → where they are; k: 0..1 of the way */
export function createLanding(lens, to) {
  let nx = to.x - lens.x, nz = to.z - lens.z; { const n = Math.hypot(nx, nz) || 1; nx /= n; nz /= n; }
  const a = { x: lens.x + nx * lens.r * 0.86, y: lens.cy - lens.r * 0.45, z: lens.z + nz * lens.r * 0.86 };
  const m = { x: mix(a.x, to.x, 0.85), y: Math.max(a.y * 0.75 + to.y * 0.25, to.y + 14), z: mix(a.z, to.z, 0.85) };
  const s = { t: 0, x: a.x, y: a.y, z: a.z, k: 0, shown: 0, done: false };
  return {
    state: s,
    step(dt) {
      s.t += dt;
      const u = Math.min(1, s.t / OUT_T), k = 1 - (1 - u) ** 2.5, q = 1 - k; // thrown out, then slower, set down like a leaf
      s.k = u; s.shown = Math.min(1, u * 9);
      const sway = Math.sin(s.t * 2.1) * 0.8 * u * (1 - u) * 2;
      s.x = q * q * a.x + 2 * k * q * m.x + k * k * to.x + sway * nz; s.z = q * q * a.z + 2 * k * q * m.z + k * k * to.z - sway * nx;
      s.y = Math.max(to.y, q * q * a.y + 2 * k * q * m.y + k * k * to.y);
      if (u >= 1) { s.done = true; s.x = to.x; s.y = to.y; s.z = to.z; }
      return s;
    },
  };
}
