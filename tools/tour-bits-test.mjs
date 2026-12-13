// Headless checks for two touches to the first-run tour (src/tour.js, src/style.css):
//   · walking to the light, unseen walls keep you on the way there (within LANE m of the line from where you stood)
//   · once the campfire is lit and you sit by it, the Make button is hidden (nothing more to make)
//
//   node tools/tour-bits-test.mjs
import { readFileSync } from 'node:fs';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const tour = readFileSync(new URL('../src/tour.js', import.meta.url), 'utf8'), css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

/* ---------- the lane to the light ---------- */
const LANE = Number((tour.match(/const LANE = ([\d.]+);/) || [])[1]);
ok('the lane is a few metres either side of the way', LANE >= 2.5 && LANE <= 5, `${LANE} m`);
ok('it runs from where you stand to the light, set as the walk begins', /lane = \{ ax: P\.x, az: P\.z, bx: goal\.x, bz: goal\.z \};/.test(tour));
ok('and only on the walk: every other step clears it', /leash = id === 'catch' \? \{ x: P\.x, z: P\.z \} : null;\s*\n\s*lane = null;/.test(tour));
// the same wall, run on a walker who tries to wander off sideways and backwards
const clampSrc = tour.slice(tour.indexOf('if (lane) {'), tour.indexOf("if (id === 'walk' && target"));
const step = new Function('P', 'lane', 'LANE', clampSrc);
const lane = { ax: 0, az: 0, bx: 12, bz: 0 };
let worst = 0;
for (const [wx, wz] of [[0, 1], [0, -1], [-1, 0], [-0.7, 0.7], [0.5, -0.8]]) {
  const P = { x: 0, z: 0, vx: 0, vz: 0 };
  for (let t = 0; t < 10; t += 1 / 60) {
    P.vx = wx * 4.8; P.vz = wz * 4.8; P.x += P.vx / 60; P.z += P.vz / 60; step(P, lane, LANE);
    const k = Math.max(0, Math.min(1, P.x / 12)), d = Math.hypot(P.x - 12 * k, P.z);
    worst = Math.max(worst, d);
  }
}
ok('running off sideways or back the way you came, you stop at the wall', worst <= LANE + 1e-6, `furthest ${worst.toFixed(2)} m from the way`);
{
  const P = { x: 0, z: 3.4, vx: 4.8, vz: 0 };
  for (let t = 0; t < 2; t += 1 / 60) { P.x += P.vx / 60; P.z += 1 / 60; step(P, lane, LANE); }
  ok('along the wall you still get where you are going (it slides you, never stops you dead)', P.x > 8, `${P.x.toFixed(1)} m along`);
}

/* ---------- no Make while you wait by the fire ---------- */
ok('the sitting step marks itself', /classList\.toggle\('tour-warm', id === 'warm'\)/.test(tour));
ok('and the Make button is hidden while it lasts', /body\.tour-warm #campBtn\{display:none!important\}|,body\.tour-warm #campBtn\{display:none!important\}/.test(css));
ok('cleared when the tour ends', /classList\.remove\('touring', 'tour-make', 'tour-warm'/.test(tour));

console.log(failed ? `\n${failed} FAILED` : '\nall tour checks passed');
process.exit(failed ? 1 : 0);
