// More salt flats (wonders.js SALTS): the first ~9 km out east, four more further out, each a level white basin of
// its own; the map marks the ones within 20 km of you.
//   node tools/salt-flats-test.mjs
import { readFileSync } from 'fs';
const W = await import('../src/world.js');
const { SALTS, SALT, saltOf, saltAt, saltNear } = await import('../src/wonders.js');
let n = 0, bad = 0;
const ok = (what, cond) => { n++; if (!cond) bad++; console.log((cond ? 'PASS  ' : 'FAIL  ') + what); };

ok('five salt flats, the first where it always was', SALTS.length === 5 && SALT === SALTS[0] && SALT.x === 9160 && SALT.z === -3800);
for (const S of SALTS) {
  let lvl = 0, white = 0, k = 0;
  for (let r = 0; r <= S.r - 60; r += 40) for (let q = 0; q < 16; q++) {
    const a = q * Math.PI / 8, x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r, s = W.sample(x, z);
    k++; if (Math.abs(s.h - S.h) < 0.01) lvl++; if (W.biome(s) === 'salt') white++;
  }
  ok(`the flat at ${S.x}, ${S.z} (${(Math.hypot(S.x, S.z) / 1000).toFixed(1)} km out) is level white crust`, lvl === k && white === k);
  ok(`  ...its own: nearest to itself, crust in the middle, near it`, saltOf(S.x, S.z) === S && saltAt(S.x, S.z) === 1 && saltNear(S.x + S.r, S.z) > 0.99);
}
ok('far apart (at least 10 km between any two)', SALTS.every((a, i) => SALTS.every((b, j) => i === j || Math.hypot(a.x - b.x, a.z - b.z) > 10000)));
ok('no crust out in the open between them', saltAt(0, 0) === 0 && saltAt(5000, 5000) === 0 && saltNear(0, 0) === 0);
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), map = readFileSync(new URL('../src/map.js', import.meta.url), 'utf8');
ok('the map marks the salt flats within 20 km of you', /const SALT_SHOW = 20000;/.test(main) && /getSalts: \(\) => SALTS\.filter\(\(sf\) => Math\.hypot\(sf\.x - P\.x, sf\.z - P\.z\) <= SALT_SHOW\)/.test(main) && /extra\.getSalts \? extra\.getSalts\(\)/.test(map));
const view = readFileSync(new URL('../src/wondersView.js', import.meta.url), 'utf8');
ok('the nearest flat is the one drawn (and its mirror at its own height)', /const SALT = saltOf\(px, pz\)/.test(view) && /salt\.S !== SALT/.test(view));
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
