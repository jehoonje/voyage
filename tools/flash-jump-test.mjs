// Headless checks for the flash jump (Lv.15): a second press in the air kicks you up again and flings you forward,
// once per time off the ground, like a flash jump. Checked on the real player physics (src/physics.js) over the
// real terrain, plus the level gate and its level-up notice (src/progress.js, src/i18n/ko.js).
//
//   node tools/flash-jump-test.mjs
import { readFileSync } from 'node:fs';
import { createPhysics, FLASH_V, FLASH_H, SWIM_DEPTH } from '../src/physics.js';
import { sample } from '../src/world.js';
import KO from '../src/i18n/ko.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- the gate and its notice ---------- */
const NOTE = 'Now you can double jump · press jump again in the air';
const prog = readFileSync(new URL('../src/progress.js', import.meta.url), 'utf8'); // (progress.js wants a page to import)
const lvlOf = (name) => Number((prog.match(new RegExp(`\\b${name} = (\\d+)`)) || [])[1]);
const FLASH_LVL = lvlOf('FLASH_LVL'), GLIDE_LVL = lvlOf('GLIDE_LVL');
ok('the flash jump opens at Lv.15', FLASH_LVL === 15);
ok('after the paraglider', FLASH_LVL > GLIDE_LVL, `Lv.${GLIDE_LVL}`);
ok('reaching Lv.15 says so in the level-up notice', prog.includes(`st.lvl === FLASH_LVL ? tt('${NOTE}')`));
ok('in Korean too', typeof KO[NOTE] === 'string' && KO[NOTE].includes('2단 점프'), KO[NOTE] || '(missing)');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('the jump button only flashes from Lv.15', /!P\.grounded && progress\.state\.lvl >= FLASH_LVL && physics\.flash\(P\)/.test(main));

/* ---------- on the real physics: flat dry ground ---------- */
let spot = null;
for (let r = 0; r < 3000 && !spot; r += 15) for (let a = 0; a < 6.28 && !spot; a += 0.3) {
  const x = Math.cos(a) * r, z = Math.sin(a) * r, h0 = sample(x, z).h;
  if (h0 < 3) continue;
  let flat = true; // flat for 40 m east
  for (let d = 0; d <= 40 && flat; d += 4) flat = Math.abs(sample(x + d, z).h - h0) < 0.6 && sample(x + d, z).h > SWIM_DEPTH + 2;
  if (flat) spot = [x, z];
}
ok('found flat dry ground to jump on', !!spot);
const phys = createPhysics({ solidsNear(x, z, out) { out.length = 0; } }, { colliders: () => [] });
const DT = 1 / 60, EAST = Math.PI / 2; // face +x

/** run east, jump, and press again `presses` times (at the times given, s after take-off); how far and how high */
function hop(flashAt = []) {
  const [x, z] = spot;
  const P = { x, z, y: sample(x, z).h, vx: 0, vz: 0, vy: 0, face: EAST, grounded: true, swim: false, jumping: false, riding: false, pace: 1 };
  for (let t = 0; t < 1.5; t += DT) phys.step(P, DT, 1, 0, true); // up to running speed
  const x0 = P.x, results = [];
  phys.jump(P);
  let t = 0, top = 0, i = 0;
  do {
    if (i < flashAt.length && t >= flashAt[i]) { results.push(phys.flash(P)); i++; }
    phys.step(P, DT, 1, 0, true); t += DT;
    top = Math.max(top, P.y - sample(P.x, P.z).h);
  } while (!P.grounded && t < 5);
  return { dist: P.x - x0, top, air: t, results, P };
}

if (spot) {
  const one = hop(), two = hop([0.3]), many = hop([0.3, 0.45, 0.6]);
  ok('a second press in the air flashes', two.results[0] === true);
  ok('it carries you a good deal farther', two.dist > one.dist + 3, `${one.dist.toFixed(1)} m → ${two.dist.toFixed(1)} m`);
  ok('and keeps you up longer', two.air > one.air + 0.3, `${one.air.toFixed(2)} s → ${two.air.toFixed(2)} s`);
  ok('higher than a single jump', two.top > one.top, `${one.top.toFixed(2)} m → ${two.top.toFixed(2)} m`);
  ok('but under the paraglider\'s 3.2 m, so the wing never opens by itself on flat ground', two.top < 3.2);
  ok('only once per time off the ground', many.results[0] === true && many.results[1] === false && many.results[2] === false);
  ok('a third press changes nothing', Math.abs(many.dist - two.dist) < 0.05);
  ok('landing gives it back', many.P.grounded && !many.P.flashed && phys.jump(many.P) && phys.flash(many.P));

  const ground = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false };
  ok('not from the ground', phys.flash(ground) === false && ground.vy === 0);
  ok('not while swimming', phys.flash({ ...ground, grounded: false, swim: true }) === false);
  ok('not while riding', phys.flash({ ...ground, grounded: false, riding: true }) === false);
  const fall = { ...ground, grounded: false, vy: -6 };
  ok('falling off a ledge, it still catches you', phys.flash(fall) && fall.vy === FLASH_V);
  const fast = { ...ground, grounded: false, face: EAST, vx: 12 };
  phys.flash(fast);
  ok('never slows you down', fast.vx === 12 && FLASH_H < 12);
}

console.log(failed ? `\n${failed} FAILED` : '\nall flash-jump checks passed');
process.exit(failed ? 1 : 0);
