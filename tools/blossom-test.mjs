// The blossom hills (벚꽃 동산, blossom.js): some 22 km west of the plazas, ~5 km across, always spring.
//   · where: 20–25 km out, wide gentle green ground, clear of the salt flats; no swamp, desert, hunting ground or
//     autumn walk inside; its lakes kept, its low banks lifted green, soft hills
//   · the ground: spring green, wildflower drifts, petals pink under the trees, the avenue's packed-earth path
//   · its plants (wonderFloraPlan.js): cherries, peach, almond, redbud, Tibetan cherry, azalea, spirea, stones, 14
//     wildflowers and pond lilies, each kind in its own groves, clumps and ground — none on a path — all in
//     blossom-flora.glb; seven footpaths, a score of small ponds
//   · the fair sky (blossomView.js), the meadow's sound (soundscape.js), its name and its ring on the map
//   node tools/blossom-test.mjs
import { readSrc } from './read-src.mjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { BLOSSOM, blossomField, blossomNear, blossomPlace, avenueAt, avenueDist, avenuePath, pathHere, AVENUE, TRAILS, wayAt, PONDS, pondEdge, petalsAt, blossomTree, treeKindAt, shrubAt, flowerWeights, FLOWERS, TREE_CELL, flowerPatch, swardAt } from '../src/blossom.js';
import { hash2 } from '../src/noise.js';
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

/* ---------------- massed, not scattered (seen from above a lone card is a thin cross) ---------------- */
{
  let n = 0, fp = 0, sw = 0, both = 0, rim = 0;
  for (let i = 0; i < 6000; i++) {
    const x = BLOSSOM.x + (hash2(i, 3) - 0.5) * 3000, z = BLOSSOM.z + (hash2(i, 7) - 0.5) * 3000;
    if (blossomField(x, z) < 0.6) continue;
    n++; const f = flowerPatch(x, z), g = swardAt(x, z);
    fp += f > 0.5; sw += g > 0.5; both += f > 0.5 && g > 0.5; rim += f > 0.05 && f < 0.95;
  }
  ok('wildflowers in drifts: 25-55% of the hills, with a narrow rim', fp / n > 0.25 && fp / n < 0.55 && rim / n < 0.15, `${(fp / n).toFixed(2)} rim ${(rim / n).toFixed(2)}`);
  ok('long grass in its own patches, never in a drift', sw / n > 0.15 && sw / n < 0.5 && both === 0, `${(sw / n).toFixed(2)}`);
  const gs = fs.readFileSync(path.join(ROOT, 'src/grass.js'), 'utf8');
  ok('grass.js: tufts and flower cards only in their patches there, and a flat carpet of blooms over the drifts', /swardAt\(x, z\)\) return 0/.test(gs) && /0\.9 \* flowerPatch\(x, z\)\) return 0/.test(gs) && /function makeCarpet/.test(gs) && /flatCard\(1\.25\)/.test(gs));
}

/* ---------------- the ground ---------------- */
{
  // a stretch of open meadow, and a tree's foot
  let meadow = null, tree = null;
  for (let j = 0; j < 200 && (!meadow || !tree); j++) for (let i = 0; i < 40 && (!meadow || !tree); i++) {
    const x = BLOSSOM.x - 600 + i * 31, z = BLOSSOM.z + 400 + j * 7;
    const s = sample(x, z);
    if (s.h < 3 || biome(s) !== 'meadow') continue;
    if (!tree) { const t = blossomTree(Math.floor(x / TREE_CELL), Math.floor(z / TREE_CELL)); if (t && /^cherry[ABC]$/.test(t.kind) && sample(t.x, t.z).h > 3) tree = t; }
    if (!meadow && petalsAt(x, z) === 0 && flowerPatch(x, z) === 0 && avenueDist(x, z) > 20) meadow = [x, z];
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
  for (const p of PONDS.slice(0, 4)) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) fl.push(...planBloomCell(Math.floor(p[0] / BLOOM_CELL) + i, Math.floor(p[1] / BLOOM_CELL) + j));
  for (const p of [...all, ...fl]) kinds[p.kind] = (kinds[p.kind] || 0) + 1;
  const want = ['cherryA', 'cherryB', 'cherryC', 'cherryOld', 'redbud', 'tibetan', 'peach', 'almond', 'azalea', 'spirea', 'boulder', 'limestone', 'cosmos', 'muhly', 'coneflower', 'daisy', 'yarrow', 'cornflower', 'lupine', 'bluebell', 'poppy', 'calpoppy', 'susan', 'gazania', 'iris', 'marigold', 'pondlily'];
  ok('cherries (three pinks, old lone ones), peach, almond, redbud, Tibetan cherry, azalea, spirea, stones, 14 wildflowers and pond lilies', want.every((k) => kinds[k] > 0), JSON.stringify(kinds));
  ok('every one on firm ground (the lilies on a pond, iris and marigolds in its shallows)', [...all, ...fl].every((p) => (p.kind === 'pondlily' ? sample(p.x, p.z).pond > 0.9 : sample(p.x, p.z).h > (p.kind === 'iris' || p.kind === 'marigold' ? -0.36 : 0.1)) && !sample(p.x, p.z).riv));
  ok('no flowers on the avenue or a footpath', fl.every((p) => pathHere(p.x, p.z) < 0.06));
  ok('nothing laid out far from the hills', planBlossomCell(0, 0).length === 0 && planBloomCell(0, 0).length === 0);
  ok('the trees stand where the petals fall (one grid for both)', all.filter((p) => /^cherry|redbud|peach|almond/.test(p.kind)).slice(0, 200).every((p) => petalsAt(p.x + 1.5, p.z) > 0.3 || avenueDist(p.x, p.z) < 12));
  const file = path.join(ROOT, 'public/assets/models/blossom-flora.glb');
  const b = fs.readFileSync(file), len = b.readUInt32LE(12), json = JSON.parse(b.slice(20, 20 + len).toString('utf8'));
  const names = new Set((json.meshes || []).map((m) => m.name).concat((json.nodes || []).map((q) => q.name)));
  const inFile = Object.keys(FLORA_KINDS).filter((k) => FLORA_KINDS[k].file === 'blossom');
  ok('blossom-flora.glb holds every kind (and the far makes of the trees)', inFile.every((k) => names.has(k + '_leaf') || names.has(k + '_bark')), inFile.filter((k) => !names.has(k + '_leaf') && !names.has(k + '_bark')).join(' '));
  ok('and stays small (< 3.6 MB)', b.length < 3.6e6, `${(b.length / 1024) | 0} KB`);
  ok('the trees swap to their far make beyond ~80 m', ['cherryA', 'cherryB', 'cherryC', 'redbud'].every((k) => FLORA_KINDS[k].lod && FLORA_KINDS[FLORA_KINDS[k].lod]));
}

/* ---------------- things grow together, footpaths, ponds ---------------- */
{
  // trees: a grove is mostly one kind (neighbours agree far more often than not)
  let same = 0, pairs = 0;
  for (let k = 0; k < 400; k++) {
    const x = BLOSSOM.x - 1500 + (k % 20) * 150, z = BLOSSOM.z - 1500 + Math.floor(k / 20) * 150;
    const a = treeKindAt(x, z, 0.5), b = treeKindAt(x + 12, z + 9, 0.5);
    pairs++; if (a === b) same++;
  }
  ok('trees stand in groves of their own kind', same / pairs > 0.8, `${same}/${pairs} neighbours alike`);
  const kinds = new Set();
  for (let k = 0; k < 900; k++) kinds.add(treeKindAt(BLOSSOM.x - 2000 + (k % 30) * 140, BLOSSOM.z - 2000 + Math.floor(k / 30) * 140, 0.5));
  ok('and every kind holds some ground of its own', ['cherryA', 'cherryB', 'cherryC', 'peach', 'almond', 'redbud', 'tibetan'].every((k) => kinds.has(k)), [...kinds].join(' '));
  // shrubs: in clumps
  let inClump = 0, m = 0;
  for (let k = 0; k < 2000; k++) { const x = BLOSSOM.x + (k % 50) * 3.1, z = BLOSSOM.z + Math.floor(k / 50) * 3.1; m++; if (shrubAt(x, z)[0] > 0.05) inClump++; }
  ok('shrubs grow in clumps, open ground between', inClump / m > 0.15 && inClump / m < 0.6, `${((inClump / m) * 100) | 0}% of ground in a clump`);
  // flowers: each to its own ground
  const w = new Array(FLOWERS.length).fill(0), top = (shade, dry, wet) => { let best = 0, cnt = {}; for (let k = 0; k < 600; k++) { flowerWeights(BLOSSOM.x + k * 7.3, BLOSSOM.z - k * 3.1, shade, dry, wet, w); best = w.indexOf(Math.max(...w)); cnt[FLOWERS[best][0]] = (cnt[FLOWERS[best][0]] || 0) + 1; } return cnt; };
  const shade = top(0.9, 0, 0), wet = top(0, 0, 1), dry = top(0, 1, 0);
  ok('bluebells in the groves\' shade', Object.entries(shade).sort((a, b) => b[1] - a[1])[0][0] === 'bluebell', JSON.stringify(shade));
  ok('iris and marigolds at the water', (wet.iris || 0) + (wet.marigold || 0) > 400, JSON.stringify(wet));
  ok('yarrow, California poppies, Susans and gazanias on the dry slopes', ['yarrow', 'calpoppy', 'susan', 'gazania'].reduce((a, k) => a + (dry[k] || 0), 0) > 250, JSON.stringify(dry));
  // footpaths
  ok('seven footpaths wander through', TRAILS.length >= 6);
  let dry2 = 0, n2 = 0;
  for (const T of TRAILS) for (let u = -T.len / 2; u <= T.len / 2; u += 30) { const [x, z] = wayAt(T, u); n2++; if (sample(x, z).h > 1) dry2++; }
  ok('over dry ground', dry2 / n2 > 0.95, `${dry2}/${n2}`);
  const [tx, tz] = wayAt(TRAILS[0], 50);
  const tc = groundColor(sample(tx, tz), tx, tz, [0, 0, 0]);
  ok('a footpath: narrow trodden earth', pathHere(tx, tz) > 0.9 && pathHere(tx + 4, tz + 4) < 0.5 && tc[0] > tc[2], tc.map((v) => v.toFixed(2)).join(' '));
  // ponds
  ok('a score of small ponds', PONDS.length >= 15);
  const wetOk = PONDS.every((p) => { const s = sample(p[0], p[1]); return s.h < -0.6 && s.pond > 0.9 && biome(s) === 'sea'; });
  ok('each holds water (the world\'s own, at 0)', wetOk);
  ok('with a bank back up to the meadow all round (most of the way: one may lie by a lake or a river)', PONDS.every((p) => [...Array(12)].filter((_, k) => { const q = sample(p[0] + Math.cos(k * 0.5236) * p[2] * 2.6, p[1] + Math.sin(k * 0.5236) * p[2] * 2.6); return q.pond === 0 && q.h > 1; }).length >= 8));
  ok('none on a path, none in another\'s water', PONDS.every((p) => avenueDist(p[0], p[1]) > p[2] + 10 && PONDS.every((q) => q === p || Math.hypot(q[0] - p[0], q[1] - p[1]) > 150)));
  const pb = groundColor(sample(PONDS[0][0] + PONDS[0][2] * 1.1, PONDS[0][1]), PONDS[0][0] + PONDS[0][2] * 1.1, PONDS[0][1], [0, 0, 0]);
  const sp = [0, 0, 0, 0]; splat(sample(PONDS[0][0] + PONDS[0][2] * 1.05, PONDS[0][1]), sp, 0);
  ok('its bank mossy, no sand, no surf', sp[1] < 0.05 && pb[1] >= pb[2], pb.map((v) => v.toFixed(2)).join(' '));
  ok('no tree in a pond', [...Array(200)].every((_, k) => { const t = blossomTree(Math.floor(PONDS[k % PONDS.length][0] / TREE_CELL) + (k % 3) - 1, Math.floor(PONDS[k % PONDS.length][1] / TREE_CELL) + ((k / 3) | 0) % 3 - 1); return !t || pondEdge(t.x, t.z) >= 3; }));
}

/* ---------------- the rest of the game ---------------- */
const view = read('src/blossomView.js'), main = read('src/main.js'), sound = read('src/soundscape.js'), grass = read('src/grass.js'), chunks = readSrc('chunks.js'), map = read('src/map.js'), ko = read('src/i18n/ko.js'), lic = read('public/assets/LICENSES.md'), flora = read('src/wonderFlora.js');
{ const wf = fs.readFileSync(path.join(ROOT, 'src/wonderFlora.js'), 'utf8');
  ok('the hills\' plants in soft colours, not loud primaries (softOf: blossom file only)', /uniform float uSoft/.test(wf) && /K\.file === 'blossom' \? \(TREE_KINDS\.has\(kind\) \? 0\.3 : 0\.6\) : 0/.test(wf)); }
ok('always fair weather there', /bn = blossomNear\(x, z\), w = bn > 0\.35 \? 'clear' : null/.test(view) && /weather\.steer\(w\)/.test(view) && blossomNear(BLOSSOM.x, BLOSSOM.z) === 1 && blossomNear(0, 0) === 0);
ok('petals drift down from the trees round you', /createBlossomView/.test(main) && /blossomView\.update\(dt, P\.x, P\.z/.test(main) && /petalGeometry/.test(view));
ok('it sounds of the meadow (its lakes too)', /s\.bloom > 0\.5 && \(b0 === 'sea' \|\| b0 === 'beach'\) \? 'meadow'/.test(sound));
ok('spring-green grass, a carpet of flower cards, the paths bare', /SPRING\[k\]/.test(grass) && /\(s\.bloom \|\| 0\) \* 0\.9/.test(grass) && /pathHere\(x, z\)/.test(grass));
ok('the land\'s own trees and rocks give way to its own', /s\.bloom > 0\.05 \+ hash2/.test(chunks));
{ const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  ok('?run=N speeds the run for testing (clamped 1..20)', /DEBUG_RUN = Math\.max\(1, Math\.min\(20/.test(mainSrc) && /runPaceFor\([^;]*\* DEBUG_RUN/.test(mainSrc)); }
ok('wonderFlora lays out and draws its cells', /planBlossomCell/.test(flora) && /planBloomCell/.test(flora) && /blossom-flora\.glb/.test(flora) && /emissiveMap = m\.map/.test(flora));
ok('the map rings it and names it', /getBlossom/.test(main) && /Cherry blossom hills/.test(map));
ok('...wherever you are, and no arrow hangs at the edge for it', /getBlossom: \(\) => BLOSSOM,/.test(main) && !/edgeArrow\(sx, sy, w, h, '#(d6588c|e0a860)'/.test(map));
{ const html = read('index.html'), css = read('src/style.css'), keys = [...map.match(/const KEY = \[([\s\S]*?)\];/)[1].matchAll(/\['(\w+)', '([^']+)'\]/g)], icons = map.slice(map.indexOf('const ICONS = {'), map.indexOf('function keyIcon'));
  ok('what the marks mean is behind a ?, each of them drawn as on the map and named in both languages', keys.length === 16 && keys.every(([, k, n]) => new RegExp('\\b' + k + ': \\(\\) =>').test(icons) && ko.includes(`'${n}':`)) && /id="mapKey" class="mb"/.test(html) && /<div id="legend" hidden>/.test(html));
  ok('no edges on the map\'s buttons and counts', /\.mb\{[^}]*border:0/.test(css) && !/#mapOnline\{[^}]*border/.test(css) && !/mapRight|Explorer's Map/.test(html)); }
ok('its groves are pink from far off too', /groveAt\(x, z\) > 0\.35 \? CHERRY/.test(read('src/farland.js')));
ok('Korean names', /'Cherry blossom hills': '벚꽃 동산'/.test(ko) && /'Cherry blossom avenue': '벚꽃길'/.test(ko));
ok('TreeGen\'s presets credited', /blossom-flora\.glb/.test(lic) && /Cherry Bloom/.test(lic));

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
