// Headless checks for the coasts and the great falls:
//   · off the plazas every coral reef is as it always was (seaFields.js plazaSea); further out they grow only in the
//     warm seas, as in the real world: off the desert's and the jungle's coasts, never against a swamp or a meadow
//     (reefWarmth);
//   · every shore has its beach: the swamps keep back from the sea (swamp.js shoreNear);
//   · six great falls now, not one (wonders.js FALLSES), each a river spilling off a raised tableland into a pool
//     that runs out to the sea; the map marks them.
//
//   node tools/coast-falls-test.mjs
import { readFileSync } from 'fs';
import { sample, biome, seasonPlace } from '../src/world.js';
import { reefField, reefWarmth, reefPattern, plazaSea, PLAZA_SEA, PLAZA_FADE, REEF_AT, reefDepth } from '../src/seaFields.js';
import { fbm, vnoise } from '../src/noise.js';
import { swampField } from '../src/swamp.js';
import { FALLSES, FALLS, fallsOf, useFalls, wonderClear, fallsWorld, rimS, fallsWater, fallsDist, SALTS } from '../src/wonders.js';
import { planFalls } from '../src/wonderFloraPlan.js';
import { meetingCamps } from '../src/hubs.js';
import { sitesWithin } from '../src/landmarks.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const hubD = (x, z) => Math.min(...meetingCamps().map((h) => Math.hypot(h.x - x, h.z - z)));

/* ---------------- the reefs off the plazas: every one, just as they were ---------------- */
{
  // (the field as it was up to 1.2, written out here so nothing in seaFields.js can move it without this noticing)
  const was = (x, z) => fbm(x * 0.03 + 11.3, z * 0.03 - 7.7, 3) * 0.55 + 0.5 + vnoise(x * 0.13 - 3, z * 0.13 + 9) * 0.06;
  let n = 0, same = 0, reefs = 0, warm = 0;
  for (let x = -PLAZA_SEA; x <= PLAZA_SEA; x += 41) for (let z = -PLAZA_SEA; z <= PLAZA_SEA; z += 43) {
    if (Math.hypot(x, z) > PLAZA_SEA) continue;
    n++;
    if (reefField(x, z) === was(x, z)) same++;
    if (reefWarmth(x, z) === 1) warm++;
    if (reefField(x, z) > REEF_AT && sample(x, z).h < -3) reefs++;
  }
  ok('off the plazas the reef field is exactly what it was', same === n && warm === n, `${same} of ${n} spots, ${reefs} on a reef`);
  ok('...and that is a good way out (3 to 4.5 km)', PLAZA_SEA >= 3000 && PLAZA_SEA + PLAZA_FADE <= 4500);
  // out through the edge: what is added to the pattern never changes faster than the pattern itself does
  let jump = 0, own = 0, first = 0;
  for (let a = 0; a < 6.28; a += 0.05) for (let r = PLAZA_SEA - 20; r < PLAZA_SEA + PLAZA_FADE + 20; r += 2) {
    const c = Math.cos(a), s = Math.sin(a), d = (q) => reefField(c * q, s * q) - reefPattern(c * q, s * q);
    const j = Math.abs(d(r + 2) - d(r));
    jump = Math.max(jump, j); if (r < PLAZA_SEA + 60) first = Math.max(first, j);
    own = Math.max(own, Math.abs(reefPattern(c * (r + 2), s * (r + 2)) - reefPattern(c * r, s * r)));
  }
  ok('...easing out softly, no edge to be seen', jump < own && first < 0.005, `${jump.toFixed(3)} a step at most (the reefs' own pattern ${own.toFixed(3)}), ${first.toFixed(4)} at its start`);
}

/* ---------------- the reefs further out: only in the warm seas ---------------- */
{
  const R = 24000, step = 200;
  let reefs = 0, warm = 0, cold = 0;
  const by = {};
  for (let x = -R; x <= R; x += step) for (let z = -R; z <= R; z += step) {
    const s = sample(x, z);
    if (plazaSea(x, z) > 0 || s.h > -3 || reefDepth(-s.h) < 0.5 || reefField(x, z) <= REEF_AT + 0.05) continue;
    reefs++;
    if (reefWarmth(x, z) > 0.3) warm++; else cold++;
    // the land within 200 m round it
    const seen = new Set();
    for (let a = 0; a < 6.28; a += 0.785) for (let r = 20; r <= 200; r += 20) {
      const q = sample(x + Math.cos(a) * r, z + Math.sin(a) * r), b = biome(q);
      if (b !== 'sea') seen.add(q.swamp > 0.2 || q.marsh > 0.4 ? 'swamp' : b);
    }
    for (const b of seen) by[b] = (by[b] || 0) + 1;
  }
  ok('there are plenty of reefs to dive further out too (in 48 km square)', reefs > 110, `${reefs}`);
  ok('...all of them in the warm seas', cold === 0, `${warm} warm, ${cold} not`);
  ok('...off desert and jungle coasts', (by.desert || 0) + (by.jungle || 0) > reefs * 0.5, JSON.stringify(by));
  ok('...never against a swamp', (by.swamp || 0) <= reefs * 0.01, `${by.swamp || 0}`);
  ok('...nor a meadow', (by.meadow || 0) === 0, `${by.meadow || 0}`);
  // the warm seas: the same fields as the land's climate (world.js sample t, m)
  let hot = 0, n = 0;
  for (let x = -R; x <= R; x += 997) for (let z = -R; z <= R; z += 991) { const s = sample(x, z); if (plazaSea(x, z) > 0 || s.h > -2 || reefWarmth(x, z) < 0.5) continue; n++; if (s.t > 0.03) hot++; }
  ok('a warm sea lies in hot country (the land\'s own climate)', n > 10 && hot === n, `${hot}/${n}`);
}

/* ---------------- every shore has its beach ---------------- */
{
  const R = 24000, step = 100;
  let shore = 0, swampy = 0, sw = 0;
  for (let x = -R; x <= R; x += step) for (let z = -R; z <= R; z += step) {
    const s = sample(x, z);
    if (s.swamp > 0.5) sw++;
    if (s.h < -0.3 || s.h > 2.5 || s.riv) continue;
    let sea = false;
    for (const [dx, dz] of [[30, 0], [-30, 0], [0, 30], [0, -30]]) { const q = sample(x + dx, z + dz); if (q.h < -1 && !q.riv && biome(q) === 'sea') sea = true; }
    if (!sea) continue;
    shore++;
    if (biome(s) === 'swamp' || s.marsh > 0.4) swampy++;
  }
  ok('the swamps keep back from the sea: a beach on every shore', swampy <= shore * 0.003, `${swampy} of ${shore} shore spots swampy`);
  ok('...and there are swamps still (inland)', sw > 8000, `${sw} spots`);
  // the swamps' own country runs on as before, only kept back from the shore
  let inland = 0;
  for (let x = 6400; x <= 24000 && !inland; x += 37) for (let z = -6000; z <= 6000 && !inland; z += 41) if (swampField(x, z) > 0.9 && sample(x, z).swamp > 0.5) inland++;
  ok('...a swamp\'s ground where its country lies low inland', inland > 0);
}

/* ---------------- the great falls: six of them ---------------- */
ok('six great falls', FALLSES.length === 6 && FALLSES[0] === FALLS);
ok('the first is where it always was', FALLS.x === -3497 && FALLS.z === 2109);
{
  let apart = Infinity;
  for (const a of FALLSES) for (const b of FALLSES) if (a !== b) apart = Math.min(apart, Math.hypot(a.x - b.x, a.z - b.z));
  ok('they lie far apart (each its own journey)', apart > 6000, `${apart | 0} m`);
  ok('...and away from the salt flats', FALLSES.every((G) => SALTS.every((S) => Math.hypot(S.x - G.x, S.z - G.z) > 3000)));
  ok('...out every way from the plazas', new Set(FALLSES.map((G) => Math.round(Math.atan2(G.x, -G.z) / (Math.PI / 3)))).size >= 5);
  ok('the new ones a long way out (9–27 km)', FALLSES.slice(1).every((G) => hubD(G.x, G.z) > 9000 && hubD(G.x, G.z) < 27000), FALLSES.slice(1).map((G) => (hubD(G.x, G.z) / 1000).toFixed(1)).join(' '));
}
for (const [k, G] of FALLSES.entries()) {
  useFalls(G);
  const top = G.lift + 0.4, tag = `#${k} (${G.x}, ${G.z})`;
  const [lx, lz] = fallsWorld(rimS(0) - 12, 0, G), [fx, fz] = fallsWorld(rimS(0) + 6, 0, G);
  const above = sample(lx, lz), below = sample(fx, fz);
  ok(`${tag}: the river runs level up on the tableland`, Math.abs(fallsWater(lx, lz) - top) < 0.01 && above.h < top && above.h > top - 1.5 && biome(above) === 'river');
  ok(`${tag}: a tall drop off the rim into a deep pool`, below.h < -3 && top - below.h > 30, `${(top - below.h).toFixed(1)} m`);
  let wide = 0;
  for (let t = -G.hw + 4; t <= G.hw - 4; t += 4) { const [x, z] = fallsWorld(rimS(t) - 8, t, G); if (sample(x, z).riv && fallsWater(x, z) > top - 0.1) wide++; }
  ok(`${tag}: the falls are wide`, wide >= 22, `${wide}`);
  let cliffs = true;
  for (const t of [-G.hw - 50, G.hw + 50]) { const [ax, az] = fallsWorld(-10, t, G), [bx, bz] = fallsWorld(8, t, G); if (sample(ax, az).h - sample(bx, bz).h < 15) cliffs = false; }
  ok(`${tag}: dry cliffs either side of them`, cliffs);
  // the pool opens downstream into water that reaches the sea
  let sea = -1;
  {
    const S = 6, [px, pz] = fallsWorld(rimS(0) + 20, 0, G), seen = new Set(), q = [[0, 0, 0]];
    while (q.length && sea < 0) {
      const [i, j, d] = q.shift(), key = i + ',' + j;
      if (seen.has(key) || d > 1200) continue;
      seen.add(key);
      const s0 = sample(px + i * S, pz + j * S);
      if (s0.h > -0.3) continue;
      if (biome(s0) === 'sea') { sea = d; break; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) q.push([i + di, j + dj, d + S]);
    }
  }
  ok(`${tag}: the water below runs on to the sea`, sea > 0, `${sea} m`);
  const [gx, gz] = fallsWorld(-200, 70, G), gb = biome(sample(gx, gz));
  ok(`${tag}: the tableland is grass and wood (the land raised)`, ['meadow', 'forest', 'jungle', 'river'].includes(gb), gb);
  ok(`${tag}: a place name and a roar`, seasonPlace(fx, fz) === 'Great falls' && fallsDist(fx, fz) < 20);
  // the river that feeds it: water all the way up its raised valley, rising toward the rim, never in steps
  let broken = '', steps = 0;
  for (let i = 1; i < 14; i++) {
    const [x, z] = G.river[i], wl = fallsWater(x, z), q = sample(x, z);
    if (wl < 0 || q.h > wl || biome(q) !== 'river') broken += ` ${i}`;
    if (i > 1 && fallsWater(...G.river[i - 1]) - wl > 3) steps++;
  }
  ok(`${tag}: a river runs up to the rim`, !broken, broken);
  ok(`${tag}: ...its surface rising to the rim, no steps`, steps === 0);
  ok(`${tag}: the nearest falls is this one (one is drawn at a time)`, fallsOf(G.x + 300, G.z - 200) === G);
  ok(`${tag}: its riverside wood grows`, planFalls(8, G).length > 200);
  ok(`${tag}: no mine, ruin or lookout in the open ground round it`, ['mine', 'ruin', 'lookout'].every((k) => sitesWithin(k, G.x, G.z, 400).every((q) => wonderClear(q.x, q.z) < 0.2)));
}
{
  const src = readFileSync(new URL('../src/map.js', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  ok('the map marks the great falls within 20 km of you', /extra\.getFalls/.test(src) && /getFalls: \(\) => FALLSES\.filter/.test(main));
  const view = readFileSync(new URL('../src/wondersView.js', import.meta.url), 'utf8');
  ok('the view draws the nearest falls, and drops it for another', /falls\.G !== G/.test(view) && /makeFalls\(env, G\)/.test(view));
}
{
  const t0 = performance.now();
  for (let k = 0; k < 200000; k++) sample(9000 + (k % 400) * 3, -8000 + ((k / 400) | 0) * 3);
  const ms = performance.now() - t0;
  ok('the terrain is no slower to ask (swamp country by the sea)', ms < 1500, `${ms.toFixed(0)} ms / 200k`);
}
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
