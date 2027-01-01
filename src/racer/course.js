// The course of ECHO RACER (에코 레이서의 경주로): a ring of 7.7 km laid over the land of the other side as it lies. What is where
// along it is measured once (tools/racer-course-bake.mjs → courseData.js); the height of the ground is the land's own. No
// three.js here: the same numbers drive the racers, the crew that races you, the map and the tests.
//
// Along it a place is s (metres from the line) and w (metres to the left of the middle). Everything is kept sample by sample,
// STEP metres apart, and read between them.
import { N, STEP, X, Z, LEFT, RIGHT, POSTS, LINE } from './courseData.js';
import { heightAt } from '../other/land.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const LEN = N * STEP;
const COLS = 9, COL = 9; // the ground is felt at so many places across, so many metres apart
/** the stretches of it, by where they begin (m), as the board names them */
export const SECTORS = [
  { at: 0, name: 'LENS STRAIGHT' }, { at: 200, name: 'GLOWCAP RUN' }, { at: 430, name: 'TEAL BAY' }, { at: 1290, name: 'BENT STONE' }, { at: 1470, name: 'DUNE SEA' },
  { at: 2230, name: 'ECHO GORGE' }, { at: 3380, name: 'THE KNUCKLE' }, { at: 3560, name: 'NORTH CUT' }, { at: 4260, name: 'THE NEEDLE' }, { at: 4680, name: 'FAR DUNES' },
  { at: 5280, name: 'LANTERN WOOD' }, { at: 5560, name: 'BROKEN CROWNS' }, { at: 6290, name: 'GREAT CAPS' }, { at: 6460, name: 'LENS LOOP' }, { at: 7440, name: 'LONG ARCH' },
];
export const sectorAt = (s) => { let k = 0; while (k + 1 < SECTORS.length && SECTORS[k + 1].at <= s) k++; return k; };

let made = null;
/** made the first time it is asked for (some tens of ms) */
export function course() {
  if (made) return made;
  const n = N, F = () => new Float64Array(n), nx = F(), nz = F(), yaw = F(), k = F(), ground = new Float32Array(n * COLS), at = (i) => (i % n + n) % n;
  for (let i = 0; i < n; i++) { const a = at(i + 1), b = at(i - 1), dx = X[a] - X[b], dz = Z[a] - Z[b], l = Math.hypot(dx, dz); nx[i] = dz / l; nz[i] = -dx / l; yaw[i] = Math.atan2(dx, dz); }
  for (let i = 0; i < n; i++) k[i] = wrapA(yaw[at(i + 2)] - yaw[at(i - 2)]) / (4 * STEP); // (> 0: to the left)
  for (let i = 0; i < n; i++) for (let c = 0; c < COLS; c++) { const w = clamp((c - 4) * COL, -RIGHT[i], LEFT[i]); ground[i * COLS + c] = Math.max(0, heightAt(X[i] + nx[i] * w, Z[i] + nz[i] * w)); }
  // a little smoothed along: a racer at 600 km/h does not feel each ripple of the sand
  { const g = ground.slice(); for (let i = 0; i < n; i++) for (let c = 0; c < COLS; c++) { const a = g[i * COLS + c], m = (g[at(i - 1) * COLS + c] + 2 * a + g[at(i + 1) * COLS + c]) / 4; ground[i * COLS + c] = Math.max(a - 0.6, m); } }
  const posts = []; for (let i = 0; i < POSTS.length; i += 4) posts.push({ x: POSTS[i], z: POSTS[i + 1], r: POSTS[i + 2], what: POSTS[i + 3] });
  const near = Array.from({ length: n }, () => []); // the things standing by each sample
  for (const p of posts) { let b = 1e18, j = 0; for (let i = 0; i < n; i++) { const d = (X[i] - p.x) ** 2 + (Z[i] - p.z) ** 2; if (d < b) { b = d; j = i; } } p.i = j; p.w = (p.x - X[j]) * nx[j] + (p.z - Z[j]) * nz[j]; const reach = Math.ceil((p.r + 12) / STEP) + 1; for (let e = -reach; e <= reach; e++) near[at(j + e)].push(p); }

  const C = {
    n, step: STEP, len: LEN, x: X, z: Z, nx, nz, yaw, k, L: LEFT, R: RIGHT, posts, near, ground, at,
    /** where (x, z) is, looked for from sample i on: into out { i, f, s, w, yaw } */
    locate(x, z, i, out) {
      let best = Infinity, j = i;
      for (let e = -6; e <= 10; e++) { const q = at(i + e), d = (X[q] - x) ** 2 + (Z[q] - z) ** 2; if (d < best) { best = d; j = q; } }
      const t = ((x - X[j]) * nz[j] * -1 + (z - Z[j]) * nx[j]) / STEP; let a = j, f = t; if (f < 0) { a = at(j - 1); f += 1; } f = clamp(f, 0, 1); // (along: (−nz, nx))
      const b = at(a + 1), ux = nx[a] + (nx[b] - nx[a]) * f, uz = nz[a] + (nz[b] - nz[a]) * f, cx = X[a] + (X[b] - X[a]) * f, cz = Z[a] + (Z[b] - Z[a]) * f, l = Math.hypot(ux, uz);
      out.i = a; out.f = f; out.s = (a + f) * STEP; out.w = ((x - cx) * ux + (z - cz) * uz) / l; out.nx = ux / l; out.nz = uz / l; out.yaw = Math.atan2(-uz, ux); return out;
    },
    /** anywhere: the nearest sample (when nothing is known of where one was) */
    find(x, z) { let b = Infinity, j = 0; for (let i = 0; i < n; i++) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < b) { b = d; j = i; } } return j; },
    /** a place on it: { x, z, yaw } */
    place(s, w = 0, out = {}) { const u = ((s / STEP) % n + n) % n, a = Math.floor(u) % n, f = u - Math.floor(u), b = at(a + 1), ux = nx[a] + (nx[b] - nx[a]) * f, uz = nz[a] + (nz[b] - nz[a]) * f, l = Math.hypot(ux, uz); out.x = X[a] + (X[b] - X[a]) * f + (ux / l) * w; out.z = Z[a] + (Z[b] - Z[a]) * f + (uz / l) * w; out.yaw = Math.atan2(-uz, ux); out.i = a; out.f = f; return out; },
    /** how high the ground lies at s, w */
    groundAt(s, w) {
      const u = ((s / STEP) % n + n) % n, a = Math.floor(u) % n, f = u - Math.floor(u), b = at(a + 1), v = clamp(w / COL + 4, 0, COLS - 1.001), c = Math.floor(v), g = v - c;
      const p = ground[a * COLS + c] * (1 - g) + ground[a * COLS + c + 1] * g, q = ground[b * COLS + c] * (1 - g) + ground[b * COLS + c + 1] * g; return p + (q - p) * f;
    },
    left: (i, f) => LEFT[i] + (LEFT[at(i + 1)] - LEFT[i]) * f, right: (i, f) => RIGHT[i] + (RIGHT[at(i + 1)] - RIGHT[i]) * f,
  };
  C.line = { w: LINE, k: bends(C, LINE) }; Object.assign(C, furnish(C));
  return (made = C);
}

/** how the quick way round bends at each sample (1/m; > 0: to the left) */
export function bends(C, w) {
  const { n, x, z, nx, nz, at } = C, px = (i) => x[at(i)] + nx[at(i)] * w[at(i)], pz = (i) => z[at(i)] + nz[at(i)] * w[at(i)], k = new Float64Array(n);
  for (let i = 0; i < n; i++) { const e = 3, ax = px(i) - px(i - e), az = pz(i) - pz(i - e), bx = px(i + e) - px(i), bz = pz(i + e) - pz(i); k[i] = Math.atan2(az * bx - ax * bz, ax * bx + az * bz) / ((Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2); }
  return Float64Array.from(k, (v, i) => (k[at(i - 2)] + 2 * k[at(i - 1)] + 3 * v + 2 * k[at(i + 1)] + k[at(i + 2)]) / 9);
}

/** what the crew has put on it: strips that fling you on (pads), cells of cold light that cool an engine and mend a hull, and gates */
function furnish(C) {
  const { line, step, at, n } = C, on = (s, off = 0) => { const i = at(Math.round(s / step)); return clamp(line.w[i] + off, -C.R[i] + 5, C.L[i] - 5); }, pads = [], cells = [], gates = [];
  for (const [s, off] of [[110, 0], [520, 6], [1010, -5], [1560, 8], [1760, -8], [2030, 0], [2720, 0], [3120, 3], [3620, 0], [4180, 0], [4730, 0], [4960, 9], [5190, -9], [5660, 0], [6870, 0], [7620, 0], [7760, 0]]) pads.push({ s, w: on(s, off) });
  const row = (s, off, m = 5, gap = 15) => { for (let k = 0; k < m; k++) cells.push({ s: s + k * gap, w: on(s + k * gap, off), g: cells.length }); };
  row(350, 0); row(780, -7); row(1210, 0, 4); row(1880, 10); row(2400, 0); row(2900, -6); row(3230, 4, 4); row(3830, 0, 4); row(4420, 0, 5); row(5060, -10); row(5480, 6, 4); row(5960, 0); row(6330, 0, 3); row(6720, 0); row(7090, 0, 4); row(7460, 0, 4);
  for (const s of [0, 440, 1290, 2240, 3130, 3570, 4270, 4690, 5570, 6300, 6880, 7450]) gates.push({ s: s % LEN });
  void n; return { pads, cells, gates };
}

/** the places on the grid, k from 0 (the front): two and two, behind the line */
export const gridPlace = (k) => ({ s: -14 - Math.floor(k / 2) * 13 - (k % 2) * 6, w: (k % 2 ? -1 : 1) * 7 });
/** a place's distance ahead of another, the short way round (m) */
export const ahead = (a, b) => { let d = (a - b) % LEN; if (d > LEN / 2) d -= LEN; if (d < -LEN / 2) d += LEN; return d; };
