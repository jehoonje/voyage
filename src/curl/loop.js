// The ring closes (처음과 끝이 이어진다; jehoon, Dec 29): while the blossom hills stand curled up, a stretch of them just as long as the ring is
// round (C) is all there is, and its end is sewn to its beginning: walk on across the way, and after C metres one stands where one stood.
//
// Everyone keeps their true place on the map throughout (P), so what is saved, what others see, houses and the map need to know nothing of it.
// Who walks over the seam is put back C metres in the same moment (index.js); what is drawn close round one is told of it by D, how far
// the picture has gone on beyond one's true place, and so never stirs. (Q = P + D below: a place as it is drawn, however often one has been round.)
//
// The seam: the two lands that meet there pass into each other over W metres either way: heights, colours, which tree grows. Along the cherry
// avenue it lies where the avenue, one ring further on, comes by on the same line, the same way, at the same height: it runs on into itself.
// Which stretch it is goes by where one is as it begins, so that the seam lies far off (J). No three.js here; tools/curl-test.mjs asks it.
import { BLOSSOM, AVENUE, avenueAt, avenueUV } from '../blossom.js';
import { hash2 } from '../noise.js';

/** m: the edge of the hills that curl up, a true circle (blossomField's own is ragged, some way further out); W, J: above; M: how far past the seam the land still is the ring's */
export const EDGE = 2400, W = 70, J = 300, M = 260;
/** on: the ground is the ring's; deep: only for who asks just now (bake.js); lap: how often round; dx, dz: D; v: goes up when the ground turns into the ring's, or back; s: when it is another stretch */
export const LOOP = { on: false, deep: false, set: false, lap: 0, dx: 0, dz: 0, v: 0, s: 0, C: 2 * Math.PI * 244, ax: 0, az: 0, sx: AVENUE.c, sz: AVENUE.s, Vx: 0, Vz: 0, was: null,
  // all: the v at which all that is drawn lies elsewhere than before (D changed with nobody walking), alls: the s; fold: the land's picture (bake.js) is the ring's; fx, fz, fl: the picture still lies where it was drawn when the ground
  // was taken back to its true place (unsew): so far off, so many laps
  all: -1, alls: -1, fold: false, fx: 0, fz: 0, fl: 0 };

/** m on from the seam, the way round (0 … C is the stretch itself) */
export const along = (x, z, L = LOOP) => (x - L.ax) * L.sx + (z - L.az) * L.sz;
export const lapOf = (x, z) => (LOOP.on || LOOP.deep ? Math.floor(along(x, z) / LOOP.C) : LOOP.lap);
/** something asked as if the ring stood otherwise: the ground as it truly lies (FLAT), or as the land's picture has it (pic) */
export const FLAT = { on: false, deep: false, lap: 0, dx: 0, dz: 0 };
export function as(how, fn) { const { on, deep, lap, dx, dz } = LOOP; Object.assign(LOOP, how); try { return fn(); } finally { LOOP.on = on; LOOP.deep = deep; LOOP.lap = lap; LOOP.dx = dx; LOOP.dz = dz; } }
const PIC = { on: false, deep: false, lap: 0, dx: 0, dz: 0 };
export function pic(fn) { PIC.deep = LOOP.fold; PIC.lap = LOOP.fl; return as(PIC, fn); }
/** how much of the land at a metres from the seam is that side's own */
const own = (a) => { const t = Math.min(1, Math.max(0, (a + W) / (2 * W))); return t * t * (3 - 2 * t); };
/** a place as it is drawn, to its place in the stretch: [x, z, lap] */
export function home(x, z, m = lapOf(x, z)) { return [x - m * LOOP.Vx, z - m * LOOP.Vz, m]; }

/** near the seam: the place on the other side of it and how much that one counts, or null */
const O = { x: 0, z: 0, k: 0 };
export function other(x, z) {
  const u = along(x, z), front = u < LOOP.C / 2, a = front ? u : LOOP.C - u; if (a >= W || u < -M || u > LOOP.C + M) return null;
  const d = front ? 1 : -1; O.x = x + d * LOOP.Vx; O.z = z + d * LOOP.Vz; O.k = 1 - own(a); return O;
}
const KEEP = new Set(['x', 'z', 'duneF']);
/** the ground there (world.js land), as the ring has it: past the seam it is the other end's */
export function weave(land, x, z) {
  const q = other(x, z); if (!q) return land(x, z); const { k } = q, ox = q.x, oz = q.z; if (k >= 1) return land(ox, oz); const a = land(x, z); if (k <= 0) return a;
  const b = land(ox, oz); for (const i in a) if (typeof a[i] === 'number' && !KEEP.has(i)) a[i] += (b[i] - a[i]) * k; return a;
}
/** what grows at a place as it is drawn: [x, z] of the land it is picked by, near the seam now this end's, now that one's (r: 0 … 1, the place's own chance) */
export function pick(x, z, r) { const h = home(x, z), q = !LOOP.on && !LOOP.deep ? null : other(h[0], h[1]); if (q && r < q.k) { h[0] = q.x; h[1] = q.z; } return h; }
/** all that grows on a piece of ground as it is drawn. make(x0, z0, x1, z1): what the true land has on such a piece ({ x, z, … } each) */
export function gather(x0, z0, x1, z1, make, out = []) {
  if (!LOOP.on && !LOOP.deep) { const sx = LOOP.lap * LOOP.Vx, sz = LOOP.lap * LOOP.Vz; for (const p of make(x0 - sx, z0 - sz, x1 - sx, z1 - sz)) out.push(sx || sz ? { ...p, x: p.x + sx, z: p.z + sz } : p); return out; }
  const u = [along(x0, z0), along(x1, z0), along(x0, z1), along(x1, z1)], C = LOOP.C;
  for (let m = Math.floor((Math.min(...u) - W) / C); m <= Math.floor((Math.max(...u) + W) / C); m++) {
    const sx = m * LOOP.Vx, sz = m * LOOP.Vz;
    for (const p of make(x0 - sx, z0 - sz, x1 - sx, z1 - sz)) { const e = along(p.x, p.z), a = Math.min(e, C - e); if (a < W && (a <= -W || hash2(Math.round(p.x * 8), Math.round(p.z * 8)) >= own(a))) continue; out.push(m ? { ...p, x: p.x + sx, z: p.z + sz } : p); }
  }
  return out;
}
/** does any of this piece of ground lie on the seam, or past it (of the last stretch too)? Or has everything been moved? */
export function stale(x0, z0, x1, z1) {
  if (LOOP.all === LOOP.v) return true;
  for (const L of [LOOP.was, LOOP.set ? LOOP : null]) if (L) { const o = L.lap * L.C, u = [along(x0, z0, L) - o, along(x1, z0, L) - o, along(x0, z1, L) - o, along(x1, z1, L) - o]; if (Math.min(...u) < W || Math.max(...u) > L.C - W) return true; }
  return false;
}

/* ---------- which stretch ---------- */
export const reach = (x, z) => Math.hypot(x - BLOSSOM.x, z - BLOSSOM.z); // (m from the hills' middle)
export const inside = (x, z) => reach(x, z) < EDGE;
/** the nearest place on (or in) the edge */
export function within(x, z) { const r = reach(x, z), k = r > EDGE - 1 ? (EDGE - 1) / r : 1; return [BLOSSOM.x + (x - BLOSSOM.x) * k, BLOSSOM.z + (z - BLOSSOM.z) * k]; }
/** where the seam may cross the avenue (m along it from its middle): there it meets itself a ring further on, nearly in line, at nearly the same height. The best first */
const MEETS = [-1090, -890, -640, -340];
function meet(a, C) { const A = avenueAt(a); let lo = a + C - 260, hi = Math.min(a + C + 260, AVENUE.len / 2); const d = (b) => { const B = avenueAt(b); return Math.hypot(B[0] - A[0], B[1] - A[1]) - C; }; if (d(hi) < 0) return null; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (d(m) < 0) lo = m; else hi = m; } const B = avenueAt(hi); return { ax: A[0], az: A[1], Vx: B[0] - A[0], Vz: B[1] - A[1] }; }
/** the stretch for someone there (or coming in there): the seam at least J off; as little as may be of what lies outside the hills; where the two ends lie about as high */
export function choose(land, x, z, C) {
  [x, z] = within(x, z); const from = (o) => ({ ...o, C, sx: o.Vx / C, sz: o.Vz / C });
  const [av, off] = avenueUV(x, z);
  if (Math.abs(off) < 500 && Math.abs(av) < AVENUE.len / 2 + 200) for (const a of MEETS) { const q = meet(a, C); if (!q) continue; const L = from(q), u = along(x, z, L); if (u >= J && u <= C - J) return L; }
  const sx = Math.cos(1.742), sz = Math.sin(1.742), U = (x - BLOSSOM.x) * sx + (z - BLOSSOM.z) * sz, T = -(x - BLOSSOM.x) * sz + (z - BLOSSOM.z) * sx, h = Math.sqrt(Math.max(0, EDGE * EDGE - T * T)), S = J + 10;
  const lo = Math.max(U - C + J, -h - S), hi = Math.min(U - J, h + S - C), at = (c, t) => [BLOSSOM.x + c * sx - t * sz, BLOSSOM.z + c * sz + t * sx], t0 = Math.round(T / 100) * 100; let best = U - C / 2, least = Infinity;
  if (hi >= lo) for (let c = lo; c <= hi + 1; c = c < hi ? Math.min(hi, (Math.floor(c / 60) + 1) * 60) : hi + 2) { // (every 60 m of the map, the same for all who are about there)
    let e = 0; for (const t of [-200, -100, -40, 0, 40, 100, 200]) { const [ax, az] = at(c, t0 + t), a = land(ax, az), b = land(ax + C * sx, az + C * sz); e += Math.abs(a.h - b.h) + (a.h < 0.5 ? 6 : 0) + (b.h < 0.5 ? 6 : 0) + 4 * Math.abs(a.bloom - b.bloom); }
    if (e < least) { least = e; best = c; }
  }
  const [ax, az] = at(best, T); return from({ ax, az, Vx: C * sx, Vz: C * sz });
}
/** does this stretch do for someone there? (a little less strict than choosing, so that it is not chosen again at every step) */
export function suits(x, z, L = LOOP) { [x, z] = within(x, z); const u = along(x, z, L); return u >= J - 60 && u <= L.C - J + 60; }
export function lay(L) { LOOP.was = LOOP.set ? { ...LOOP, was: null } : null; Object.assign(LOOP, L); LOOP.set = true; LOOP.on = false; LOOP.v++; LOOP.s++; back(); if (LOOP.fx || LOOP.fz) LOOP.alls = LOOP.s; LOOP.fold = true; LOOP.fx = LOOP.fz = LOOP.fl = 0; }
function back() { if (LOOP.lap) LOOP.all = LOOP.v; LOOP.lap = 0; LOOP.dx = LOOP.dz = 0; }
/** the ground is the ring's now; or its own again */
export function close(on) { if (LOOP.on === on) return; LOOP.on = on; LOOP.v++; back(); }
/** at seven: the ground is its own again, while the land still stands (stay.js): one is drawn where one truly is, and only the land's picture stays where it was till it is laid down. Returns: did all move? */
export function unsew() { const moved = LOOP.lap !== 0; LOOP.fx = LOOP.dx; LOOP.fz = LOOP.dz; LOOP.fl = LOOP.lap; LOOP.fold = false; LOOP.s++; close(false); return moved; }
/** round once more (d: 1), or back over the seam (-1): how far one's true place is put: [x, z] */
export function round(d) { LOOP.lap += d; LOOP.dx = LOOP.lap * LOOP.Vx; LOOP.dz = LOOP.lap * LOOP.Vz; return [-d * LOOP.Vx, -d * LOOP.Vz]; }
/** someone else (q: { x, y, z, g: on the ground }) as they stand in the ring of whoever is at (px, pz): their true place, or that a ring's length this way or that,
 *  whichever is nearer; and on the ground as it is here (their own stretch may lie otherwise). Null: just where they are */
export function beside(q, px, pz, sample, land) {
  if (!LOOP.on) return null; const m = Math.round((along(px, pz) - along(q.x, q.z)) / LOOP.C), u = along(q.x, q.z); if (!m && u >= W && u <= LOOP.C - W) return null;
  const h = home(q.x, q.z), here = sample(h[0], h[1]).h, there = land(q.x, q.z).h; return { x: q.x + m * LOOP.Vx, y: q.g && !q.sw && Math.abs(q.y - there) < 14 ? here : q.y + here - there, z: q.z + m * LOOP.Vz };
}
/** how many times round someone (x, z: their true place) is to be put on to stand next to one as one is drawn */
export function rounds(x, z, qx, qz) { return LOOP.on ? Math.round((along(qx, qz) - along(x, z)) / LOOP.C) : 0; }
/** near the seam: one's place on its other side, whose people are as near as one's own */
export function across(x, z) { if (!LOOP.on) return null; const u = along(x, z), d = u < 130 ? 1 : u > LOOP.C - 130 ? -1 : 0; return d ? [x + d * LOOP.Vx, z + d * LOOP.Vz] : null; }
