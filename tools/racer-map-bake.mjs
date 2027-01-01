// Lays the way of a map into its land (맵 코스 굽기): from the line set out by hand (src/racer/<map>Line.js) and the land it runs over
// (src/racer/<map>Land.js) to src/racer/<map>Data.js: where the middle of the way runs, how wide it is, how high it lies and how it banks,
// and the quick way round.   node tools/racer-map-bake.mjs meadow
import { writeFileSync } from 'node:fs';
globalThis.matchMedia ??= () => ({ matches: false }); globalThis.document ??= { addEventListener() {}, hidden: false }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { closedLine } = await import('../src/racer/spline.js'); const { ease } = await import('../src/racer/way.js');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const id = process.argv[2], L_ = await import(`../src/racer/${id}Line.js`), { DS, HALF, BEND, CTRL, LIE, JUMPS = [], ROCKS = [] } = L_, land = await import(`../src/racer/${id}Land.js`);
/* the line, its bends eased till none is tighter than it may be */
let c = closedLine(CTRL.map((p) => [p[0], p[1], p[2] || HALF]), DS, 1);
for (let r = 0; r < 300; r++) { const n = c.n, X = c.x, Z = c.z, k = new Float64Array(n); let any = false; for (let i = 0; i < n; i++) { const a = (i + n - 3) % n, b = (i + 3) % n; k[i] = Math.abs(wrap(Math.atan2(X[b] - X[i], Z[b] - Z[i]) - Math.atan2(X[i] - X[a], Z[i] - Z[a]))) / (3 * c.ds); } const p = Array.from(X, (v, i) => { let t = 0; for (let e = -6; e <= 6; e++) t = Math.max(t, k[(i + e + n) % n]); const q = t > 1 / BEND; any ||= q; return q ? [v + (X[(i + 1) % n] + X[(i + n - 1) % n] - 2 * v) * 0.3, Z[i] + (Z[(i + 1) % n] + Z[(i + n - 1) % n] - 2 * Z[i]) * 0.3, c.more[0][i]] : [v, Z[i], c.more[0][i]]; }); if (!any) break; c = closedLine(p, DS, 1); }
const n = c.n, step = c.ds, X = c.x, Z = c.z, F = () => new Float64Array(n), at = (i) => ((i % n) + n) % n, nx = F(), nz = F(), yaw = F(), k = F(), W = c.more[0], Y = F(), BANK = F();
for (let i = 0; i < n; i++) { const a = at(i + 1), b = at(i - 1), dx = X[a] - X[b], dz = Z[a] - Z[b], l = Math.hypot(dx, dz); nx[i] = dz / l; nz[i] = -dx / l; yaw[i] = Math.atan2(dx, dz); }
for (let i = 0; i < n; i++) k[i] = wrap(yaw[at(i + 2)] - yaw[at(i - 2)]) / (4 * step);
const find = (x, z) => { let b = 1e18, j = 0; for (let i = 0; i < n; i++) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < b) { b = d; j = i; } } return j; };
/* how high it lies: the land's own height, smoothed along it; never steeper than it may be; and what was built on it */
const flat = (i) => (land.flatAt ? land.flatAt(X[i], Z[i]) : null), raw = Float64Array.from(X, (v, i) => { let s = 0; for (const w of [-16, 0, 16]) s += Math.max(0, land.lie(v + nx[i] * w, Z[i] + nz[i] * w).h); return s / 3; }), m = Math.round((LIE.smooth * 2.4) / step);
for (let i = 0; i < n; i++) { let s = 0, t = 0; for (let e = -m; e <= m; e++) { const g = Math.exp(-0.5 * ((e * step) / LIE.smooth) ** 2); s += raw[at(i + e)] * g; t += g; } Y[i] = s / t; }
const pin = Float64Array.from(X, (v, i) => { const q = flat(i); return q ? q[1] : 0; }); for (let i = 0; i < n; i++) { const q = flat(i); if (q) Y[i] += (q[0] - Y[i]) * q[1]; }
for (let r = 0; r < 6000; r++) { let any = 0; for (let i = 0; i < n; i++) { const b = at(i + 1), d = Y[b] - Y[i], o = LIE.slope * step; if (Math.abs(d) > o + 1e-4) { const e = (Math.abs(d) - o) * Math.sign(d), a = (1 - pin[i]) + 1e-3, q = (1 - pin[b]) + 1e-3; Y[i] += (e * a) / (a + q); Y[b] -= (e * q) / (a + q); any = 1; } } if (!any) break; }
for (let i = 0; i < n; i++) Y[i] = Math.max(0, Y[i]);
{ let s = 0; for (const [x, z, up, len, drop] of JUMPS) { const j = find(x, z), a = Math.round(len / step), b = Math.round(150 / step), f = Y[j]; for (let e = -a; e <= 0; e++) { const u = (e + a) / a; Y[at(j + e)] += up * u * u * (1.6 - 0.6 * u); } for (let e = 1; e < b; e++) { const u = e / b, y = Y[at(j + e)]; Y[at(j + e)] = Math.max(0, Math.min(y, f) + (y - Math.min(y, f)) * ease(0.35, 1, u) - Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.1)) * drop); } s++; } void s; }
const wet = Array.from(X, (v, i) => (flat(i)?.[1] > 0.999 ? 1 : 0)); // (the mirror: water a hand deep)
{ const b = F(); for (let i = 0; i < n; i++) { let s = 0; for (let e = -3; e <= 3; e++) s += k[at(i + e)]; b[i] = clamp(s, -0.1, 0.1) * (1 - pin[i]); } for (let i = 0; i < n; i++) BANK[i] = (b[at(i - 2)] + b[at(i - 1)] * 2 + b[i] * 3 + b[at(i + 1)] * 2 + b[at(i + 2)]) / 9; }
const posts = ROCKS.map(([x, z, side, r, what = 1]) => { const i = find(x, z), w = side * (W[i] - r - 1); return [X[i] + nx[i] * w, Z[i] + nz[i] * w, r, what]; });
/* and the quick way round */
const { racingLine } = await import('./racer-land.mjs'), near = Array.from({ length: n }, () => []); for (const [x, z, r] of posts) { const j = find(x, z), e0 = Math.ceil((r + 12) / step) + 1; for (let e = -e0; e <= e0; e++) near[at(j + e)].push({ x, z, r }); }
const line = racingLine({ n, ds: step, x: X, z: Z, nx, nz, k, L: W, R: W, at, near }), r1 = (a, d = 2) => `[${Array.from(a, (v) => +v.toFixed(d)).join(',')}]`;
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
`);
console.log(`${id}: ${n} × ${step.toFixed(3)} m = ${((n * step) / 1000).toFixed(2)} km, height ${Math.min(...Y).toFixed(0)} … ${Math.max(...Y).toFixed(0)} m, ${wet.reduce((a, b) => a + b, 0) * 8} m of water, tightest ${(1 / Math.max(...k.map(Math.abs))).toFixed(0)} m`);
