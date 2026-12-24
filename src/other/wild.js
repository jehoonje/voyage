// What lives and stands low on the other side (모래 가오리, 숨 쉬는 꽃밭, 울리는 돌기둥): where it is, how it goes. No three.js
// here (the tests ask it anything); wildView.js draws it.
//
//   shoals   rays that swim in the sand of the dunes, a few together round one long loop, leaping clear of it by turns. By the
//            shared clock, so everyone sees the same
//   fields   flowers standing shut, close together, over a round of ground; they open where one walks
//   choirs   five standing stones in a ring, each with a note of its own. Call out to them and they sing their tune once; go
//            to them in that order and the ring opens (createTune)
import { land, canyonsNear, whirlAt, WHIRL_CELL, BASIN_R, REACH } from './land.js';
import { grovesNear, bedsNear } from './growth.js';
import { BLOOMS, valeNear } from './vale.js';
import { hash2, vnoise, sstep } from '../noise.js';

const TAU = Math.PI * 2, S = {}, gs = [], cs = [], bs = [], H = (i, j, s) => hash2(i * 43 + s * 29, j * 73 - s * 5);
/** open sand r metres round: dry, no rock, near level (within `rough` m), no grove, canyon, whirl or crystal in it */
export function bare(x, z, r, rough = 6, m = 0) {
  const far = Math.hypot(x, z); if (far < BASIN_R * 1.75 + r || far > REACH - 1200) return false; let lo = 1e9, hi = -1e9;
  for (let a = 0; a < 17; a++) { const d = a ? (a < 9 ? r : r * 0.5) : 0; land(x + Math.cos(a * 0.785 + (a > 8 ? 0.4 : 0)) * d, z + Math.sin(a * 0.785 + (a > 8 ? 0.4 : 0)) * d, S); lo = Math.min(lo, S.h); hi = Math.max(hi, S.h); if (S.h < 1.4 || S.rock > 0.18 || hi - lo > rough) return false; }
  if (valeNear(x, z, r + 20) || canyonsNear(x, z, r + 60, cs).length || grovesNear(x, z, r + m, gs).length) return false;
  for (const b of bedsNear(x, z, r, bs)) if (b) return false;
  const c = WHIRL_CELL; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const w = whirlAt(Math.floor(x / c) + i, Math.floor(z / c) + j); if (w && Math.hypot(w.x - x, w.z - z) < w.r * 1.6 + r) return false; }
  return true;
}
/** one thing to a cell, or none: made once, by hash; and those near a place, with some set by hand */
function scatter(n, share, tries, make, hand, reach) {
  const cells = new Map(); let mine = null;
  const at = (i, j) => { const k = i + ',' + j; let q = cells.get(k); if (q !== undefined) return q; q = null; if (H(i, j, share[1]) < share[0]) for (let t = 0; t < tries && !q; t++) q = make((i + 0.12 + 0.76 * H(i, j, share[1] + 1 + t)) * n, (j + 0.12 + 0.76 * H(i, j, share[1] + 9 + t)) * n, Math.floor(H(i, j, share[1] + 17) * 9999)); cells.set(k, q); return q; };
  return (x, z, R, out = []) => { out.length = 0; const add = (q) => { if (q && Math.hypot(q.x - x, q.z - z) < R + q.r) out.push(q); }, m = R + reach; (mine || (mine = hand())).forEach(add); for (let j = Math.floor((z - m) / n); j <= Math.floor((z + m) / n); j++) for (let i = Math.floor((x - m) / n); i <= Math.floor((x + m) / n); i++) add(at(i, j)); return out; };
}
const h = (q, k) => hash2(q.seed + k * 13, q.seed * 3 - k * 29);

/* ---------- the rays ---------- */
export const RAY_PACE = 15, LEAP_H = 5.5, SPAN = 3.5; // m/s; m; half a ray's breadth, about
const makeShoal = (x, z, seed, force) => { const r = 85 + 70 * hash2(seed, 3), q = { x, z, r, seed, n: 4 + Math.floor(4 * hash2(seed, 5)), dir: hash2(seed, 7) < 0.5 ? -1 : 1, sq: 0.6 + 0.35 * hash2(seed, 9), turn: hash2(seed, 11) * TAU }; q.w = (q.dir * RAY_PACE) / (r * (1 + q.sq) * 0.5); return force || bare(x, z, r, 26, 10) ? q : null; };
export const shoalsNear = scatter(1500, [0.72, 20], 4, makeShoal, () => [[-560, 330], [520, 60], [700, 560], [-620, -40], [60, 560]].map(([x, z], k) => makeShoal(x, z, 31 + k)).filter(Boolean).slice(0, 2), 160);
/** ray i of a shoal at the second t: { x, z, yaw, up (m clear of the sand; < 0: down in it), climb (−1..1), bank } */
export function rayAt(q, i, t, out = {}) {
  const lag = (i * 6.5 + 3 * h(q, i + 20)) / q.r, side = (h(q, i + 40) - 0.5) * 16, a = q.turn + ((q.w * t) % TAU) - q.dir * lag, R = q.r + side + 5 * Math.sin(t * 0.23 + i * 2.1);
  const at = (b) => { const u = Math.cos(b) * R, v = Math.sin(b) * R * q.sq, c = Math.cos(q.turn), s = Math.sin(q.turn); return [q.x + u * c - v * s, q.z + u * s + v * c]; }, [x, z] = at(a), [x2, z2] = at(a + q.dir * 0.02);
  out.x = x; out.z = z; out.yaw = Math.atan2(x2 - x, z2 - z); out.bank = -q.dir * 0.22; leap(t, 7.5 + 6 * h(q, i + 60), h(q, i + 80) * 20, out); return out;
}
/** its leaps, one every T seconds: into o.up and o.climb */
export function leap(t, T, ph, o) { const u = (((t + ph) / T) % 1 + 1) % 1, L = 2.5 / T; let up = 0; o.climb = 0; if (u < L) { const k = u / L, s = Math.sin(Math.PI * k); up = LEAP_H * s * s; o.climb = Math.sin(TAU * k); } o.up = 0.12 + 0.3 * Math.sin((t + ph) * 1.1) + up; return o; }

/* ---------- the rays that race the UFO ---------- */
export const RACE = 5;
const SLOT = [[-4.8, 6], [5.4, 11], [-8.6, 18], [9.6, 24], [1.8, 33]], OUT = 4.4; // m: to the side and ahead of it, each its own place; how deep in the sand they come from
const damp = (r, dt) => 1 - Math.exp(-r * dt), turned = (q) => Math.atan2(Math.sin(q), Math.cos(q));
/** they come up out of the sand far ahead and well to the side, one after another, only their dust to be seen at first, and
 *  close in; they hold their places by the UFO's own movement (so not a hair's shiver at any speed), wheel round after it in
 *  a turn instead of with it, ride over the land by its rise and not by its every ripple, and peel away as they came.
 *  high(x, z) → m of ground; step(...) after the UFO has moved → the ones to be seen: [{ x, y, z, yaw, pitch, bank, sand, up, i, k }] */
export function createRace(high, rockAt = () => 0) {
  const l = SLOT.map((s, i) => ({ i, side: Math.sign(s[0]), s, k: 0, x: 0, z: 0, vx: 0, vz: 0, base: null, vy: 0, bank: 0, pitch: 0, yaw: 0, sunk: 0, ph: hash2(i, 9) * 20, T: 5.2 + i * 0.9, was: 0, fell: false })), out = []; let head = null, turn = 0, on = false, off = 0, t = 0, clock = 0;
  return {
    l, get on() { return on; },
    step(dt, P, fly) {
      dt = Math.min(dt, 0.1); clock += dt; const sp = Math.hypot(P.vx, P.vz), g = high(P.x, P.z), alt = P.y - g, fit = fly && g > 1 && (on ? sp > 16 && alt < 19 : sp > 28 && alt < 10); // (a hump in the land does not send them off)
      if (fit) { off = 0; if (!on) { on = true; t = 0; } } else if (on && (off += dt) > (fly ? 0.7 : 0)) on = false; t += dt; out.length = 0; if (!on && l.every((r) => r.k <= 0)) { head = null; return out; }
      const way = sp > 3 ? Math.atan2(P.vx, P.vz) : P.face; if (head === null) head = way; { const q = turned(way - head), w = Math.max(-1.7, Math.min(1.7, q * 2.6)); turn += (w - turn) * damp(5, dt); head += turn * dt; } const fx = Math.sin(head), fz = Math.cos(head), rush = Math.min(1, sp / 190);
      for (const r of l) {
        const come = on && t > 0.25 + r.i * 0.85, from = r.k; r.k = come ? Math.min(1, r.k + dt / 3.4) : Math.max(0, r.k - dt / 2.4); if (r.k <= 0) { r.base = null; continue; }
        const e = sstep(0, 1, r.k), far = 1 - e, a = r.s[0] + r.side * far * 24 + Math.sin(clock * 0.7 + r.i * 1.9) * 0.8, b = r.s[1] + (come ? 34 : -46) * far + Math.sin(clock * 0.5 + r.i * 2.3) * 1.6, tx = fz * a + fx * b, tz = -fx * a + fz * b; // (its place, from the UFO)
        if (from <= 0) { r.x = tx; r.z = tz; r.vx = r.vz = 0; r.yaw = head; }
        // a spring that never overshoots
        const w = 3.1; for (const [p, v, to] of [['x', 'vx', tx], ['z', 'vz', tz]]) { const d = r[p] - to, q = (r[v] + w * d) * dt, x = Math.exp(-w * dt); r[v] = (r[v] - w * q) * x; r[p] = to + (d + q) * x; }
        { const d = Math.hypot(r.x, r.z), need = 4.4; if (d < need && d > 1e-3) { const k = need / d; r.x *= k; r.z *= k; } } // (never into it)
        const x = P.x + r.x, z = P.z + r.z, vx = P.vx + r.vx, vz = P.vz + r.vz, v = Math.hypot(vx, vz), h0 = high(x, z); let up = h0; for (const s of [0.12, 0.26, 0.42]) up = Math.max(up, high(x + vx * s, z + vz * s) - s * 6);
        if (r.base === null) { r.base = up; r.vy = 0; } else { const was = r.base; r.base += (up - r.base) * damp(up > r.base ? 7 : 2.4, dt); r.base = Math.max(r.base, h0 - 0.2); r.vy += ((r.base - was) / dt - r.vy) * damp(5, dt); }
        r.sunk += ((h0 < 0.9 || rockAt(x, z) > 0.4 ? 1 : 0) - r.sunk) * damp(3, dt); const L = leap(clock, r.T, r.ph, r), depth = OUT * (1 - sstep(0.12, 0.62, r.k)) + r.sunk * 3.5, lift = L.up * sstep(0.35, 0.8, r.k) + 0.55 + 0.7 * rush;
        const yaw = v > 3 ? Math.atan2(vx, vz) : head; r.yaw += turned(yaw - r.yaw) * damp(6, dt); r.bank += (Math.max(-0.75, Math.min(0.75, turn * -0.5)) - r.bank) * damp(4, dt); r.pitch += (Math.max(-0.5, Math.min(0.5, Math.atan2(r.vy, Math.max(20, v)) + L.climb * 0.34)) - r.pitch) * damp(6, dt);
        const high_ = lift - depth; r.fell = r.was > 1.6 && high_ <= 1.6; r.was = high_; out.push({ x, y: r.base + high_, z, yaw: r.yaw, pitch: r.pitch, bank: r.bank, sand: r.base, up: high_, i: r.i, k: sstep(0, 0.25, r.k) * (1 - r.sunk), fell: r.fell });
      }
      return out;
    },
  };
}

/* ---------- the flowers ---------- */
export const BLOOM_CELL = 6;
const makeField = (x, z, seed) => { const r = 16 + 22 * hash2(seed, 3); return bare(x, z, r, 7) ? { x, z, r, seed, tint: hash2(seed, 5) } : null; };
export const fieldsNear = scatter(760, [0.6, 40], 4, makeField, () => [[-44, 236], [40, 262], [-120, 200], [96, 214], [-210, 90]].map(([x, z], k) => makeField(x, z, 61 + k)).filter(Boolean).slice(0, 1).concat(BLOOMS), 40);
const F = [], plots = new Map();
/** the flowers of a small square: [{ x, y, z, s (m tall), yaw, tint }] */
export function flowersIn(i, j) {
  const k = i * 65536 + j; let l = plots.get(k); if (l) return l; l = []; const c = BLOOM_CELL, cx = (i + 0.5) * c, cz = (j + 0.5) * c;
  for (const f of fieldsNear(cx, cz, c, F)) for (let q = 0; q < 38; q++) { const x = (i + H(i, j, 100 + q)) * c, z = (j + H(i, j, 140 + q)) * c, d = Math.hypot(x - f.x, z - f.z) / f.r + 0.28 * vnoise(x / 5, z / 5); if (d > 1 || H(i, j, 180 + q) > 1.25 - d) continue; const s = H(i, j, 220 + q); l.push({ x, z, y: land(x, z, S).h - 0.03, s: 0.42 + 0.62 * s * s + (s > 0.95 ? 0.5 : 0), yaw: s * 50, tint: Math.min(1, Math.max(0, f.tint + (H(i, j, 260 + q) - 0.5) * 0.55)) }); }
  if (plots.size > 900) plots.clear(); plots.set(k, l); return l;
}

/* ---------- the stones ---------- */
export const STONES5 = 5, RING = 13; // m: from the middle to a stone
export const NOTES = [0, 3, 5, 7, 10]; // semitones: any order of them is a tune
const makeChoir = (x, z, seed) => (bare(x, z, RING + 6, 5) ? { x, z, r: RING + 5, seed } : null);
export const choirsNear = scatter(2300, [0.7, 60], 5, makeChoir, () => { const l = []; for (const [x, z] of [[-190, 150], [-230, 60], [-250, 200], [330, 110], [-340, 120], [120, 500]]) { const q = makeChoir(x, z, 7); if (q) { l.push(q); break; } } return l; }, 24);
/** its stones: { kind: 'pillar', x, y, z, h, w, yaw, v, note } ; and the order they sing in */
export function stonesOf(q) {
  if (q.stones) return q.stones; const l = (q.stones = []), rank = [0, 1, 2, 3, 4].map((k) => [h(q, k + 5), k]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
  for (let k = 0; k < STONES5; k++) { const a = (k / STONES5) * TAU + h(q, 1) * TAU, x = q.x + Math.cos(a) * RING, z = q.z + Math.sin(a) * RING, note = rank[k], tall = 11.5 - note * 1.35; let y = 1e9; for (let e = 0; e < 5; e++) y = Math.min(y, land(x + (e ? Math.cos(e * 1.57) * 1.4 : 0), z + (e ? Math.sin(e * 1.57) * 1.4 : 0), S).h); l.push({ kind: 'pillar', x, z, y: y - 0.35, h: tall, w: 1.55 + 0.25 * h(q, k + 30), yaw: -a + Math.PI / 2 + (h(q, k + 40) - 0.5) * 0.5, v: k % 2, note, k }); }
  q.tune = [0, 1, 2, 3, 4].map((k) => [h(q, k + 50), k]).sort((a, b) => a[0] - b[0]).map((e) => e[1]); return l;
}
/** the game of it. tune: the stones in their order. called(): it is to sing; touch(k): stone k has been come to.
 *  Both return what comes of it: 'sing' | 'right' | 'wrong' | 'open' | null */
export function createTune(tune) {
  const s = { mode: 'still', at: 0 };
  return {
    get mode() { return s.mode; }, get at() { return s.at; },
    called() { if (s.mode === 'open') return null; s.mode = 'try'; s.at = 0; return 'sing'; },
    touch(k) { if (s.mode !== 'try') return null; if (tune[s.at] !== k) { s.at = tune[0] === k ? 1 : 0; return s.at ? 'right' : 'wrong'; } if (++s.at < tune.length) return 'right'; s.mode = 'open'; return 'open'; },
    shut() { s.mode = 'still'; s.at = 0; },
  };
}

/* ---------- names ---------- */
const PC = [], PF = [];
/** 'choir', 'bloom', or null */
export function wildAt(x, z) { if (choirsNear(x, z, 8, PC).length) return 'choir'; return fieldsNear(x, z, 0, PF).some((f) => Math.hypot(f.x - x, f.z - z) < f.r * 0.95) ? 'bloom' : null; }
