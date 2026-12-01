// Boundary checks where two things want the same hands or the same ground: a build under the work
// gauge while a rest or a look is asked for, a cancelled build that must leave nothing behind and
// nothing paid, a telescope walk-away, and the harmless double "step back".
//
//   node tools/edge-test.mjs
import * as THREE from 'three';
import { createCamp, TENT_COST, SCOPE_COST } from '../src/camp.js';
import { createWork } from '../src/work.js';
import { sample } from '../src/world.js';
import { models } from '../src/glb.js';

/* ---------- a DOM just big enough for the gauge and the star panel ---------- */
const els = new Map();
const stub = (id) => ({
  id, hidden: true, textContent: '', style: {}, dataset: {}, width: 560, height: 380,
  attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; },
  classList: { toggle() {}, add() {}, remove() {} },
  addEventListener() {}, closest() { return null; }, querySelector() { return null; },
  getContext: id === 'starCv' ? () => ({
    clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {}, set globalAlpha(v) {},
  }) : undefined,
});
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, stub(id)); return els.get(id); } };

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- stand-in models ---------- */
for (const [key, d] of [['bellTent', [3.6, 1.8, 3.4]], ['campLantern', [0.3, 0.5, 0.3]], ['campChair', [0.6, 0.9, 0.6]],
  ['sleepingBag', [0.8, 0.2, 1.9]], ['telescope', [1.2, 1.7, 1.2]]]) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(...d), new THREE.MeshLambertMaterial()));
  models.install(key, g);
}

const items = {}, toasts = [], buffs = [];
let xp = 0, clock = 2_000_000;
const progress = {
  state: { lvl: 6, stars: [], tent: null, scope: null, restAt: 0 },
  addItem(id, n) { items[id] = (items[id] || 0) + n; },
  count: (id) => items[id] || 0,
  takeItem(id, n) { if ((items[id] || 0) < n) return false; items[id] -= n; return true; },
  gain(n) { xp += n; }, addBuff(kind, k, secs) { buffs.push([kind, k, secs]); }, toast(k, t, x) { toasts.push([k, t, x]); },
};
const world = { nearestTree: () => null, hideTreesNear() {}, solidsNear: (x, z, out) => { out.length = 0; } };
const P = { x: 0, z: 0, y: 0, vx: 0, vz: 0, face: 0.6, grounded: true, swim: false };
let flat = null;
for (let r = 40; r < 4000 && !flat; r += 20) for (let a = 0; a < 6.283; a += 0.2) {
  const x = Math.cos(a) * r, z = Math.sin(a) * r, h = sample(x, z).h;
  if (h < 3 || h > 12) continue;
  const e = 1.2, g = Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
  if (g < 0.05) { flat = { x, z }; break; }
}
P.x = flat.x; P.z = flat.z; P.y = sample(P.x, P.z).h;
const work = createWork({ progress });
const scene = new THREE.Scene();
const camp = createCamp({ scene, world, P, progress, fx: { chips() {}, sparkle() {}, smoke() {} }, time: () => clock, build: work });
const tick = (dt) => { work.update(dt, P); camp.update(dt, 0); };
const lastToast = () => toasts[toasts.length - 1] || [];

items.wood = 60; items.iron = 5; items.quartz = 5;

/* ---------- 1. one thing at a time: a build holds the hands ---------- */
{
  ok('a tent can be pitched', camp.pitchTent() === true);
  ok('the work gauge is running', work.busy === true && camp.building === true);
  toasts.length = 0;
  ok('no telescope while the tent is going up', camp.setTelescope() === false && camp.scope === null);
  ok('no rest while the tent is going up', camp.rest() === false && camp.busy === false);
  ok('no look while the tent is going up', camp.look() === false && camp.observing === false);
  ok('and none of that costs anything', work.busy === true && progress.count('wood') <= 60, `${progress.count('wood')} wood`);
  for (let i = 0; i < 40 && work.busy; i++) tick(0.1);
  ok('the tent does stand in the end', !!camp.pitch && work.busy === false && camp.building === false);
  ok('and the wood is paid once', progress.count('wood') === 60 - TENT_COST.wood, `${progress.count('wood')} wood`);
}

/* ---------- 2. a cancelled telescope leaves no telescope and takes nothing ---------- */
{
  const wood = progress.count('wood'), iron = progress.count('iron'), quartz = progress.count('quartz');
  toasts.length = 0;
  ok('a telescope starts going up', camp.setTelescope() === true && work.busy === true);
  tick(1.0);
  ok('halfway it is not standing yet', camp.scope === null);
  ok('and nothing has been taken for it', progress.count('wood') === wood && progress.count('iron') === iron && progress.count('quartz') === quartz);
  work.cancel('Stopped by hand');
  tick(0.1);
  ok('a cancel leaves no telescope', camp.scope === null);
  ok('no cash out either', progress.count('wood') === wood && progress.count('iron') === iron && progress.count('quartz') === quartz);
  ok('the camp is free again', camp.building === false && work.busy === false);
  ok('and it can be tried again straight away', camp.setTelescope() === true);
  for (let i = 0; i < 60 && work.busy; i++) tick(0.1);
  ok('this time it is set up', !!camp.scope);
  ok('and paid for once', progress.count('wood') === wood - SCOPE_COST.wood && progress.count('iron') === iron - SCOPE_COST.iron, `${progress.count('wood')} wood`);
}

/* ---------- 3. looking and resting never overlap ---------- */
{
  P.x = camp.scope.x; P.z = camp.scope.z + 2.0; P.vx = P.vz = 0;
  ok('looking up starts', camp.look() === true && camp.observing === true);
  ok('no rest while looking', camp.rest() === false && camp.busy === false);
  ok('no tent move while looking', camp.pitchTent() === false);
  ok('no telescope move while looking', camp.setTelescope() === false);
  ok('stepping back closes it', camp.stopLooking() === true && camp.observing === false);
  ok('a second step back is harmless', camp.stopLooking() === false);
  ok('the panel is away', document.getElementById('stars').hidden === true);
}

/* ---------- 4. walking away from the barrel ends the look ---------- */
{
  P.x = camp.scope.x; P.z = camp.scope.z + 2.0;
  camp.look();
  ok('the eye is at the telescope', camp.observing === true);
  P.z += 3.3; // a stride past arm's reach
  camp.update(0.2, 0);
  ok('a walk away ends it, panel and all', camp.observing === false && document.getElementById('stars').hidden === true);
}

/* ---------- 5. a rest holds the sky too ---------- */
{
  P.x = camp.pitch.x; P.z = camp.pitch.z + 2.0; P.face = Math.atan2(camp.pitch.x - P.x, camp.pitch.z - P.z);
  progress.state.restAt = 0;
  ok('a rest starts', camp.rest() === true && camp.busy === true);
  ok('no look from inside the tent', camp.look() === false && camp.observing === false);
  for (let i = 0; i < 60 && camp.busy; i++) camp.update(0.1, 0);
  ok('the rest finishes, and the buff is paid', camp.busy === false && buffs.length === 1, `${buffs.length} buff(s)`);
  ok('and the sky is open again', (() => { P.x = camp.scope.x; P.z = camp.scope.z + 2.0; return camp.look() === true; })());
}

/* ---------- 6. no camp work in the water or in mid-air ---------- */
{
  const before = { wood: progress.count('wood'), tent: !!camp.pitch, scope: !!camp.scope };
  P.swim = true;
  ok('no tent in the water', camp.pitchTent() === false);
  ok('no telescope in the water', camp.setTelescope() === false);
  P.swim = false; P.grounded = false;
  ok('no tent in mid-air', camp.pitchTent() === false && work.busy === false);
  ok('no telescope in mid-air', camp.setTelescope() === false && work.busy === false);
  P.grounded = true;
  ok('and the camp is exactly as it was', progress.count('wood') === before.wood && !!camp.pitch === before.tent && !!camp.scope === before.scope);
}

console.log(failed === 0 ? '\nedge checks passed' : `\n${failed} check(s) failed`);
process.exit(failed ? 1 : 0);
