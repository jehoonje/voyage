// The water lilies' flowers open with the morning and close for the night (treeModels.js aPetal, vegetation.js): the
// petals alone move (never a pad, never the bones or mushrooms that share the material), by whether the sun is up
// (ATMOS.day, set by sky.js); a closed bud stays within its flower's own spot.
import { readFileSync } from 'node:fs';
import { buildModels } from '../src/treeModels.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const M = buildModels(), g = M.lilies, A = g.attributes.aPetal, P = g.attributes.position;
let petals = 0, lowest = 9;
for (let i = 0; i < P.count; i++) if (A.getX(i) > 0.5) { petals++; lowest = Math.min(lowest, P.getY(i)); }
ok(petals > 60 && lowest > 0.032, `the petals and hearts alone (${petals} corners, none as low as the pads)`);
ok(!M.bones?.attributes?.aPetal && !M.mushrooms?.attributes?.aPetal, 'nothing else marked');
const veg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8'), sky = readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8'), at = readFileSync(new URL('../src/atmos.js', import.meta.url), 'utf8');
ok(at.includes('day: { value: 1 }') && sky.includes('ATMOS.day.value = el >= 0 ? sstep(0, 0.15, el) : 0;'), 'whether the sun is up, from the sky (the moon\'s light does not open them)');
ok(veg.includes('sh.uniforms.uDay = ATMOS.day;') && veg.includes("key() + '|petals'") && veg.includes('transformed.xz = c + o * (1. - .72 * shut);'), 'drawn in toward the flower\'s middle and up when shut');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
