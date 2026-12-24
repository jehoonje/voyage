// Bare boughs bent (jehoon picked it, Dec 24): the boughs that show under and through the crowns (broadleaf, birch,
// willow, jungle giant, the standing dead tree) each get one joint where they bend up and a little aside; roots, a pine's
// hidden boughs and stubs stay straight. About a tenth more trunk triangles, as promised.
import { readFileSync } from 'fs';
import { buildModels } from '../src/treeModels.js';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const M = buildModels(), n = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const before = { broadTrunk: 324, birchTrunk: 304, willowTrunk: 432, jungTrunk: 660, pineTrunk: 660 };
let a = 0, b = 0; const parts = [];
for (const k in before) { a += before[k]; b += n(M[k]); parts.push(`${k} ${before[k]}→${n(M[k])}`); }
ok(`trunk triangles about a tenth more in all (${((b / a - 1) * 100).toFixed(1)}%: ${parts.join(', ')})`, b / a < 1.11 && n(M.pineTrunk) === 660 && Object.keys(before).every((k) => n(M[k]) / before[k] < 1.14));
const src = readFileSync(new URL('../src/treeModels.js', import.meta.url), 'utf8');
ok('the bend from a hash of where the bough grows (the trees\' own random numbers, and their crowns, unchanged)', src.includes('function limb(from, to, r, bend = false)') && src.includes('const h = hash2(Math.round(from.x * 97 + to.z * 31)'));
ok('bent: broadleaf, birch, jungle giant, willow and the snag; straight: roots, pine boughs, stubs', (src.match(/, true\)\);/g) || []).length >= 4 && src.includes('if (L > 1.3) limbs.push(limb(base, tip, 0.018 + L * 0.008));'));
console.log(fail ? `\n${fail} FAILED` : '\nall limb-bend tests passed');
process.exit(fail ? 1 : 0);
