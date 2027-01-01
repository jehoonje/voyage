// Feels out the land along the line of ECHO RACER's course (src/racer/courseLine.js) and writes src/racer/courseData.js: how
// far either side of the middle the way is open, and the round things that stand in it (stems of great mushrooms, pinnacles,
// boulders, the feet of the arches). Run it again whenever the line, or the land of the other side, is changed:
//   node tools/racer-course-bake.mjs            (racer-test.mjs checks that what is written still fits the land)
import { writeFileSync } from 'node:fs';
import { feelOut, racingLine } from './racer-land.mjs';
const r = await feelOut();
{ const at = (i) => ((i % r.n) + r.n) % r.n, near = Array.from({ length: r.n }, () => []); // (what stands by each sample)
  for (const p of r.posts) { let b = 1e18, j = 0; for (let i = 0; i < r.n; i++) { const d = (r.x[i] - p.x) ** 2 + (r.z[i] - p.z) ** 2; if (d < b) { b = d; j = i; } } const m = Math.ceil((p.r + 12) / r.ds) + 1; for (let e = -m; e <= m; e++) near[at(j + e)].push(p); }
  r.line = racingLine({ ...r, at, near }); }
const num = (a, d = 1) => '[' + Array.from(a, (v) => String(Math.round(v * 10 ** d) / 10 ** d)).join(',') + ']';
writeFileSync(new URL('../src/racer/courseData.js', import.meta.url), `// Written by tools/racer-course-bake.mjs from courseLine.js and the land: not by hand.
export const N = ${r.n};
/** the middle of the way, x and z, a sample every ${r.ds.toFixed(4)} m */
export const STEP = ${r.ds};
export const X = ${num(r.x)};
export const Z = ${num(r.z)};
/** m open to the left and to the right of the middle, sample by sample */
export const LEFT = ${num(r.L)};
export const RIGHT = ${num(r.R)};
/** the quick way round: m to the left of the middle */
export const LINE = ${num(r.line, 2)};
/** what stands in the way: x, z, how thick (m), what it is (0 a mushroom, 1 rock, 2 crystal) */
export const POSTS = ${num(r.posts.flatMap((p) => [p.x, p.z, p.r, p.what]), 1)};
`);
console.log(`${r.n} samples, ${(r.len / 1000).toFixed(2)} km, ${r.posts.length} posts, narrowest ${Math.min(...Array.from(r.L, (l, i) => l + r.R[i])).toFixed(1)} m`);
