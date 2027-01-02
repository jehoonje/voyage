// The way of a map laid into its land (길과 땅): how near any place is to it, and how high the two lie together. Used where the land is made
// (tools/racer-map-bake.mjs, mapLand.js), never while racing: course.js knows all that is needed then. No three.js here.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const ease = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
/** C: { n, step, x, z, nx, nz, L, R, rise(i, w) }; reach: m beyond its edges that still count. → by(x, z, out): { i, w: m left of its middle,
 *  d: m outside its edge (< 0: on it), h: how high it lies there }, or null */
export function createWay(C, reach) {
  const { n, step, x: X, z: Z, nx, nz, L, R, rise } = C, G = 40, cells = new Map(), key = (a, b) => (a + 2048) * 4096 + b + 2048, at = (i) => ((i % n) + n) % n, wide = Math.max(...L, ...R) + reach;
  const m = Math.ceil(wide / G), seen = new Int32Array(1); void seen;
  for (let i = 0; i < n; i++) { const a = Math.floor(X[i] / G), b = Math.floor(Z[i] / G); for (let e = -m; e <= m; e++) for (let f = -m; f <= m; f++) { const k = key(a + e, b + f); let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(i); } }
  return (x, z, out = {}) => {
    const l = cells.get(key(Math.floor(x / G), Math.floor(z / G))); if (!l) return null; let b = 1e18, j = -1; for (const i of l) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < b) { b = d; j = i; } }
    const dx = x - X[j], dz = z - Z[j], along = clamp((dz * nx[j] - dx * nz[j]) / step, -1, 1), q = at(along < 0 ? j - 1 : j + 1), f = Math.abs(along), ux = nx[j] + (nx[q] - nx[j]) * f, uz = nz[j] + (nz[q] - nz[j]) * f, cx = X[j] + (X[q] - X[j]) * f, cz = Z[j] + (Z[q] - Z[j]) * f, w = ((x - cx) * ux + (z - cz) * uz) / Math.hypot(ux, uz);
    const A = w > 0 ? L : R, edge = A[j] + (A[q] - A[j]) * f, h = (i) => rise(i, clamp(w, -R[i], L[i])); out.i = j; out.w = w; out.d = Math.max(Math.abs(w), Math.sqrt(b) - step) - edge; out.h = h(j) + (h(q) - h(j)) * f; return out;
  };
}
