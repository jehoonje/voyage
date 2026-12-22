// Headless checks for the great falls running upward at first light (wonders.js fallsUpward, wondersView.js):
//   · only for a little while at dawn (about an hour on the game clock), easing in and out;
//   · then, and only then, the water's own clock runs backward: the curtain climbs over the rim, the spray sinks;
//   · it comes with the dew rising into the lenses (the same first light), and is said once, by the falls, in Korean.
//
//   node tools/falls-up-test.mjs
import { readFileSync } from 'fs';
import { fallsUpward, FALLS_UP } from '../src/wonders.js';
import { DEW, dewRise } from '../src/lens.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
ok('upward at first light, and only then', fallsUpward(0.253) === 1 && fallsUpward(0.5) === 0 && fallsUpward(0.75) === 0 && fallsUpward(0) === 0 && fallsUpward(1.253) === 1);
ok('it slows, stops and turns (eases in and out)', fallsUpward(0.238) > 0 && fallsUpward(0.238) < 1 && fallsUpward(0.268) > 0 && fallsUpward(0.268) < 1);
const hrs = (FALLS_UP[3] - FALLS_UP[0]) * 24;
ok('about an hour on the game clock', hrs > 0.7 && hrs < 1.3, `(${hrs.toFixed(2)} h)`);
ok('while the dew is rising into the lenses', dewRise(0.253) === 1 && FALLS_UP[0] > DEW[0] && FALLS_UP[3] < DEW[3]);
// the water's clock: integrate it through a dawn
let flowT = 0, back = false, fwdAfter = false;
for (let t = 0.2; t < 0.3; t += 0.0005) { const step = 0.48, before = flowT; flowT += step * (1 - 2 * fallsUpward(t)); if (flowT < before) back = true; if (t > FALLS_UP[3] && flowT > before) fwdAfter = true; }
ok("the water's clock runs backward through it, then on again", back && fwdAfter);
const view = readFileSync(new URL('../src/wondersView.js', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
ok('the falls are drawn by that clock (curtain, pool, spray)', view.includes('flowT += step * (1 - 2 * fallsUpward(t))') && view.includes('falls.U.uT.value = flowT'));
ok('said once a day, by the falls, in Korean', main.includes("wonders.upward > 0.5 && wonders.vista > 0.3") && ko.includes("'The falls are running upward': '폭포가 거꾸로 흘러요'"));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
