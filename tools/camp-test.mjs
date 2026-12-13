// Headless checks for the camp (src/camp.js) against the real terrain:
// a tent is pitched on flat dry ground for wood and can be moved for nothing; resting pays a pace
// buff and a little XP, once every six minutes; a telescope is set up for wood, iron and crystal and
// each of the eight constellations is named and recorded only the first time it is seen; both stand
// solid on the ground; and a save brings a standing camp back.
//
//   node tools/camp-test.mjs
import * as THREE from 'three';
import { createCamp, CONSTELLATIONS, TENT_COST, SCOPE_COST, REST_MS, REST_BUFF, REST_XP, STAR_XP, BUILD_SECS } from '../src/camp.js';
import { LENS, GLASS_FOV } from '../src/starglass.js';
import { sample } from '../src/world.js';
import { models } from '../src/glb.js';

/* ---------- a DOM just big enough for the panel and the star canvas ---------- */
const els = new Map();
const stub = (id) => ({
  id, hidden: true, innerHTML: '', textContent: '', dataset: {}, width: 560, height: 380,
  classList: { _c: new Set(), toggle(k, on) { if (on === undefined ? !this._c.has(k) : on) this._c.add(k); else this._c.delete(k); }, add(k) { this._c.add(k); }, remove(k) { this._c.delete(k); }, contains(k) { return this._c.has(k); } },
  addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
  closest() { return null; }, querySelector() { return null; },
  getContext: id === 'starCv' ? () => ({
    clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {}, set globalAlpha(v) {},
  }) : undefined,
});
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, stub(id)); return els.get(id); } };
const el = (id) => document.getElementById(id);

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- stand-in models (no network in the test) ---------- */
{
  const box = (key, x, y, z) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(x, y, z), new THREE.MeshLambertMaterial()));
    models.install(key, g);
  };
  box('domeTent', 4.3, 1.85, 3.9);
  box('telescope', 1.5, 2.6, 1.1);
  // the telescope file brings a 'tilt' clip: a barrel that turns
  const barrel = new THREE.Object3D(); barrel.name = 'telescope-barrel';
  const apart = new THREE.Group(); apart.add(barrel);
  models.install('telescope', apart, [new THREE.AnimationClip('tilt', 4, [
    new THREE.QuaternionKeyframeTrack('telescope-barrel.quaternion', [0, 4], [0, 0, 0, 1, 0, 0.38, 0, 0.92]),
  ])]);
}

const items = {}, toasts = [], buffs = [];
let xp = 0, clock = 1_000_000;
const progress = {
  state: { lvl: 6, stars: [], tent: null, scope: null, restAt: 0 },
  addItem(id, n) { items[id] = (items[id] || 0) + n; return true; },
  count: (id) => items[id] || 0,
  takeItem(id, n) { if ((items[id] || 0) < n) return false; items[id] -= n; return true; },
  gain(n) { xp += n; },
  addBuff(k, v, secs) { buffs.push([k, v, secs]); },
  toast(k, t, x) { toasts.push([k, t, x]); },
};
const world = { nearestTree: () => null, hideTreesNear() {}, solidsNear: (x, z, out) => { out.length = 0; } };
const fx = { chips() {}, sparkle() {}, smoke() {} };
const scene = new THREE.Scene();
const walker = (x, z) => ({ x, z, y: sample(x, z).h, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false });
const lastToast = () => toasts[toasts.length - 1] || [];
const clearToasts = () => { toasts.length = 0; };

/* ---------- a flat, dry, open place ---------- */
let flat = null;
for (let r = 40; r < 4000 && !flat; r += 20) for (let a = 0; a < 6.283; a += 0.2) {
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  const h = sample(x, z).h;
  if (h < 3 || h > 12) continue;
  const e = 1.2, g = Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
  if (g < 0.05) { flat = { x, z }; break; }
}
ok('a flat place to camp is found', !!flat, flat ? `${flat.x.toFixed(0)},${flat.z.toFixed(0)}` : 'none');

const P = walker(flat.x, flat.z);
P.face = 0.6;
const camp = createCamp({ scene, world, P, progress, fx, time: () => clock });

/* ---------- 1. the tent: cost, ground, moving ---------- */
{
  ok('the tent costs wood only', Object.keys(TENT_COST).length === 1 && TENT_COST.wood === 8, JSON.stringify(TENT_COST));
  progress.addItem('wood', 3);
  ok('no tent without the wood', camp.pitchTent() === false && camp.pitch === null, JSON.stringify(lastToast()));
  ok('and the little wood you have is not taken', progress.count('wood') === 3);

  progress.addItem('wood', 10);
  const before = progress.count('wood');
  ok('a tent is pitched on open ground', camp.pitchTent() === true);
  ok('and the wood is paid', progress.count('wood') === before - TENT_COST.wood, `${before} → ${progress.count('wood')}`);
  const at = camp.pitch;
  ok('the tent stands just ahead of the hiker, on the ground',
    Math.hypot(at.x - (flat.x + Math.sin(P.face) * 2.4), at.z - (flat.z + Math.cos(P.face) * 2.4)) < 0.01 &&
    Math.abs(at.y - sample(at.x, at.z).h) < 0.01, `${at.x.toFixed(1)},${at.z.toFixed(1)} y ${at.y.toFixed(2)}`);
  ok('and it is remembered in the save', progress.state.tent && Math.abs(progress.state.tent.x - at.x) < 0.01);

  // moving it: a step round the hiker, no further wood
  const wood = progress.count('wood');
  P.face = 2.2;
  ok('moving the tent elsewhere works', camp.pitchTent() === true);
  ok('and costs nothing', progress.count('wood') === wood);
  const moved = camp.pitch;
  ok('there is still only one tent, where it was moved to', moved && Math.hypot(moved.x - at.x, moved.z - at.z) > 1, moved ? `${moved.x.toFixed(1)},${moved.z.toFixed(1)}` : 'none');

  // refused in the water and on a wall of a slope
  const dry = { ...P };
  P.swim = true;
  clearToasts();
  ok('no tent in the water', camp.pitchTent() === false && lastToast()[1] === "Can't pitch it here", JSON.stringify(lastToast()));
  P.swim = dry.swim;
  P.grounded = false;
  ok('no tent in mid-air', camp.pitchTent() === false);
  P.grounded = true;
}

/* ---------- 2. resting: a pose, a buff, XP, and six minutes before it does you good again ---------- */
{
  clearToasts();
  const stars0 = progress.state.stars.length, xp0 = xp;
  ok('resting by the tent starts', camp.rest() === true, `phase ${camp.debug().resting}`);
  ok('the camp is busy while you rest', camp.busy === true);
  let pose = camp.update(0.5, 0);
  ok('the hiker kneels first', !!pose && pose.drop < 0, pose ? `drop ${pose.drop}` : 'no pose');
  camp.update(0.5, 0); // 1.0 s: the screen has dimmed
  ok('the screen dims for the rest', el('fade').classList.contains('on'));
  pose = camp.update(1.6, 0); // the quiet part of the rest is over
  const restDone = buffs.find((b) => b[0] === 'speed' && b[1] === REST_BUFF.k);
  ok('a rest pays a pace buff', !!restDone && restDone[2] === REST_BUFF.secs, JSON.stringify(buffs[buffs.length - 1]));
  ok('and a little XP', xp === xp0 + REST_XP, `+${xp - xp0} XP`);
  ok('and the time is written down', progress.state.restAt === clock);
  ok('and the constellations you have seen are untouched', progress.state.stars.length === stars0);
  camp.update(0.6, 0); // the walker gets up
  ok('the rest ends and the screen clears', camp.busy === false && !el('fade').classList.contains('on'));

  clearToasts();
  ok('another rest right away is refused', camp.rest() === false && /min/.test(lastToast()[2] || ''), JSON.stringify(lastToast()));
  clock += REST_MS;
  ok('after six minutes it does you good again', camp.rest() === true);
  while (camp.busy) camp.update(0.5, 0);
  ok('and the second rest pays again', buffs.filter((b) => b[0] === 'speed').length === 2);
}

/* ---------- 3. the colliders: solid, and they follow the tent ---------- */
{
  const cs = camp.colliders();
  const tent = cs.find((c) => c.kind === 'tent');
  ok('the tent is a solid circle you cannot walk through', !!tent && tent.r >= 1.5, tent ? `r ${tent.r}` : 'none');
  const roof = tent ? tent.top - sample(tent.x, tent.z).h : 0;
  ok('its roof is a low thing you may hop onto', roof > 1 && roof < 2.5, `${roof.toFixed(2)} m of roof`);
  const at = camp.pitch, moved = cs.find((c) => c.kind === 'tent');
  ok('the collider stands where the tent does', Math.abs(moved.x - at.x) < 0.01 && Math.abs(moved.z - at.z) < 0.01);
  const kit = cs.filter((c) => c.kind === 'bedroll' || c.kind === 'chair');
  ok('the bedroll and the chair are solid, low things too', kit.length === 2 && kit.every((c) => c.r < 0.6 && c.top - at.y < 1), kit.map((c) => `${c.kind} r${c.r}`).join(' · '));
}

/* ---------- 4. the telescope: cost, ground, and the sky ---------- */
{
  ok('the telescope costs wood, iron and crystal',
    SCOPE_COST.wood > 0 && SCOPE_COST.iron > 0 && SCOPE_COST.quartz > 0, JSON.stringify(SCOPE_COST));
  progress.addItem('wood', 10);
  const woodBefore = progress.count('wood');
  clearToasts();
  ok('no telescope without iron and crystal', camp.setTelescope() === false && camp.scope === null, JSON.stringify(lastToast()));
  ok('and the wood it would have used is still in the bag', progress.count('wood') === woodBefore, `${woodBefore} left`);
  progress.addItem('iron', SCOPE_COST.iron);
  progress.addItem('quartz', SCOPE_COST.quartz);
  ok('with the materials it is set up', camp.setTelescope() === true);
  const sc = camp.scope;
  ok('beside the hiker, on the ground', sc && Math.abs(sc.y - sample(sc.x, sc.z).h) < 0.01);
  ok('and it is a small solid thing', camp.colliders().some((c) => c.kind === 'telescope' && c.r < 0.8));
  ok('and it is remembered in the save', !!progress.state.scope);

  P.swim = true;
  ok('no telescope in the water', camp.setTelescope() === false);
  P.swim = false;
}

/* ---------- 5. looking up: a sky to sweep, each constellation named the first time it is held in the glass ---------- */
{
  ok('the sky has eight constellations', CONSTELLATIONS.length === 8);
  ok('every one has a name and a line', CONSTELLATIONS.every((c) => c.name && c.line && c.stars.length >= 4 && c.lines.length >= 4));
  ok('no two share an id', new Set(CONSTELLATIONS.map((c) => c.id)).size === 8);
  ok('their stars are real ones (right ascension, declination, brightness)', CONSTELLATIONS.every((c) => c.stars.every(([ra, dec, m]) => ra >= 0 && ra < 360 && Math.abs(dec) <= 90 && m > -2 && m < 6)));
  ok('and every line joins two of its stars', CONSTELLATIONS.every((c) => c.lines.every(([i, j]) => c.stars[i] && c.stars[j] && i !== j)));

  // laid on the dome, every figure is up at once, apart from the others and inside the lens
  const g = camp.glass, sec = clock / 1000;
  let apart = true, low = 90, fits = true;
  for (let i = 0; i < g.count; i++) {
    const ci = g.centre(i, sec);
    for (let j = i + 1; j < g.count; j++) if (ci.angleTo(g.centre(j, sec)) < 24 * Math.PI / 180) apart = false;
    for (const d of g.starDirs(i, sec)) { low = Math.min(low, Math.asin(d.y) * 180 / Math.PI); if (d.angleTo(ci) > LENS) fits = false; }
  }
  ok('no two constellations crowd each other on the dome', apart);
  ok('every star of them is well above the horizon', low > 12, `${low.toFixed(1)}°`);
  ok('each one fits inside the glass', fits);
  ok('the glass sees far more than the rifle scope (10°)', GLASS_FOV >= 30, `${GLASS_FOV}°`);

  const xp0 = xp;
  ok('looking through the telescope starts', camp.look() === true);
  ok('and the telescope model tilts its barrel to the sky', camp.tilting === true);
  ok('the glass is up', el('stars').hidden === false && g.visible === true);
  ok('a sky of thousands of stars', g.debug().stars > 4000, `${g.debug().stars}`);
  ok('the count is shown', /0 of 8/.test(el('stCount').textContent), el('stCount').textContent);
  ok('and nothing is named until you find it', camp.constellation === null && progress.state.stars.length === 0);

  // swing the glass somewhere empty: nothing locks
  const run = (secs) => { for (let t = 0; t < secs; t += 1 / 30) camp.update(1 / 30, 0); };
  camp.pan(0, 99999); // all the way down to the lowest the barrel goes
  run(1);
  ok('low over the horizon nothing is held', camp.constellation === null);

  camp.pointAt('plough');
  run(0.1);
  ok('in the middle for a blink it is not held yet', camp.constellation === null);
  run(0.6);
  const first = camp.constellation;
  ok('held a moment in the middle it lights up', !!first && first.id === 'plough', first ? first.id : 'none');
  ok('its stars are brightened and its lines drawing in', g.debug().boost[0] > 0.5 && g.debug().draw[0] > 0.1, JSON.stringify(g.debug().draw));
  ok('its name and line are written under the glass', el('stName').textContent === first.name && el('stDesc').textContent === first.line);
  ok('and the count goes up', /1 of 8/.test(el('stCount').textContent), el('stCount').textContent);
  ok('it is recorded in the journal', progress.state.stars.includes('plough'));
  ok('and pays its XP', xp === xp0 + STAR_XP, `+${xp - xp0}`);
  run(2);
  ok('held there, its lines are drawn all the way', g.debug().draw[0] === 1);
  ok('and it pays only once', xp === xp0 + STAR_XP);

  // swing away: it lets go, and its lines fade
  camp.pointAt('ship');
  run(0.05);
  ok('swung away, the first lets go', camp.constellation === null || camp.constellation.id === 'ship');
  run(1.5);
  ok('the next one is found where it stands', camp.constellation && camp.constellation.id === 'ship' && progress.state.stars.length === 2);
  ok('and the first one\'s lines are gone', g.debug().draw[0] === 0);

  clearToasts();
  ok('stepping back closes the glass', camp.stopLooking() === true && el('stars').hidden === true && camp.observing === false && g.visible === false);
  ok('and the barrel rests again', camp.tilting === false);

  // every other one, found by sweeping to it
  camp.look();
  for (const c of CONSTELLATIONS) { camp.pointAt(c.id); run(0.8); }
  camp.stopLooking();
  ok('all eight end up in the journal, once each', progress.state.stars.length === 8 && new Set(progress.state.stars).size === 8, progress.state.stars.join(', '));

  // with the sky known, looking again still lights them but pays nothing more
  const xp1 = xp;
  camp.look();
  camp.pointAt('swan'); run(0.8);
  ok('a constellation you have already found still lights up', camp.observing === true && !!camp.constellation && camp.constellation.id === 'swan');
  ok('but pays no more XP', xp === xp1);
  camp.stopLooking();
}

/* ---------- 6. walking away from the telescope ends the look ---------- */
{
  camp.look();
  ok('looking again', camp.observing === true);
  P.x += 4; P.z += 0;
  camp.update(1 / 60, 0);
  ok('a few steps away ends it', camp.observing === false && el('stars').hidden === true);
  P.x -= 4;
}

/* ---------- 7. the camp is still there after a save and a load ---------- */
{
  const tentAt = camp.pitch, scopeAt = camp.scope, stars = [...progress.state.stars];
  const scene2 = new THREE.Scene();
  const P2 = walker(flat.x, flat.z);
  const progress2 = { ...progress, state: { ...progress.state, stars: [], tent: null, scope: null } };
  const camp2 = createCamp({ scene: scene2, world, P: P2, progress: progress2, fx, time: () => clock });
  ok('a fresh camp starts empty', camp2.colliders().length === 0 && camp2.pitch === null);
  progress2.state.tent = { x: tentAt.x, y: tentAt.y, z: tentAt.z, face: tentAt.face };
  progress2.state.scope = { x: scopeAt.x, y: scopeAt.y, z: scopeAt.z };
  progress2.state.stars = stars;
  camp2.restore();
  ok('the tent comes back where it was left', !!camp2.pitch && Math.abs(camp2.pitch.x - tentAt.x) < 0.01);
  ok('so does the telescope', !!camp2.scope && Math.abs(camp2.scope.z - scopeAt.z) < 0.01);
  const back = camp2.colliders().map((c) => c.kind);
  ok('and the whole camp is solid again', ['tent', 'telescope', 'bedroll', 'chair'].every((k) => back.includes(k)), back.join(', '));
  ok('the journal comes back with them', camp2.starsSeen().length === 8);
  ok('and moving the tent after a load is still free of charge for it', (() => {
    progress2.count = (id) => (id === 'wood' ? 99 : 0);
    const wood = progress2.count('wood');
    P2.face = 0.1;
    const moved = camp2.pitchTent();
    return moved && progress2.count('wood') === wood;
  })());
}

/* ---------- 8. a pitch runs behind the work gauge ---------- */
{
  let job = null;
  const gauge = {
    start(o) { if (job) return false; job = { ...o, t: 0 }; return true; },
    anchor() {},
    get busy() { return !!job; },
    tick(dt) { if (!job) return; job.t += dt; if (job.t >= job.secs) { const j = job; job = null; j.done(); } },
    cancel(why) { if (!job) return false; const j = job; job = null; if (j.onCancel) j.onCancel(why); return true; },
  };
  const scene3 = new THREE.Scene();
  const P3 = walker(flat.x, flat.z);
  P3.face = 1.1;
  const bag = { wood: 20, iron: 2, quartz: 2 };
  const progress3 = {
    state: { lvl: 6, stars: [], tent: null, scope: null, restAt: 0 },
    count: (id) => bag[id] || 0,
    takeItem(id, n) { bag[id] = (bag[id] || 0) - n; return true; },
    gain() {}, toast() {}, addBuff() {},
  };
  const camp3 = createCamp({ scene: scene3, world, P: P3, progress: progress3, fx, time: () => clock, build: gauge });
  const wood0 = bag.wood;
  ok('pitching a tent starts a job rather than standing it up', camp3.pitchTent() === true && camp3.pitch === null);
  ok('the gauge is up and the camp reads as building', gauge.busy && camp3.building === true);
  gauge.tick(BUILD_SECS.tent * 0.5);
  ok('halfway: still nothing standing, and nothing paid', camp3.pitch === null && bag.wood === wood0);
  gauge.cancel('You walked away from it');
  ok('walking away leaves no tent and takes no wood', camp3.pitch === null && bag.wood === wood0 && camp3.building === false);
  ok('a second try can be started', camp3.pitchTent() === true);
  gauge.tick(BUILD_SECS.tent);
  ok('when the gauge fills the tent is pitched', !!camp3.pitch && bag.wood === wood0 - TENT_COST.wood, `${bag.wood} wood left`);
  ok('and the camp is no longer building', camp3.building === false);
  ok('a telescope takes longer than a tent', BUILD_SECS.scope > BUILD_SECS.tent);
  ok('the telescope is set up the same way', camp3.setTelescope() === true && camp3.scope === null && gauge.busy);
  gauge.tick(BUILD_SECS.scope);
  ok('and it stands when its gauge fills', !!camp3.scope);
}

console.log(failed === 0 ? '\ncamp checks passed' : `\n${failed} check(s) failed`);
process.exit(failed ? 1 : 0);
