// The courses of ECHO RACER (에코 레이서의 경주로): each a ring of some kilometres laid over its land. What is where along it is measured
// once (tools/racer-course-bake.mjs → courseData.js for the other side's, tools/racer-map-bake.mjs → …Data.js for the rest); the height of the
// ground is the land's own. No three.js here: the same numbers drive the racers, the crew that races you, the map and the tests.
//
// Along it a place is s (metres from the line) and w (metres to the left of the middle). Everything is kept sample by sample,
// a few metres apart, and read between them. Nothing about one course is known outside of it: whoever moves on it is given it.
import * as OTHER from './courseData.js';
import * as OTHER_LINE from './courseLine.js';
import * as MEADOW from './meadowData.js';
import * as MEADOW_LINE from './meadowLine.js';
import { heightAt } from '../other/land.js';
import { HOME, mapOf } from './maps.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** what each is made of: d: as it was measured; line: as it was set out by hand; the ground is felt at cols places across, col metres
 *  apart, and its height there is rise(i, w, x, z); wet(i): is it water one goes over there; slip: how often the crew misjudges what stands on it (1: as on the first) */
const KINDS = {
  other: { d: OTHER, line: OTHER_LINE, cols: 9, col: 9, rise: (i, w, x, z) => Math.max(0, heightAt(x, z)), soft: true, slip: 1 },
  meadow: { d: MEADOW, line: MEADOW_LINE, cols: 11, col: 8, rise: (i, w) => MEADOW.Y[i] - w * MEADOW.BANK[i], wet: (i) => MEADOW.WET[i] === 1, slip: MEADOW_LINE.SLIP },
};

/** only its shape, for a small picture of it: { n, x, z } */
export const outline = (id) => { const { N, X, Z } = KINDS[mapOf(id).id].d; return { n: N, x: X, z: Z }; };

const made = new Map();
/** the course of a map (maps.js), made the first time it is asked for (some tens of ms) */
export function course(id = HOME) { const k = mapOf(id).id; if (!made.has(k)) made.set(k, make(k, KINDS[k])); return made.get(k); }

function make(id, K) {
  const { N, STEP, X, Z, LEFT, RIGHT, POSTS, LINE } = K.d, LEN = N * STEP, COLS = K.cols, COL = K.col, MID = (COLS - 1) / 2, sectors = K.line.SECTORS;
  const n = N, F = () => new Float64Array(n), nx = F(), nz = F(), yaw = F(), k = F(), ground = new Float32Array(n * COLS), at = (i) => (i % n + n) % n;
  for (let i = 0; i < n; i++) { const a = at(i + 1), b = at(i - 1), dx = X[a] - X[b], dz = Z[a] - Z[b], l = Math.hypot(dx, dz); nx[i] = dz / l; nz[i] = -dx / l; yaw[i] = Math.atan2(dx, dz); }
  for (let i = 0; i < n; i++) k[i] = wrapA(yaw[at(i + 2)] - yaw[at(i - 2)]) / (4 * STEP); // (> 0: to the left)
  for (let i = 0; i < n; i++) for (let c = 0; c < COLS; c++) { const w = clamp((c - MID) * COL, -RIGHT[i], LEFT[i]); ground[i * COLS + c] = K.rise(i, w, X[i] + nx[i] * w, Z[i] + nz[i] * w); }
  // a little smoothed along: a racer at 600 km/h does not feel each ripple of the sand
  if (K.soft) { const g = ground.slice(); for (let i = 0; i < n; i++) for (let c = 0; c < COLS; c++) { const a = g[i * COLS + c], m = (g[at(i - 1) * COLS + c] + 2 * a + g[at(i + 1) * COLS + c]) / 4; ground[i * COLS + c] = Math.max(a - 0.6, m); } }
  const posts = []; for (let i = 0; i < POSTS.length; i += 4) posts.push({ x: POSTS[i], z: POSTS[i + 1], r: POSTS[i + 2], what: POSTS[i + 3] });
  const near = Array.from({ length: n }, () => []); // the things standing by each sample
  for (const p of posts) { let b = 1e18, j = 0; for (let i = 0; i < n; i++) { const d = (X[i] - p.x) ** 2 + (Z[i] - p.z) ** 2; if (d < b) { b = d; j = i; } } p.i = j; p.w = (p.x - X[j]) * nx[j] + (p.z - Z[j]) * nz[j]; const reach = Math.ceil((p.r + 12) / STEP) + 1; for (let e = -reach; e <= reach; e++) near[at(j + e)].push(p); }

  const C = {
    id, n, step: STEP, len: LEN, slip: K.slip, look: K.line.LOOK || {}, sectors, x: X, z: Z, nx, nz, yaw, k, L: LEFT, R: RIGHT, posts, near, ground, at,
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
      const u = ((s / STEP) % n + n) % n, a = Math.floor(u) % n, f = u - Math.floor(u), b = at(a + 1), v = clamp(w / COL + MID, 0, COLS - 1.001), c = Math.floor(v), g = v - c;
      const p = ground[a * COLS + c] * (1 - g) + ground[a * COLS + c + 1] * g, q = ground[b * COLS + c] * (1 - g) + ground[b * COLS + c + 1] * g; return p + (q - p) * f;
    },
    /** is it water one goes over there */
    wetAt: K.wet ? (s) => K.wet(Math.floor(((s / STEP) % n + n) % n) % n) : (s, w) => C.groundAt(s, w) < 0.3,
    /** which of its stretches s lies in */
    sectorAt(s) { let k = 0; while (k + 1 < sectors.length && sectors[k + 1].at <= s) k++; return k; },
    /** how far place a is ahead of place b, the short way round (m) */
    ahead(a, b) { let d = (a - b) % LEN; if (d > LEN / 2) d -= LEN; if (d < -LEN / 2) d += LEN; return d; },
    left: (i, f) => LEFT[i] + (LEFT[at(i + 1)] - LEFT[i]) * f, right: (i, f) => RIGHT[i] + (RIGHT[at(i + 1)] - RIGHT[i]) * f,
  };
  C.line = { w: LINE, k: bends(C, LINE) }; Object.assign(C, furnish(C, K.line));
  return C;
}

/** how the quick way round bends at each sample (1/m; > 0: to the left) */
export function bends(C, w) {
  const { n, x, z, nx, nz, at } = C, px = (i) => x[at(i)] + nx[at(i)] * w[at(i)], pz = (i) => z[at(i)] + nz[at(i)] * w[at(i)], k = new Float64Array(n);
  for (let i = 0; i < n; i++) { const e = 3, ax = px(i) - px(i - e), az = pz(i) - pz(i - e), bx = px(i + e) - px(i), bz = pz(i + e) - pz(i); k[i] = Math.atan2(az * bx - ax * bz, ax * bx + az * bz) / ((Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2); }
  return Float64Array.from(k, (v, i) => (k[at(i - 2)] + 2 * k[at(i - 1)] + 3 * v + 2 * k[at(i + 1)] + k[at(i + 2)]) / 9);
}

/** what the crew has put on it: strips that fling you on (pads), cells of cold light that cool an engine and mend a hull, and gates */
function furnish(C, { PADS, CELLS, GATES }) {
  const { line, step, at } = C, on = (s, off = 0) => { const i = at(Math.round(s / step)); return clamp(line.w[i] + off, -C.R[i] + 5, C.L[i] - 5); }, cells = [];
  for (const [s, off, m = 5] of CELLS) for (let k = 0; k < m; k++) cells.push({ s: s + k * 15, w: on(s + k * 15, off), g: cells.length });
  return { pads: PADS.map(([s, off]) => ({ s, w: on(s, off) })), cells, gates: GATES.map((s) => ({ s: s % C.len })) };
}

/** the places on the grid, k from 0 (the front): two and two, behind the line */
export const gridPlace = (k) => ({ s: -14 - Math.floor(k / 2) * 13 - (k % 2) * 6, w: (k % 2 ? -1 : 1) * 7 });
