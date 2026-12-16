// The cliff kit (절벽 바위 조각): big pieces of rock to set into the land's cliffs — a block jutting out over its own
// shadow (an overhang), a flat-topped ledge, an upright pillar split by its joints, a stepped block, a wedge, a heap
// of broken rock. Each is shaped as a distance field (boxes and planes cut across them: crisp faces, chipped edges;
// a little ridged noise over all) and turned into a mesh by surface nets, here, once, as the game opens (no file
// to fetch). Placed by cliffRocks.js; they wear the ground's rock texture (terrainMaterial.js).
//
// Each piece's own space: y up, +z out of the cliff (the face you see), −z back into it (the part sunk into the
// slope); about two units across, its base at y = −1 or a little above.
import * as THREE from 'three';

const h3 = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function n3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let fx = x - i, fy = y - j, fz = z - k;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h3(i, j, k), h3(i + 1, j, k), fx), l(h3(i, j + 1, k), h3(i + 1, j + 1, k), fx), fy),
    l(l(h3(i, j, k + 1), h3(i + 1, j, k + 1), fx), l(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), fx), fy), fz) * 2 - 1;
}
const ridged = (x, y, z) => { let s = 0, a = 0.5, n = 0; for (let o = 0; o < 3; o++) { const r = 1 - Math.abs(n3(x, y, z)); s += a * r * r; n += a; a *= 0.5; x = x * 2.1 + 1.3; y *= 2.1; z = z * 2.1 - 2.7; } return s / n; };
const box = (x, y, z, bx, by, bz) => { const qx = Math.abs(x) - bx, qy = Math.abs(y) - by, qz = Math.abs(z) - bz; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0); };
const smin = (a, b, k) => { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h); };

/** a few planes cutting across a shape: its faces and chipped edges (seeded, so each piece keeps its own) */
function cuts(seed, n, near) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = h3(seed, i, 1) * Math.PI * 2, b = (h3(seed, i, 2) - 0.35) * 1.6;
    const nx = Math.cos(a) * Math.cos(b), ny = Math.sin(b), nz = Math.sin(a) * Math.cos(b);
    out.push([nx, ny, nz, near + h3(seed, i, 3) * 0.25]);
  }
  return out;
}
const cutBy = (d, x, y, z, cs) => { for (const c of cs) d = Math.max(d, x * c[0] + y * c[1] + z * c[2] - c[3]); return d; };

/** the pieces: their distance fields */
export const KIT = [
  { name: 'overhang', f: (() => { const cs = cuts(11, 7, 0.72); return (x, y, z) => {
    // a block wider at its top than its foot, leaning out: it overhangs its own shadow
    const w = 1 + 0.32 * (y + 0.2), d = box(x / w, y, z - y * 0.25, 0.95, 0.6, 0.85) * Math.min(1, w);
    return cutBy(d, x, y, z, cs);
  }; })() },
  { name: 'ledge', f: (() => { const cs = cuts(23, 6, 0.85); return (x, y, z) => {
    // a broad flat-topped shelf, thin, its top tilted back a little
    const d = box(x, y + z * 0.12 + 0.35, z, 1.05, 0.32, 0.9);
    return cutBy(d, x, y, z, cs);
  }; })() },
  { name: 'pillar', f: (() => { const cs = cuts(37, 5, 0.6); return (x, y, z) => {
    // an upright pillar, six-sided (a column of rock), a cleft down its middle
    let d = -1e9;
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; d = Math.max(d, x * Math.cos(a) + z * Math.sin(a) - 0.5 - 0.05 * Math.sin(i * 2.7)); }
    d = Math.max(d, Math.abs(y) - 1.05);
    d = Math.max(d, 0.07 - Math.hypot(x - 0.12, z * 0.2) + 0.02 * y); // (the cleft)
    return cutBy(d, x, y, z, cs);
  }; })() },
  { name: 'steps', f: (() => { const cs = cuts(53, 6, 0.8); return (x, y, z) => {
    // two blocks one on another, the upper set back: a ledge between them
    const a = box(x, y + 0.5, z, 1.0, 0.45, 0.85), b = box(x + 0.15, y - 0.35, z + 0.32, 0.82, 0.48, 0.6);
    return cutBy(Math.min(a, b), x, y, z, cs);
  }; })() },
  { name: 'wedge', f: (() => { const cs = cuts(71, 5, 0.75); return (x, y, z) => {
    // a block cut off by one long slanting face
    const d = Math.max(box(x, y, z, 0.95, 0.75, 0.8), (z * 0.8 + y * 0.6) - 0.35);
    return cutBy(d, x, y, z, cs);
  }; })() },
  { name: 'heap', f: (() => { const A = cuts(83, 5, 0.42), B = cuts(89, 5, 0.36), C = cuts(97, 5, 0.3); return (x, y, z) => {
    // broken rock heaped: three faceted lumps run together
    const a = cutBy(box(x + 0.35, y + 0.45, z, 0.5, 0.5, 0.5), x + 0.35, y + 0.45, z, A);
    const b = cutBy(box(x - 0.45, y + 0.55, z + 0.15, 0.42, 0.4, 0.42), x - 0.45, y + 0.55, z + 0.15, B);
    const c = cutBy(box(x, y - 0.05, z - 0.15, 0.36, 0.36, 0.36), x, y - 0.05, z - 0.15, C);
    return smin(smin(a, b, 0.1), c, 0.1);
  }; })() },
];

/** the piece's whole field: its shape, roughened (ridged knobs, a finer grain) */
function field(k) {
  const f = KIT[k].f, o = k * 17.3;
  return (x, y, z) => f(x, y, z) - (ridged(x * 1.6 + o, y * 1.6, z * 1.6) - 0.45) * 0.09 - n3(x * 5 + o, y * 5, z * 5) * 0.018;
}

/**
 * The mesh of kit piece k (surface nets over a grid of N cells a side across [-1.4, 1.4]): one vertex to each cell
 * the surface passes through (where the edges' crossings average), a quad to each crossed edge. Normals from the
 * field itself (smooth, true to the shape); a little darker low down and in the hollows (vertex colours).
 */
export function kitGeometry(k, N = 30) {
  const F = field(k), L = 1.4, S = (2 * L) / N, M = N + 1;
  const v = new Float32Array(M * M * M);
  for (let k3 = 0; k3 < M; k3++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) v[(k3 * M + j) * M + i] = F(-L + i * S, -L + j * S, -L + k3 * S);
  const at = (i, j, kk) => v[(kk * M + j) * M + i];
  const idx = new Int32Array(N * N * N).fill(-1), pos = [];
  const E = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]];
  for (let kk = 0; kk < N; kk++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0;
    for (const e of E) {
      const a = at(i + e[0], j + e[1], kk + e[2]), b = at(i + e[3], j + e[4], kk + e[5]);
      if ((a < 0) === (b < 0)) continue;
      const t = a / (a - b);
      sx += e[0] + (e[3] - e[0]) * t; sy += e[1] + (e[4] - e[1]) * t; sz += e[2] + (e[5] - e[2]) * t; c++;
    }
    if (!c) continue;
    idx[(kk * N + j) * N + i] = pos.length / 3;
    pos.push(-L + (i + sx / c) * S, -L + (j + sy / c) * S, -L + (kk + sz / c) * S);
  }
  const tri = [];
  const cell = (i, j, kk) => (i < 0 || j < 0 || kk < 0 || i >= N || j >= N || kk >= N ? -1 : idx[(kk * N + j) * N + i]);
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) tri.push(a, c, b, a, d, c); else tri.push(a, b, c, a, c, d); };
  for (let kk = 1; kk < N; kk++) for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) {
    const s0 = at(i, j, kk) < 0;
    if (s0 !== (at(i + 1, j, kk) < 0)) quad(cell(i, j - 1, kk - 1), cell(i, j, kk - 1), cell(i, j, kk), cell(i, j - 1, kk), !s0);
    if (s0 !== (at(i, j + 1, kk) < 0)) quad(cell(i - 1, j, kk - 1), cell(i - 1, j, kk), cell(i, j, kk), cell(i, j, kk - 1), !s0);
    if (s0 !== (at(i, j, kk + 1) < 0)) quad(cell(i - 1, j - 1, kk), cell(i, j - 1, kk), cell(i, j, kk), cell(i - 1, j, kk), !s0);
  }
  const g = new THREE.BufferGeometry();
  const P = new Float32Array(pos), Nn = new Float32Array(pos.length), C = new Float32Array(pos.length), e = S * 0.5;
  for (let q = 0; q < P.length; q += 3) {
    const x = P[q], y = P[q + 1], z = P[q + 2];
    let nx = F(x + e, y, z) - F(x - e, y, z), ny = F(x, y + e, z) - F(x, y - e, z), nz = F(x, y, z + e) - F(x, y, z - e);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    Nn[q] = nx; Nn[q + 1] = ny; Nn[q + 2] = nz;
    // hollows: the field a little way out along the normal is still close (something near faces back): darker
    const occ = Math.max(0, Math.min(1, F(x + nx * 0.25, y + ny * 0.25, z + nz * 0.25) / 0.25));
    const k2 = (0.72 + 0.28 * occ) * (0.86 + 0.14 * Math.min(1, Math.max(0, (y + 1) / 2)));
    C[q] = C[q + 1] = C[q + 2] = k2;
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(tri);
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
