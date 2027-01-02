// Lays the way of a map into its land (맵 코스 굽기): from the line set out by hand (src/racer/<map>Line.js) and the land it runs over
// (src/racer/<map>Land.js) to src/racer/<map>Data.js: where the middle of the way runs, how wide it is, how high it lies and how it banks,
// what stands on it and what parts it, and the quick way round.   node tools/racer-map-bake.mjs meadow|swell|tide|red|canopy|cinder
import { writeFileSync } from 'node:fs';
globalThis.matchMedia ??= () => ({ matches: false }); globalThis.document ??= { addEventListener() {}, hidden: false }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { closedLine } = await import('../src/racer/spline.js'); const { ease } = await import('../src/racer/way.js');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const id = process.argv[2], L_ = await import(`../src/racer/${id}Line.js`), { DS, HALF, WIDE = 0, BEND, CTRL, LIE, JUMPS = [], ROCKS = [], EDGE = 1, ISLES = [], JETS = [], LIFT = null, DROP = null } = L_, land = await import(`../src/racer/${id}Land.js`);
/* the line, its bends eased till none is tighter than it may be */
let c = closedLine(CTRL.map((p) => [p[0], p[1], (p[2] || HALF) + WIDE]), DS, 1);
for (let r = 0; r < 300; r++) { const n = c.n, X = c.x, Z = c.z, k = new Float64Array(n); let any = false; for (let i = 0; i < n; i++) { const a = (i + n - 3) % n, b = (i + 3) % n; k[i] = Math.abs(wrap(Math.atan2(X[b] - X[i], Z[b] - Z[i]) - Math.atan2(X[i] - X[a], Z[i] - Z[a]))) / (3 * c.ds); } const p = Array.from(X, (v, i) => { let t = 0; for (let e = -6; e <= 6; e++) t = Math.max(t, k[(i + e + n) % n]); const q = t > 1 / BEND; any ||= q; return q ? [v + (X[(i + 1) % n] + X[(i + n - 1) % n] - 2 * v) * 0.3, Z[i] + (Z[(i + 1) % n] + Z[(i + n - 1) % n] - 2 * Z[i]) * 0.3, c.more[0][i]] : [v, Z[i], c.more[0][i]]; }); if (!any) break; c = closedLine(p, DS, 1); }
const n = c.n, step = c.ds, X = c.x, Z = c.z, F = () => new Float64Array(n), at = (i) => ((i % n) + n) % n, nx = F(), nz = F(), yaw = F(), k = F(), W = c.more[0], Y = F(), BANK = F();
for (let i = 0; i < n; i++) { const a = at(i + 1), b = at(i - 1), dx = X[a] - X[b], dz = Z[a] - Z[b], l = Math.hypot(dx, dz); nx[i] = dz / l; nz[i] = -dx / l; yaw[i] = Math.atan2(dx, dz); }
for (let i = 0; i < n; i++) k[i] = wrap(yaw[at(i + 2)] - yaw[at(i - 2)]) / (4 * step);
const find = (x, z) => { let b = 1e18, j = 0; for (let i = 0; i < n; i++) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < b) { b = d; j = i; } } return j; };
/* how high it lies: the land's own height, smoothed along it; never steeper than it may be; and what was built on it */
const flat = (i) => (land.flatAt ? land.flatAt(X[i], Z[i]) : null), raw = Float64Array.from(X, (v, i) => { let s = 0; for (const w of [-16, 0, 16]) s += Math.max(0, land.lie(v + nx[i] * w, Z[i] + nz[i] * w).h); return s / 3; }), m = Math.round((LIE.smooth * 2.4) / step);
for (let i = 0; i < n; i++) { let s = 0, t = 0; for (let e = -m; e <= m; e++) { const g = Math.exp(-0.5 * ((e * step) / LIE.smooth) ** 2); s += raw[at(i + e)] * g; t += g; } Y[i] = s / t; }
if (LIE.cap) for (let i = 0; i < n; i++) Y[i] = Math.min(Y[i], LIE.cap);
if (LIFT) { const q = LIFT.map(([a, b, h]) => [find(a, b), h]); for (let j = 1; j < q.length; j++) { const h0 = j === 1 ? Y[q[0][0]] : q[j - 1][1]; for (let i = q[j - 1][0]; i <= q[j][0]; i++) Y[i] = Math.max(0, h0 + (q[j][1] - h0) * ease(0, 1, (i - q[j - 1][0]) / (q[j][0] - q[j - 1][0]))); } const e = q[q.length - 1][0]; for (let i = e + 1; i < e + 14; i++) Y[i] = Math.min(Y[i], 0); }
const off = DROP ? find(...DROP) : -9;
const pin = Float64Array.from(X, (v, i) => { const q = flat(i); return q ? q[1] : 0; }); for (let i = 0; i < n; i++) { const q = flat(i); if (q) Y[i] += (q[0] - Y[i]) * q[1]; }
for (let r = 0; r < 6000; r++) { let any = 0; for (let i = 0; i < n; i++) { const b = at(i + 1), d = Y[b] - Y[i], o = LIE.slope * step; if (Math.abs(d) > o + 1e-4 && Math.abs(i - off) > 1) { const e = (Math.abs(d) - o) * Math.sign(d), a = (1 - pin[i]) + 1e-3, q = (1 - pin[b]) + 1e-3; Y[i] += (e * a) / (a + q); Y[b] -= (e * q) / (a + q); any = 1; } } if (!any) break; }
for (let i = 0; i < n; i++) Y[i] = Math.max(0, Y[i]);
const sea = Array.from(X, (v, i) => (!land.flatAt && Y[i] < 0.6 && land.lie(v, Z[i]).h < 0.2 ? 1 : 0)); for (let i = 0; i < n; i++) if (sea[i]) Y[i] = 0;
{ let s = 0; for (const [x, z, up, len, drop] of JUMPS) { const j = find(x, z), a = Math.round(len / step), b = Math.round(150 / step), f = Y[j]; for (let e = -a; e <= 0; e++) { const u = (e + a) / a; Y[at(j + e)] += up * u * u * (1.6 - 0.6 * u); } if (drop < 20) for (let e = 1; e < b; e++) { const u = e / b, y = Y[at(j + e)]; Y[at(j + e)] = Math.max(0, Math.min(y, f) + (y - Math.min(y, f)) * ease(0.35, 1, u) - Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.1)) * drop); } s++; } void s; }
const wet = Array.from(X, (v, i) => (flat(i)?.[1] > 0.999 || sea[i] ? 1 : 0)); // (the mirror: water a hand deep)
{ const b = F(); for (let i = 0; i < n; i++) { let s = 0; for (let e = -3; e <= 3; e++) s += k[at(i + e)]; b[i] = clamp(s, -0.1, 0.1) * (1 - pin[i]) * (wet[i] ? 0 : 1); } for (let i = 0; i < n; i++) BANK[i] = (b[at(i - 2)] + b[at(i - 1)] * 2 + b[i] * 3 + b[at(i + 1)] * 2 + b[at(i + 2)]) / 9; }
const posts = ROCKS.map(([x, z, side, r, what = 1]) => { const i = find(x, z), w = side * Math.min(W[i] - r - 1, Math.max(8, W[i] * EDGE)); return [X[i] + nx[i] * w, Z[i] + nz[i] * w, r, what]; });
/* what parts it: an island of so many samples, pointed at both ends; and the vents */
const isles = ISLES.map((q) => { const a = find(...q.from), b = find(...q.to); return [a, at(b - a), q.lo, q.hi, q.main, q.high || 0]; }), jets = JETS.map(([x, z, w, ph]) => [find(x, z) * step, w, ph]);
/* and the quick way round */
const { racingLine } = await import('./racer-land.mjs'), near = Array.from({ length: n }, () => []); for (const [x, z, r] of posts) { const j = find(x, z), e0 = Math.ceil((r + 12) / step) + 1; for (let e = -e0; e <= e0; e++) near[at(j + e)].push({ x, z, r }); }
const Lq = Float64Array.from(W), Rq = Float64Array.from(W); for (const [a, m, lo, hi, main] of isles) for (let e = 0; e <= m; e++) { const g = Math.sin((Math.PI * e) / m) ** 0.5, mid = (lo + hi) / 2, h = ((hi - lo) / 2) * g, i = at(a + e); if (h > 1) { if (main > 0) Rq[i] = Math.min(Rq[i], -(mid + h)); else Lq[i] = Math.min(Lq[i], mid - h); } } // (past an island, by the side that is quicker)
const line = racingLine({ n, ds: step, x: X, z: Z, nx, nz, k, L: Lq, R: Rq, at, near }), r1 = (a, d = 2) => `[${Array.from(a, (v) => +v.toFixed(d)).join(',')}]`;
/* strips, cells and arches of light: where the line does not say, one after another round it, clear of whatever stands there */
const len = n * step, clear = (s, o) => { const i = at(Math.round(s / step)), q = isles.find(([a, m]) => at(i - a) <= m), w = clamp(line[i] + o, -W[i] + 5, W[i] - 5), x = X[i] + nx[i] * w, z = Z[i] + nz[i] * w; if (q) { const mid = (q[2] + q[3]) / 2, h = (q[3] - q[2]) / 2 + 5; if (Math.abs(w - mid) < h) return false; } return near[i].every((p) => Math.hypot(p.x - x, p.z - z) > p.r + 4) && !jets.some(([a, b]) => Math.abs(a - i * step) < 14 && Math.abs(b - w) < 12); };
let { PADS, CELLS, GATES } = L_;
if (!PADS) { PADS = []; CELLS = []; for (let q = 0; q < 16; q++) { const s = Math.round(((q + 0.45) / 16) * len); for (const o of [[0, 6, -5, 8, -8, 0, 3][q % 7], 0, 4, -4]) if (clear(s, o)) { PADS.push([s, o]); break; } } for (let q = 0; q < 15; q++) { const s = Math.round(((q + 0.95) / 15.4) * len); for (const o of [[0, -7, 6, 0, 8, -6][q % 6], 0, 5, -5]) if ([0, 1, 2, 3, 4].every((e) => clear(s + e * 15, o))) { CELLS.push([s, o]); break; } } GATES = Array.from({ length: 10 }, (_, q) => Math.round((q / 10) * len)); }
writeFileSync(new URL(`../src/racer/${id}Data.js`, import.meta.url), `// Written by tools/racer-map-bake.mjs from ${id}Line.js and the land: not by hand.
// Every STEP metres along: the middle (x, z), m to the left and to the right edge, how high it lies, how it banks (m down for each m to
// the left), whether it is water, and how far left of the middle the quick way round goes. POSTS: x, z, radius, what (0 springy, 1 and more hard), one after another.
export const N = ${n}, STEP = ${step};
export const X = ${r1(X)};
export const Z = ${r1(Z)};
export const LEFT = ${r1(W)};
export const RIGHT = LEFT;
export const Y = ${r1(Y)};
export const BANK = ${r1(BANK, 4)};
export const WET = [${wet.join(',')}];
export const LINE = ${r1(line)};
export const POSTS = ${r1(posts.flat())};
/** what parts it: [from which sample, how many on, from so far left of the middle, to so far, which side is quicker, how high that side climbs]; vents: [m along, m left of the middle, when in the beat] */
export const ISLES = ${JSON.stringify(isles)}, JETS = ${JSON.stringify(jets.map((q) => q.map((v) => +v.toFixed(1))))};
/** strips: [m along, m off the quick line]; rows of cells: the same; arches of light: m along */
export const PADS = ${JSON.stringify(PADS)}, CELLS = ${JSON.stringify(CELLS)}, GATES = ${JSON.stringify(GATES)};
`);
console.log(`${id}: ${n} × ${step.toFixed(3)} m = ${((n * step) / 1000).toFixed(2)} km, height ${Math.min(...Y).toFixed(0)} … ${Math.max(...Y).toFixed(0)} m, ${wet.reduce((a, b) => a + b, 0) * 8} m of water, tightest ${(1 / Math.max(...k.map(Math.abs))).toFixed(0)} m`);
