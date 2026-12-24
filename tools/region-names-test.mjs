// Region names (regionNames.js): two words, a word that colours the place and its kind of ground; no two places of a
// kind share a name within 20 km, side-by-side squares never do; salt flats and the blossom hills have their own.
//   node tools/region-names-test.mjs
import { readFileSync } from 'fs';
const M = await import('../src/regionNames.js');
const { SALTS } = await import('../src/wonders.js');
let n = 0, bad = 0;
const ok = (what, cond) => { n++; if (!cond) bad++; console.log((cond ? 'PASS  ' : 'FAIL  ') + what); };
const W = M.REGION_WORDS, ROAM = ['sea', 'river', 'beach', 'swamp', 'meadow', 'forest', 'jungle', 'mountain', 'snow', 'desert', 'volcano'];

// the lists
const dups = (a) => a.filter((v, i) => a.indexOf(v) !== i);
let clean = true, uniq = true;
for (const K of Object.values(W)) {
  for (const p of K.mods.concat(K.nouns)) if (p.length !== 2 || !p[0] || !p[1] || /\s/.test(p[0])) clean = false;
  if (dups(K.mods.map((m) => m[0])).length || dups(K.mods.map((m) => m[1])).length) uniq = false;
}
ok('every word has its Korean (one word, no space) and its English', clean);
ok('no word twice in a kind\'s list (Korean or English)', uniq);
const nk = Object.values(W).flatMap((K) => K.nouns.map((p) => p[0])), ne = Object.values(W).flatMap((K) => K.nouns.map((p) => p[1]));
ok('no two kinds share a place word (Korean or English): a forest is never named like a bog', !dups(nk).length && !dups(ne).length);

// the lattice
for (const k of ROAM) {
  const L = M.latticeOf(k, true), K = M.latticeOf(k);
  ok(`${k}: ${W[k].mods.length} words × ${W[k].nouns.length} places = ${L.N} names; the same name ${(L.min * 0.35).toFixed(1)} km apart at the nearest`, L.min >= M.LATTICE_MIN && K.b === L.b);
}
// seen on the ground: no name of a kind twice within 20 km (a few hundred squares checked against all round them)
const R = M.LATTICE_MIN - 1;
let clash = 0, sides = 0;
for (const k of ROAM) for (let t = 0; t < 40; t++) {
  const x0 = Math.floor(Math.sin(t * 7.1) * 600), z0 = Math.floor(Math.cos(t * 3.3) * 600), me = M.regionNameOf(x0, z0, k, true);
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    if ((dx || dz) && dx * dx + dz * dz <= R * R && M.regionNameOf(x0 + dx, z0 + dz, k, true) === me) clash++;
  }
  for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [1, -1]]) if (M.regionNameOf(x0 + dx, z0 + dz, k, true) === me) sides++;
}
ok('checked on the ground: no name of a kind comes back within 20 km', clash === 0);
ok('side-by-side squares never share a name', sides === 0);
ok('Korean and English name the same place alike (the same words, in step)', ROAM.every((k) => {
  const ko = M.regionWords(3, -8, k, true), en = M.regionWords(3, -8, k, false), K = W[k];
  return K.mods.findIndex((m) => m[0] === ko[0]) === K.mods.findIndex((m) => m[1] === en[0]) && K.nouns.findIndex((m) => m[0] === ko[1]) === K.nouns.findIndex((m) => m[1] === en[1]);
}));
ok('two words: "꾸미는 말 + 지형"', ROAM.every((k) => M.regionNameOf(11, 22, k, true).split(' ').length === 2));

// the salt flats: every square of every flat its own name
const salt = new Set(); let saltN = 0;
for (const S of SALTS) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { saltN++; salt.add(M.regionNameOf(Math.floor(S.x / 350) + dx, Math.floor(S.z / 350) + dz, 'salt', true)); }
ok(`the salt flats: all ${saltN} squares of the five named apart`, salt.size === saltN);
// the blossom hills (~6.7 km across): no name twice anywhere on them
const L = M.latticeOf('bloom', true);
ok(`the blossom hills: their names ${(L.min * 0.35).toFixed(1)} km apart at the nearest (wider than the hills)`, L.min * 350 > 2 * (2500 + 450 + 420) + 500);
ok('a ground newer than the lists is named as a meadow', M.regionNameOf(4, 4, 'lava', true) === M.regionNameOf(4, 4, 'meadow', true));

const prog = readFileSync(new URL('../src/progress.js', import.meta.url), 'utf8');
ok('the game names regions this way (and keeps them by square and ground, so saves stand)', /return regionNameOf\(rx, rz, kind, isKo, REGION\);/.test(prog) && /const rk = rx \+ ',' \+ rz \+ ',' \+ b \+ \(sp \? ',' \+ sp : ''\);/.test(prog) && /\(c\.bloom \|\| 0\) > 0\.5\) kind = 'bloom'/.test(prog));

console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
