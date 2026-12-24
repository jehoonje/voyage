// The wild animals' coats: hair you can see. Three things make it, none of them see-through (a see-through layer is
// drawn over and over on a phone, a solid one once):
//
//   · tufts: thousands of thin solid blades grown over the near body the way its hair lies (tools/animals gives every
//     spot its hair's direction and length), so a wolf's ruff or a boar's mane breaks the outline. They stand in the
//     index in a shuffled order, so drawing fewer of them as an animal gets further off thins the coat evenly;
//   · a small tiling picture of hair (its shading and its slope in one), laid along each part of the body, for the
//     hair between the tufts;
//   · light round the edge where the hair catches it, by day (none of its own at night).
// Colour comes from the corners (painted by the sculptor); the colour's fourth part is how glossy a spot is, so eyes,
// noses and hooves shine without a second material (one draw for the whole animal).
import * as THREE from 'three';

const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** the tiling picture of hair, N x N: rg = slope, b = how light. Made by hand (no canvas), so tests see the same */
export function furPixels(N = 256, seed = 7) {
  const h = new Float32Array(N * N), R = rng(seed);
  // locks: hairs lie in bunches, each bunch leaning its own way, thick at the root and tapering to a point
  const strand = (x0, y0, len, w, lean, lift, wave) => {
    for (let i = 0; i <= len; i++) {
      const u = i / len, x = x0 + lean * i + Math.sin(u * 3 + wave) * 1.6, r = w * (1 - u * 0.75), y = Math.round(y0 + i), a = lift * Math.sin(Math.min(1, u * 1.15 + 0.08) * Math.PI);
      for (let k = Math.floor(x - r - 1); k <= x + r + 1; k++) {
        const d = Math.abs(k - x) / (r + 0.5); if (d >= 1) continue;
        const j = (((y % N) + N) % N) * N + (((k % N) + N) % N), v = a * (1 - d * d) + u * 0.12;
        if (v > h[j]) h[j] = v;
      }
    }
  };
  for (let i = 0; i < N * 3.2; i++) { // bunches of hairs
    const bx = R() * N, by = R() * N, lean = (R() - 0.5) * 0.36, lift = 0.35 + R() * 0.5, n = 7 + R() * 6, wv = R() * 6;
    for (let k = 0; k < n; k++) strand(bx + (R() - 0.5) * 11, by + R() * 10, N * (0.09 + R() * 0.13), 0.55 + R() * 0.7, lean + (R() - 0.5) * 0.1, lift * (0.75 + R() * 0.4), wv);
  }
  const out = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  let mean = 0; for (const v of h) mean += v; mean /= N * N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, dx = (at(x + 1, y) - at(x - 1, y)) * 0.8, dy = (at(x, y + 1) - at(x, y - 1)) * 0.8;
    out[i] = 127.5 - Math.max(-1, Math.min(1, dx)) * 127; out[i + 1] = 127.5 - Math.max(-1, Math.min(1, dy)) * 127;
    out[i + 2] = Math.max(0, Math.min(255, 128 + (at(x, y) - mean) * 210)); out[i + 3] = 255;
  }
  return { data: out, size: N };
}
export function furTexture() {
  const { data, size } = furPixels();
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** the file's colours (linear light) as the world wants them: written as they are seen, and its lights add up to some
 *  1.7 in the open (main.js, sky.js). In place; the fourth part, the gloss, is left alone */
export const LIT = 0.82;
export function litColours(geo) {
  const c = geo.attributes.color, n = c.count, out = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.pow(c.getComponent(i, k), 1 / 2.2) * LIT * 65535; out[i * 4 + 3] = c.getW(i) * 65535; }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 4, true));
  return geo;
}

/** The body with its tufts grown on. geo: the near level (litColours done, _hair); o: { tufts, wide (m), lift, tip
 *  (how much lighter the points are), grizzle (some hairs far darker or lighter), min (no tufts where hair is shorter, m) }.
 *  Returns a new geometry; userData.skin = how many of its indices are the body itself (the tufts come after). */
export function growTufts(geo, o, seed = 11) {
  const A = geo.attributes, idx = geo.index.array, pos = A.position, nor = A.normal, col = A.color, hair = A._hair, si = A.skinIndex, sw = A.skinWeight, uv = A.uv;
  const nv = pos.count, nt = idx.length / 3, R = rng(seed), min = o.min ?? 0.01;
  // where: over the skin by area, more where the hair is long
  const cum = new Float32Array(nt); let sum = 0;
  const len = (i) => hair.getW(i) * 0.15;
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    const ux = pos.getX(b) - pos.getX(a), uy = pos.getY(b) - pos.getY(a), uz = pos.getZ(b) - pos.getZ(a), vx = pos.getX(c) - pos.getX(a), vy = pos.getY(c) - pos.getY(a), vz = pos.getZ(c) - pos.getZ(a);
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2, l = (len(a) + len(b) + len(c)) / 3;
    sum += l < min ? 0 : area * (0.5 + l / 0.05); cum[t] = sum;
  }
  const n = o.tufts, N = nv + n * 3;
  const P = new Float32Array(N * 3), Q = new Float32Array(N * 3), C = new Uint16Array(N * 4), U = new Float32Array(N * 2), J = new Uint8Array(N * 4), W = new Uint8Array(N * 4), I = new Uint16Array(idx.length + n * 3);
  P.set(pos.array); Q.set(nor.array); U.set(uv.array);
  const c16 = (v) => Math.max(0, Math.min(65535, v * 65535));
  for (let i = 0; i < nv; i++) for (let k = 0; k < 4; k++) { C[i * 4 + k] = c16(col.getComponent(i, k)); J[i * 4 + k] = si.getComponent(i, k); W[i * 4 + k] = Math.round(sw.getComponent(i, k) * 255); }
  I.set(idx);
  let v = nv, q = idx.length;
  const H = [0, 0, 0], M = [0, 0, 0], p = [0, 0, 0], cc = [0, 0, 0];
  for (let k = 0; k < n; k++) {
    // (a low-discrepancy walk over the area, then shuffled by a stride: even at every count)
    const s = ((k * 0.6180339887 + 0.37) % 1) * sum; let lo = 0, hi = nt - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; }
    let r1 = R(), r2 = R(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
    const w = [1 - r1 - r2, r1, r2], T = [idx[lo * 3], idx[lo * 3 + 1], idx[lo * 3 + 2]];
    let l = 0; for (let e = 0; e < 3; e++) { H[e] = M[e] = p[e] = cc[e] = 0; }
    for (let j = 0; j < 3; j++) { const i = T[j], f = w[j]; l += len(i) * f;
      H[0] += hair.getX(i) * f; H[1] += hair.getY(i) * f; H[2] += hair.getZ(i) * f; M[0] += nor.getX(i) * f; M[1] += nor.getY(i) * f; M[2] += nor.getZ(i) * f;
      p[0] += pos.getX(i) * f; p[1] += pos.getY(i) * f; p[2] += pos.getZ(i) * f; cc[0] += col.getX(i) * f; cc[1] += col.getY(i) * f; cc[2] += col.getZ(i) * f; }
    l *= 0.7 + R() * 0.6;
    const ml = Math.hypot(...M) || 1, hl = Math.hypot(...H) || 1, lift = o.lift * (0.6 + R() * 0.8), sway = (R() - 0.5) * 0.5;
    for (let e = 0; e < 3; e++) { M[e] /= ml; H[e] /= hl; }
    // across the hair, in the skin
    let sx = M[1] * H[2] - M[2] * H[1], sy = M[2] * H[0] - M[0] * H[2], sz = M[0] * H[1] - M[1] * H[0]; const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
    let dx = H[0] + M[0] * lift + sx * sway, dy = H[1] + M[1] * lift + sy * sway, dz = H[2] + M[2] * lift + sz * sway; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    const wd = o.wide * (0.6 + R() * 0.8) * Math.min(1, 0.45 + l / 0.05) * 0.5, tone = 0.92 + R() * 0.16, g = R(), gr = g < o.grizzle * 0.5 ? 0.66 : g > 1 - o.grizzle * 0.5 ? 1.24 : 1;
    const big = T[w.indexOf(Math.max(...w))], nb = 0.75;
    for (let j = 0; j < 3; j++) {
      const at = v + j, side = j === 0 ? -wd : j === 1 ? wd : 0, along = j === 2 ? l : -0.15 * l, sink = j === 2 ? 0 : -0.002;
      P[at * 3] = p[0] + sx * side + dx * along + M[0] * sink; P[at * 3 + 1] = p[1] + sy * side + dy * along + M[1] * sink; P[at * 3 + 2] = p[2] + sz * side + dz * along + M[2] * sink;
      // (lit like the coat under it, a little rounder across the blade)
      const nx = M[0] * nb + sx * Math.sign(side) * 0.35 + dx * (j === 2 ? 0.15 : -0.1), ny = M[1] * nb + sy * Math.sign(side) * 0.35 + dy * (j === 2 ? 0.15 : -0.1), nz = M[2] * nb + sz * Math.sign(side) * 0.35 + dz * (j === 2 ? 0.15 : -0.1), nl = Math.hypot(nx, ny, nz) || 1;
      Q[at * 3] = nx / nl; Q[at * 3 + 1] = ny / nl; Q[at * 3 + 2] = nz / nl;
      const f = j === 2 ? tone * o.tip * gr : tone * 0.9;
      C[at * 4] = c16(cc[0] * f); C[at * 4 + 1] = c16(cc[1] * f); C[at * 4 + 2] = c16(cc[2] * f); C[at * 4 + 3] = 0;
      U[at * 2] = uv.getX(big) + side * 3; U[at * 2 + 1] = uv.getY(big) + along * 3;
      for (let e = 0; e < 4; e++) { J[at * 4 + e] = J[big * 4 + e]; W[at * 4 + e] = W[big * 4 + e]; }
      I[q++] = at;
    }
    v += 3;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(Q, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(U, 2)); out.setAttribute('color', new THREE.BufferAttribute(C, 4, true));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true));
  out.setIndex(new THREE.BufferAttribute(I, 1));
  out.userData = { skin: idx.length, tufts: n };
  return out;
}

/** what each coat is like (growTufts' options) */
export const COATS = {
  deer: { tufts: 4200, wide: 0.012, lift: 0.22, tip: 1.1, grizzle: 0.1, min: 0.012 },
  wolf: { tufts: 6500, wide: 0.012, lift: 0.34, tip: 1.1, grizzle: 0.45, min: 0.012 },
  bear: { tufts: 7000, wide: 0.017, lift: 0.36, tip: 1.16, grizzle: 0.16, min: 0.012 },
  boar: { tufts: 6000, wide: 0.009, lift: 0.42, tip: 1.22, grizzle: 0.4, min: 0.01 },
  rabbit: { tufts: 3600, wide: 0.005, lift: 0.3, tip: 1.08, grizzle: 0.3, min: 0.004 },
};
