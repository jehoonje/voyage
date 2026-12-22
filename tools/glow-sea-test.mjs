// Headless checks for the glowing sea (glowSea.js):
//   · the same for everyone (from the place and the night alone); a glowing tide about one night in five;
//   · patchy along the coasts: faint in places, bright in others; brighter on a tide night; warm seas brighter;
//   · only stirred water shines, only by night: the sea's folding crests, the beach's breaking waves and the wakes,
//     all reading one shared value that main.js eases from dark to dark.
//
//   node tools/glow-sea-test.mjs
import { readFileSync } from 'fs';
import { glowAt, isGlowTide } from '../src/glowSea.js';
import { reefWarmth } from '../src/seaFields.js';
import { ATMOS } from '../src/atmos.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

ok('the same for everyone', glowAt(1234, -567, 42) === glowAt(1234, -567, 42));
let tides = 0; for (let n = 0; n < 5000; n++) if (isGlowTide(n)) tides++;
ok('a glowing tide about one night in five', Math.abs(tides / 5000 - 0.2) < 0.03, `(${(tides / 50).toFixed(1)} %)`);
let tideN = 0, calmN = 0; for (let n = 1; !tideN || !calmN; n++) { if (isGlowTide(n) && !tideN) tideN = n; if (!isGlowTide(n) && !calmN) calmN = n; }
const vals = [], warm = [], cold = [];
let tideSum = 0, calmSum = 0;
for (let i = 0; i < 2000; i++) {
  const x = (i % 50) * 400 - 10000, z = Math.floor(i / 50) * 400 - 8000;
  const v = glowAt(x, z, tideN); vals.push(v); tideSum += v; calmSum += glowAt(x, z, calmN);
  (reefWarmth(x, z) > 0.7 ? warm : reefWarmth(x, z) < 0.3 ? cold : []).push(glowAt(x, z, tideN));
}
vals.sort((a, b) => a - b);
ok('patchy: faint in places, bright in others (a tide night)', vals[Math.floor(vals.length * 0.15)] < 0.2 && vals[Math.floor(vals.length * 0.9)] > 0.3, `(${vals[300].toFixed(2)} … ${vals[1800].toFixed(2)})`);
ok('a glowing tide night is brighter', tideSum > calmSum * 1.8);
const avg = (a) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
ok('warm seas glow more', !warm.length || !cold.length || avg(warm) > avg(cold), `(${avg(warm).toFixed(2)} vs ${avg(cold).toFixed(2)})`);
ok('in range', vals[0] >= 0 && vals[vals.length - 1] <= 1);

const ocean = readFileSync(new URL('../src/ocean.js', import.meta.url), 'utf8'), wake = readFileSync(new URL('../src/wake.js', import.meta.url), 'utf8');
const terr = readFileSync(new URL('../src/terrainMaterial.js', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('one shared value (atmos.js)', ATMOS.glow && typeof ATMOS.glow.value === 'number');
ok("the sea's folding crests shine", ocean.includes('uSeaGlow: ATMOS.glow') && ocean.includes('vec3(.1, .62, 1.) * fo * uSeaGlow'));
ok('the wakes shine', wake.includes('sh.uniforms.uGlow = ATMOS.glow') && wake.includes('totalEmissiveRadiance += vec3(.1, .62, 1.) * uGlow'));
ok("the beach's breaking waves shine", terr.includes('tSurf * uGlow'));
ok('only by night, eased (main.js)', main.includes('(env.light.night - 0.5) / 0.5) * g') && main.includes('ATMOS.glow.value +='));
const ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
ok('said once a night, in Korean', ko.includes("'The sea is glowing': '바다가 빛나요'"));

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
