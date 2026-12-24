// Taking back the phone load added since the last merge, with nothing to see (coordinator, Dec 24): a fir's boughs are
// a few centimetres thick and sit inside its dense cone of sprays, so four sides round them look as round as six.
// Every fir and snowy fir draws a quarter fewer trunk triangles; the thicker limbs keep six sides, the bent ones theirs.
//   node tools/thin-bough-test.mjs
import { readFileSync } from 'fs';
import { buildModels } from '../src/treeModels.js';
let fail = 0;
const ok = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if (!c) fail++; };
const G = buildModels(), t = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const s = readFileSync(new URL('../src/treeModels.js', import.meta.url), 'utf8');
ok(`a fir's trunk and boughs: ${t(G.pineTrunk)} triangles (were 660)`, t(G.pineTrunk) <= 520);
ok('only boughs under 5 cm round get four sides; thicker straight limbs keep six', s.includes('CylinderGeometry(r * 0.55, r, len, r < 0.05 ? 4 : 6, 1, true)'));
ok('the fir boughs are all that thin (0.018 + L * 0.008, L at most 2.6 m)', s.includes('limbs.push(limb(base, tip, 0.018 + L * 0.008))') && 0.018 + 2.64 * 0.008 < 0.05);
ok(`the other trees unchanged: broadleaf ${t(G.broadTrunk)}, jungle ${t(G.jungTrunk)}, birch ${t(G.birchTrunk)}`, t(G.broadTrunk) === 364 && t(G.jungTrunk) === 708 && t(G.birchTrunk) === 332);
console.log(fail ? `\n${fail} FAILED` : '\nall passed'); process.exit(fail ? 1 : 0);
