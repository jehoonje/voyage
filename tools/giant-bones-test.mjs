// The giant half-buried ribs in the desert, made to read as real bone (jehoon: "묻힌 갈비뼈는 질감을 사실적으로"):
// flattened blades with grain and splits, bleached on top, sand-stained and darkest where they go into the sand.
//   node tools/giant-bones-test.mjs
import { buildModels } from '../src/treeModels.js';
let fail = 0;
const ok = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if (!c) fail++; };
const g = buildModels().giantbones, P = g.attributes.position, C = g.attributes.color, tris = P.count / 3;
let hiL = 0, hiN = 0, loL = 0, loN = 0, cracks = 0; const lum = [];
for (let i = 0; i < P.count; i++) {
  const L = 0.3 * C.getX(i) + 0.59 * C.getY(i) + 0.11 * C.getZ(i), y = P.getY(i); lum.push(L);
  if (y > 3) { hiL += L; hiN++; } else if (y < 0.3) { loL += L; loN++; }
  if (L < 0.5 && y > 1) cracks++;
}
const mean = lum.reduce((a, b) => a + b) / lum.length, sd = Math.sqrt(lum.reduce((a, b) => a + (b - mean) ** 2, 0) / lum.length);
ok(`bleached on top (${(hiL / hiN).toFixed(2)}), darker where it meets the sand (${(loL / loN).toFixed(2)})`, hiL / hiN > loL / loN + 0.15);
ok(`not one flat colour: grain and stains (spread ${sd.toFixed(3)})`, sd > 0.05);
ok(`a few dark splits and pits above the sand (${(cracks / P.count * 100).toFixed(1)}% of the bone)`, cracks / P.count > 0.005 && cracks / P.count < 0.2);
ok(`a landmark's triangles, no more (${tris}; a rock tower has ~3.4k)`, tris < 4500);
console.log(fail ? `\n${fail} FAILED` : '\nall passed'); process.exit(fail ? 1 : 0);
