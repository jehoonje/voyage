// A closed line through points, even along its length (경주로의 가운데 선). No three.js here.
/** centripetal Catmull-Rom through ctrl ([x, z, …more numbers, eased along]), sampled every ds metres or a hair less, so that it
 *  closes evenly: { n, ds, len, x, z, more[] } */
export function closedLine(ctrl, ds, more = 0) {
  const m = ctrl.length, fine = [], at = (i) => ctrl[((i % m) + m) % m];
  for (let i = 0; i < m; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), k = (p, q) => Math.max(1e-3, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1]))), t1 = k(a, b), t2 = t1 + k(b, c), t3 = t2 + k(c, d), N = Math.max(8, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1])));
    for (let j = 0; j < N; j++) {
      const t = t1 + ((t2 - t1) * j) / N, mix = (p, q, u, v) => [0, 1].map((e) => p[e] * ((v - t) / (v - u)) + q[e] * ((t - u) / (v - u)));
      const A1 = mix(a, b, 0, t1), A2 = mix(b, c, t1, t2), A3 = mix(c, d, t2, t3), B1 = mix(A1, A2, 0, t2), B2 = mix(A2, A3, t1, t3), p = mix(B1, B2, t1, t2), e = j / N, s = e * e * (3 - 2 * e);
      for (let q = 0; q < more; q++) p.push(b[2 + q] + (c[2 + q] - b[2 + q]) * s);
      fine.push(p);
    }
  }
  const cum = [0]; for (let i = 0; i < fine.length; i++) { const q = fine[(i + 1) % fine.length]; cum.push(cum[i] + Math.hypot(q[0] - fine[i][0], q[1] - fine[i][1])); }
  const len = cum[fine.length], n = Math.ceil(len / ds), step = len / n, out = { n, ds: step, len, x: new Float64Array(n), z: new Float64Array(n), more: Array.from({ length: more }, () => new Float64Array(n)) };
  for (let i = 0, j = 0; i < n; i++) { const s = i * step; while (cum[j + 1] < s) j++; const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1), a = fine[j], b = fine[(j + 1) % fine.length]; out.x[i] = a[0] + (b[0] - a[0]) * f; out.z[i] = a[1] + (b[1] - a[1]) * f; for (let q = 0; q < more; q++) out.more[q][i] = a[2 + q] + (b[2 + q] - a[2 + q]) * f; }
  return out;
}
