// Headless check of the raft module: build, board, row, shallow water, seats, step off.
// Runs the real module against the real terrain, with a stub DOM.
//
//   node tools/raft-test.mjs
import * as THREE from 'three';
import { createRafts, RAFT_COST, CRAFT_TIME } from '../src/raft.js';
import { sample } from '../src/world.js';

const els = new Map();
globalThis.document = {
  getElementById(id) {
    if (!els.has(id)) {
      els.set(id, {
        id, hidden: true, innerHTML: '', textContent: '',
        addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, closest() { return null; },
      });
    }
    return els.get(id);
  },
};

const P = { x: 2182, y: 0, z: -522, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, sliding: false, land: 0, pace: 1, riding: false };
P.face = -0.5; // at this shore the water lies off to this bearing (see depth-profile: a lagoon ~30 m wide)
const hero = { hand(side, out = new THREE.Vector3()) { return out.set(P.x + (side === 'L' ? -0.2 : 0.2), P.y + 1.0, P.z); } };
let wood = 0;
const toasts = [];
const progress = {
  count: (id) => (id === 'wood' ? wood : 0),
  takeItem(id, n) { if (id === 'wood' && wood >= n) { wood -= n; return true; } return false; },
  toast(k, t, x) { toasts.push([k, t, x]); },
  gain() {},
};
const scene = new THREE.Scene();
const splashes = [];
const fx = { splash(x, y, z, n) { splashes.push([x, y, z, n]); }, chips() {}, smoke() {} };
const raft = createRafts({ scene, P, hero, progress, fx, onPickup() {} });

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

// --- no wood: build refused, nothing spent
ok('build refused without wood', raft.build() === null);
ok('nothing is being built', !raft.busy);
ok('no raft created', scene.children.length === 1); // only the oar

// --- with wood: the raft is lashed together first, then launched
wood = 5;
const build0 = raft.build();
ok('build starts the work, not the raft', build0 === null && raft.busy);
ok(`wood spent ${RAFT_COST}`, wood === 5 - RAFT_COST, `left ${wood}`);
ok('no raft in the water yet', raft.all.length === 0 && scene.children.length === 1);
let workKeys = new Set(), workPose = null;
for (let i = 0; i < 60; i++) { // 1 s of work
  workPose = raft.update(1 / 60, i * 16.7, null);
  if (workPose) Object.keys(workPose).forEach((k) => workKeys.add(k));
  raft.postUpdate(i * 16.7, 1 / 60);
}
ok('a building pose while the hands are full', raft.busy && workKeys.has('armLX') && workKeys.has('kneeL'), [...workKeys].join(','));
ok('down on one knee over the logs', workPose.drop < -0.25 && workPose.lean > 0.2, `drop ${workPose.drop.toFixed(2)} lean ${workPose.lean.toFixed(2)}`);
const need = Math.ceil(CRAFT_TIME * 60) + 6; // the lashing runs for CRAFT_TIME seconds
for (let i = 60; i < need; i++) { raft.update(1 / 60, i * 16.7, null); raft.postUpdate(i * 16.7, 1 / 60); } // finish
ok('crafting ends', !raft.busy);
ok('the raft is in the water', raft.all.length === 1 && scene.children.length === 2);
ok('launch threw up a splash', splashes.some((s) => s[3] >= 10));
const r = raft.all[0];
ok('raft is in the scene', !!r && r.g.children.length === 16, r ? `meshes ${r.g.children.length}` : '');const depth0 = -sample(r.x, r.z).h;
ok('launched on water', depth0 > 0.3, `depth ${depth0.toFixed(2)} m`);

// --- board
const dist0 = Math.hypot(r.x - P.x, r.z - P.z);
ok('raft within reach', dist0 <= 5.2, `dist ${dist0.toFixed(2)} m`);

// --- the hull is solid to walk into, but not to the person standing on it
const hull = raft.colliders();
ok('a hull to walk into while ashore', hull.length === 4, `${hull.length} circles`);
const c0 = Math.cos(r.hdg), s0 = Math.sin(r.hdg);
const inside = (lx, lz) => {
  const x = r.x + lx * c0 + lz * s0, z = r.z - lx * s0 + lz * c0;
  return hull.some((h) => Math.hypot(x - h.x, z - h.z) < h.r);
};
ok('covers the deck edge and both ends', inside(0.8, 0.5) && inside(-0.8, 0.5) && inside(0, 1.2) && inside(0, -1.1));
ok('nothing solid beyond the gunwale', !inside(1.9, 0));

ok('board', raft.board() === true && raft.aboard);
ok('hero on the deck', Math.abs(P.y - r.deckY) < 0.2, `P.y ${P.y.toFixed(2)} deck ${r.deckY.toFixed(2)}`);
const seats0 = raft.seatsOf();
ok('two seats, one taken', seats0.length === 2 && seats0[0].rider === 'You' && !seats0[1].rider, JSON.stringify(seats0.map((s) => [s.id, s.rider])));
ok('no hull to bump into from the deck', raft.colliders().length === 0);

// --- seats: switching, and a seat someone else is in
ok('switch to the bow seat', raft.switchSeat(1) === true && raft.seat === 1 && raft.seatsOf()[1].rider === 'You');
const bow = Math.hypot(P.x - r.x, P.z - r.z);
ok('hero moved to the bow', bow > 0.5, `offset ${bow.toFixed(2)} m`);
ok('the oar is put away for the passenger', raft.postUpdate(1000, 1 / 60) === undefined && scene.children[0].visible === false);
raft.setSeat(r, 0, { kind: 'other', name: 'Mina' });
ok('a taken seat cannot be taken', raft.switchSeat(0) === false && raft.seat === 1);
raft.clearSeat(r, 0);
ok('back to the oar', raft.switchSeat(0) === true && raft.seat === 0 && raft.seatsOf()[0].rider === 'You');

// --- row straight out for 3 seconds
const start = { x: r.x, z: r.z };
const out = { x: Math.sin(r.hdg), z: Math.cos(r.hdg) };
const poseKeys = new Set();
for (let i = 0; i < 180; i++) {
  const pose = raft.update(1 / 60, i * 16.7, { x: out.x, z: out.z, mag: 1 });
  if (pose) Object.keys(pose).forEach((k) => poseKeys.add(k));
  raft.postUpdate(i * 16.7, 1 / 60);
}
const moved = Math.hypot(r.x - start.x, r.z - start.z);
ok('rows forward', moved > 8, `moved ${moved.toFixed(1)} m in 3 s (${(moved / 3).toFixed(1)} m/s)`);
ok('hero rides along', Math.hypot(P.x - r.x, P.z - r.z) < 1.4, `offset ${Math.hypot(P.x - r.x, P.z - r.z).toFixed(2)} m`);
ok('rowing pose', poseKeys.has('armLX') && poseKeys.has('lean'), [...poseKeys].join(','));

// --- keep rowing for 40 s: across the water, never up onto dry land
let minDepth = Infinity, maxDepth = 0, travelled = 0, lx = r.x, lz = r.z;
for (let i = 0; i < 2400; i++) {
  raft.update(1 / 60, 3000 + i * 16.7, { x: out.x, z: out.z, mag: 1 });
  raft.postUpdate(3000 + i * 16.7, 1 / 60);
  travelled += Math.hypot(r.x - lx, r.z - lz); lx = r.x; lz = r.z;
  const d = -sample(r.x, r.z).h;
  minDepth = Math.min(minDepth, d);
  maxDepth = Math.max(maxDepth, d);
}
ok('crosses the water', travelled > 10, `another ${travelled.toFixed(0)} m after the first 15 m`);
ok('over deep water on the way', maxDepth > 1.5, `deepest ${maxDepth.toFixed(1)} m`);
ok('never runs aground', minDepth > 0.1, `shallowest ${minDepth.toFixed(2)} m`);
ok('still on water after the crossing', -sample(r.x, r.z).h > 0.1, `depth ${(-sample(r.x, r.z).h).toFixed(2)} m`);

// --- row around at slowly turning headings for 60 s: the hull never rides up onto the sand
let minHull = Infinity, paddled = 0, plx = r.x, plz = r.z;
for (let i = 0; i < 3600; i++) {
  const a = i * 0.0011;
  raft.update(1 / 60, 300000 + i * 16.7, { x: Math.sin(a), z: Math.cos(a), mag: 1 });
  paddled += Math.hypot(r.x - plx, r.z - plz); plx = r.x; plz = r.z;
  const c = Math.cos(r.hdg), s = Math.sin(r.hdg);
  for (const [lx, lz] of [[0, 1.1], [0, 0], [0, -0.72]]) {
    minHull = Math.min(minHull, -sample(r.x + lx * c + lz * s, r.z - lx * s + lz * c).h);
  }
}
ok('hull never rides up the sand', minHull > 0.03, `shallowest hull point ${minHull.toFixed(2)} m after ${paddled.toFixed(0)} m of rowing`);

// --- row at the nearest shore: it beaches in the shallows, not up the sand, and can be pushed off again
let toShore = null, shallowest12 = Infinity;
for (let k = 0; k < 24; k++) {
  const a = (k / 24) * Math.PI * 2;
  let m = Infinity;
  for (let d = 2; d <= 12; d += 1) m = Math.min(m, -sample(r.x + Math.sin(a) * d, r.z + Math.cos(a) * d).h);
  if (m < shallowest12) { shallowest12 = m; toShore = a; }
}
for (let i = 0; i < 900; i++) raft.update(1 / 60, 400000 + i * 16.7, { x: Math.sin(toShore), z: Math.cos(toShore), mag: 1 });
const bankDepth = -sample(r.x, r.z).h;
ok('turns into the nearest bank and stops in the shallows', bankDepth > 0.05 && bankDepth < 1.6 && Math.abs(r.speed) < 0.6,
  `depth at the bank ${bankDepth.toFixed(2)} m, speed ${r.speed.toFixed(2)}`);
const stuck = { x: r.x, z: r.z };
for (let i = 0; i < 300; i++) raft.update(1 / 60, 500000 + i * 16.7, { x: -Math.sin(toShore), z: -Math.cos(toShore), mag: 1 });
ok('rows off a bank again', Math.hypot(r.x - stuck.x, r.z - stuck.z) > 4, `back out ${Math.hypot(r.x - stuck.x, r.z - stuck.z).toFixed(1)} m`);

// --- a second traveller takes the bow seat
raft.setSeat(r, 1, { kind: 'other', name: 'Mina' });
const seats1 = raft.seatsOf();
ok('bow seat can be taken', seats1[1].rider === 'Mina', JSON.stringify(seats1.map((s) => [s.id, s.rider])));
raft.clearSeat(r, 1);

// --- step off
const before = { x: r.x, z: r.z };
ok('step off', raft.stepOff() === true && !raft.aboard && P.riding === false);
const landH = sample(P.x, P.z).h;
ok('hero is on ground or swimming', landH > -1.15 ? P.grounded && !P.swim : P.swim, `ground h ${landH.toFixed(2)}`);
ok('raft stays where it was left', Math.hypot(r.x - before.x, r.z - before.z) < 0.01);
ok('seats freed', raft.seatsOf(r).every((s) => !s.rider));

// --- empty raft still bobs, and update returns no pose
for (let i = 0; i < 30; i++) raft.update(1 / 60, 9000 + i * 16.7, null);
ok('idle raft keeps floating', Math.abs(r.g.position.y) < 0.1, `y ${r.g.position.y.toFixed(3)}`);
ok('no pose when nobody rows', raft.update(1 / 60, 9500, null) === null);

// --- a raft left behind waits a minute, then drifts off and is gone
{
  const n0 = raft.all.length;
  for (let t = 0; t < 55; t += 0.5) raft.update(0.5, 10000 + t * 1000, null);
  ok('still there just before the minute is up', raft.all.includes(r) && raft.all.length === n0);
  for (let t = 0; t < 8; t += 0.5) raft.update(0.5, 70000 + t * 1000, null);
  ok('a minute after stepping off it is gone', !raft.all.includes(r) && r.g.parent === null, `${raft.all.length} rafts left`);
  ok('and nothing is left to walk into', raft.colliders().length === 0);
}

// --- riding along on someone else's motorboat: they drive (front seat), you sit behind
{
  P.riding = false;
  const g = raft.ghost('motor', 0, null, 'drv');
  const q = { x: P.x + 1, z: P.z, f: 0, v: 0 };
  g.place(q, 1 / 60);
  const near = raft.nearRaft();
  ok('someone else\'s boat (driver at the helm) can be climbed into', near && near.remote, near ? 'not theirs' : 'none near');
  ok('boarding takes the seat behind the driver', raft.board(near) && raft.aboard && raft.seat === 1);
  ok('you can\'t take their helm', raft.switchSeat(0) === false && raft.seat === 1);
  const steps = [];
  for (let i = 0; i < 120; i++) {
    q.z += 0.2; raft.update(1 / 60, performance.now(), { x: 1, z: 0, mag: 1 });
    const seat = raft.seatPos(near, 1); steps.push([P.z, Math.hypot(P.x - seat.x, P.z - seat.z)]);
    const drv = {}; g.place({ ...q, v: 12 }, 1 / 60, drv);
    if (i === 119) ok('their driver sits at the helm of the hull you see', Math.abs(drv.z - raft.seatPos(near, 0).z) < 0.01);
  }
  ok('carried along in the back seat as they drive', steps.every(([, d]) => d < 0.01) && Math.abs(near.hdg) < 1e-3, `off by ${Math.max(...steps.map(([, d]) => d)).toFixed(3)}`);
  const dz = steps.slice(60).map(([z], i, a) => i ? z - a[i - 1][0] : 0).slice(1);
  ok('and smoothly: no surging fore and aft', Math.max(...dz) - Math.min(...dz) < 0.02, `step ${Math.min(...dz).toFixed(3)}..${Math.max(...dz).toFixed(3)}`);
  const n0 = raft.all.length, was = { x: near.x, z: near.z };
  g.dispose();
  ok('when its driver steps off, the boat is yours, where it was, you still aboard', raft.aboard && raft.all.length === n0 + 1 && !raft.raft.remote
    && Math.hypot(raft.raft.x - was.x, raft.raft.z - was.z) < 0.01 && raft.seat === 1);
  ok('and from the front seat you can drive it', raft.switchSeat(0) && raft.seat === 0);
  raft.stepOff();
  const g2 = raft.ghost('motor', 1, 'drv'); g2.place({ x: P.x, z: P.z, f: 0, v: 0 }, 1 / 60, {});
  ok('a rider along is drawn without a hull of their own', raft.nearRaft() === null || !raft.nearRaft().remote);
  // on the driver's own screen, a rider along on their boat sits in its back seat, not where they were last heard
  {
    raft.setMe(() => 'me');
    const mine = raft.all[0] || null;
    if (mine) {
      raft.board(mine);
      const g3 = raft.ghost(mine.kind, 1, 'me'), at = { x: 0, z: 0, y: 0 };
      g3.place({ x: mine.x + 30, z: mine.z, f: 0, v: 0 }, 1 / 60, at);
      const seat = raft.seatPos(mine, 1);
      ok('a rider along on your boat is drawn in its seat', Math.hypot(at.x - seat.x, at.z - seat.z) < 0.01, `off by ${Math.hypot(at.x - seat.x, at.z - seat.z).toFixed(2)}`);
      g3.dispose(); raft.stepOff();
    }
  }
  g2.dispose();
}

console.log(failed === 0 ? '\nraft checks passed' : `\n${failed} raft check(s) failed`);
process.exit(failed ? 1 : 0);
