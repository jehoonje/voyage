// The saguaro: smooth round stems whose pleats are drawn by its material (vegPatch.js ribs), not ten flat facets; the
// same triangles (no added load), its colour the same on the whole, and the shader compiles (lens-glsl-check.mjs).
import { buildModels } from '../src/treeModels.js';
import { readFileSync } from 'fs';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const g = buildModels().cactus, P = g.attributes.position, N = g.attributes.normal;
ok(`the same triangles as before (${P.count / 3})`, P.count / 3 === 720);
let smooth = 0, tot = 0;
for (let i = 0; i < P.count; i += 3) {
  const u = [0, 1, 2].map((c) => P.getComponent(i + 1, c) - P.getComponent(i, c)), v = [0, 1, 2].map((c) => P.getComponent(i + 2, c) - P.getComponent(i, c));
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
  for (let k = 0; k < 3; k++) { tot++; if ((N.getX(i + k) * n[0] + N.getY(i + k) * n[1] + N.getZ(i + k) * n[2]) / l < 0.995) smooth++; }
}
ok(`its stems shaded round, not in flat facets (${smooth} of ${tot} corners)`, smooth > tot * 0.6);
const veg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8'), patch = readFileSync(new URL('../src/vegPatch.js', import.meta.url), 'utf8');
ok('the cactus material draws its pleats', /cact: vegShader\(Lm\(0x4f8a4a\), \{ rim: true, ribs: 14 \}\)/.test(veg));
ok('the pleats: light bent across each, grooves shaded, ridges paler, no colour change on the whole', patch.includes('sin(atan(vON.z, vON.x) * ${ribs}.)') && patch.includes('1. + .09 * cos(atan(vON.z, vON.x) * ${ribs}.)'));
ok('its program kept apart from the other plants', veg.includes('|${ribs}`'));
const chk = readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8');
ok('the GLSL check compiles the pleated cactus', chk.includes("'veg-cactus': veg({ rim: true, ribs: 14 })"));
// and a third bigger (jehoon asked for bigger saguaros), what one bumps into and the grapple's hold grown with it
const ch = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
ok('saguaros a third bigger, each its own size (cactusSize)', ch.includes('const CACTUS_UP = 1.3;') && ch.includes('(0.38 + 1.5 * rr ** 1.6) * CACTUS_UP') && ch.includes("(CACTI.has(t) ? cactusSize(rr) : treeSize(t, rr, L[q * 6 + 1]))"));
ok('what one bumps into, and the grapple\'s hold, as big as the saguaro drawn', ch.includes('r: TRUNK_R[t] * cactusSize(rr)') && ch.includes('h: CACTUS_H[t] * cactusSize(rr)'));
console.log(fail ? `\n${fail} FAILED` : '\nall cactus-ribs tests passed');
process.exit(fail ? 1 : 0);
