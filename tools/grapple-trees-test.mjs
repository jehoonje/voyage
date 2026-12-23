// More trees take the grapple hook (chunks.js addGrappleSource): the walks' metasequoias and maples (seasons.js) and
// the swamps' and the falls' trees (wonderFlora.js), as well as the land's own and the saguaros. And a swamp's
// banks have no white surf on them (terrainMaterial.js: the swamp is passed to the ground as aD below 0).
//
//   node tools/grapple-trees-test.mjs
import fs from 'fs';
import { makeWalk, WALK_KINDS } from '../src/walks.js';
import { planSwampCell, TREE_KINDS, FLORA_KINDS, SWAMP_CELL } from '../src/wonderFloraPlan.js';
import { zoneOf } from '../src/zones.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const chunks = read('src/chunks.js'), seasons = read('src/seasons.js'), flora = read('src/wonderFlora.js'), terr = read('src/terrainMaterial.js');

ok('the land asks every other source of trees for the hook', /for \(const f of this\.hookSources\) f\(px, pz, r, out\);/.test(chunks) && /addGrappleSource\(f\) \{ this\.hookSources\.push\(f\); \}/.test(chunks));
ok('the walks’ trees (the metasequoia avenue, the maple woods) are offered', /world\.addGrappleSource\(\(px, pz, r, out\) => \{\n    for \(const t of trees\)/.test(seasons));
ok('the swamps’ and the falls’ trees are offered (not their reeds or ferns)', /world\.addGrappleSource\([\s\S]{0,120}if \(!TREE_KINDS\.has\(p\.kind\)\) continue;/.test(flora));

/* a metasequoia avenue's trees: tall enough to swing from */
let walk = null;
for (let i = -6; i < 6 && !walk; i++) for (let j = -6; j < 6 && !walk; j++) { const w = makeWalk(i, j, 'sequoia'); if (w && w.trees && w.trees.length) walk = w; }
const seq = walk ? walk.trees.filter((t) => t.kind[0] === 's') : [];
const TI = { seqA: [9.5, 2.0], seqB: [8.2, 1.8] }, tops = seq.map((t) => (TI[t.kind][0] + TI[t.kind][1]) * t.sc * (t.sy || 1));
ok('a metasequoia avenue: its trees stand ~9–15 m, high enough for the hook', seq.length > 20 && Math.min(...tops) > 6 && Math.max(...tops) < 20, `${seq.length} trees, ${Math.min(...tops).toFixed(1)}–${Math.max(...tops).toFixed(1)} m`);

/* a swamp's cypresses and tupelos */
let sw = [];
for (let j = -22; j < 22 && !sw.length; j++) for (let i = -22; i < 22 && !sw.length; i++) {
  const z = zoneOf(i, j); if (!z || z.kind !== 'swamp') continue;
  for (let k = 0; k < 9 && sw.length < 5; k++) sw.push(...planSwampCell(Math.floor(z.x / SWAMP_CELL) + (k % 3) - 1, Math.floor(z.z / SWAMP_CELL) + Math.floor(k / 3) - 1).filter((p) => TREE_KINDS.has(p.kind)));
}
const sTops = sw.map((p) => FLORA_KINDS[p.kind].h * p.sc);
ok('a swamp’s trees: cypresses and tupelos, high enough for the hook', sw.length > 0 && Math.min(...sTops) > 6, `${sw.length} trees, ${Math.min(...sTops).toFixed(1)}–${Math.max(...sTops).toFixed(1)} m`);

/* no white surf on a swamp's banks */
ok('the ground knows where the swamp is (aD below 0 there)', /dz\[k\] = d > 0\.01 \? d : -bog;/.test(chunks) && /vBog = smoothstep\(0\., \.35, -aD\)/.test(terr));
ok('and puts no surf foam and no clear shallows on its pools', /seaD\(p\)\) \* seaW\(p\) \* \(1\. - vD\) \* \(1\. - vBog\)/.test(terr) && /floorC = mix\(floorC, diffuseColor\.rgb \* vec3\(\.55, \.58, \.4\), vBog\);/.test(terr));

console.log(failed ? `${failed} check(s) failed` : 'all passed');
process.exit(failed ? 1 : 0);
