// The land of a map made ready to be drawn (맵의 땅): before the race, a little every frame, once; while one races nothing of it is worked out
// any more, which is what lets it lie in front of a racer for a mile and more on a phone. Near the way it is laid fine, further off ever coarser,
// in squares (the last of them under the haze). The way itself and the verge either side of it are a band of their own, sample by sample as
// course.js has it: so what is seen lies just where the racers feel it. How much sun each place gets past the hills is worked out here too, as the
// sun stands still over a race.
import * as THREE from 'three';
import { createWay, ease } from './way.js';

export const VERGE = 14, COLS = 17; // m beside the way that the band takes in; how many points across it
const SQ = 32, LEAST = 256, MOST = 2048, CELL = 12; // (cells to a square; m: the smallest square and the largest; between two points of the sun's map)
const byte = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0), root = (v) => byte(Math.sqrt(Math.max(0, v)));

/** C: the course; land: what lies there (meadowLand.js); sun: toward it (THREE.Vector3); beside: m beside the way over which the land comes to it; reach: m from the way that the land goes on; lift(o, x, z): what else is to be made of a place (o: as lay gives it) */
export function createLay(C, land, { sun, beside = 100, reach = 1900, lift = null, sea = false, heap = 0 }) {
  const way = createWay({ n: C.n, step: C.step, x: C.x, z: C.z, nx: C.nx, nz: C.nz, L: C.L, R: C.R, rise: (i, w) => C.stillAt(i * C.step, w) }, beside), Q = {}; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < C.n; i++) { x0 = Math.min(x0, C.x[i]); x1 = Math.max(x1, C.x[i]); z0 = Math.min(z0, C.z[i]); z1 = Math.max(z1, C.z[i]); }
  /** the land with the way laid into it: land.lie's answer, its h so, and d: m outside the way's edge (1e3: far from it) */
  const lay = (x, z) => { const o = land.lie(x, z), q = way(x, z, Q); if (q) { o.h += (q.h - o.h) * (1 - ease(C.foot, beside, q.d)); o.d = q.d; o.w = q.w; o.i = q.i; } else o.d = 1e3; if (lift) lift(o, x, z); return o; };
  /* the sun past the hills */
  const gx = x0 - 560, gz = z0 - 560, gw = Math.ceil((x1 - x0 + 1120) / CELL) + 1, gh = Math.ceil((z1 - z0 + 1120) / CELL) + 1, H = new Float32Array(gw * gh), S = new Float32Array(gw * gh).fill(1);
  function* shine() {
    for (let b = 0; b < gh; b++) { for (let a = 0; a < gw; a++) { const x = gx + a * CELL, z = gz + b * CELL, h = land.quick(x, z), q = way(x, z, Q); H[b * gw + a] = q ? h + (q.h - h) * (1 - ease(C.foot, beside, q.d)) : h; } if ((b & 3) === 3) yield; }
    const l = Math.hypot(sun.x, sun.z) || 1e-4, ux = sun.x / l, uz = sun.z / l, tan = sun.y / l, T = new Float32Array(gw * gh);
    for (let b = 0; b < gh; b++) { for (let a = 0; a < gw; a++) { const h0 = H[b * gw + a] + 0.3; let s = 1; for (let n = 0, d = 14; n < 20; n++, d *= 1.2) { const u = a + (ux * d) / CELL, v = b + (uz * d) / CELL, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= gw - 1 || j >= gh - 1) break; const e = u - i, f = v - j, k = j * gw + i, h = (H[k] * (1 - e) + H[k + 1] * e) * (1 - f) + (H[k + gw] * (1 - e) + H[k + gw + 1] * e) * f, ray = h0 + d * tan; s = Math.min(s, (ray - h) / (0.8 + d * 0.03) + 0.5); if (s <= 0 || ray > h0 + 110) break; } T[b * gw + a] = Math.max(0, s); } if ((b & 15) === 15) yield; }
    for (let b = 1; b < gh - 1; b++) for (let a = 1; a < gw - 1; a++) { const k = b * gw + a; S[k] = (T[k] * 4 + T[k - 1] + T[k + 1] + T[k - gw] + T[k + gw]) / 8; } yield;
  }
  /** 0..1: how much of it reaches (x, z) */
  const sunAt = (x, z) => { const u = (x - gx) / CELL, v = (z - gz) / CELL, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= gw - 1 || j >= gh - 1) return 1; const e = u - i, f = v - j, k = j * gw + i; return (S[k] * (1 - e) + S[k + 1] * e) * (1 - f) + (S[k + gw] * (1 - e) + S[k + gw + 1] * e) * f; };
  const c = [0, 0, 0], tell = (o, x, z, step, T, K, q) => { land.tint(x, z, c, step); T[q] = root(c[0]); T[q + 1] = root(c[1]); T[q + 2] = root(c[2]); T[q + 3] = byte(sunAt(x, z)); K[q] = byte(o.tall); K[q + 1] = byte(o.daisy); K[q + 2] = byte(o.salt); K[q + 3] = byte(o.kind || 0); };

  const sheer = C.foot > 1, ACROSS = [14, 9.5, 6, 3, 0], across = (j, L, R) => { if (!sheer) return -R - VERGE + ((L + R + 2 * VERGE) * j) / (COLS - 1); return j < 5 ? -R - ACROSS[j] : j > COLS - 6 ? L + ACROSS[COLS - 1 - j] : -R + ((L + R) * (j - 4)) / (COLS - 9); }; // (where rock stands right up beside the way, the points across it lie at its foot)

  /** the land between the way and an alley of it, heaped up: m over the way */
  const mound = (i, w) => { const d = Math.min(w - C.between[i * 2], C.between[i * 2 + 1] - w); return d > 1 ? heap * ease(1, 13, d) * (0.8 + 0.2 * Math.sin(i * 0.37) * Math.sin(w * 0.21 + i * 0.11)) : 0; };
  /* ---------- the squares ---------- */
  const dist = (x, z, s) => { let b = 1e18; for (let i = 0; i < C.n; i += 2) { const dx = Math.max(x - C.x[i], 0, C.x[i] - x - s), dz = Math.max(z - C.z[i], 0, C.z[i] - z - s); b = Math.min(b, dx * dx + dz * dz); } return Math.sqrt(b); };
  let index = null;
  function topology() { const n = SQ + 1, ix = [], rim = []; for (let j = 0; j < SQ; j++) for (let i = 0; i < SQ; i++) { const a = j * n + i; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    for (let i = 0; i < n; i++) rim.push(i); for (let j = 1; j < n; j++) rim.push(j * n + SQ); for (let i = SQ - 1; i >= 0; i--) rim.push(SQ * n + i); for (let j = SQ - 1; j > 0; j--) rim.push(j * n); // (round its edge a skirt, for where a finer one meets a coarser)
    const m = rim.length, b = n * n; for (let k = 0; k < m; k++) { const e = (k + 1) % m; ix.push(rim[k], rim[e], b + k, rim[e], b + e, b + k); } return { index: new THREE.BufferAttribute(new Uint16Array(ix), 1), rim }; }
  function* square(x, z, size, out) {
    const d = dist(x, z, size); if (size === MOST && d > reach) return; // (a part of one that is there is there: no holes)
    if (size > LEAST && d < size * 0.62) { const h = size / 2; for (const [a, b] of [[0, 0], [h, 0], [0, h], [h, h]]) yield* square(x + a, z + b, h, out); return; }
    index ||= topology(); const n = SQ + 1, st = size / SQ, m = n * n, N = m + index.rim.length, P = new Float32Array(N * 3), R = new Int8Array(N * 4), T = new Uint8Array(N * 4), K = new Uint8Array(N * 4), W = n + 2, A = new Float32Array(W * W); let lo = 1e9, hi = -1e9;
    for (let j = -1; j <= n; j++) { for (let i = -1; i <= n; i++) { const px = x + i * st, pz = z + j * st, o = lay(px, pz); let h = o.h; A[(j + 1) * W + i + 1] = h; if (i < 0 || j < 0 || i === n || j === n) continue; const k = j * n + i; tell(o, px, pz, st, T, K, k * 4); if (sheer && o.d < VERGE) h = -1e4; else if (o.d < VERGE - 7) h -= 1.3; else if (o.salt > 0.985) h -= 0.5; P[k * 3] = px; P[k * 3 + 1] = h; P[k * 3 + 2] = pz; if (h > -9e3) { lo = Math.min(lo, h); hi = Math.max(hi, h); } } if ((j & 3) === 3) yield; }
    if (sheer) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 3 + 1; if (P[k] > -9e3) continue; const q = (j + 1) * W + i + 1; let h = 1e9; for (const e of [-W - 1, -W, -W + 1, -1, 0, 1, W - 1, W, W + 1]) h = Math.min(h, A[q + e]); P[k] = h - 1.3; lo = Math.min(lo, P[k]); } // (under the band, well out of its way)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (j + 1) * W + i + 1, a = A[q - 1] - A[q + 1], b = A[q - W] - A[q + W], l = 127 / Math.hypot(a, 2 * st, b), k = (j * n + i) * 4; R[k] = a * l; R[k + 1] = 2 * st * l; R[k + 2] = b * l; }
    if (sea && hi < -3) return; // (the bed of the deep sea: nobody sees it)
    index.rim.forEach((r, e) => { const k = m + e; for (let q = 0; q < 3; q++) P[k * 3 + q] = P[r * 3 + q]; P[k * 3 + 1] -= 1 + st * 0.5; for (let q = 0; q < 4; q++) { R[k * 4 + q] = R[r * 4 + q]; T[k * 4 + q] = T[r * 4 + q]; K[k * 4 + q] = K[r * 4 + q]; } });
    const g = new THREE.BufferGeometry(); g.setIndex(index.index); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(R, 4, true)); g.setAttribute('aTint', new THREE.BufferAttribute(T, 4, true)); g.setAttribute('aKind', new THREE.BufferAttribute(K, 4, true));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x + size / 2, (lo + hi) / 2, z + size / 2), Math.hypot(size * 0.7072, (hi - lo) / 2 + 2)); out.push(g); yield;
  }
  function* squares(out) { const M = MOST, a0 = Math.floor((x0 - reach) / M), a1 = Math.floor((x1 + reach) / M), b0 = Math.floor((z0 - reach) / M), b1 = Math.floor((z1 + reach) / M); for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) yield* square(a * M, b * M, M, out); }

  /* ---------- the way and its verge ---------- */
  /** glow: the colour the walls of light throw on it, by where (m along): (s, THREE.Color) → it. band: { parts: [geometry…], wet: [geometry…] (what of it lies over water, if that is wanted), tex: { tW, tH, tT, tK } } : the pictures are the band again, for the grass to stand on (sward.js) */
  function* band(out, glow) {
    const n = C.n, N = n * COLS, H2 = new Float32Array(N), T = new Uint8Array(N * 4), K = new Uint8Array(N * 4), W = new Float32Array(n * 8), X = new Float32Array(N * 2), E = new Float32Array(N), col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const L = C.L[i], R = C.R[i]; W.set([C.x[i], C.z[i], C.nx[i], C.nz[i]], i * 4); W.set([L, R, C.wetAt(i * C.step + 0.1, 0) ? 1 : 0, 0], (n + i) * 4);
      for (let j = 0; j < COLS; j++) { const k = i * COLS + j, w = across(j, L, R), x = C.x[i] + C.nx[i] * w, z = C.z[i] + C.nz[i] * w, o = lay(x, z); H2[k] = w > -R && w < L ? C.stillAt(i * C.step, w) + (heap && mound(i, w)) : o.h; E[k] = w; X[k * 2] = x; X[k * 2 + 1] = z; tell(o, x, z, 5, T, K, k * 4); }
      if ((i & 7) === 7) yield;
    }
    const SEG = 49, P = (k, d) => [X[k * 2], H2[k] - d, X[k * 2 + 1]];
    for (let a = 0; a < n; a += SEG) {
      const m = Math.min(SEG, n - a), M = (m + 1) * COLS, p = new Float32Array(M * 3), r = new Int8Array(M * 4), t = new Uint8Array(M * 4), q = new Uint8Array(M * 4), w = new Float32Array(M * 3), u = new Float32Array(M * 2), l = new Uint8Array(M * 4), ix = [], wet = [];
      for (let e = 0; e <= m; e++) { const i = (a + e) % n, s = (a + e) * C.step; glow(i * C.step, col);
        for (let j = 0; j < COLS; j++) { const k = i * COLS + j, v = e * COLS + j, i0 = ((i + n - 1) % n) * COLS + j, i1 = ((i + 1) % n) * COLS + j, j0 = i * COLS + Math.max(0, j - 1), j1 = i * COLS + Math.min(COLS - 1, j + 1);
          p.set(P(k, j === 0 || j === COLS - 1 ? 0.7 : 0), v * 3); const ax = X[i1 * 2] - X[i0 * 2], ay = H2[i1] - H2[i0], az = X[i1 * 2 + 1] - X[i0 * 2 + 1], bx = X[j1 * 2] - X[j0 * 2], by = H2[j1] - H2[j0], bz = X[j1 * 2 + 1] - X[j0 * 2 + 1]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const h = (ny < 0 ? -127 : 127) / Math.hypot(nx, ny, nz); nx *= h; ny *= h; nz *= h;
          r[v * 4] = nx; r[v * 4 + 1] = ny; r[v * 4 + 2] = nz; for (let y = 0; y < 4; y++) { t[v * 4 + y] = T[k * 4 + y]; q[v * 4 + y] = K[k * 4 + y]; } w[v * 3] = s; w[v * 3 + 1] = E[k] - C.L[i]; w[v * 3 + 2] = -C.R[i] - E[k]; u[v * 2] = E[k] - C.between[i * 2]; u[v * 2 + 1] = C.between[i * 2 + 1] - E[k]; l[v * 4] = byte(col.r); l[v * 4 + 1] = byte(col.g); l[v * 4 + 2] = byte(col.b); }
        if (e < m) for (let j = 0, to = W[(n + i) * 4 + 2] && W[(n + ((i + 1) % n)) * 4 + 2] ? wet : ix; j < COLS - 1; j++) { const v = e * COLS + j; to.push(v, v + COLS, v + 1, v + 1, v + COLS, v + COLS + 1); } } // (on the water there is only the water)
      const g = new THREE.BufferGeometry(); g.setIndex(ix); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r, 4, true)); g.setAttribute('aTint', new THREE.BufferAttribute(t, 4, true)); g.setAttribute('aKind', new THREE.BufferAttribute(q, 4, true)); g.setAttribute('aWay', new THREE.BufferAttribute(w, 3)); g.setAttribute('aIsl', new THREE.BufferAttribute(u, 2)); g.setAttribute('aGlow', new THREE.BufferAttribute(l, 4, true)); g.computeBoundingSphere(); if (ix.length) out.parts.push(g); if (wet.length && out.wet) { const o = new THREE.BufferGeometry(); for (const k of ['position', 'aWay', 'aIsl', 'aGlow']) o.setAttribute(k, g.attributes[k]); o.setIndex(wet); o.boundingSphere = g.boundingSphere; out.wet.push(o); } yield;
    }
    const tex = (d, w, h, f, t, lin) => { const o = new THREE.DataTexture(d, w, h, f, t); o.minFilter = o.magFilter = lin ? THREE.LinearFilter : THREE.NearestFilter; o.wrapT = THREE.RepeatWrapping; o.generateMipmaps = false; o.needsUpdate = true; return o; };
    out.tex = { tW: tex(W, n, 2, THREE.RGBAFormat, THREE.FloatType), tH: tex(H2, COLS, n, THREE.RedFormat, THREE.FloatType), tT: tex(T, COLS, n, THREE.RGBAFormat, THREE.UnsignedByteType, true), tK: tex(K, COLS, n, THREE.RGBAFormat, THREE.UnsignedByteType, true) };
  }
  return { lay, mound, sunAt, shine, squares, band, way, box: [x0, z0, x1, z1] };
}
