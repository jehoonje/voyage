// Headless checks for the echoes (echo.js, sfx.js):
//   · open ground: none; a cliff 170 m off: one, a second later (there and back at 343 m/s); a narrow valley: one
//     from each side; a low rise or a gentle slope: none;
//   · under a sky lens' drop: a quick slap back off its underside;
//   · only your own one-shot sounds come back (not the interface, not beds, not sounds out in the world), quieter
//     and duller, and none indoors.
//
//   node tools/echo-test.mjs
import { readFileSync } from 'fs';
import { echoesAt } from '../src/echo.js';
import { LENSES, LENS_R } from '../src/lens.js';
import { sample } from '../src/world.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const X = 50000, Z = 50000; // (far from any lens)
const flat = () => 5;
ok('open ground: nothing comes back', echoesAt(X, Z, 5, flat).length === 0);
const cliff = (x) => (x - X > 170 ? 60 : 5);
const e1 = echoesAt(X, Z, 5, cliff);
ok('a cliff ~170 m off: one echo about a second later', e1.length === 1 && Math.abs(e1[0].delay - 176 * 2 / 343) < 0.1 && e1[0].gain > 0.2, JSON.stringify(e1));
const valley = (x) => (Math.abs(x - X) > 60 ? 50 : 5);
const e2 = echoesAt(X, Z, 5, valley);
ok('a narrow valley: one from each side', e2.length === 2 && Math.abs(Math.cos(e2[0].az) + Math.cos(e2[1].az)) < 0.2, JSON.stringify(e2.map((e) => e.az.toFixed(2))));
ok('a low rise or a gentle slope sends nothing back', echoesAt(X, Z, 5, (x) => (x - X > 100 ? 12 : 5)).length === 0 && echoesAt(X, Z, 5, (x) => 5 + Math.max(0, x - X) * 0.25).length === 0);
const L = LENSES[0], under = echoesAt(L.x + 5, L.z, sample(L.x + 5, L.z).h + 1, (x, z) => sample(x, z).h);
ok("under a lens' drop: a quick slap back off its underside", under.some((e) => e.delay < 0.15 && e.delay > 0.05), JSON.stringify(under.map((e) => e.delay.toFixed(3))));
const sfx = readFileSync(new URL('../src/sfx.js', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('only your own one-shots come back, quieter and duller', sfx.includes('if (!at && !S.ui && !ui && !S.loop && !wet && !S.sea && !S.ear) for (const e of echoes)') && sfx.includes("lp.type = 'lowpass'") && sfx.includes('g * e.gain * 0.55'));
ok('none indoors; worked out as you go', main.includes("sfx.setEcho([]); } } // (a room has none") && main.includes('echoesAt(P.x, P.z, P.y'));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
