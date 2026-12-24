// Meeting camps every 10 km (hubs.js): besides the four near the middle, a camp in each 10 km square of the world
// (at the pleasant spot nearest its centre); Travel takes you to the nearest one.
//   node tools/plaza-grid-test.mjs
import { readFileSync } from 'fs';
const H = await import('../src/hubs.js');
const { sample, biome } = await import('../src/world.js');
const src = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let n = 0, bad = 0;
const ok = (what, cond) => { n++; if (!cond) bad++; console.log((cond ? 'PASS  ' : 'FAIL  ') + what); };

const four = H.meetingCamps();
ok('the four near the middle stay as they were', four.length === 4 && four.every((h, k) => h.id === 'hub-' + k));
ok('the middle square has only the four', H.gridCamp(0, 0) === null);
const cells = [];
for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i || j) cells.push([i, j, H.gridCamp(i, j)]);
const found = cells.filter((c) => c[2]);
ok(`a camp in (nearly) every other 10 km square (${found.length}/${cells.length})`, found.length >= cells.length * 0.8);
ok('each in its own square, near its centre', found.every(([i, j, c]) => Math.hypot(c.x - i * H.CAMP_GRID, c.z - j * H.CAMP_GRID) <= 3300));
ok('each on gentle, dry, pleasant ground', found.every(([, , c]) => { const s = sample(c.x, c.z); return s.h > 1.2 && ['forest', 'meadow', 'jungle'].includes(biome(s)); }));
ok('the same for every player (worked out from the land alone)', JSON.stringify(H.gridCamp(2, -1)) === JSON.stringify(H.gridCamp(2, -1)) && H.gridCamp(2, -1).id === 'hub-2_-1');
{
  const a = H.gridCamp(1, 0), b = H.gridCamp(2, 0);
  ok('neighbours some 10 km apart', a && b && Math.hypot(a.x - b.x, a.z - b.z) > 5000 && Math.hypot(a.x - b.x, a.z - b.z) < 16000);
}
{
  const c = H.gridCamp(1, 1), near = H.nearestCamp(c.x + 300, c.z - 200);
  ok('the nearest camp to a place out there is its own square\'s', near.id === c.id && Math.abs(near.d - Math.hypot(300, 200)) < 1e-6);
  const mid = H.nearestCamp(four[0].x + 50, four[0].z);
  ok('...and near the middle, one of the four', mid.id === four[0].id);
  ok('camps round a place: the ones within the distance', H.campsNear(c.x, c.z, 50).some((q) => q.id === c.id) && !H.campsNear(c.x + 4000, c.z, 50).length);
}
{
  const main = src('src/main.js');
  ok('Travel goes to the nearest camp', /const near0 = nearestCamp\(P\.x, P\.z\)/.test(main) && !/busiestCamp/.test(main) && /arrive at the nearest meeting camp/.test(main));
  ok('every camp near you gets its fire and signpost; the full map marks the first four plazas only', /for \(const h of campsNear\(P\.x, P\.z, 450\)\)/.test(main) && /getHubs: \(\) => meetingCamps\(\)/.test(main));
  ok('no building, no hunting grounds and no tall grass on any camp', /if \(campsNear\(x, z, R \+ 26\)\.length\) return 'Too close to a meeting camp'/.test(main) && /!campsNear\(x, zz, PLAZA_CLEAR \+ r\)\.length/.test(src('src/zones.js')) && /campsNear\(x, z, 11\)/.test(src('src/turf.js')) && /const tr = trampled\(x, z\);\s+if \(!tr\) return 0;/.test(src('src/grass.js')));
  ok('fallen in the wild: back at the nearest camp', /const best = nearestCamp\(P\.x, P\.z\)/.test(src('src/hunting.js')));
  ok('in Korean', /'You will leave this place and arrive at the nearest meeting camp\.': '/.test(src('src/i18n/ko.js')));
}
{
  const t = performance.now(); for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) H.gridCamp(i + 40, j + 40);
  ok(`quick to work out (169 squares in ${(performance.now() - t).toFixed(0)} ms)`, performance.now() - t < 3000);
}
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
