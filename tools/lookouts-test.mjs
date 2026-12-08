// Headless checks for the treehouse lookouts (src/lookouts.js): a lookout stands where the hash says, in
// a forest or a jungle on gentle ground; the deck holds you up and its railing keeps you on it; the ladder
// takes you up and back down; the spyglass charts the land around and spots the landmarks and fires in
// sight (once); the hammock lays you down and rests you, and getting up stands you on your feet again.
//
//   node tools/lookouts-test.mjs
import * as THREE from 'three';
import '../src/mines.js'; // the game's own load order (mines → landmarks → lookouts), as main.js has it
import { createLookouts, site, sitesNear, LOOKOUT_CELL, SCOPE_CELLS, SPOT_M, HAMMOCK_REST, HAMMOCK_BUFF } from '../src/lookouts.js';
import { sitesWithin } from '../src/landmarks.js';
import { sample, biome } from '../src/world.js';
import { createPhysics } from '../src/physics.js';

const els = new Map();
const stub = () => ({ hidden: true, innerHTML: '', textContent: '', dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, closest() { return null; } });
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, stub()); return els.get(id); }, body: stub() };

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const toasts = [], buffs = [];
let xp = 0;
const cells = new Set(), spotted = new Set();
const progress = {
  state: { lvl: 4, lookouts: [] },
  gain(n) { xp += n; },
  toast(k, t, x) { toasts.push([k, t, x]); },
  addBuff(kind, k, secs) { buffs.push({ kind, k, secs }); },
  revealAround(x, z, R) {
    let n = 0;
    const ci = Math.floor(x / 16), cj = Math.floor(z / 16);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R + 1 && !cells.has(ci + i + ',' + (cj + j))) { cells.add(ci + i + ',' + (cj + j)); n++; }
    return n;
  },
  spot(kind, key) { const k = kind + ':' + key; if (spotted.has(k)) return false; spotted.add(k); return true; },
};
const world = { hideTreesNear() {} };

/* ---------- 1. where they stand ---------- */
let found = null;
for (let r = 300; r < 9000 && !found; r += 150) for (let a = 0; a < 6.28 && !found; a += 0.4) found = sitesNear(Math.cos(a) * r, Math.sin(a) * r, 1)[0] || null;
ok('lookouts stand out in the world', !!found, found ? `${found.key} at ${found.x.toFixed(0)},${found.z.toFixed(0)} (${found.biome})` : 'none');
const [ci, cj] = found.key.split(',').map(Number);
ok('a lookout is always in the same place', (() => { const a = site(ci, cj); return a && a.x === found.x && a.z === found.z && a.face === found.face; })());
ok('only in the forest or the jungle', (() => {
  let n = 0, bad = 0;
  for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) { const s = site(i, j); if (!s) continue; n++; const b = biome(sample(s.x, s.z)); if (b !== 'forest' && b !== 'jungle') bad++; }
  return n > 3 && bad === 0;
})());
ok('never on a ruin or a mine', (() => {
  for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) {
    const s = site(i, j); if (!s) continue;
    if (sitesWithin('ruin', s.x, s.z, 40).length || sitesWithin('mine', s.x, s.z, 40).length) return false;
  }
  return true;
})());
ok('a lookout sits inside its own grid cell', Math.floor(found.x / LOOKOUT_CELL) === ci && Math.floor(found.z / LOOKOUT_CELL) === cj);

/* ---------- 2. built near the player ---------- */
const P = { x: found.x + 30, z: found.z + 30, y: sample(found.x + 30, found.z + 30).h, vx: 0, vz: 0, vy: 0, face: 0, grounded: true };
const scene = new THREE.Group();
const fires = [{ x: found.x + 400, z: found.z - 200 }, { x: found.x + 4000, z: found.z }];
const L = createLookouts({ scene, world, P, progress, sitesWithin, otherFires: () => fires });
L.update(0.016);
const T = L.list.find((q) => q.key === found.key);
ok('the nearest lookout is built', !!T, `${L.list.length} built`);
const deck = T.deckY;
ok('its deck stands well off the ground', deck - found.y > 4, `${(deck - found.y).toFixed(2)} m`);

/* ---------- 3. the deck and its railing ---------- */
const physics = createPhysics({ solidsNear: (x, z, out) => { out.length = 0; } }, { colliders: () => [] });
physics.setStatics(() => L.colliders());
const at = (lx, lz) => L.toWorld(T, lx, lz);
{
  const w = at(-1.6, 1.0);
  Object.assign(P, { x: w.x, z: w.z, y: deck + 0.02, vx: 0, vz: 0, vy: 0 });
  for (let i = 0; i < 60; i++) physics.step(P, 1 / 30, 0, 0, false);
  ok('the deck holds you up', Math.abs(P.y - deck) < 0.05, `y ${P.y.toFixed(2)} vs deck ${deck.toFixed(2)}`);
  // walk hard at the west railing for two seconds: you stay on the deck
  const o = at(0, 0), west = at(-1, 0), dx = west.x - o.x, dz = west.z - o.z;
  for (let i = 0; i < 60; i++) physics.step(P, 1 / 30, dx, dz, true);
  const q = L.toLocal(T, P.x, P.z);
  ok('the railing keeps you on the deck', Math.abs(P.y - deck) < 0.05 && q.x > -2.9, `local x ${q.x.toFixed(2)}, y ${P.y.toFixed(2)}`);
}
{
  // from the ground, the deck is something you walk into, not up onto
  const w = at(0.5, 7.5), o = at(0.5, 0);
  Object.assign(P, { x: w.x, z: w.z, y: sample(w.x, w.z).h, vx: 0, vz: 0, vy: 0 });
  for (let i = 0; i < 120; i++) physics.step(P, 1 / 30, o.x - w.x, o.z - w.z, false);
  const q = L.toLocal(T, P.x, P.z);
  ok('from below you cannot walk through the treehouse', q.z > 3.2 && P.y < deck - 2, `local z ${q.z.toFixed(2)}`);
}

/* ---------- 4. the ladder ---------- */
const run = (secs) => { let pose = null; for (let t = 0; t < secs; t += 1 / 30) pose = L.update(1 / 30); return pose; };
{
  const w = at(-1.43, 6.5);
  Object.assign(P, { x: w.x, z: w.z, y: sample(w.x, w.z).h });
  const n = L.nearest();
  ok('at the ladder\'s foot E climbs it', n && n.kind === 'up', n ? n.kind : 'nothing');
  L.use(n);
  let mid = false;
  for (let t = 0; t < 8 && L.holding; t += 1 / 30) { L.update(1 / 30); if (P.y > found.y + 2 && P.y < deck - 1) mid = true; }
  ok('the climb goes up the rungs', mid);
  ok('and ends standing on the deck', !L.holding && Math.abs(P.y - deck) < 0.01, `y ${P.y.toFixed(2)}`);
  const n2 = L.nearest();
  ok('at the ladder\'s head E climbs down', n2 && n2.kind === 'down', n2 ? n2.kind : 'nothing');
  L.use(n2);
  for (let t = 0; t < 8 && L.holding; t += 1 / 30) L.update(1 / 30);
  ok('down again, on the ground by the ladder', !L.holding && P.y < found.y + 1.5 && Math.abs(P.y - sample(P.x, P.z).h) < 0.6, `y ${P.y.toFixed(2)}`);
}

/* ---------- 5. the spyglass ---------- */
{
  const w = at(-0.6, 1.93);
  Object.assign(P, { x: w.x, z: w.z, y: deck });
  const n = L.nearest();
  ok('by the spyglass E looks through it', n && n.kind === 'scope', n ? n.kind : 'nothing');
  L.use(n); run(2);
  ok('the eye goes to the glass', L.scoping);
  const area = cells.size;
  ok('the land all around is charted at once', area > 0.9 * Math.PI * SCOPE_CELLS * SCOPE_CELLS, `${area} cells`);
  const expect = ['ruin', 'mine', 'lookout'].reduce((n, k) => n + sitesWithin(k, w.x, w.z, SPOT_M).length, 0);
  ok('the landmarks in sight are spotted', spotted.size > 0 && spotted.size <= expect + 1, `${spotted.size} spotted`);
  ok('a fire in sight goes on the map, one far off does not', L.spottedFires.length === 1);
  ok('the first look pays a little XP', xp > 0 && progress.state.lookouts.includes(found.key), `${xp} XP`);
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  L.aim(cam, 1000);
  ok('the view is from up over the treetops', cam.position.y > deck + 10 && cam.fov < 40, `eye ${(cam.position.y - deck).toFixed(1)} m over the deck, fov ${cam.fov.toFixed(0)}`);
  L.stop();
  ok('stepping back restores the view', !L.holding && cam.fov === 60);
  const before = xp, area2 = cells.size, sp = spotted.size, nT = toasts.length;
  L.use(L.nearest()); run(2); L.stop();
  ok('a second look charts nothing new and pays nothing', xp === before && cells.size === area2 && spotted.size === sp);
  ok('it still says what is out there', toasts.length === nT + 1 && /1 campfires in sight|campfires/.test(toasts[nT][2]), toasts[nT] && toasts[nT].join(' | '));
}

/* ---------- 6. the hammock ---------- */
{
  const w = at(8.6, 1.0);
  Object.assign(P, { x: w.x, z: w.z, y: sample(w.x, w.z).h });
  const n = L.nearest();
  ok('by the hammock E lies in it', n && n.kind === 'hammock', n ? n.kind : 'nothing');
  L.use(n);
  run(1.5);
  ok('lying back in it', L.lying && P.tiltX < -1.2 && P.y > sample(P.x, P.z).h + 0.3, `tilt ${P.tiltX.toFixed(2)}`);
  ok('not rested at once', buffs.length === 0);
  run(HAMMOCK_REST);
  ok('rested after a while in it', buffs.length === 1 && buffs[0].kind === 'speed' && buffs[0].k === HAMMOCK_BUFF.k);
  run(3);
  ok('rested only once a lie-down', buffs.length === 1);
  L.stop();
  ok('getting up stands you on your feet', !L.holding && P.tiltX === 0 && Math.abs(P.y - sample(P.x, P.z).h) < 0.01);
}

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
