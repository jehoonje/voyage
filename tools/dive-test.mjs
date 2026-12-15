// Diving (src/dive.js, physics.js): you dive only where the sea is deep enough; under the surface you go up and down
// as asked and hang where you stop, never through the floor; the breath runs down while the head is under (longer at
// higher levels) and comes back at the surface; out of breath, you come to on the nearest dry, walkable ground,
// facing the water. A diver sends nothing new to the others: old versions (1.1.1 and before) just see a swimmer lower
// down (y and the swim flag, as ever).
//   node tools/dive-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
const els = {};
const el = (id) => els[id] || (els[id] = { id, hidden: true, textContent: '', style: {}, classList: { toggle: noop, add: noop, remove: noop }, addEventListener: noop });
globalThis.document = { createElement: () => ({ getContext: () => null, style: {} }), getElementById: el, body: { classList: { toggle: noop, add: noop, remove: noop } }, addEventListener: noop };
globalThis.addEventListener = noop;
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });

const { createDive, breathSecs, breathStep, nearestLand, walkable, BREATH, DIVE_DEPTH } = await import('../src/dive.js');
const { createPhysics, SWIM_Y } = await import('../src/physics.js');
const { sample, biome } = await import('../src/world.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

// the breath
ok('a breath lasts 40 s at Lv.1', breathSecs(1) === 40);
ok('...a second more each level', breathSecs(11) === 50);
ok('...up to 80 s', breathSecs(200) === BREATH.max);
{
  let b = 1; for (let t = 0; t < 20; t += 0.1) b = breathStep(b, 0.1, true, 40);
  ok('20 s under: half a breath left', Math.abs(b - 0.5) < 0.01, b.toFixed(3));
  for (let t = 0; t < BREATH.refill; t += 0.1) b = breathStep(b, 0.1, false, 40);
  ok(`back at the surface it is full again within ${BREATH.refill} s`, b === 1);
}

// a deep sea spot by a shore, a shallow one, dry land
let deep = null;
for (let r = 150; r < 3000 && !deep; r += 25) for (let k = 0; k < 48; k++) {
  const x = Math.cos(k * 0.131) * r, z = Math.sin(k * 0.131) * r, s = sample(x, z);
  if (biome(s) !== 'sea' || s.h > -9 || s.h < -14) continue;
  let shore = false; for (let q = 0; q < 12; q++) if (sample(x + Math.cos(q) * 120, z + Math.sin(q) * 120).h > 2) shore = true;
  if (shore) { deep = [x, z]; break; }
}
ok('found a deep sea spot by a shore to test in', !!deep, deep ? deep.map(Math.round).join(', ') : '');

// the nearest land
{
  const t0 = performance.now(), spot = nearestLand(deep[0], deep[1]), ms = performance.now() - t0;
  ok('out of breath at sea: there is land to come to', !!spot, spot ? `${Math.round(spot.d)} m off, ${ms.toFixed(0)} ms` : '');
  const s = sample(spot.x, spot.z);
  ok('...dry ground, above the water', s.h > 0.35 && biome(s) !== 'sea' && biome(s) !== 'river', `${s.h.toFixed(2)} m, ${biome(s)}`);
  ok('...ground you can stand on (not a cliff)', walkable(spot.x, spot.z));
  ok('...the nearest such ground (none closer round the spot)', (() => {
    for (let r = 3; r < spot.d - 4; r += 3) for (let k = 0; k < 36; k++) if (walkable(deep[0] + Math.sin(k / 36 * 6.283) * r, deep[1] + Math.cos(k / 36 * 6.283) * r)) return false;
    return true;
  })());
  const back = Math.atan2(deep[0] - spot.x, deep[1] - spot.z);
  ok('...facing the water you came out of', Math.abs(Math.atan2(Math.sin(spot.face - back), Math.cos(spot.face - back))) < 0.01);
  ok('the sea is not walkable', !walkable(deep[0], deep[1]));
}

// the body under water: physics.js
{
  const world = { solidsNear: (x, z, out) => { out.length = 0; } }, fires = { colliders: () => [] };
  const physics = createPhysics(world, fires);
  const P = { x: deep[0], z: deep[1], y: SWIM_Y, vx: 0, vz: 0, vy: 0, face: 0, swim: true, grounded: true };
  for (let i = 0; i < 60; i++) physics.step(P, 1 / 30, 0, 0, false);
  ok('a swimmer floats at the surface', Math.abs(P.y - SWIM_Y) < 0.05, P.y.toFixed(2));
  P.dive = true; P.diveVy = -1.7;
  for (let i = 0; i < 90; i++) physics.step(P, 1 / 30, 0, 0, false);
  ok('a diver going down: 3 s, about 4–5 m down', P.y < SWIM_Y - 3.8 && P.y > SWIM_Y - 5.2, P.y.toFixed(2));
  P.diveVy = 0;
  const y0 = (() => { for (let i = 0; i < 30; i++) physics.step(P, 1 / 30, 0, 0, false); return P.y; })();
  for (let i = 0; i < 90; i++) physics.step(P, 1 / 30, 0, 0, false);
  ok('...and hangs where it stops', Math.abs(P.y - y0) < 0.05, `${y0.toFixed(2)} → ${P.y.toFixed(2)}`);
  P.diveVy = -3;
  for (let i = 0; i < 400; i++) physics.step(P, 1 / 30, 0, 0, false);
  const floor = sample(P.x, P.z).h;
  ok('...never through the sea floor', P.y >= floor + 0.29 && P.swim, `${P.y.toFixed(2)} over a floor at ${floor.toFixed(2)}`);
  P.diveVy = 0; P.dive = false;
  for (let i = 0; i < 400; i++) physics.step(P, 1 / 30, 0, 0, false);
  ok('done diving: the water brings you back up to the surface', Math.abs(P.y - SWIM_Y) < 0.1, P.y.toFixed(2));
  P.surf = 0.25;
  for (let i = 0; i < 90; i++) physics.step(P, 1 / 30, 0, 0, false);
  ok('a swimmer rides a passing crest', Math.abs(P.y - (SWIM_Y + 0.25)) < 0.05, P.y.toFixed(2));
}

// the diving itself: dive.js
{
  const toasts = [];
  let fainted = null;
  const P = { x: deep[0], z: deep[1], y: SWIM_Y, vx: 0, vz: 0, vy: 0, face: 0, swim: true, grounded: true };
  const progress = { state: { lvl: 1 }, toast: (...a) => toasts.push(a.join(' | ')) };
  const dive = createDive({ P, progress, tt: (s) => s, heightAt: () => 0, onFaint: (spot) => { fainted = spot; P.x = spot.x; P.z = spot.z; P.y = sample(spot.x, spot.z).h; P.swim = false; } });
  ok(`deep sea (over ${DIVE_DEPTH} m): you can dive`, dive.canDive());
  const shallowP = { ...P };
  { let sh = null; for (let r = 5; r < 2000 && !sh; r += 5) for (let k = 0; k < 24; k++) { const x = deep[0] + Math.cos(k) * r, z = deep[1] + Math.sin(k) * r, s = sample(x, z); if (biome(s) === 'sea' && s.h > -1.8 && s.h < -1.3) { sh = [x, z]; break; } }
    P.x = sh[0]; P.z = sh[1]; ok('wading-deep water: no diving', !dive.canDive()); P.x = deep[0]; P.z = deep[1]; }
  ok('started', dive.start() && P.dive === true);
  const world = { solidsNear: (x, z, out) => { out.length = 0; } }, fires = { colliders: () => [] };
  const physics = createPhysics(world, fires);
  const run = (secs, inp = { y: 0, mag: 0 }, pitch = 0.2) => { for (let t = 0; t < secs; t += 1 / 30) { dive.update(1 / 30, inp, pitch, false); if (P.swim) physics.step(P, 1 / 30, 0, 0, false); } };
  run(1);
  ok('you go head first under, a body length down', P.dive && P.y < SWIM_Y - 1.2, P.y.toFixed(2));
  run(2, { y: -1, mag: 1 }, 1.0);
  ok('swimming ahead, looking steeply down, takes you deeper', P.y < SWIM_Y - 2.5, P.y.toFixed(2));
  const b0 = dive.breath;
  run(5);
  ok('the breath runs down while under', dive.breath < b0 - 0.1, `${b0.toFixed(2)} → ${dive.breath.toFixed(2)}`);
  ok('the body tips the way it goes (level when still)', Math.abs(P.tiltX) < 0.3, P.tiltX.toFixed(2));
  dive.surface(); run(6);
  ok('Surface: back up on top, swimming again', !P.dive && Math.abs(P.y - SWIM_Y) < 0.2, P.y.toFixed(2));
  run(BREATH.refill + 0.5);
  ok('...the breath back', dive.breath === 1);
  ok('...and upright again', P.tiltX === 0);
  // out of breath
  dive.start(); run(1);
  dive.breath = 0.01; run(0.5);
  ok('out of breath: a word, and the dive ends', !P.dive && dive.fainting);
  await new Promise((r) => setTimeout(r, 2400));
  ok('...you come to on the nearest shore', fainted && sample(fainted.x, fainted.z).h > 0.35, fainted ? `${Math.round(fainted.d)} m away` : '');
  ok('...breathing freely', dive.breath === 1 && !dive.fainting);
  ok('...and told so', toasts.some((t) => t.includes('You ran out of breath')));
}

// the others: nothing new goes out (old versions see a swimmer, lower down)
{
  const net = readFileSync(new URL('../src/net.js', import.meta.url), 'utf8');
  const st = net.match(/send\(\{ t: 'st'[^\n]*/)[0];
  ok("a diver's state goes out as ever (no new fields for old versions to trip on)", !/dive|dv:|breath/.test(st));
  ok('...its depth in y, which old versions take as it comes (within ±2000 m)', /y: num\(m\.y, 2000\)/.test(net));
}

console.log(`\n${n - bad}/${n} passed`);
if (bad) process.exit(1);
