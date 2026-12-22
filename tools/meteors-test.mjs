// Headless checks for the falling stars (meteors.js):
//   · the same for everyone: worked out from the clock alone;
//   · a few sporadic ones every night, a shower about one night in four, none by day;
//   · a shower's meteors all run straight away from the radiant (traced back, they meet there);
//   · they start up in the sky, are short (a few tens of degrees), quick (under a second and a half), mostly white,
//     some green or orange; now and then a slow fireball with a train;
//   · drawn, said in Korean, and their shader compiles (lens-glsl-check.mjs).
//
//   node tools/meteors-test.mjs
import { readFileSync } from 'fs';
import { meteorOf, meteorsAt, isShowerNight, nightOf, showerRate, RADIANT, SHOWER_P } from '../src/meteors.js';
import { DAY_LENGTH } from '../src/sky.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// the same for everyone
ok('worked out from the clock alone (the same twice)', JSON.stringify(meteorOf('shower', 12345)) === JSON.stringify(meteorOf('shower', 12345)) && JSON.stringify(meteorsAt(20000.95, 0.95)) === JSON.stringify(meteorsAt(20000.95, 0.95)));

// how often
let showers = 0; for (let n = 0; n < 4000; n++) if (isShowerNight(n)) showers++;
ok('a shower about one night in four', Math.abs(showers / 4000 - SHOWER_P) < 0.03, `(${(showers / 40).toFixed(1)} %)`);
ok('the shower: none by day, thickest in the small hours', showerRate(0.5) === 0 && showerRate(0.3) === 0 && showerRate(0.0) > 0.9 && showerRate(0.8) < showerRate(0.95));
ok('a night runs from dusk to the next dusk', nightOf(100.8) === nightOf(101.2) && nightOf(101.2) !== nightOf(101.8));

// count a whole night, sampled finely
function countNight(n) {
  const seen = new Set(); let fire = 0;
  for (let d = n - 0.25; d < n + 0.25; d += 0.2 / DAY_LENGTH) {
    const t = ((d % 1) + 1) % 1;
    for (const m of meteorsAt(d, t)) { const k = m.t0.toFixed(3); if (!seen.has(k)) { seen.add(k); if (m.fire) fire++; } }
  }
  return { n: seen.size, fire };
}
let sn = -1, qn = -1; for (let n = 500; n < 600 && (sn < 0 || qn < 0); n++) { if (isShowerNight(n) && sn < 0) sn = n; if (!isShowerNight(n) && qn < 0) qn = n; }
const S = countNight(sn), Qn = countNight(qn);
ok('a shower night: dozens of them', S.n > 40 && S.n < 250, `(${S.n}, ${S.fire} fireballs)`);
ok('a quiet night: a handful', Qn.n >= 3 && Qn.n < 30, `(${Qn.n})`);

// shape
let away = true, high = 0, total = 0, lenOk = true, quick = true, white = 0, green = 0, orange = 0, fires = 0;
for (let k = 1000; k < 6000; k++) {
  const m = meteorOf('shower', k); if (!m) continue; total++;
  // traced back from where it starts, it comes from the radiant: the start lies between the radiant and the end
  const ra = Math.acos(Math.min(1, dot(m.a, RADIANT))), rb = Math.acos(Math.min(1, dot(m.b, RADIANT))), ab = Math.acos(Math.min(1, dot(m.a, m.b)));
  if (!(rb > ra) || Math.abs(ra + ab - rb) > 0.01) away = false;
  if (m.a[1] > 0.05) high++;
  const deg = (ab * 180) / Math.PI; if (deg < 6 || deg > 43) lenOk = false;
  if (!m.fire && m.dur > 1.05) quick = false;
  if (m.fire) fires++; else if (m.col[1] > 0.99 && m.col[0] < 0.7) green++; else if (m.col[2] < 0.6) orange++; else white++;
}
ok("a shower's meteors run straight away from the radiant", away);
ok('they start up in the sky', high / total > 0.97, `(${(100 * high / total).toFixed(1)} %)`);
ok('short (6–43°) and quick (a second at most, fireballs slower)', lenOk && quick);
ok('mostly white, some green, some orange; now and then a fireball', white > green && white > orange && green > 0 && orange > 0 && fires > 0 && fires / total < 0.06, `(${white}/${green}/${orange}, ${fires} fire)`);

// wiring
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('drawn every frame by the shared clock', main.includes('meteors.update(day, worldTime())') && main.includes("import { createMeteors } from './meteorsView.js'"));
const ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
ok('the shower night is said, in Korean', ko.includes("'Falling stars tonight': '오늘 밤엔 별비가 내려요'") && ko.includes("'Night sky': '밤하늘'"));
const chk = readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8');
ok('its shader is compiled with the rest', chk.includes('METEOR_SHADERS'));

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
