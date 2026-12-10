// A free-built igloo: blocks of snow set wherever you like, and whether they stand.
//
// A block is { x, y, z, yaw, l }: its middle on the ground plan (x, z, round the igloo's middle at 0,0), its foot (y),
// its turn (yaw: three's rotation.y; its length runs along (cos yaw, −sin yaw), its depth along (sin yaw, cos yaw)) and
// its length (every block is sawn the same; igloos from before kept their own lengths). A block set down goes into the
// nearest place on a ring round the middle, as an igloo's blocks do: each ring holds a whole number of blocks touching
// side by side (8 on the ground, then 7, 6, 5, 4 as it closes in), one place facing the doorway, and a cap in the
// middle on top.
//
// Whether it stands is plain statics, worked from the top down: each block carries its own weight and whatever rests on
// it, and that load must come down inside what holds it up (the patches where it sits on the blocks below, or the snow).
// A block may lean in past its footing only by leaning on its neighbours in the same course: one at its end holds it a
// little, one at each end (a closed ring) a good deal more, as the rings of a real igloo hold each other in. What does
// not stand tips over and falls; what rested on it follows.
//
// The igloo is done when it is closed: a roof over its middle and walls all round, open only at the doorway (kept clear
// toward +z, up to a lintel). It is saved as a few characters a block ('w' and eight base-64 characters each).
import * as THREE from 'three';
import { merge, outlineMat, outlineBefore, snowMat, iglooMats } from './iglooShape.js';

export const BL = { L: 1.0, H: 0.45, D: 0.4, MIN: 0.5, MAX: 1.5 };   // a block: long, high, deep (m); MIN–MAX: lengths kept by older igloos
export const BUILD_R = 4.7;                       // a block's middle within this of the igloo's middle
export const MAX_TOP = 6.4;                       // and its top no higher
export const MAX_BLOCKS = 240;
export const DOOR = { w: 0.95, h: 1.8 };          // the doorway: this wide and high (you walk in upright), from the middle out toward +z
export const QUARRY = [5.6, 8.6];                 // the ring of snow round about where blocks are cut
export const START_N = 21;                        // the ring the guide starts on: 21 blocks round, about 7 m across inside
const EPS = 0.03;                                 // a block sits on another when its foot is this near the other's top
export const MAX_STEP = 3;                        // rings a course may close in over the one under it (up high, the blocks lean in hard)
const LEAN_MAX = 0.56;                            // how far a block's top may lean in past its foot
const TOUCH = 0.17;                               // snow packed this close counts as resting on it (the blocks of a dome lean in past their footing)

/* ---------------------------------------------------------------- the ground plan */
export const lenOf = (b) => b.l || BL.L;
export const cutLength = (d) => Math.round(Math.max(BL.MIN, Math.min(BL.MAX, d)) / 0.02) * 0.02; // (older igloos)
export const yawAt = (x, z, fallback = 0) => (Math.hypot(x, z) > 0.25 ? Math.atan2(x, z) : fallback);
const axes = (b) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return { ux: c, uz: -s, vx: s, vz: c }; };
/** a block's footprint, anticlockwise in (x, z) */
export function footprint(b, grow = 0) {
  const { ux, uz, vx, vz } = axes(b), a = lenOf(b) / 2 + grow, d = BL.D / 2 + grow;
  const p = [[b.x + ux * a + vx * d, b.z + uz * a + vz * d], [b.x - ux * a + vx * d, b.z - uz * a + vz * d],
    [b.x - ux * a - vx * d, b.z - uz * a - vz * d], [b.x + ux * a - vx * d, b.z + uz * a - vz * d]];
  return area(p) < 0 ? p.reverse() : p;
}
export function area(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}
function centroid(p) {
  let cx = 0, cz = 0, s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], k = a[0] * b[1] - b[0] * a[1];
    s += k; cx += (a[0] + b[0]) * k; cz += (a[1] + b[1]) * k;
  }
  if (Math.abs(s) < 1e-9) { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; }
  return [cx / (3 * s), cz / (3 * s)];
}
/** the part of one convex polygon inside another (both anticlockwise) */
export function clip(subject, by) {
  let out = subject;
  for (let i = 0; i < by.length && out.length; i++) {
    const A = by[i], B = by[(i + 1) % by.length];
    const side = (p) => (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]);
    const inp = out; out = [];
    for (let j = 0; j < inp.length; j++) {
      const P = inp[j], Q = inp[(j + 1) % inp.length], sp = side(P), sq = side(Q);
      if (sp >= 0) out.push(P);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); }
    }
  }
  return out;
}
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-12) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 1e-12) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function nearestOnSeg(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)) : 0;
  return [a[0] + dx * t, a[1] + dz * t];
}
/** how far a point is outside a convex polygon (≤ 0 inside), and the nearest point of it */
function outside(p, poly) {
  if (poly.length === 1) return { d: Math.hypot(p[0] - poly[0][0], p[1] - poly[0][1]), at: poly[0] };
  let inside = poly.length >= 3, best = Infinity, at = poly[0];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < 0) inside = false;
    const q = nearestOnSeg(p, a, b), d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < best) { best = d; at = q; }
  }
  return inside ? { d: -best, at: p } : { d: best, at };
}
/** the gap between two footprints (0 when they touch or overlap) */
function gap(a, b) {
  if (area(clip(a, b)) > 1e-6) return 0;
  let best = Infinity;
  for (const [P, Q] of [[a, b], [b, a]]) for (const p of P) for (let i = 0; i < Q.length; i++) {
    const q = nearestOnSeg(p, Q[i], Q[(i + 1) % Q.length]); best = Math.min(best, Math.hypot(p[0] - q[0], p[1] - q[1]));
  }
  return best;
}
const mode = (a) => { const c = new Map(); let best = a[0]; for (const v of a) { c.set(v, (c.get(v) || 0) + 1); if (c.get(v) > c.get(best)) best = v; } return best; };
const near2 = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r * r;
const reach = (a, b) => (lenOf(a) + lenOf(b)) / 2 + 0.1; // two blocks farther apart than this can't touch

/** do two blocks take up the same room */
function clash(a, b, fa = footprint(a), fb = footprint(b)) {
  if (a.y >= b.y + BL.H - EPS || b.y >= a.y + BL.H - EPS) return false;
  if (!near2(a, b, reach(a, b))) return false;
  return area(clip(fa, fb)) > 0.003;
}
 /* ---------------------------------------------------------------- the rings */
/** the rings blocks go into: n blocks of BL.L round the middle, as tight as they go without one cutting into the next
 *  (their inner corners touch; the outside opens in small V's, as a real igloo's joints do) */
export const RINGS = (() => {
  const out = [];
  for (let n = 4; n <= 24; n++) {
    const ring = (R) => Array.from({ length: 2 }, (_, j) => { const t = j * 2 * Math.PI / n; return { x: R * Math.sin(t), z: R * Math.cos(t), yaw: t, l: BL.L }; });
    const fits = (R) => { const [a, b] = ring(R).map((q) => footprint(q)); return area(clip(a, b)) < 0.0015; };
    let lo = 0.05, hi = 4;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
    const R = Math.ceil((hi + 0.012) * 100) / 100;
    out.push({ n, R });
  }
  return out;
})();
const ringOf = (n) => RINGS.find((q) => q.n === n) || null;
/** the ring a course goes round, over a course on ring n (k: the new course's number from the snow): the wall goes up
 *  straight once by the doorway, then closes in, a ring at a time low down and two at a time higher up, so the
 *  igloo comes out as a dome and not a cone (blocks two rings in lean on their neighbours: see unstable) */
export function nextRing(n, k, n0 = n) {
  if (n <= 4) return 0;   // over the last ring: the cap
  // the ring nearest a round dome over its first ring (a little lower than a half sphere, as igloos are), at this
  // course's middle, but never more than MAX_STEP rings in at once; and the last ring always the one the cap fits
  const R0 = (ringOf(n0) || ringOf(n)).R, Hd = R0 * 0.9, y = k * BL.H + BL.H / 2;
  const t = R0 * Math.sqrt(Math.max(0, 1 - (y / Hd) ** 2));
  let best = n;
  for (let s = 1; s <= MAX_STEP; s++) { const m = n - s; if (m >= 4 && Math.abs(ringOf(m).R - t) < Math.abs(ringOf(best).R - t)) best = m; }
  if (best !== n && n - 4 <= MAX_STEP) best = 4;
  return best;
}
/** the ring an igloo was started on (its bottom course's) */
export function baseRing(blocks) {
  const rs = blocks.filter((b) => b.y < EPS).map(ringAt).filter(Boolean);
  return rs.length ? mode(rs) : 0;
}
/** the ring a block is on (its n), from how far out it is */
export const ringAt = (b) => { const r = Math.hypot(b.x, b.z); let q = RINGS[0]; for (const o of RINGS) if (Math.abs(o.R - r) < Math.abs(q.R - r)) q = o; return Math.abs(q.R - r) < 0.08 ? q.n : 0; };
/**
 * The place nearest (x, z): on the nearest of the rings allowed (all of them, by default), { R, n, j, x, z, yaw }; or,
 * close in, one of the two caps that lie side by side across the middle on top (n 0, k ±1, turned to capYaw).
 */
export function slotNear(x, z, { rings = null, j = null, capYaw = 0, k = null } = {}) {
  const r = Math.hypot(x, z), list = (rings || RINGS.map((q) => q.n)).map(ringOf).filter(Boolean);
  if (!list.length || r < RINGS[0].R * 0.6) {
    const vx = Math.sin(capYaw), vz = Math.cos(capYaw), side = k ?? ((x * vx + z * vz) >= 0 ? 1 : -1);
    return { R: 0, n: 0, j: side, x: vx * 0.2 * side, z: vz * 0.2 * side, yaw: side > 0 ? capYaw : capYaw + Math.PI }; // (each half lid turned to its own side)
  }
  let ring = list[0];
  for (const q of list) if (Math.abs(q.R - r) < Math.abs(ring.R - r)) ring = q;
  const step = (Math.PI * 2) / ring.n, jj = j ?? Math.round(Math.atan2(x, z) / step), a = jj * step;
  return { R: ring.R, n: ring.n, j: jj, x: ring.R * Math.sin(a), z: ring.R * Math.cos(a), yaw: a };
}
const DOOR_POLY = [[-DOOR.w / 2, 0], [DOOR.w / 2, 0], [DOOR.w / 2, 4], [-DOOR.w / 2, 4]].reverse(); // anticlockwise in (x, z)
const fixCcw = (p) => (area(p) < 0 ? p.slice().reverse() : p);
const DOOR_CCW = fixCcw(DOOR_POLY);

/* ---------------------------------------------------------------- setting a block down */
/**
 * Where a block goes when let go near want = { x, z, y (the level it was set on: the snow, or a block's top), yaw? }:
 * turned round the middle, slid clear of the blocks at that level and snug against the nearest, dropped onto whatever
 * is under it. → { ok, b, why }
 */
export function place(blocks, want) {
  const l = BL.L;
  // (in the steps it is saved in, so what is saved stands exactly as what was built)
  const qa = (a) => (Math.round((a / (Math.PI * 2)) * 256) / 256) * Math.PI * 2, qc = (v) => Math.round(v * 100) / 100;
  // the cap lies the way you're looking (an eighth of a turn at a time); a ring block runs round the middle
  const capYaw = 0; // (the cap lies across the doorway's line, as the guide shows it)
  const make = (s, y) => ({ x: qc(s.x), z: qc(s.z), y, yaw: qa(s.yaw), l });
  const local = blocks.filter((q) => near2(q, want, BL.MAX * 2.6));
  const clear = (b) => { const fb = footprint(b); return !local.some((q) => clash(b, q, fb)); };
  // which rings: the one this course is already going round; else, over a course, the same ring again or the next one
  // in (the way an igloo closes); on bare snow, any
  const y = Math.max(0, want.y), at = (q, h) => Math.abs(q.y - h) < EPS && near2(q, want, 2.2);
  const here = local.filter((q) => at(q, y)).map(ringAt).filter(Boolean), under = local.filter((q) => at(q, y - BL.H)).map(ringAt).filter(Boolean);
  const r = Math.hypot(want.x, want.z);
  let rings = null;
  if (here.length) rings = [mode(here)];
  else if (under.length) { const n = mode(under); rings = n <= 4 ? [] : Array.from({ length: MAX_STEP + 1 }, (_, s) => n - s).filter((m) => m >= 4); } // (over the last ring: the cap)
  if (rings && rings.length && Math.min(...rings.map((n) => Math.abs((ringOf(n) || { R: 9 }).R - r))) > 0.45 && r > RINGS[0].R * 0.6) rings = null; // (aimed well away: let it go there)
  if (rings && !rings.length) rings = [];
  const opt = { rings, capYaw: qa(capYaw) };
  const first = slotNear(want.x, want.z, opt);
  // the nearest free place on that ring at that height (the next ones round, either way, if it's taken)
  const tries = first.n ? [0, 1, -1, 2, -2].map((d) => slotNear(want.x, want.z, { ...opt, j: first.j + d })) : [first, slotNear(want.x, want.z, { ...opt, k: -first.j })];
  let b = null;
  for (const sl of tries) {
    const c = make(sl, Math.max(0, want.y));
    if (clear(c)) { b = c; break; }
  }
  if (!b) return { ok: false, b: make(first, Math.max(0, want.y)), why: 'No room there' };
  // down onto what is under it (nothing under it at this level: it drops to whatever is lower, or the snow) — unless it
  // is wedged in between two blocks of its ring, a keystone, as over the doorway
  const y0 = b.y;
  b.y = Math.round(restOn(local, b, b.y) * 100) / 100;
  if (b.y < y0 - EPS && keystone(local, { ...b, y: y0 })) b.y = y0;
  if (!clear(b)) return { ok: false, b, why: 'No room there' };
  if (b.y + BL.H > MAX_TOP) return { ok: false, b, why: 'That is high enough' };
  if (b.y < DOOR.h - EPS && area(clip(footprint(b), DOOR_CCW)) > 0.002) return { ok: false, b, why: 'Keep the doorway open' };
  if (blocks.length >= MAX_BLOCKS) return { ok: false, b, why: 'That is enough blocks' };
  return { ok: true, b, why: '' };
}
/** is it held at both ends by blocks of its own course (and so can span a gap, as a lintel does) */
function keystone(blocks, b) {
  if (b.y < EPS) return false;
  const all = blocks.concat([b]);
  return neighbours(all, all.map((q) => footprint(q)), all.length - 1).ends.size === 2;
}
/**
 * Where the next blocks go, to help: the lowest course with places still free on its ring (those that would stand
 * there now); when every course is full, the next one up, a ring further in (or the two caps over the middle).
 * → { kind: 'start' | 'ring' | 'up' | 'cap' | '', y, n, slots: [block…] (nearest the last one laid first) }
 */
/** the places free on ring n at height y (n 0: the two caps), where a block set exactly there stays exactly there */
function fitsAt(blocks, y, n) {
  const out = [], seen = new Set();
  const want = n ? Array.from({ length: n }, (_, j) => slotNear(Math.sin(j * 2 * Math.PI / n) * ringOf(n).R, Math.cos(j * 2 * Math.PI / n) * ringOf(n).R, { rings: [n], j }))
    : [1, -1].map((k) => slotNear(0, 0, { rings: [], k }));
  for (const sl of want) {
    const r = place(blocks, { x: sl.x, z: sl.z, y, yaw: sl.yaw });
    const key = r.b.x + ',' + r.b.z;
    if (r.ok && Math.abs(r.b.y - y) < 0.02 && Math.hypot(r.b.x - sl.x, r.b.z - sl.z) < 0.03 && !seen.has(key)) { seen.add(key); out.push(r.b); }
  }
  return out;
}
/** every place a block can go now and stay exactly there: the gaps in each course (a block knocked out, the one over
 *  the doorway) and the next course up (or the caps) — for setting a carried block straight into one */
export function freeSlots(blocks) {
  const out = [], seen = new Set(), add = (list) => { for (const b of list) { const k = b.x + ',' + b.y + ',' + b.z; if (!seen.has(k)) { seen.add(k); out.push(b); } } };
  const courses = new Map();
  for (const b of blocks) { const k = Math.round(b.y / BL.H); if (!courses.has(k)) courses.set(k, []); courses.get(k).push(b); }
  for (const [k, list] of courses) { const rs = list.map(ringAt).filter(Boolean); add(fitsAt(blocks, k * BL.H, rs.length ? mode(rs) : 0)); }
  add(nextSlots(blocks).slots);
  return out;
}
export function nextSlots(blocks) {
  const last = blocks[blocks.length - 1] || { x: 0, z: 1 };
  const fits = (y, n) => {
    const out = fitsAt(blocks, y, n);
    const a0 = Math.atan2(last.x, last.z), off = (b) => Math.abs(Math.atan2(Math.sin(Math.atan2(b.x, b.z) - a0), Math.cos(Math.atan2(b.x, b.z) - a0)));
    return out.sort((p, q) => off(p) - off(q));
  };
  if (!blocks.length) return { kind: 'start', y: 0, n: START_N, slots: fits(0, START_N) };
  const courses = new Map();
  for (const b of blocks) { const k = Math.round(b.y / BL.H); if (!courses.has(k)) courses.set(k, []); courses.get(k).push(b); }
  const ks = [...courses.keys()].sort((a, b) => a - b);
  for (const k of ks) {
    const rs = courses.get(k).map(ringAt).filter(Boolean);
    if (!rs.length) continue; // (the caps, or an older igloo's own blocks)
    const free = fits(k * BL.H, mode(rs));
    if (free.length) return { kind: 'ring', y: k * BL.H, n: mode(rs), slots: free };
  }
  const top = ks[ks.length - 1], rs = courses.get(top).map(ringAt).filter(Boolean);
  if (!rs.length) { const free = fits(top * BL.H, 0); return free.length ? { kind: 'cap', y: top * BL.H, n: 0, slots: free } : { kind: '', y: 0, n: 0, slots: [] }; }
  const n = nextRing(mode(rs), top + 1, baseRing(blocks)), y = (top + 1) * BL.H;
  const free = n >= 4 ? fits(y, n) : fits(y, 0);
  return free.length ? { kind: n >= 4 ? 'up' : 'cap', y, n: Math.max(0, n), slots: free } : { kind: '', y: 0, n: 0, slots: [] };
}
/** the height a block's foot comes down to from `from`: the highest top under its footprint that is not above it */
function restOn(blocks, b, from) {
  const fb = footprint(b);
  let y = 0;
  for (const q of blocks) {
    const top = q.y + BL.H;
    if (top > from + EPS || top <= y) continue;
    if (near2(q, b, reach(q, b)) && (area(clip(fb, footprint(q))) > 0.003 || (top > EPS + BL.H / 2 && area(clip(fb, footprint(q, TOUCH))) > 0.003))) y = top;
  }
  return y;
}

/* ---------------------------------------------------------------- does it stand */
/**
 * The blocks that will not stand: [{ i, at: [x, z] (the edge it tips over), dir: [dx, dz] (the way it goes; 0,0 when
 * nothing at all holds it) }]. Empty when everything stands.
 */
export function unstable(blocks) {
  const n = blocks.length, fp = blocks.map((b) => footprint(b));
  const load = blocks.map((b) => ({ w: 1, x: b.x, z: b.z }));
  const order = blocks.map((_, i) => i).sort((a, b) => blocks[b].y - blocks[a].y);
  const out = [];
  for (const i of order) {
    const b = blocks[i], L = load[i], R = [L.x / L.w, L.z / L.w];
    let regions = [];
    if (b.y < EPS) regions.push({ poly: fp[i], area: lenOf(b) * BL.D, j: -1 });
    else for (let j = 0; j < n; j++) {
      const q = blocks[j];
      if (j === i || Math.abs(q.y + BL.H - b.y) > EPS || !near2(q, b, reach(q, b))) continue;
      let poly = clip(fp[i], fp[j]), a = area(poly);
      // (a course leaning in past the one under it: it rests on that one's inner edge)
      if (a <= 0.004 && b.y > EPS) { poly = clip(fp[i], footprint(q, TOUCH)); a = area(poly) * 0.5; }
      if (a > 0.004) regions.push({ poly, area: a, j });
    }
    if (!regions.length) {
      // a keystone: held between its neighbours in the ring, it hands its load to them
      const nb = b.y > EPS ? neighbours(blocks, fp, i) : null;
      if (nb && nb.ends.size === 2) {
        for (const j of nb.who) { const w = L.w / nb.who.length; load[j].w += w; load[j].x += w * blocks[j].x; load[j].z += w * blocks[j].z; }
        continue;
      }
      out.push({ i, at: [b.x, b.z], dir: [0, 0] }); continue;
    }
    const H = hull(regions.flatMap((r) => r.poly));
    const o = outside(R, H);
    let at = R;
    if (o.d > 0) {
      const dl = o.d || 1, dir = [(R[0] - o.at[0]) / dl, (R[1] - o.at[1]) / dl];
      // leaning on its neighbours in the same course: in toward the middle, or past an end where one stands
      const nb = neighbours(blocks, fp, i), r = Math.hypot(b.x, b.z) || 1, ro = [b.x / r, b.z / r];
      const inward = -(dir[0] * ro[0] + dir[1] * ro[1]);
      const { ux, uz } = axes(b), along = dir[0] * ux + dir[1] * uz;
      // (packed snow sticks a little too: a block alone can lean in a touch past its footing)
      let allow = 0.06 * BL.D;
      if (inward > 0.45) allow = [0.4, 0.9, 1.0][Math.min(2, nb.ends.size)] * BL.D;
      if (Math.abs(along) > 0.5 && nb.ends.has(Math.sign(along))) allow = Math.max(allow, 0.3 * lenOf(b));
      if (o.d > allow) { out.push({ i, at: o.at, dir }); continue; }
      at = o.at;
    }
    // it stands: its load goes down into what holds it, most of it where it bears
    const shares = regions.map((g) => { const c = centroid(g.poly); return g.area / (0.12 + Math.hypot(at[0] - c[0], at[1] - c[1])); });
    const sum = shares.reduce((s, v) => s + v, 0);
    regions.forEach((g, k) => {
      if (g.j < 0) return;
      const w = L.w * shares[k] / sum, o2 = outside(at, g.poly), p = o2.d > 0 ? o2.at : at;
      load[g.j].w += w; load[g.j].x += w * p[0]; load[g.j].z += w * p[1];
    });
  }
  return out;
}
/** the blocks in the same course touching this one at its ends: { ends: Set of +1 / −1 along its length } */
function neighbours(blocks, fp, i) {
  const b = blocks[i], { ux, uz } = axes(b), ends = new Set(), who = [];
  for (let j = 0; j < blocks.length; j++) {
    const q = blocks[j];
    if (j === i || Math.abs(q.y - b.y) > BL.H * 0.5 || !near2(q, b, reach(q, b) + 0.2)) continue;
    if (gap(fp[i], fp[j]) > 0.06) continue;
    const t = (q.x - b.x) * ux + (q.z - b.z) * uz;
    if (Math.abs(t) > lenOf(b) * 0.35) { ends.add(Math.sign(t)); who.push(j); }
  }
  return { ends, who };
}
/** which blocks rest on this one (directly) */
export function restingOn(blocks, i) {
  const b = blocks[i], fb = footprint(b), out = [];
  blocks.forEach((q, j) => { if (j !== i && Math.abs(q.y - (b.y + BL.H)) < EPS && near2(q, b, reach(q, b)) && area(clip(footprint(q), fb)) > 0.004) out.push(j); });
  return out;
}

/* ---------------------------------------------------------------- is it closed */
const _v = new THREE.Vector3();
/** a ray against the blocks (each a box a hair bigger, so a ray finds no crack between two that touch) */
function rayHit(blocks, ox, oy, oz, dx, dy, dz, maxT = 8) {
  let best = Infinity;
  for (const b of blocks) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    // into the block's own frame: u along its length, v across, y up from its middle
    const px = ox - b.x, py = oy - (b.y + BL.H / 2), pz = oz - b.z;
    const lean = b._lean || 0; // (a block leaning in reaches in by that much at its top: its box reaches in too)
    const lo = [px * c - pz * s, py, px * s + pz * c + lean / 2], ld = [dx * c - dz * s, dy, dx * s + dz * c];
    const half = [lenOf(b) / 2 + 0.02, BL.H / 2 + 0.02, BL.D / 2 + lean / 2 + 0.02];
    let t0 = 0, t1 = maxT;
    for (let k = 0; k < 3 && t0 <= t1; k++) {
      if (Math.abs(ld[k]) < 1e-9) { if (Math.abs(lo[k]) > half[k]) t0 = Infinity; continue; }
      let ta = (-half[k] - lo[k]) / ld[k], tb = (half[k] - lo[k]) / ld[k];
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    }
    if (t0 <= t1 && t0 < best) best = t0;
  }
  return best;
}
/**
 * Is it a closed igloo: { closed, roof (height of the roof over the middle, or 0), walls (the share of looks out from
 * the middle that meet snow), why }
 */
export function enclosure(blocks) {
  if (blocks.length < 6) return { closed: false, roof: 0, walls: 0, why: 'walls' };
  const n0 = baseRing(blocks), leaning = blocks.map((b) => ({ ...b, _lean: leanOf(b, n0) })); // (for the walls; the roof is the cap's)
  const up = rayHit(blocks, 0, 0.3, 0, 0, 1, 0);
  const roof = Number.isFinite(up) ? 0.3 + up : 0;
  let roofs = 0;
  for (const [x, z] of [[0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]]) if (Number.isFinite(rayHit(blocks, x, 0.3, z, 0, 1, 0))) roofs++;
  let tried = 0, met = 0;
  for (let a = 0; a < 24; a++) {
    const az = (a / 24) * Math.PI * 2, door = Math.abs(Math.atan2(Math.sin(az), Math.cos(az))) < 0.5; // (az 0 is +z)
    for (const [h, el] of [[0.3, 0], [0.75, 0], [1.2, 0], [0.3, 0.35], [0.3, 0.7], [0.3, 1.05], [0.3, 1.3]]) {
      if (door && (h < 1.45 && el < 0.75)) continue; // the doorway: looks out low through it don't count
      const c = Math.cos(el);
      _v.set(Math.sin(az) * c, Math.sin(el), Math.cos(az) * c);
      tried++;
      if (Number.isFinite(rayHit(leaning, 0, h, 0, _v.x, _v.y, _v.z, 8))) met++;
      else if (enclosure.debug) enclosure.debug.push([Math.round(az * 180 / Math.PI), h, el]);
    }
  }
  const walls = met / tried;
  const closed = roof >= 1.25 && roofs >= 4 && walls >= 0.95; // (both halves of the cap on)
  return { closed, roof, walls, why: closed ? '' : walls < 0.95 ? (roof ? 'gaps' : 'walls') : 'roof' };
}

/* ---------------------------------------------------------------- saved as a few characters a block */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const put24 = (v) => B64[(v >> 18) & 63] + B64[(v >> 12) & 63] + B64[(v >> 6) & 63] + B64[v & 63];
const get24 = (s, i) => (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | (B64.indexOf(s[i + 2]) << 6) | B64.indexOf(s[i + 3]);
export const isBlocks = (shape) => typeof shape === 'string' && shape[0] === 'w';
export const SHAPE_RE = /^(?:[0-9a-f]{1,32}|w[A-Za-z0-9_-]{0,1920})$/;
/** 'w' + eight characters a block: x and z in cm (12 bits each, about the middle), its foot in cm (10), its turn (8),
 *  its length (6: 0.5 m and 2 cm steps). The entrance, when there is one, is one more record of eight with the length
 *  code 63 (no block is that long), so it fits in the same field. */
const ENTRANCE_CODE = 63, WINDOW_CODE = 62; // (a window: a block of clear ice, a whole block long)
export function encodeBlocks(blocks, { entrance = false } = {}) {
  let s = 'w';
  for (const b of blocks.slice(0, MAX_BLOCKS - (entrance ? 1 : 0))) {
    const x = Math.max(0, Math.min(4095, Math.round(b.x * 100) + 2048)), z = Math.max(0, Math.min(4095, Math.round(b.z * 100) + 2048));
    const y = Math.max(0, Math.min(1023, Math.round(b.y * 100)));
    const t = ((Math.round((b.yaw / (Math.PI * 2)) * 256) % 256) + 256) % 256;
    const l = Math.max(0, Math.min(63, Math.round((lenOf(b) - BL.MIN) / 0.02)));
    s += put24((x << 12) | z) + put24((y << 14) | (t << 6) | (b.win ? WINDOW_CODE : Math.min(l, WINDOW_CODE - 1)));
  }
  if (entrance) s += put24((2048 << 12) | 2048) + put24(ENTRANCE_CODE);
  return s;
}
/** does this igloo have its entrance (the arched porch over the doorway) */
export function hasEntrance(shape) {
  if (!isBlocks(shape) || (shape.length - 1) % 8) return false;
  for (let i = 1; i + 8 <= shape.length; i += 8) if ((get24(shape, i + 4) & 63) === ENTRANCE_CODE) return true;
  return false;
}
/** the blocks back (an old-style igloo, or anything that is not this, has none) */
export function decodeBlocks(shape) {
  if (!isBlocks(shape) || !SHAPE_RE.test(shape) || (shape.length - 1) % 8) return [];
  const out = [];
  for (let i = 1; i + 8 <= shape.length; i += 8) {
    const a = get24(shape, i), c = get24(shape, i + 4);
    if ((c & 63) === ENTRANCE_CODE) continue; // (the entrance: hasEntrance)
    const win = (c & 63) === WINDOW_CODE;
    const b = { x: ((a >> 12) - 2048) / 100, z: ((a & 4095) - 2048) / 100, y: (c >> 14) / 100, yaw: (((c >> 6) & 255) / 256) * Math.PI * 2, l: win ? BL.L : +(BL.MIN + (c & 63) * 0.02).toFixed(2) };
    if (win) b.win = true;
    out.push(b);
  }
  return out;
}
export const blockCount = (shape) => (isBlocks(shape) ? Math.floor((shape.length - 1) / 8) - (hasEntrance(shape) ? 1 : 0) : 0);

/* ---------------------------------------------------------------- the block itself */
const GEO = new Map();
/** a block of a length (one for every block that long): a box with its edges rounded off; brighter outside, a cold
 *  blue inside, the edges a little darker so the joints between blocks show */
export function blockGeo(l = BL.L) {
  const key = Math.round(l * 50);
  if (GEO.has(key)) return GEO.get(key);
  const g = new THREE.BoxGeometry(l, BL.H, BL.D, Math.max(4, Math.round(l * 8)), 4, 4).toNonIndexed();
  const p = g.attributes.position, r = 0.045, hx = l / 2 - r, hy = BL.H / 2 - r, hz = BL.D / 2 - r, col = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const qx = Math.max(-hx, Math.min(hx, x)), qy = Math.max(-hy, Math.min(hy, y)), qz = Math.max(-hz, Math.min(hz, z));
    let dx = x - qx, dy = y - qy, dz = z - qz; const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    p.setXYZ(i, qx + dx * r, qy + dy * r, qz + dz * r);
  }
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
    let c = nz > 0.55 ? [0.88, 0.93, 0.99] : nz < -0.55 ? [0.6, 0.68, 0.8] : ny > 0.55 ? [0.92, 0.95, 1] : ny < -0.55 ? [0.62, 0.68, 0.78] : [0.8, 0.86, 0.95];
    if (Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz)) < 0.9) c = c.map((v) => v * 0.86); // the rounded edges: the joints
    col.push(...c);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  const ix = []; for (let i = 0; i < p.count; i++) ix.push(i);
  g.setIndex(ix);
  g.userData.shared = true;
  GEO.set(key, g);
  return g;
}
/**
 * A block as it is in a finished igloo: trimmed to the dome. A block on a ring is a piece of the round wall — its
 * outside and inside faces curve round the middle, its ends are cut toward the middle so it meets its neighbours
 * edge to edge, and its faces lean in a little, the way blocks are trimmed so the next course sits in further. A
 * cap is half of a low, round lid. (Same frame as blockGeo: the middle of the block, its length along x, out along z.)
 */
const CARVED = new Map();
const LEAN = 0.07, JOINT = 0.01;
function tint(g, pick) {
  const p = g.attributes.position, n = g.attributes.normal, col = [];
  for (let i = 0; i < p.count; i++) col.push(...pick(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const ix = []; for (let i = 0; i < p.count; i++) ix.push(i);
  g.setIndex(ix); g.userData.shared = true;
  return g;
}
export function carvedGeo(n, lean = LEAN) {
  const key = n + ':' + lean.toFixed(3);
  if (CARVED.has(key)) return CARVED.get(key);
  const q = ringOf(n); if (!q) return blockGeo();
  const R = q.R, half = Math.PI / n - JOINT / R, segs = 8, H = BL.H, ri = R - BL.D / 2, ro = R + BL.D / 2;
  // a point on the shell: radius r from the igloo's middle, at angle a (0: straight out), height y (−H/2..H/2), the
  // faces leaning in toward the top
  const pt = (r, a, y) => { const k = (y + H / 2) / H, rr = r - lean * k; return [rr * Math.sin(a), y, rr * Math.cos(a) - R]; };
  const pos = [], tri = (A, B, C) => pos.push(...A, ...B, ...C), quad = (A, B, C, D) => { tri(A, B, C); tri(A, C, D); };
  for (let i = 0; i < segs; i++) {
    const a0 = -half + (2 * half * i) / segs, a1 = -half + (2 * half * (i + 1)) / segs;
    quad(pt(ro, a0, -H / 2), pt(ro, a1, -H / 2), pt(ro, a1, H / 2), pt(ro, a0, H / 2));   // outside
    quad(pt(ri, a1, -H / 2), pt(ri, a0, -H / 2), pt(ri, a0, H / 2), pt(ri, a1, H / 2));   // inside
    quad(pt(ri, a0, H / 2), pt(ro, a0, H / 2), pt(ro, a1, H / 2), pt(ri, a1, H / 2));     // top
    quad(pt(ri, a1, -H / 2), pt(ro, a1, -H / 2), pt(ro, a0, -H / 2), pt(ri, a0, -H / 2)); // bottom
  }
  quad(pt(ri, -half, -H / 2), pt(ro, -half, -H / 2), pt(ro, -half, H / 2), pt(ri, -half, H / 2)); // the two ends
  quad(pt(ro, half, -H / 2), pt(ri, half, -H / 2), pt(ri, half, H / 2), pt(ro, half, H / 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  tint(g, (x, y, z, nx, ny, nz) => {
    const out = nx * x + nz * (z + R); // facing away from the middle
    const edge = Math.abs(Math.atan2(x, z + R)) > half - 0.03 || Math.abs(y) > H / 2 - 0.02;
    const c = ny > 0.6 ? [0.93, 0.96, 1] : ny < -0.6 ? [0.62, 0.68, 0.78] : out > 0.2 ? [0.9, 0.94, 1] : out < -0.2 ? [0.6, 0.68, 0.8] : [0.72, 0.78, 0.88];
    return edge ? c.map((v) => v * 0.9) : c;
  });
  CARVED.set(key, g);
  return g;
}
/** a cap: half a low round lid over the hole at the top (side ±1 of its line) */
export function capGeo() {
  if (CARVED.has('cap')) return CARVED.get('cap');
  // as wide as the top course is at its top (its faces lean in by up to LEAN_MAX), so the lid carries the dome on round
  // instead of sitting on it like a plate
  const q4 = ringOf(4) || { R: 0.7 }, rc = q4.R + BL.D / 2 - Math.min(LEAN_MAX, q4.R - 0.2) - 0.01, H = BL.H, segs = 14, rings = 7, off = 0.2;
  // the half lid on the +z side of its line, seen from the block's middle (which is `off` out from the line): a low
  // dome whose edge slopes on at the course's own lean (about 45°), with only a sliver of a rim
  const top = (r) => -H / 2 + 0.015 + (rc / 2) * Math.max(0, 1 - (r / rc) ** 2);
  const P = (r, a, up) => [r * Math.cos(a), up ? top(r) : -H / 2, r * Math.sin(a) - off];
  const pos = [], tri = (A, B, C) => pos.push(...A, ...B, ...C);
  for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) {
    const r0 = (rc * j) / rings, r1 = (rc * (j + 1)) / rings, a0 = (Math.PI * i) / segs, a1 = (Math.PI * (i + 1)) / segs;
    tri(P(r0, a0, 1), P(r1, a1, 1), P(r1, a0, 1)); if (j) tri(P(r0, a0, 1), P(r0, a1, 1), P(r1, a1, 1));
    tri(P(r0, a0, 0), P(r1, a0, 0), P(r1, a1, 0)); if (j) tri(P(r0, a0, 0), P(r1, a1, 0), P(r0, a1, 0));
  }
  for (let i = 0; i < segs; i++) { const a0 = (Math.PI * i) / segs, a1 = (Math.PI * (i + 1)) / segs; // the round rim
    const A = P(rc, a0, 0), B = P(rc, a1, 0), C = P(rc, a1, 1), D = P(rc, a0, 1); tri(A, C, B); tri(A, D, C); }
  for (let j = 0; j < rings; j++) for (const a of [0, Math.PI]) { // the flat cut along its line
    const r0 = (rc * j) / rings, r1 = (rc * (j + 1)) / rings, A = P(r0, a, 0), B = P(r1, a, 0), C = P(r1, a, 1), D = P(r0, a, 1);
    if (a) { tri(A, B, C); tri(A, C, D); } else { tri(A, C, B); tri(A, D, C); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  tint(g, (x, y, z, nx, ny) => (ny > 0.4 ? [0.94, 0.97, 1] : ny < -0.6 ? [0.62, 0.68, 0.8] : [0.78, 0.84, 0.94]));
  CARVED.set('cap', g);
  return g;
}
/** the shape a laid block shows: carved to the dome on its ring, a lid on top, or (an older igloo's) a plain block */
/** how far a block on a ring leans in at its top: as far as the course over it steps in */
export function leanOf(b, n0 = 0) {
  const n = ringAt(b);
  if (!n || Math.abs(lenOf(b) - BL.L) > 0.01) return 0;
  const up = nextRing(n, Math.round(b.y / BL.H) + 1, n0 || n), next = up >= 4 ? ringOf(up).R : 0.2;
  return Math.round(Math.max(0, Math.min(LEAN_MAX, ringOf(n).R - next)) * 100) / 100;
}
export function geoFor(b, n0 = 0) {
  const n = ringAt(b);
  if (n && Math.abs(lenOf(b) - BL.L) < 0.01) {
    // its faces lean in just as far as the course above steps in, so the outside runs on smooth from course to course
    return carvedGeo(n, leanOf(b, n0));
  }
  if (!n && b.y > EPS && Math.hypot(b.x, b.z) < 0.35 && Math.abs(lenOf(b) - BL.L) < 0.01) {
    // the half lid over its own side of the middle (caps laid before turned the same way as their partner: turned back)
    if (b.x * Math.sin(b.yaw) + b.z * Math.cos(b.yaw) >= 0) return capGeo();
    if (!CARVED.has('capBack')) { const g = capGeo().clone(); g.rotateY(Math.PI); CARVED.set('capBack', g); }
    return CARVED.get('capBack');
  }
  return blockGeo(lenOf(b));
}
/** clear ice for a window block: see-through, blue-white, glowing warm when the igloo is lit (emissive set by homes) */
const WIN_MAT = { m: null };
export function windowMat() {
  if (!WIN_MAT.m) WIN_MAT.m = new THREE.MeshLambertMaterial({ color: 0xe6f6ff, emissive: 0x0a1822, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }); // (nearly clear: from inside you see out)
  return WIN_MAT.m;
}
/** the outline of a block's shape (for the guide's pale places), kept with the shape */
const EDGES = new WeakMap();
export function slotEdgesFor(g) {
  if (!EDGES.has(g)) EDGES.set(g, new THREE.EdgesGeometry(g, 28));
  return EDGES.get(g);
}
/* ---------------------------------------------------------------- the entrance */
/** the arched porch over the doorway, standing out from the wall at z0: you walk in through it upright */
export const ENTRANCE = { w: 1.0, h: 1.85, depth: 1.05, wall: 0.24 };
const ENT = new Map();
export function entranceGeo(depth = ENTRANCE.depth) {
  depth = Math.round(depth * 20) / 20;
  if (ENT.has(depth)) return ENT.get(depth);
  const { w, h, wall } = ENTRANCE, r = w / 2, spring = h - r; // a round arch on straight sides
  const out = new THREE.Shape();
  out.moveTo(-r - wall, 0); out.lineTo(r + wall, 0); out.lineTo(r + wall, spring); out.absarc(0, spring, r + wall, 0, Math.PI, false); out.lineTo(-r - wall, 0);
  const hole = new THREE.Path();
  hole.moveTo(-r, 0.001); hole.lineTo(-r, spring); hole.absarc(0, spring, r, Math.PI, 0, true); hole.lineTo(r, 0.001); hole.lineTo(-r, 0.001);
  out.holes.push(hole);
  let g = new THREE.ExtrudeGeometry(out, { depth, steps: 3, curveSegments: 18, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 });
  if (g.index) { const ng = g.toNonIndexed(); g.dispose(); g = ng; }
  g.computeVertexNormals();
  // courses of snow blocks round the arch: darker joint lines every block height, and between the block ends
  tint(g, (x, y, z, nx, ny, nz) => {
    const band = Math.abs(((y + 0.02) / BL.H) % 1 - 0.5) > 0.47, seam = Math.abs(((z / (depth / 2)) % 1) - 0.5) > 0.48;
    let c = Math.abs(nz) > 0.6 ? [0.9, 0.94, 1] : ny > 0.5 ? [0.93, 0.96, 1] : [0.78, 0.85, 0.95];
    if (band || seam) c = c.map((v) => v * 0.86);
    return c;
  });
  g.userData.shared = true;
  ENT.set(depth, g);
  return g;
}
/** where the entrance stands: its front a metre out from the doorway; its back in as far as the dome's wall comes
 *  over the doorway, up to the top of the arch (the wall leans in as it rises, and a porch stopping at the foot of
 *  the wall would leave daylight between its top and the dome) → { z0 (its back), depth, front } */
export function entranceSpan(blocks) {
  const front = Math.max(1.2, iglooExtent(blocks).door - 0.28) + ENTRANCE.depth;
  const half = ENTRANCE.w / 2 + ENTRANCE.wall, top = ENTRANCE.h + ENTRANCE.wall;
  let back = front - ENTRANCE.depth;
  for (const b of blocks) {
    if (b.y > top || b.z <= 0) continue;
    const { ux } = axes(b);
    if (Math.abs(b.x) - Math.abs(ux) * lenOf(b) / 2 > half) continue; // (not over the porch)
    back = Math.min(back, Math.hypot(b.x, b.z) - BL.D / 2 + 0.04);
  }
  back = Math.max(1.0, back);
  return { z0: back, depth: front - back, front };
}
export const entranceAt = (blocks) => entranceSpan(blocks).z0;

export function blockMatrix(b, out = new THREE.Matrix4()) {
  return out.compose(_v.set(b.x, b.y + BL.H / 2, b.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw), new THREE.Vector3(1, 1, 1));
}

/* ---------------------------------------------------------------- in the world */
/** how far out it reaches, and where its doorway's floor meets the wall (for the rest spot and the glow) */
export function iglooExtent(blocks) {
  let far = 1.2, door = 0;
  for (const b of blocks) {
    far = Math.max(far, Math.hypot(b.x, b.z) + lenOf(b) / 2);
    if (b.y < EPS) { const r = Math.hypot(b.x, b.z); if (Math.abs(Math.atan2(b.x, b.z)) < 0.9) door = Math.max(door, r + BL.D / 2); }
  }
  return { far, door: door || far };
}
/** the igloo for the world, as it was built: one mesh for its blocks (and an ink line round it, so it shows on white
 *  snow), a dark ring of trodden snow, a pennant once it is under way; userData.glow lights its doorway at night */
export function buildIglooFree(blocks, { flag = true, done = false, entrance = false, footing = false } = {}) {
  const g = new THREE.Group(), M = iglooMats();
  if (blocks.length || entrance) {
    const m = new THREE.Matrix4(), geos = [], n0 = baseRing(blocks);
    if (entrance) { const sp = entranceSpan(blocks), q = entranceGeo(sp.depth).clone(); q.translate(0, 0, sp.z0); geos.push(q); }
    if (footing) {
      // out in the world the ground isn't quite flat: a buried course under the bottom one (and under the porch), so
      // the igloo sits down into the snow where the ground dips instead of standing off it
      const FD = 0.7;
      for (const b of blocks) {
        if (b.y > EPS) continue;
        const n = ringAt(b), q = (n && Math.abs(lenOf(b) - BL.L) < 0.01 ? carvedGeo(n, 0) : blockGeo(lenOf(b))).clone();
        q.scale(1, FD / BL.H, 1); q.applyMatrix4(blockMatrix({ ...b, y: -FD / 2 + 0.02 - BL.H / 2 }, m));
        geos.push(q);
      }
      if (entrance) {
        const { w, wall } = ENTRANCE, { z0, depth } = entranceSpan(blocks);
        for (const sx of [-1, 1]) { const q = new THREE.BoxGeometry(wall + 0.1, FD, depth + 0.1).toNonIndexed(); q.translate(sx * (w / 2 + wall / 2), -FD / 2 + 0.02, z0 + depth / 2); geos.push(tint(q, () => [0.8, 0.86, 0.95])); }
        const sill = new THREE.BoxGeometry(w + 0.02, FD, depth + 0.1).toNonIndexed(); sill.translate(0, -FD / 2 - 0.01, z0 + depth / 2); geos.push(tint(sill, () => [0.9, 0.94, 1]));
      }
    }
    const wins = [];
    blocks.forEach((b, k) => {
      const q = geoFor(b, n0).clone(); q.applyMatrix4(blockMatrix(b, m));
      if (b.win) { wins.push(q); return; }
      const tone = 0.95 + ((Math.sin(k * 12.9898 + b.x * 78.233) * 43758.5453) % 1 + 1) % 1 * 0.07; // each block a shade of its own
      const c = q.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, Math.min(1, c.getX(i) * tone), Math.min(1, c.getY(i) * tone), Math.min(1, c.getZ(i) * tone));
      geos.push(q);
    });
    const geo = merge(geos);
    geos.forEach((q) => q.dispose());
    const mesh = new THREE.Mesh(geo, snowMat()); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'iglooBlocks';
    const ink = new THREE.Mesh(geo, outlineMat()); ink.onBeforeRender = outlineBefore; ink.name = 'iglooInk';
    g.add(mesh, ink);
    if (wins.length) { // the windows: clear ice, lit from inside at night (userData.windows)
      const wg = merge(wins); wins.forEach((q) => q.dispose());
      const wm = new THREE.Mesh(wg, windowMat()); wm.name = 'iglooWindows'; wm.renderOrder = 1;
      const wi = new THREE.Mesh(wg, outlineMat()); wi.onBeforeRender = outlineBefore;
      g.add(wm, wi); g.userData.windows = wm;
    }
  }
  const { far, door } = iglooExtent(blocks);
  const shade = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.3, far - 0.4), far + 0.5, 40), M.shade);
  shade.rotation.x = -Math.PI / 2; shade.position.y = 0.03; g.add(shade);
  if (flag && blocks.length >= 6) {
    const px = far + 0.3, pz = 0.9;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.9, 6), M.pole);
    pole.position.set(px, 1.45, pz); pole.castShadow = true; g.add(pole);
    const pen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.36, 6, 1), M.pennant);
    pen.geometry.translate(0.35, 0, 0); pen.position.set(px, 2.7, pz); pen.name = 'pennant';
    const p = pen.geometry.attributes.position;
    for (let k = 0; k < p.count; k++) { const u = p.getX(k) / 0.7; p.setY(k, p.getY(k) * (1 - 0.75 * u)); }
    g.add(pen);
  }
  if (done) {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w * 0.9, 1.5), M.glow);
    glow.position.set(0, 0.75, Math.max(0.3, door - BL.D - 0.05)); g.add(glow);
    g.userData.glow = glow;
  }
  return g;
}
/** solid circles for the walker, in the igloo's own frame: two along each block (the doorway left open to walk in) */
export function iglooSolids(blocks, { entrance = false } = {}) {
  const out = [];
  if (entrance) { // the porch's two sides (you walk in between them)
    const { z0, depth } = entranceSpan(blocks);
    for (const s of [-1, 1]) for (let t = 0; t <= depth + 0.01; t += 0.26) out.push({ x: s * (ENTRANCE.w / 2 + ENTRANCE.wall / 2 + 0.03), z: z0 + t, r: 0.16 });
  }
  for (const b of blocks) {
    if (b.y > 1.6) continue; // (none up there to walk into)
    const { ux, uz } = axes(b), l = lenOf(b), n = Math.max(2, Math.ceil(l / 0.5));
    for (let k = 0; k < n; k++) { const t = (k / (n - 1) - 0.5) * (l - 0.45); out.push({ x: b.x + ux * t, z: b.z + uz * t, r: 0.25 }); }
  }
  return out;
}
