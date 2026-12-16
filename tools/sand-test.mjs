// Desert sand that reads as sand (terrainMaterial.js): the desert's long bright ripple lines are gone from its colour
// (the beaches keep theirs, as they were). Instead: tiny wind ripples (~14 cm) as relief
// only, close by, none on steep slip faces, none where they'd shimmer; grain, small pebbles and the odd glinting
// quartz grain up close; patches and faint wind streaks over tens of metres; a dune's steep faces a shade darker.
// The ground's height is not touched (world.js): the 1.1.1 apps see the same dunes.
//   node tools/sand-test.mjs
import { readFileSync } from 'fs';
const tm = readFileSync(new URL('../src/terrainMaterial.js', import.meta.url), 'utf8');
const world = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
let n = 0, bad = 0;
const ok = (name, c) => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}`); };
const sandPart = tm.slice(tm.indexOf('// beach and riverbank sand'), tm.indexOf('// rock: strata bands'));
ok('the desert\'s painted ripple lines are gone', !/ridge\*fade/.test(tm) && !/\.3\*ridge/.test(tm));
ok('the beaches are as they were (broad ripples, their old bump)', /vec3 sand = base\*\(\.92 \+ \.09\*rip\*fade/.test(tm) && /mix\(rip \* \.025, micro/.test(tm));
ok('desert: tiny ripples (~14 cm), asymmetric, as relief only', /\/ \.14 \+/.test(sandPart) && /rt < \.7/.test(sandPart));
ok('...close by only, none on slip faces, none where they would shimmer', /smoothstep\(6\., 28\., vDist\)/.test(sandPart) && /1\. - sSteep/.test(sandPart) && /fwidth\(sq\)/.test(sandPart));
ok('grain and small pebbles up close', /vn\(p \* 28\.\)/.test(sandPart) && /pebble/.test(sandPart));
ok('the odd quartz grain glints, flickering as the eye moves, not when wet', /cameraPosition/.test(sandPart) && /sandGlint = glint \* \(1\. - uWet\) \* vD/.test(sandPart) && /sandGlint \* b\.y/.test(tm));
ok('patches and wind streaks over tens of metres', /patchy/.test(sandPart) && /streak/.test(sandPart));
ok('steep faces a shade darker: the dunes read from afar', /1\. - \.14 \* sSteep/.test(sandPart));
ok('the sea floor keeps its own ripples (rip still there)', /float rip = /.test(sandPart) && /\(rip - \.5\) \* \.3 \* b\.y/.test(tm));
ok('the dunes\' height is as it was (world.js unchanged there)', /crest \* crest \* 4\.2 \* field/.test(world));
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
