// Where a dolphin takes one, and the way there by sea (돌고래가 데려다줄 먼 육지와 바닷길). Worked out from the terrain alone, a slice
// at a time while the pod is about, so it is ready before one climbs on:
//
//   1. the water spreads out from here cell by cell, over sea deep enough all the way (never across land, a sand bar, a
//      river, or the dangerous waters), as far as REACH m of swimming
//   2. of all the shores it comes to, one far off is drawn by lot: the farther half of what this sea has, at most FAR m away,
//      with dry, level, open ground behind it where one can be set down
//   3. the way there is drawn tight, its corners rounded (still over deep water), and given a pace: ten times a dolphin's own,
//      slower through a bend and coming in
import { sample, biome } from './world.js';
import { zoneAt } from './zones.js';
import { archClear } from './arches.js';

export const PACE = 4; // m/s: how fast a dolphin of the pod goes about its business
export const TOP = PACE * 10; // m/s: with someone on its back
export const DEEP = 1.7; // m of water it needs under it
const GRID = 32, REACH = 6200, FAR = 4800, STEP = 6;
const SIDE = 11, SPEED_UP = 9, SLOW_DOWN = 8; // m/s²: what it takes a bend at, gathers way, loses way
export const COME_IN = 9; // m/s: how fast it still goes where it leaves the water with one

const seaDepth = (x, z) => { const s = sample(x, z); return biome(s) === 'sea' ? -s.h : -1; };
const danger = (x, z) => { for (const m of [0, 24]) for (let k = 0; k < (m ? 4 : 1); k++) { const q = zoneAt(x + Math.cos(k * 1.571) * m, z + Math.sin(k * 1.571) * m); if (q && q.kind === 'sea') return true; } return false; };
/** can it swim here? */
export const swimmable = (x, z, deep = DEEP) => seaDepth(x, z) > deep && !danger(x, z);

/** open water all along the straight line from a to b? */
function clearLine(ax, az, bx, bz, deep = DEEP) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 7);
  for (let i = 1; i <= n; i++) if (!swimmable(ax + (bx - ax) * i / n, az + (bz - az) * i / n, deep)) return false;
  return true;
}

const SET_DOWN = new Set(['beach', 'meadow', 'forest', 'desert', 'snow', 'jungle']);
/** dry, level, open ground: may one be set down at (x, z)? taken(x, z): ground kept for something */
export function groundFor(x, z, taken = null) {
  const s = sample(x, z);
  if (s.h < 0.55 || s.h > 9 || s.wet || !SET_DOWN.has(biome(s))) return false;
  for (let k = 0; k < 8; k++) { const a = k * 0.785, q = sample(x + Math.cos(a) * 3, z + Math.sin(a) * 3); if (q.h < 0.25 || Math.abs(q.h - s.h) > 1.7) return false; }
  if (zoneAt(x, z) || archClear(x, z, 8)) return false; // (no hunting ground: one may be new here, and unarmed)
  return !(taken && taken(x, z));
}
/** the landing by the water at (x, z): { stop: the last deep water, land: { x, z, y } } or null. The two at most 17 m apart */
export function landingAt(x, z, taken = null) {
  for (let r = 6; r <= 54; r += 4) for (let k = 0, n = Math.max(12, Math.round(r / 1.5)); k < n; k++) {
    const a = k / n * Math.PI * 2 + r, dx = Math.sin(a), dz = Math.cos(a), lx = x + dx * r, lz = z + dz * r;
    if (!groundFor(lx, lz, taken)) continue;
    for (let b = 5; b <= 17; b += 1) { // back out from there to where it is deep
      const sx = lx - dx * b, sz = lz - dz * b;
      if (seaDepth(sx, sz) < DEEP) continue;
      if (!swimmable(sx, sz) || !clearLine(x, z, sx, sz)) break;
      return { stop: { x: sx, z: sz }, land: { x: lx, z: lz, y: sample(lx, lz).h } };
    }
  }
  return null;
}

/** a rounded way through the points p, every STEP m: each corner cut back as far as the water allows */
function rounded(p) {
  let out = p.map((q) => ({ x: q.x, z: q.z }));
  for (const cut of [70, 28, 11]) {
    const next = [out[0]];
    for (let i = 1; i < out.length - 1; i++) {
      const a = out[i - 1], b = out[i], c = out[i + 1], la = Math.hypot(a.x - b.x, a.z - b.z), lc = Math.hypot(c.x - b.x, c.z - b.z);
      let done = false;
      for (let k = 1; k > 0.1 && !done; k *= 0.6) {
        const ka = Math.min(cut * k, la * 0.42) / (la || 1), kc = Math.min(cut * k, lc * 0.42) / (lc || 1);
        const u = { x: b.x + (a.x - b.x) * ka, z: b.z + (a.z - b.z) * ka }, w = { x: b.x + (c.x - b.x) * kc, z: b.z + (c.z - b.z) * kc };
        if (clearLine(u.x, u.z, w.x, w.z)) { next.push(u, w); done = true; }
      }
      if (!done) next.push(b);
    }
    next.push(out[out.length - 1]); out = next;
  }
  const pts = [out[0]]; let left = STEP;
  for (let i = 1; i < out.length; i++) {
    let a = out[i - 1]; const b = out[i]; let d = Math.hypot(b.x - a.x, b.z - a.z);
    while (d >= left) { const t = left / d; a = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; pts.push(a); d = Math.hypot(b.x - a.x, b.z - a.z); left = STEP; }
    left -= d;
  }
  const e = out[out.length - 1], q = pts[pts.length - 1]; if (Math.hypot(e.x - q.x, e.z - q.z) > 1.5) pts.push(e); else pts[pts.length - 1] = e;
  return pts;
}

/** the pace along the way: at each point no more than the bend there allows, gathered from v0 and lost again in time to come in at v1 */
export function paced(pts, v0 = 2, v1 = COME_IN, top = TOP) {
  const n = pts.length, s = new Float32Array(n), v = new Float32Array(n), yaw = new Float32Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 2)], b = pts[Math.min(n - 1, i + 2)]; yaw[i] = Math.atan2(b.x - a.x, b.z - a.z); }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), d = Math.abs(Math.atan2(Math.sin(yaw[b] - yaw[a]), Math.cos(yaw[b] - yaw[a]))), R = (s[b] - s[a]) / Math.max(1e-3, d);
    v[i] = Math.min(top, Math.max(7, Math.sqrt(SIDE * R)));
  }
  v[0] = Math.min(v[0], v0); v[n - 1] = Math.min(v[n - 1], v1);
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * SPEED_UP * (s[i] - s[i - 1])));
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * SLOW_DOWN * (s[i + 1] - s[i])));
  let secs = 0; for (let i = 1; i < n; i++) secs += (s[i] - s[i - 1]) / Math.max(1, (v[i] + v[i - 1]) / 2);
  const at = (q, out = {}) => { // the way at s metres along it
    q = Math.max(0, Math.min(s[n - 1], q)); let lo = 0, hi = n - 1; while (lo < hi - 1) { const m = (lo + hi) >> 1; if (s[m] <= q) lo = m; else hi = m; }
    const t = s[hi] > s[lo] ? (q - s[lo]) / (s[hi] - s[lo]) : 0, dy = Math.atan2(Math.sin(yaw[hi] - yaw[lo]), Math.cos(yaw[hi] - yaw[lo]));
    out.x = pts[lo].x + (pts[hi].x - pts[lo].x) * t; out.z = pts[lo].z + (pts[hi].z - pts[lo].z) * t; out.yaw = yaw[lo] + dy * t; out.v = v[lo] + (v[hi] - v[lo]) * t; out.bend = dy / Math.max(0.5, s[hi] - s[lo]); return out;
  };
  return { pts, len: s[n - 1], secs, at };
}

/**
 * Looks for a way from (x, z), a slice at each next(); done with { from, stop, land, far (m, as the gull flies), via: points } or null
 * (no shore to be set down on). rnd: the lot. taken(x, z): ground kept for something.
 */
export function* findWay(x, z, rnd = Math.random, taken = null) {
  // the start: the nearest cell it can swim in with a clear line to it
  const key = (i, j) => (i + 4096) * 8192 + (j + 4096), i0 = Math.floor(x / GRID), j0 = Math.floor(z / GRID), at = (i, j) => [(i + 0.5) * GRID, (j + 0.5) * GRID];
  let start = null;
  for (let r = 0; r <= 3 && !start; r++) for (let dj = -r; dj <= r && !start; dj++) for (let di = -r; di <= r && !start; di++) { const [cx, cz] = at(i0 + di, j0 + dj); if (swimmable(cx, cz) && clearLine(x, z, cx, cz, 1.2)) start = [i0 + di, j0 + dj]; }
  if (!start) return null;
  yield;
  // 1. spreading out
  const from = new Map([[key(...start), -1]]), qi = [start[0]], qj = [start[1]], ql = [0], shores = [];
  for (let h = 0; h < qi.length; h++) {
    const i = qi[h], j = qj[h], l = ql[h], [cx, cz] = at(i, j); let shore = false;
    for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const k = key(i + a, j + b); if (from.has(k)) continue;
      const [nx, nz] = at(i + a, j + b);
      if (!swimmable(nx, nz) || seaDepth((cx + nx) / 2, (cz + nz) / 2) < DEEP) { shore = true; continue; }
      from.set(k, h); if (l + GRID < REACH * 1.3) { qi.push(i + a); qj.push(j + b); ql.push(l + GRID); }
    }
    if (shore) shores.push(h);
    if ((h & 3) === 3) yield;
  }
  // 2. the lot
  const far = (h) => { const [cx, cz] = at(qi[h], qj[h]); return Math.hypot(cx - x, cz - z); };
  const all = shores.map((h) => [h, far(h)]).filter((q) => q[1] <= FAR); if (!all.length) return null;
  const most = all.reduce((m, q) => Math.max(m, q[1]), 0);
  let pick = null;
  for (const [lo, tries, round] of [[0.55, 70, 1.8], [0.3, 70, 2.4], [0, 120, 99]]) { // (and no great way round to somewhere near, if it can be helped)
    const pool = all.filter((q) => q[1] >= most * lo && ql[q[0]] <= q[1] * round + 300);
    for (let t = 0; t < tries && pool.length && !pick; t++) {
      const n = Math.floor(rnd() * pool.length), [h] = pool[n]; pool[n] = pool[pool.length - 1]; pool.pop();
      const [cx, cz] = at(qi[h], qj[h]), q = landingAt(cx, cz, taken); if (q) pick = { h, q }; yield;
    }
    if (pick) break;
  }
  if (!pick) return null;
  // 3. the way back along the cells, then drawn tight
  const cells = [];
  for (let h = pick.h; h >= 0; h = from.get(key(qi[h], qj[h]))) { const [cx, cz] = at(qi[h], qj[h]); cells.push({ x: cx, z: cz }); }
  cells.reverse(); cells.push(pick.q.stop);
  const via = [cells[0]];
  for (let i = 0; i < cells.length - 1;) {
    let j = i + 1; for (let hop = 2; i + hop < cells.length; hop = Math.ceil(hop * 1.35)) { if (!clearLine(cells[i].x, cells[i].z, cells[i + hop].x, cells[i + hop].z)) break; j = i + hop; yield; }
    while (j + 1 < cells.length && clearLine(cells[i].x, cells[i].z, cells[j + 1].x, cells[j + 1].z)) { j++; yield; }
    via.push(cells[j]); i = j;
  }
  return { from: { x, z }, stop: pick.q.stop, land: pick.q.land, far: Math.hypot(pick.q.land.x - x, pick.q.land.z - z), via };
}

/** where the found way is joined from (x, z): the last of its first corners there is clear water to, or -1 */
export function joinAt(found, x, z) {
  let k = -1; for (let i = 0; i < Math.min(found.via.length, 4); i++) if (clearLine(x, z, found.via[i].x, found.via[i].z, 1.4)) k = i; else if (k >= 0) break;
  return k;
}
/** the whole ride from where one is now: the found way, joined on here (past whatever of its beginning one can cut), rounded and paced.
 *  null if there is no clear water from here to it (one has gone on too far: look again) */
export function wayFrom(found, x, z, v0 = 2) {
  const k = joinAt(found, x, z); if (k < 0) return null;
  const w = paced(rounded([{ x, z }, ...found.via.slice(k)]), v0);
  w.stop = found.stop; w.land = found.land; w.far = Math.hypot(found.land.x - x, found.land.z - z); return w;
}
