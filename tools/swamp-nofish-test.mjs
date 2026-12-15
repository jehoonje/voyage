// No fishing and no message bottles in a swamp (swamp.js boggy; fishing.js, bottles.js, main.js): the pools are murky
// and go nowhere. Everywhere else the water is as it was: the sea's shores and the rivers near the plazas are not boggy.
//
//   node tools/swamp-nofish-test.mjs
import fs from 'fs';
import { sample } from '../src/world.js';
import { boggy, SWAMP_FROM } from '../src/swamp.js';
import { zoneOf } from '../src/zones.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

/* the water in the swamps: boggy */
let pools = 0, bog = 0;
for (let j = -22; j < 22; j++) for (let i = -22; i < 22; i++) {
  const z = zoneOf(i, j); if (!z || z.kind !== 'swamp') continue;
  for (let k = 0; k < 400; k++) {
    const a = k * 0.61, r = (k % 20) / 20 * z.r * 0.8, s = sample(z.x + Math.sin(a) * r, z.z + Math.cos(a) * r);
    if (s.h < -0.05 && s.swamp > 0.5) { pools++; if (boggy(s)) bog++; }
  }
}
ok('a swamp’s pools are all boggy (no line, no bottle)', pools > 50 && bog === pools, `${bog}/${pools}`);

/* the water nearer home: not */
let water = 0, wrong = 0;
for (let x = -SWAMP_FROM + 400; x < SWAMP_FROM - 400; x += 37) for (let z = -SWAMP_FROM + 400; z < SWAMP_FROM - 400; z += 37) {
  if (Math.hypot(x, z) > SWAMP_FROM - 400) continue;
  const s = sample(x, z);
  if (s.h < -0.3) { water++; if (boggy(s)) wrong++; }
}
ok('the sea and the rivers short of the swamps are not', water > 200 && wrong === 0, `${wrong}/${water}`);

const fishing = read('src/fishing.js'), bottles = read('src/bottles.js'), main = read('src/main.js');
ok('fishing: nowhere to cast in a swamp, from the bank or a boat', /if \(bogHere\(\)\) return null;[^\n]*\n\s*if \(afloat\(\)\) return spotFromBoat\(\);/.test(fishing));
ok('bottles: none set afloat from a swamp, nor toward its water', /if \(boggy\(here\)\) return null;/.test(bottles) && /!s\.riv && !boggy\(s\)/.test(bottles));
ok('the button says why rather than nothing', /mode = 'fishSwamp'; label = tt\('Fishing · not in a swamp'\)/.test(main) && /mode === 'fishSwamp'\) progress\.toast/.test(main));
const ko = read('src/i18n/ko.js');
ok('in Korean', ['Fishing · not in a swamp', 'No fishing or bottles in a swamp', 'The water is too murky · find a river or the sea'].every((k) => ko.includes(`'${k}':`)));

console.log(failed ? `${failed} check(s) failed` : 'all passed');
process.exit(failed ? 1 : 0);
