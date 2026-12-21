// The blossom hills (벚꽃 동산, blossom.js): some 22 km west of the plazas, ~5 km across, always spring.
//   · where: 20–25 km out, wide gentle green ground, clear of the salt flats; no swamp, desert, hunting ground or
//     autumn walk inside; its lakes kept, its low banks lifted green, soft hills
//   · the ground: spring green, wildflower drifts, petals pink under the trees, the avenue's packed-earth path
//   · its plants (wonderFloraPlan.js): cherries, redbuds, azalea, spirea, stones, seven wildflowers — on firm dry
//     ground, none on the path or in the water — all in blossom-flora.glb
//   · the fair sky (blossomView.js), the meadow's sound (soundscape.js), its name and its ring on the map
//   node tools/blossom-test.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { BLOSSOM, blossomField, blossomNear, blossomPlace, avenueAt, avenueDist, avenuePath, AVENUE, petalsAt, blossomTree, TREE_CELL } from '../src/blossom.js';
import { sample, biome, groundColor, splat, seasonPlace } from '../src/world.js';
import { SALTS } from '../src/wonders.js';
import { zonesNear } from '../src/zones.js';
import { swampField } from '../src/swamp.js';
import { walkOf, WALK_CELL } from '../src/walks.js';
import { FLORA_KINDS, planBlossomCell, planBloomCell, BLOSSOM_CELL, BLOOM_CELL } from '../src/wonderFloraPlan.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/* ---------------- where ---------------- */
const D = Math.hypot(BLOSSOM.x, BLOSSOM.z);
ok('some 20–25 km from the first plaza', D - BLOSSOM.r > 19000 && D + BLOSSOM.r < 25500, `${(D / 1000).toFixed(1)} km to its middle`);
ok('about 5 km across', BLOSSOM.r * 2 >= 4500 && BLOSSOM.r * 2 <= 6000);
ok('well clear of every salt flat', SALTS.every((S) => Math.hypot(S.x - BLOSSOM.x, S.z - BLOSSOM.z) > BLOSSOM.r + BLOSSOM.edge + 800));
const cnt = {}; let n = 0, land = 0, swamp = 0;
for (let z = -2300; z <= 2300; z += 115) for (let x = -2300; x <= 2300; x += 115) {
  if (x * x + z * z > 2300 * 2300) continue;
  const s = sample(BLOSSOM.x + x, BLOSSOM.z + z), b = biome(s);
  cnt[b] = (cnt[b] || 0) + 1; n++;
  if (s.h > 0.5) land++;
  if (x * x + z * z < 1800 * 1800 && swampField(BLOSSOM.x + x, BLOSSOM.z + z) > 0) swamp++; // (its ragged edge may meet swamp country)
}
ok('most of its land is green meadow', (cnt.meadow || 0) / land > 0.85, JSON.stringify(cnt));
ok('no swamp, no desert inside', !swamp && !cnt.desert && (cnt.swamp || 0) < n * 0.01, `swamp field ${swamp}, swamp ground ${cnt.swamp || 0}`);
ok('its lakes stay', (cnt.sea || 0) + (cnt.river || 0) > n * 0.05);
ok('no hunting ground in it (no wolves, no crocodiles)', zonesNear(BLOSSOM.x, BLOSSOM.z, BLOSSOM.r + 400).every((z) => blossomField(z.x, z.z) === 0 && Math.hypot(z.x - BLOSSOM.x, z.z - BLOSSOM.z) > BLOSSOM.r));
{
  let inside = 0;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const w = walkOf(Math.floor(BLOSSOM.x / WALK_CELL) + i, Math.floor(BLOSSOM.z / WALK_CELL) + j);
    if (w && w.pts) for (let k = 0; k < w.pts.length; k += 2) if (blossomField(w.pts[k], w.pts[k + 1]) > 0) { inside++; break; }
  }
  ok('no autumn walk runs into its spring', inside === 0);
}
ok('outside it nothing changes', blossomField(0, 0) === 0 && blossomField(BLOSSOM.x + 4000, BLOSSOM.z) === 0 && sample(0, 0).bloom === 0);

/* ---------------- the avenue ---------------- */
{
  let dry = 0, m = 0;
  for (let u = -AVENUE.len / 2; u <= AVENUE.len / 2; u += 40) { const [x, z] = avenueAt(u); m++; if (sample(x, z).h > 1) dry++; }
  ok('the cherry avenue runs over dry ground (nearly) all the way', dry / m > 0.95, `${dry}/${m}`);
  const [x, z] = avenueAt(100);
  ok('on its path: packed earth', avenuePath(x, z) > 0.9 && avenueDist(x, z) < 0.5);
  const s = sample(x, z), c = groundColor(s, x, z, [0, 0, 0]);
  ok('the path is earth-coloured', c[0] > c[2] && c[1] < 0.6, c.map((v) => v.toFixed(2)).join(' '));
  ok('its name: the cherry blossom avenue', blossomPlace(x, z) === 'Cherry blossom avenue' && seasonPlace(x, z) === 'Cherry blossom avenue');
}

/* ---------------- the ground ---------------- */
{
  // a stretch of open meadow, and a tree's foot
  let meadow = null, tree = null;
  for (let j = 0; j < 200 && (!meadow || !tree); j++) for (let i = 0; i < 40 && (!meadow || !tree); i++) {
    const x = BLOSSOM.x - 600 + i * 31, z = BLOSSOM.z + 400 + j * 7;
    const s = sample(x, z);
    if (s.h < 3 || biome(s) !== 'meadow') continue;
    if (!tree) { const t = blossomTree(Math.floor(x / TREE_CELL), Math.floor(z / TREE_CELL)); if (t && sample(t.x, t.z).h > 3) tree = t; }
    if (!meadow && petalsAt(x, z) === 0 && avenueDist(x, z) > 20) meadow = [x, z];
  }
  const g = groundColor(sample(...meadow), ...meadow, [0, 0, 0]);
  ok('the meadow is fresh spring green', g[1] > g[0] && g[1] > g[2] && g[1] > 0.5, g.map((v) => v.toFixed(2)).join(' '));
  const p = groundColor(sample(tree.x + 1.2, tree.z), tree.x + 1.2, tree.z, [0, 0, 0]);
  ok('under a cherry: fallen petals, pink', petalsAt(tree.x + 1.2, tree.z) > 0.5 && p[0] > p[1] && p[2] > p[1] * 0.85, p.map((v) => v.toFixed(2)).join(' '));
  const w = [0, 0, 0, 0]; splat(sample(...meadow), w, 0);
  ok('grass, not sand, by its waters', w[1] < 0.05);
  ok('the place is named the blossom hills', blossomPlace(...meadow) === 'Cherry blossom hills');
}

/* ---------------- its plants ---------------- */
{
  const ci = Math.floor(BLOSSOM.x / BLOSSOM_CELL), cj = Math.floor(BLOSSOM.z / BLOSSOM_CELL), all = [], kinds = {};
  for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) all.push(...planBlossomCell(ci + i * 3, cj + j * 3));
  const ai = Math.floor((AVENUE.x) / BLOSSOM_CELL), aj = Math.floor(AVENUE.z / BLOSSOM_CELL);
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) all.push(...planBlossomCell(ai + i, aj + j));
  const fl = [];
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) fl.push(...planBloomCell(Math.floor((BLOSSOM.x - 400) / BLOOM_CELL) + i * 4, Math.floor((BLOSSOM.z + 600) / BLOOM_CELL) + j * 4));
  for (const p of [...all, ...fl]) kinds[p.kind] = (kinds[p.kind] || 0) + 1;
  const want = ['cherryA', 'cherryB', 'cherryC', 'redbud', 'azalea', 'spirea', 'boulder', 'limestone', 'cosmos', 'muhly', 'daisy', 'cornflower', 'lupine', 'poppy', 'calpoppy'];
  ok('cherries in three pinks, redbuds, azalea, spirea, stones and seven wildflowers', want.every((k) => kinds[k] > 0), JSON.stringify(kinds));
  ok('every one on dry, firm ground', [...all, ...fl].every((p) => sample(p.x, p.z).h > 0.8 && !sample(p.x, p.z).riv));
  ok('no flowers on the avenue\'s path', fl.every((p) => avenuePath(p.x, p.z) < 0.06));
  ok('nothing laid out far from the hills', planBlossomCell(0, 0).length === 0 && planBloomCell(0, 0).length === 0);
  ok('the trees stand where the petals fall (one grid for both)', all.filter((p) => /^cherry|redbud/.test(p.kind)).slice(0, 200).every((p) => petalsAt(p.x + 1.5, p.z) > 0.3 || avenueDist(p.x, p.z) < 12));
  const file = path.join(ROOT, 'public/assets/models/blossom-flora.glb');
  const b = fs.readFileSync(file), len = b.readUInt32LE(12), json = JSON.parse(b.slice(20, 20 + len).toString('utf8'));
  const names = new Set((json.meshes || []).map((m) => m.name).concat((json.nodes || []).map((q) => q.name)));
  const inFile = Object.keys(FLORA_KINDS).filter((k) => FLORA_KINDS[k].file === 'blossom');
  ok('blossom-flora.glb holds every kind (and the far makes of the trees)', inFile.every((k) => names.has(k + '_leaf') || names.has(k + '_bark')), inFile.filter((k) => !names.has(k + '_leaf') && !names.has(k + '_bark')).join(' '));
  ok('and stays small (< 2 MB)', b.length < 2e6, `${(b.length / 1024) | 0} KB`);
  ok('the trees swap to their far make beyond ~80 m', ['cherryA', 'cherryB', 'cherryC', 'redbud'].every((k) => FLORA_KINDS[k].lod && FLORA_KINDS[FLORA_KINDS[k].lod]));
}

/* ---------------- the rest of the game ---------------- */
const view = read('src/blossomView.js'), main = read('src/main.js'), sound = read('src/soundscape.js'), grass = read('src/grass.js'), chunks = read('src/chunks.js'), map = read('src/map.js'), ko = read('src/i18n/ko.js'), lic = read('public/assets/LICENSES.md'), flora = read('src/wonderFlora.js');
ok('always fair weather there', /blossomNear\(x, z\) > 0\.35 \? 'clear' : null/.test(view) && /weather\.steer\(w\)/.test(view) && blossomNear(BLOSSOM.x, BLOSSOM.z) === 1 && blossomNear(0, 0) === 0);
ok('petals drift down from the trees round you', /createBlossomView/.test(main) && /blossomView\.update\(dt, P\.x, P\.z/.test(main) && /petalGeometry/.test(view));
ok('it sounds of the meadow (its lakes too)', /s\.bloom > 0\.5 && \(b0 === 'sea' \|\| b0 === 'beach'\) \? 'meadow'/.test(sound));
ok('spring-green grass, a carpet of flower cards, the path bare', /SPRING\[k\]/.test(grass) && /\(s\.bloom \|\| 0\) \* 0\.9/.test(grass) && /avenuePath\(x, z\)/.test(grass));
ok('the land\'s own trees and rocks give way to its own', /s\.bloom > 0\.05 \+ hash2/.test(chunks));
ok('wonderFlora lays out and draws its cells', /planBlossomCell/.test(flora) && /planBloomCell/.test(flora) && /blossom-flora\.glb/.test(flora) && /emissiveMap = m\.map/.test(flora));
ok('the map rings it and names it', /getBlossom/.test(main) && /Cherry blossom hills/.test(map));
ok('Korean names', /'Cherry blossom hills': '벚꽃 동산'/.test(ko) && /'Cherry blossom avenue': '벚꽃길'/.test(ko));
ok('TreeGen\'s presets credited', /blossom-flora\.glb/.test(lic) && /Cherry Bloom/.test(lic));

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
