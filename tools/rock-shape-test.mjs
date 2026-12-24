// The land rocks are broken stones, not crumpled balls: split faces, weathered round elsewhere, a flat foot, the same
// number of triangles as before, no folded or broken corners, and as tall as before so one still stands on top.
import { buildModels } from '../src/treeModels.js';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const M = buildModels();
for (const nm of ['rock', 'boulder', 'redrock']) {
  const g = M[nm], P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
  ok(`${nm}: 324 triangles, as before (no added load)`, P.count === 972);
  let inward = 0, nan = 0, top = -9, foot = 9, reach = 0, smooth = 0, crisp = 0;
  for (let i = 0; i < P.count; i += 3) {
    const a = [0, 1, 2].map((k) => [P.getX(i + k), P.getY(i + k), P.getZ(i + k)]);
    const u = a[1].map((v, c) => v - a[0][c]), v = a[2].map((w, c) => w - a[0][c]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    const cen = [0, 1, 2].map((c) => (a[0][c] + a[1][c] + a[2][c]) / 3);
    if (n[0] * cen[0] + n[1] * cen[1] + n[2] * cen[2] < 0) inward++;
    for (let k = 0; k < 3; k++) {
      const j = i + k, d = (N.getX(j) * n[0] + N.getY(j) * n[1] + N.getZ(j) * n[2]) / l;
      if (!(d > -2) || !(C.getX(j) >= 0)) nan++;
      if (d < 0.999) smooth++; else crisp++;
      top = Math.max(top, P.getY(j)); foot = Math.min(foot, P.getY(j)); reach = Math.max(reach, Math.hypot(P.getX(j), P.getZ(j)));
    }
  }
  ok(`${nm}: no folded faces, no broken corners`, inward === 0 && nan === 0);
  ok(`${nm}: shading smooth over most of it (weathered), not one flat facet each`, smooth > crisp);
  ok(`${nm}: as tall as before within a little (top ${top.toFixed(2)}), so the standing height in chunks.js still fits`, top > 0.8 && top < 1.06);
  ok(`${nm}: a flat foot (${foot.toFixed(2)}) and no wider than before (${reach.toFixed(2)})`, foot > -0.65 && reach < 1.2);
  // a broad flat face: many corners lie on one plane (the cuts)
}
const P = M.rock.attributes.position; let hi = 0; let t = -9; for (let i = 0; i < P.count; i++) t = Math.max(t, P.getY(i));
for (let i = 0; i < P.count; i++) if (P.getY(i) > t - 0.06) hi++;
ok(`rock: a broad split face on top (${hi} corners within 6 cm of the top)`, hi > 30);
console.log(fail ? `\n${fail} FAILED` : '\nall rock-shape tests passed');
process.exit(fail ? 1 : 0);
