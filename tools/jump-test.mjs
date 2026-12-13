// Headless checks for the flash jump (Lv.10): a second press in the air kicks you up again and flings you forward,
// once per time off the ground, like a flash jump. Checked on the real player physics (src/physics.js) over the
// real terrain, plus the level gate and its notice (src/progress.js, src/i18n/ko.js).
//
//   node tools/jump-test.mjs
import { readFileSync } from 'node:fs';
import { createPhysics, FLASH_V, FLASH_H, SWIM_DEPTH, jumpFor, jumpReach, JUMP_LVL } from '../src/physics.js';
import { sample } from '../src/world.js';
import KO from '../src/i18n/ko.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- the gate and its notice ---------- */
const prog = readFileSync(new URL('../src/progress.js', import.meta.url), 'utf8'); // (progress.js wants a page to import)
const lvlOf = (name) => Number((prog.match(new RegExp(`\\b${name} = (\\d+)`)) || [])[1]);
const FLASH_LVL = lvlOf('FLASH_LVL'), GLIDE_LVL = lvlOf('GLIDE_LVL');
ok('the flash jump opens at Lv.10', FLASH_LVL === 10);
ok('after the paraglider', FLASH_LVL > GLIDE_LVL, `Lv.${GLIDE_LVL}`);
ok('opens with the higher jump (physics JUMP_LVL)', FLASH_LVL === JUMP_LVL);
// its own notice: once per explorer, after the level-up that opens it, or on the next visit for one already past it
const tell = prog.slice(prog.indexOf('function tellFlash'), prog.indexOf('function tellFlash') + 400);
ok('reaching Lv.10 tells it (tellFlash after the level-ups)', /sfx\.play\('levelup'[^\n]*\n\s*\}\n\s*tellFlash\(\);/.test(prog));
ok('told once: a flag, saved and loaded', tell.includes('if (st.flashTold || st.lvl < FLASH_LVL) return false;') && tell.includes('st.flashTold = true; dirty = true;')
  && prog.includes('flashTold: st.flashTold') && prog.includes('st.flashTold = s.flashTold ??'));
ok('old saves at Lv.15+ had it already: not told again; Lv.10–14: told', prog.includes('st.flashTold = s.flashTold ?? (s.lvl >= 15)'));
ok('a fresh start forgets it', /st\.homeRestAt = 0; st\.flashTold = false;/.test(prog));
ok('a notice the quiet start would drop is kept for later', tell.includes("if (toastFilter && !toastFilter('New move')) return false;"));
ok('says how, for the hands in use', tell.includes("toast('New move', tt('Flash jump'), FLASH_HOW())"));
for (const k of ['New move', 'Flash jump', 'Tap Jump again in the air to double jump', 'Press Space again in the air to double jump'])
  ok(`"${k}" in Korean`, typeof KO[k] === 'string' && KO[k].length > 0, KO[k] || '(missing)');
ok('the Korean how-to names the double jump', KO['Tap Jump again in the air to double jump'].includes('2단 점프') && KO['Press Space again in the air to double jump'].includes('스페이스'));
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('the quiet start lets it through, and a loaded save past Lv.10 is told', main.includes("k === 'Level up' || k === 'New move'") && main.includes('progress.tellFlash()'));
ok('the jump button only flashes from Lv.10', /!P\.grounded && progress\.state\.lvl >= FLASH_LVL && physics\.flash\(P\)/.test(main));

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
function hop(flashAt = [], jumpH = 1) {
  const [x, z] = spot;
  const P = { x, z, y: sample(x, z).h, vx: 0, vz: 0, vy: 0, face: EAST, grounded: true, swim: false, jumping: false, riding: false, pace: 1, jumpH };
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
  ok('and well higher than a single jump', two.top > one.top * 1.6, `${one.top.toFixed(2)} m → ${two.top.toFixed(2)} m`);
  ok('a second kick as hard as a first jump from the ground', FLASH_V === 9.5);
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

/* ---------- jump height by level: Lv.10 twice as high, then a little higher each level ---------- */
ok('as ever up to Lv.9', jumpFor(1) === 1 && jumpFor(9) === 1);
const M = (lvl) => jumpFor(lvl) * jumpReach(1); // metres over flat ground
ok('Lv.10 jumps 2.5 m', JUMP_LVL === 10 && Math.abs(M(10) - 2.5) < 1e-9);
ok('10 cm higher each level after', Math.abs(M(11) - 2.6) < 1e-9 && Math.abs(M(15) - 3.0) < 1e-9, `Lv.15 ${M(15).toFixed(2)} m · Lv.20 ${M(20).toFixed(2)} m`);
ok('up to 3.5 m at Lv.20, and never more', Math.abs(M(20) - 3.5) < 1e-9 && M(60) === M(20));
ok('it comes from the level alone, so explorers already past Lv.10 have it at once', M(30) === M(20) && M(12) > 2.5);
ok('the Lv.10 notice says so', prog.includes("st.lvl === 10 ? tt('You jump higher now')") && typeof KO['You jump higher now'] === 'string');
ok('each level up to Lv.20 says the jump grew', prog.includes("st.lvl > 10 && st.lvl <= 20 ? tt('You walk a little faster · and jump a little higher')") && typeof KO['You walk a little faster · and jump a little higher'] === 'string');
if (spot) {
  const lo = hop([], jumpFor(9)), hi = hop([], jumpFor(10)), top = hop([], jumpFor(20));
  ok('on the real physics, Lv.10 jumps about 2.5 m', Math.abs(hi.top - 2.5) < 0.12, `${lo.top.toFixed(2)} m → ${hi.top.toFixed(2)} m`);
  ok('Lv.20 about 3.5 m', Math.abs(top.top - 3.5) < 0.15, `${top.top.toFixed(2)} m`);
  ok('jumpReach matches the jump', Math.abs(jumpReach(jumpFor(10)) - hi.top) < 0.15, `${jumpReach(jumpFor(10)).toFixed(2)} vs ${hi.top.toFixed(2)} m`);
  const fl = hop([0.5], jumpFor(15));
  ok('a flash jump on a high jump still reaches less than jumpReach says', fl.top <= jumpReach(jumpFor(15), true) + 0.05, `${fl.top.toFixed(2)} m ≤ ${jumpReach(jumpFor(15), true).toFixed(2)} m`);
  ok('a higher jump lands as softly as the first one (no heavy landing every hop)', (() => {
    const [x, z] = spot;
    const P = { x, z, y: sample(x, z).h, vx: 0, vz: 0, vy: 0, face: EAST, grounded: true, swim: false, jumping: false, jumpH: jumpFor(20) };
    phys.jump(P); let imp = 0;
    for (let t = 0; t < 4 && !imp; t += DT) imp = phys.step(P, DT, 0, 0, false).impact;
    return imp > 0 && imp < 11;
  })());
}
/* ---------- the pat! and the burst ---------- */
const { SOUNDS } = await import('../src/sfx.js');
import { existsSync } from 'node:fs';
ok('the flash jump has its own sound', SOUNDS.flashJump && existsSync(new URL('../public/assets/sfx/' + SOUNDS.flashJump.file, import.meta.url)), SOUNDS.flashJump && SOUNDS.flashJump.file);
ok('the jump button plays it with the burst', /sfx\.play\('flashJump'[^\n]*fx\.flash\(/.test(main));
{
  const THREE = await import('three');
  const { createFx } = await import('../src/fx.js');
  const scene = new THREE.Scene(), fx = createFx(scene), before = scene.children.filter((m) => m.visible).length;
  fx.flash(0, 0, 0, 1, 0);
  for (let i = 0; i < 8; i++) fx.update(1 / 60); // (the second ring waits a beat)
  const lit = scene.children.filter((m) => m.visible);
  const rings = lit.filter((m) => m.isMesh), puffs = lit.filter((m) => m.isSprite);
  ok('a burst of vapour: two rings opening under your feet, a flash and puffs blown out', rings.length === 2 && puffs.length >= 10 && puffs.length <= 16, `${rings.length} rings · ${puffs.length} sprites`);
  ok('drawn soft (no hard edges): see-through, never writing depth', lit.every((m) => m.material.transparent && m.material.depthWrite === false));
  let widest = 0;
  for (let i = 0; i < 60; i++) { fx.update(1 / 60); for (const m of scene.children) if (m.visible && m.isMesh) widest = Math.max(widest, m.scale.x); }
  ok('the ring stays under about 2.6 m across', widest <= 2.61 && widest > 1.5, `${widest.toFixed(2)} m`);
  ok('it is all gone in well under a second', scene.children.filter((m) => m.visible).length === before);
}
const glider = readFileSync(new URL('../src/glider.js', import.meta.url), 'utf8');
ok('the paraglider never opens at the top of your own jump', glider.includes('Math.max(DEPLOY_CLEAR, (P.jumpReach || 0) + 0.8)') && /P\.jumpReach = jumpReach\(P\.jumpH, progress\.state\.lvl >= FLASH_LVL\)/.test(main));

console.log(failed ? `\n${failed} FAILED` : '\nall jump checks passed');
process.exit(failed ? 1 : 0);
