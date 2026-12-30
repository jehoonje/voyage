// Headless checks for the morning dew and hoarfrost (dew.js; grass.js, terrainMaterial.js, main.js):
//   · laid down through a clear night, most at first light, none by day;
//   · a cloudy or rainy night leaves none (the cloud blanket keeps the ground warm);
//   · gone just as the lenses finish drawing the morning's dew up (lens.js DEW): the same dew;
//   · frozen to rime only where the land is cold;
//   · drawn: the beads glint and the light comes straight back round your shadow's head; frost whitens the blade tips
//     and the level ground; said once a morning, in Korean.
//
//   node tools/dew-test.mjs
import { readFileSync } from 'fs';
import { dewCurve, dewAmount, frostOf, DEW_HEAD } from '../src/dew.js';
import { DEW, dewRise } from '../src/lens.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
let peakT = 0, peak = 0;
for (let t = 0; t < 1; t += 0.001) { const d = dewCurve(t); if (d > peak) { peak = d; peakT = t; } }
ok('most at first light', peak === 1 && peakT >= DEW[0] && peakT <= DEW[1] + 0.01, `(t ${peakT.toFixed(3)})`);
ok('none through the day', [0.4, 0.5, 0.6, 0.7].every((t) => dewCurve(t) === 0));
ok('it builds through the night', dewCurve(0.8) < dewCurve(0.9) && dewCurve(0.9) < dewCurve(0.99) && dewCurve(0.1) > 0.8);
ok('no jump at midnight', Math.abs(dewCurve(0.9999) - dewCurve(0)) < 0.01);
let smooth = 0; for (let t = 0; t < 1; t += 0.001) smooth = Math.max(smooth, Math.abs(dewCurve(t + 0.001) - dewCurve(t)));
ok('it comes and goes smoothly', smooth < 0.03);
ok('gone as the lenses finish drinking it', dewCurve(DEW[3]) === 0 && dewCurve((DEW[1] + DEW[3]) / 2) > 0 && dewRise((DEW[1] + DEW[3]) / 2) > 0);
ok('a clear night lays it down; an overcast one none', dewAmount(0.24, 0.1, 0) > 0.95 && dewAmount(0.24, 0.95, 0) === 0 && dewAmount(0.24, 0.6, 0) < dewAmount(0.24, 0.3, 0));
ok('rain washes it out (the ground is wet anyway)', dewAmount(0.24, 0.1, 0.6) === 0);
ok('frost only where the land is cold', frostOf(0, 0) === 0 && frostOf(1, 0) === 1 && frostOf(0, 1) === 1 && frostOf(0.2, 0) === 0);
ok('the beads glint and the light comes back round your shadow', DEW_HEAD.includes('pow(max(dot(n, normalize(sunD - toP)), 0.), 60.)') && DEW_HEAD.includes('float anti = dot(toP, -sunD);'));
const grass = readFileSync(new URL('../src/grass.js', import.meta.url), 'utf8'), terr = readFileSync(new URL('../src/terrainMaterial.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
ok('the grass draws it (dark wet blades, white frozen tips, the glints)', grass.includes('${DEW_HEAD}') && grass.includes('dewLight(vWorld, uSunWay, uSun * 1.4, sunLit)') && grass.includes('uniforms.uDew = ATMOS.dew; uniforms.uFrost = ATMOS.frost;'));
ok('the level ground grows rime', terr.includes('uFrost * uDew * smoothstep(.85, .97, vNy)') && terr.includes('uDew: ATMOS.dew, uFrost: ATMOS.frost,'));
ok('the sky and the land set it', main.includes('dewAmount(t, env.skyUniforms.uCover.value, sky.rain || 0), fr = frostOf(bio.cold, bio.snow)'));
ok('said once a morning, in Korean', ["'Frost on the grass': '풀에 서리가 앉았어요'", "'Dew on every blade': '풀잎마다 이슬이 맺혔어요'", "'The night was clear and cold, and the dew froze where it lay':", "'Look at the shadow of your head: the beads throw the sun straight back':"].every((k) => ko.includes(k)));
{ // which beads glint goes by a sum over their place, done here with the graphics card's own short numbers: 24 km out it went by the height alone, and whole level layers lit up as pale lines (jehoon, Dec 30)
  const f = Math.fround, fr = (x) => f(x - Math.floor(x)), M = +(/mod\(floor\(wp \* 28\.\), (\d+)\.\)/.exec(DEW_HEAD) || [])[1] || Infinity, md = (x) => (M < Infinity ? ((x % M) + M) % M : x);
  const h = (x, y, z) => { let a = fr(f(f(md(x)) * f(443.897))), b = fr(f(f(md(y)) * f(441.423))), c = fr(f(f(md(z)) * f(437.195))); const d = f(f(a * f(b + f(19.19))) + f(f(b * f(c + f(19.19))) + f(c * f(a + f(19.19))))); a = f(a + d); b = f(b + d); c = f(c + d); return fr(f(f(a + b) * c)); };
  let worst = 0; for (const [X, Z] of [[20, 30], [-24320, -2980], [21000, 21000], [-40000, 12000]]) for (let y = 0; y < 200; y++) { let s = 0; for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) if (h(Math.floor(X * 28) + i, y, Math.floor(Z * 28) + j) > 0.95) s++; worst = Math.max(worst, s / 1600); }
  ok('no layer of beads lights up all at once, however far out', worst < 0.1, `(at most ${(worst * 100).toFixed(1)}% of one)`); }
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
