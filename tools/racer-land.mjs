// The land about ECHO RACER's course as the tests and the bake feel it: the real ground and the real rock (src/other/stand.js).
globalThis.matchMedia ??= () => ({ matches: false }); globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {}, hidden: false }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { spireShape, archShape, stoneShape, sheet, SPIRES, ARCHES, STONES } = await import('../src/other/rocks.js');
const { growthSheets } = await import('../src/other/growthView.js');
const { createStand } = await import('../src/other/stand.js');
const { SMALL, SEG } = await import('../src/other/ground.js');
const { massifsNear, piecesOf, canyonIn, canyonPieces, bouldersIn, BOULDER_CELL } = await import('../src/other/land.js');
const { grovesNear, growingIn, bedsNear, crystalsOf } = await import('../src/other/growth.js');
const { closedLine } = await import('../src/racer/spline.js');
for (let v = 0; v < SPIRES; v++) sheet('spire', v, spireShape(v, 2)); for (let v = 0; v < ARCHES; v++) sheet('arch', v, archShape(v, 2)); for (let v = 0; v < STONES; v++) sheet('stone', v, stoneShape(v)); growthSheets();
export const stand = createStand(SMALL / SEG);
export const FLOAT = 3.2; // m: what is lower than this over the ground passes under a racer
export const TIGHT = 31; // m: the least a corner's radius may be
export const ROOM = 9; // m of air a racer wants over the ground
/** is there rock (or a stem) at a racer's height at (x, z)? */
export const solidAt = (x, z) => { const h = Math.max(0, stand.drawn(x, z)), y = h + FLOAT; return stand.groundAt(x, z, h + 1.5) > y || stand.ceilingAt(x, z, h + 1.5) < h + ROOM; };
export async function feelOut() {
  const { CTRL, DS, MAX_HALF } = await import('../src/racer/courseLine.js');
  let c = closedLine(CTRL.map((p) => [p[0], p[1], p[2] || MAX_HALF]), DS, 1);
  // the hand-laid line is drawn to the middle of the way wherever walls stand near, and its corners are eased
  const wall = (x, z, h0, w) => { const h = Math.max(0, stand.drawn(x, z)); return h - h0 > 3.5 + 0.28 * w; }, sides = (q) => { const a = (q.i + 1) % q.c.n, b = (q.i + q.c.n - 1) % q.c.n, dx = q.c.x[a] - q.c.x[b], dz = q.c.z[a] - q.c.z[b], l = Math.hypot(dx, dz); return [dz / l, -dx / l]; };
  for (let k = 0; k < 50; k++) {
    const n = c.n, X = new Float64Array(n), Z = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const [ux, uz] = sides({ i, c }), h0 = Math.max(0, stand.drawn(c.x[i], c.z[i])), far = (s) => { let w = 0; while (w < MAX_HALF && !wall(c.x[i] + ux * s * w, c.z[i] + uz * s * w, h0, w)) w += 1; return w; }, l = far(1), r = far(-1), d = Math.max(-3, Math.min(3, (Math.min(l, 24) - Math.min(r, 24)) * 0.25));
      X[i] = c.x[i] + ux * d; Z[i] = c.z[i] + uz * d;
    }
    const ease = (A) => { const B = A.slice(); for (let i = 0; i < n; i++) A[i] = B[i] * 0.6 + (B[(i + 1) % n] + B[(i + n - 1) % n]) * 0.2; }; ease(X); ease(Z);
    const keep = (A, O) => { for (let i = 0; i < n; i++) A[i] = A[i] * 0.985 + O[i] * 0.015; }; keep(X, c.x); keep(Z, c.z);
    c = closedLine(Array.from(X, (v, i) => [v, Z[i], c.more[0][i]]), DS, 1);
  }
  for (let k = 0; k < 150; k++) { // and no corner is left tighter than can be flown
    const n = c.n, X = c.x, Z = c.z, kn = new Float64Array(n); let any = false;
    for (let i = 0; i < n; i++) { const a = (i + n - 3) % n, b = (i + 3) % n, h = Math.atan2(X[b] - X[i], Z[b] - Z[i]) - Math.atan2(X[i] - X[a], Z[i] - Z[a]); kn[i] = Math.abs(Math.atan2(Math.sin(h), Math.cos(h))) / (3 * c.ds); }
    const X1 = X.slice(), Z1 = Z.slice(); for (let i = 0; i < n; i++) { let t = 0; for (let e = -5; e <= 5; e++) t = Math.max(t, kn[(i + e + n) % n]); if (t > 1 / TIGHT) { any = true; X1[i] += (X[(i + 1) % n] + X[(i + n - 1) % n] - 2 * X[i]) * 0.25; Z1[i] += (Z[(i + 1) % n] + Z[(i + n - 1) % n] - 2 * Z[i]) * 0.25; } }
    // (and it keeps clear of the walls)
    for (let i = 0; i < n; i++) { const e = (i + 1) % n, b = (i + n - 1) % n, dx = X[e] - X[b], dz = Z[e] - Z[b], l = Math.hypot(dx, dz), ux = dz / l, uz = -dx / l; let h0 = 1e9; for (let w = -9; w <= 9; w += 3) h0 = Math.min(h0, Math.max(0, stand.drawn(X1[i] + ux * w, Z1[i] + uz * w))); const far = (s) => { let w = 0; while (w < 11 && !wall(X1[i] + ux * s * w, Z1[i] + uz * s * w, h0, w)) w += 1; return w; }, d = far(1) - far(-1); if (Math.abs(d) > 1) { X1[i] += ux * d * 0.16; Z1[i] += uz * d * 0.16; } }
    void any; c = closedLine(Array.from(X1, (v, i) => [v, Z1[i], c.more[0][i]]), DS, 1);
  }
  const { n, x, z } = c, nx = new Float64Array(n), nz = new Float64Array(n);
  for (let i = 0; i < n; i++) { const a = (i + 1) % n, b = (i + n - 1) % n, dx = x[a] - x[b], dz = z[a] - z[b], l = Math.hypot(dx, dz); nx[i] = dz / l; nz[i] = -dx / l; } // (to the left of the way)
  const near = (px, pz) => { let b = 1e9, k = 0; for (let i = 0; i < n; i++) { const d = (x[i] - px) ** 2 + (z[i] - pz) ** 2; if (d < b) { b = d; k = i; } } return { d: Math.sqrt(b), i: k }; };
  // everything round that stands by it
  const all = new Map(), put = (q, what) => { const r0 = q.kind === 'shroom' ? q.w * 0.3 : q.kind === 'crystal' ? q.s * 0.7 : q.kind === 'spire' ? q.w * 1.4 : q.s; const t = near(q.x, q.z); if (t.d < MAX_HALF + 4 + r0) all.set(q.x.toFixed(2) + ',' + q.z.toFixed(2), { q, what }); };
  for (let i = 0; i < n; i += 12) {
    for (const m of massifsNear(x[i], z[i], 300, [])) for (const q of piecesOf(m)) if (q.kind === 'spire') put(q, 1);
    const cy = canyonIn(x[i], z[i]); if (cy) for (const q of canyonPieces(cy)) if (q.kind === 'spire') put(q, 1);
    for (const g of grovesNear(x[i], z[i], 160, [])) for (const q of growingIn(g)) put(q, q.kind === 'shroom' ? 0 : 2);
    for (const b of bedsNear(x[i], z[i], 140, [])) for (const q of crystalsOf(b)) put(q, 2);
  }
  for (let i = 0; i < n; i += 4) { const a = Math.floor(x[i] / BOULDER_CELL), b = Math.floor(z[i] / BOULDER_CELL); for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) for (const q of bouldersIn(a + e, b + f)) if (q.s > 2.5) put(q, 1); }
  const posts = [];
  for (const { q, what } of all.values()) { // how thick it is at that height: felt from its middle out
    let sx = 0, sz = 0, k = 0; const reach = q.kind === 'shroom' ? q.w * 0.5 + 2 : q.kind === 'spire' ? q.w * 2.4 : (q.s || 4) * 1.2, st = Math.max(0.4, reach / 24), hit = [];
    for (let a = -reach; a <= reach; a += st) for (let b = -reach; b <= reach; b += st) if (Math.hypot(a, b) <= reach && solidAt(q.x + a, q.z + b)) { sx += a; sz += b; k++; hit.push([a, b]); }
    if (!k) continue; sx /= k; sz /= k; let r = 0; const d = hit.map(([a, b]) => Math.hypot(a - sx, b - sz)).sort((a, b) => a - b); r = d[Math.floor(d.length * 0.96)] + st * 0.5;
    const p = { x: q.x + sx, z: q.z + sz, r: Math.max(1, r), what }; if (near(p.x, p.z).d < MAX_HALF + p.r + 3) posts.push(p);
  }
  const inPost = (px, pz) => posts.some((p) => (p.x - px) ** 2 + (p.z - pz) ** 2 < (p.r + 1.6) ** 2);
  // how far to each side it is open: no wall of ground, no rock but the posts
  const L = new Float64Array(n), R = new Float64Array(n), most = c.more[0], mid = Float64Array.from(x, (v, i) => { let m = 1e9; for (let e = -9; e <= 9; e += 3) m = Math.min(m, Math.max(0, stand.drawn(v + nx[i] * e, z[i] + nz[i] * e))); return m; }); // (the floor there)
  for (let i = 0; i < n; i++) for (const s of [1, -1]) { let w = 0; for (; w < most[i] + 2; w += 1) { const px = x[i] + nx[i] * s * w, pz = z[i] + nz[i] * s * w, h = Math.max(0, stand.drawn(px, pz)); if (h - mid[i] > 3.5 + 0.28 * w || (solidAt(px, pz) && !inPost(px, pz))) break; } (s > 0 ? L : R)[i] = Math.min(most[i], w - 2); }
  const ease = (a) => { const t = new Float64Array(n), u = new Float64Array(n); for (let i = 0; i < n; i++) { t[i] = 1e9; for (let k = -1; k <= 1; k++) t[i] = Math.min(t[i], a[(i + k + n) % n]); } for (let i = 0; i < n; i++) { let s = 0, m = 0; for (let k = -4; k <= 4; k++) { const q = 5 - Math.abs(k); s += t[(i + k + n) % n] * q; m += q; } u[i] = Math.min(t[i], s / m); } return u; };
  // what stands so near a side that nobody could go by behind it is behind the edge; what is left stands in the way
  let L1 = ease(L), R1 = ease(R); const at = (i) => ((i % n) + n) % n;
  const spots = posts.map((p) => { const t = near(p.x, p.z); return { p, i: t.i, w: (p.x - x[t.i]) * nx[t.i] + (p.z - z[t.i]) * nz[t.i] }; });
  for (let k = 0; k < 3; k++) for (const { p, i } of spots) {
    const l = L1.slice(), r_ = R1.slice(), m = Math.ceil((p.r + 2) / c.ds); let moved = false;
    for (let e = -m; e <= m; e++) { const j = at(i + e), dx = p.x - x[j], dz = p.z - z[j], along = Math.abs(-dx * nz[j] + dz * nx[j]), r = p.r + 1.4; if (along > r) continue; const h = Math.sqrt(r * r - along * along), q = dx * nx[j] + dz * nz[j]; if (q > 0 && q + h > l[j] - 9 && q - h < l[j]) { l[j] = q - h; moved = true; } else if (q < 0 && q - h < -r_[j] + 9 && q + h > -r_[j]) { r_[j] = -(q + h); moved = true; } }
    if (!moved) continue; const a = ease(l), b = ease(r_); let low = 1e9, was = 1e9; const a0 = ease(L1), b0 = ease(R1); for (let e = -m - 6; e <= m + 6; e++) { const j = at(i + e); low = Math.min(low, a[j] + b[j]); was = Math.min(was, a0[j] + b0[j]); } if (low >= 16 || low > was - 0.5) { L1 = l; R1 = r_; } // (only if that leaves room to go by: else it is something to fly round)
  }
  const L2 = ease(L1), R2 = ease(R1), left = spots.filter(({ p, i, w }) => { let out = true; for (let e = -1; e <= 1; e++) { const j = at(i + e); if (w - p.r < L2[j] - 0.5 && w + p.r > -R2[j] + 0.5) out = false; } return !out; }).map((q) => q.p);
  return { ...c, nx, nz, L: L2, R: R2, posts: left, mid };
}
/** the quick way round: as straight as the way and what stands in it allow. m off the middle, by sample */
export function racingLine(C) {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const { n, x, z, nx, nz, L, R, at, near } = C, w = new Float64Array(n), lo = new Float64Array(n), hi = new Float64Array(n), M = 9.5;
  // between what stands in the way, the gaps one can go by; of those, the run of them that is wide and asks for the least swerving
  const gapsAt = (i) => { const cuts = [[-R[i], -R[i]], [L[i], L[i]]]; for (const p of near[i]) { const dx = p.x - x[i], dz = p.z - z[i], along = Math.abs(-dx * nz[i] + dz * nx[i]), r = p.r + 2.2; if (along > r) continue; const h = Math.sqrt(r * r - along * along), q = dx * nx[i] + dz * nz[i]; cuts.push([q - h, q + h]); } cuts.sort((a, b) => a[0] - b[0]); const out = []; let end = cuts[0][1]; for (const c of cuts.slice(1)) { if (c[0] - end > 7) out.push([end, c[0]]); end = Math.max(end, c[1]); } return out.length ? out : [[-R[i], L[i]]]; };
  // first roughly, on a lattice: a way through it all that swerves least (twice round, so that it closes); then between what stands either side of that
  const G = Array.from({ length: n }, (_, i) => gapsAt(i)), W = Array.from({ length: 35 }, (_, e) => (e - 17) * 2), own = G.map((g) => W.map((v) => { let c = 1e5; for (const [p, q] of g) { const room = Math.min(v - p, q - v); if (room > 3) c = Math.min(c, room > 9 ? 0 : (9 - room) ** 2 * 0.06); } return c; })), cost = [own[0].slice()], from = [[]];
  for (let q = 1; q < 2 * n; q++) { cost[q] = []; from[q] = []; for (let e = 0; e < 35; e++) { let best = 1e18, k = e; for (let f = Math.max(0, e - 3); f <= Math.min(34, e + 3); f++) { const c = cost[q - 1][f] + (e - f) ** 2 * 1.2 + Math.abs(e - f) * 0.15; if (c < best) { best = c; k = f; } } cost[q][e] = best + own[q % n][e]; from[q][e] = k; } }
  { let e = cost[2 * n - 1].indexOf(Math.min(...cost[2 * n - 1])); for (let q = 2 * n - 1; q > 0; q--) { const i = q % n; if (q < n + n / 2 && q >= n / 2) { const v = W[e], g = G[i].find(([p, r]) => v > p && v < r) || [-R[i], L[i]]; lo[i] = g[0] + Math.min(M, (g[1] - g[0]) * 0.4); hi[i] = g[1] - Math.min(M, (g[1] - g[0]) * 0.4); w[i] = clamp(v, lo[i], hi[i]); } e = from[q][e]; } }
  // it bends as little as it can: how a line w metres off a middle that bends by k does is k / (1 − k w) + w″
  const ds = C.ds, D = 1 / (ds * ds), yaw = Float64Array.from(x, (_, i) => Math.atan2(x[at(i + 1)] - x[at(i - 1)], z[at(i + 1)] - z[at(i - 1)])), turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), k0 = Float64Array.from(x, (_, i) => turn(yaw[at(i + 2)], yaw[at(i - 2)]) / (4 * ds)), k = Float64Array.from(k0, (v, i) => (k0[at(i - 1)] + 2 * v + k0[at(i + 1)]) / 4);
  const f = (i) => k[i] / Math.max(0.2, 1 - k[i] * w[i]) + (w[at(i - 1)] - 2 * w[i] + w[at(i + 1)]) * D;
  for (let t = 0; t < 120000; t++) for (let q = 0; q < n; q++) { const i = t & 1 ? n - 1 - q : q, a = at(i - 1), b = at(i + 1), J = (k[i] / Math.max(0.2, 1 - k[i] * w[i])) ** 2 - 2 * D, g = f(a) * D + f(i) * J + f(b) * D, h = 2 * D * D + J * J; w[i] = clamp(w[i] - (g / h) * 1.4, lo[i], hi[i]); }
  return w;
}
