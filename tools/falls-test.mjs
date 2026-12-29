// Headless checks for hard landings (src/falls.js) on the real player physics over real terrain, and for letting go
// of the paraglider in the air (src/glider.js drop, the grapple button's other job from Lv.20):
//   · a fall from high (20 m, or more than your own jumps reach) lands with a thud: slow for 5 s, quicker and quicker
//   · a lower drop is nothing; nor a fall off a grapple wire, into water, or during the tour
//
//   node tools/falls-test.mjs
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { createFalls, DAZE_SECS, DAZE_SLOW, FALL_MIN } from '../src/falls.js';
import { createPhysics, jumpFor, jumpReach } from '../src/physics.js';
import { sample } from '../src/world.js';

globalThis.addEventListener ??= () => {};
globalThis.document ??= { getElementById: () => null, visibilityState: 'visible', addEventListener() {} };
const { createGlider } = await import('../src/glider.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

let spot = null;
for (let r = 0; r < 4000 && !spot; r += 20) for (let a = 0; a < 6.28 && !spot; a += 0.4) {
  const x = Math.cos(a) * r, z = Math.sin(a) * r, h = sample(x, z).h;
  if (h > 4 && Math.abs(sample(x + 2, z).h - h) < 0.3 && Math.abs(sample(x, z + 2).h - h) < 0.3) spot = { x, z, h };
}
ok('found level ground to land on', !!spot);
const phys = createPhysics({ solidsNear(x, z, out) { out.length = 0; } }, { colliders: () => [] });
const DT = 1 / 60;

/** drop from h metres up and fall to the ground; what the landing did */
function drop(h, extra = {}, quiet = false) {
  const P = { x: spot.x, z: spot.z, y: spot.h + h, vx: 0, vz: 0, vy: 0, face: 0, grounded: false, swim: false, jumping: true, pace: 1, ...extra };
  let hits = [];
  const falls = createFalls(P, (fh) => hits.push(fh));
  for (let t = 0; t < 6 && !(P.grounded && t > 0.1); t += DT) { phys.step(P, DT, 0, 0, false); falls.update(DT, true, quiet); }
  return { hits, falls, P };
}

if (spot) {
  const hi = drop(26), lo = drop(14);
  ok('a fall from 26 m is a hard landing', hi.hits.length === 1 && Math.abs(hi.hits[0] - 26) < 0.8, `${hi.hits[0] && hi.hits[0].toFixed(1)} m`);
  ok('a drop of 14 m is nothing', lo.hits.length === 0 && !lo.falls.dazed);
  ok(`the line is ${FALL_MIN} m at least`, FALL_MIN === 20 && createFalls({}, () => {}).hurtFrom === 20);
  {
    const P = { jumpReach: jumpReach(jumpFor(25), true) };
    ok('and higher than your own jumps reach (a Lv.25 explorer with the double jump)', createFalls(P, () => {}).hurtFrom > P.jumpReach + 1.5, `${createFalls(P, () => {}).hurtFrom.toFixed(1)} m`);
  }
  ok('off a grapple wire: no harm, however high', drop(30, { flung: true }).hits.length === 0);
  ok('during the tour: no harm', drop(30, {}, true).hits.length === 0);

  /* slowed for five seconds, coming back quicker and quicker */
  const f = hi.falls, paces = [];
  for (let t = 0; t <= DAZE_SECS + 0.2; t += 0.5) { paces.push(f.pace); f.update(0.5, true); }
  ok('just after, slow', Math.abs(paces[0] - DAZE_SLOW) < 1e-9, `×${paces[0].toFixed(2)}`);
  ok('back to yourself after five seconds', paces.at(-1) === 1 && !f.dazed);
  const steps = paces.slice(1, 11).map((p, i) => p - paces[i]);
  ok('quicker and quicker as it wears off (each half second gives back more than the last)', steps.every((d, i) => i === 0 || d >= steps[i - 1] - 1e-9), steps.map((d) => d.toFixed(3)).join(' '));
}

/* ---------- letting go of the wing ---------- */
{
  const P = { x: spot.x, z: spot.z, y: spot.h + 30, vx: 0, vz: 0, vy: 0, face: 0, grounded: false, swim: false };
  const g = createGlider({ scene: new THREE.Scene(), P, progress: { state: { lvl: 20 } }, models: { make: () => new THREE.Group() }, fx: null });
  g.deploy();
  for (let t = 0; t < 1; t += DT) g.update(DT, t * 1000, null, false);
  const v = Math.hypot(P.vx, P.vz);
  ok('in the air, the wing can be let go of', g.active && g.drop() === true && !g.active);
  ok('you fall from there, carrying its speed', !P.grounded && P.jumping && Math.hypot(P.vx, P.vz) === v && P.vy <= 0, `${v.toFixed(1)} m/s`);
}
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('on the wing from Lv.20 (in the wingsuit always), the grapple button lets go of it (worn or not)', /const dropMode = glider\.active && \(glider\.suit \|\| progress\.state\.lvl >= DROP_LVL\) && !tour\.active;/.test(main) && /if \(\(glider\.suit \|\| progress\.state\.lvl >= DROP_LVL\) && glider\.drop\(\)\) \{ falls\.startAt\(P\.y\);/.test(main));
ok('the fall from there counts', /falls\.startAt\(P\.y\)/.test(main));
ok('a hard landing: the thud, dust, the screen\'s edges dark, slowed', /function hardLanding\(h\) \{[\s\S]{0,300}fx\.dust\([\s\S]{0,80}sfx\.thud\([\s\S]{0,200}dazeEl\.classList\.add\('on'\)/.test(main) && /\* falls\.pace;/.test(main));
ok('it watches only on foot, never on a wing or a wire', /falls\.update\(dt, onFoot && !glider\.active && !grapple\.busy, tour\.active \|\| curl\.closed > 0\.3\);/.test(main));

console.log(failed ? `\n${failed} FAILED` : '\nall fall checks passed');
process.exit(failed ? 1 : 0);
