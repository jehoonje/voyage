// Headless checks for the level-gated rides (src/vehicles.js), run against the real terrain:
// unlocks, summoning on clear ground only, boarding, driving, and the physics promises —
// never sinking into the ground, never entering water a land ride can't take, never passing
// through a trunk, never climbing a cliff face, and always letting you step off onto dry land.
//
//   node tools/vehicles-test.mjs
import * as THREE from 'three';
import { createVehicles, VEHICLES, VEHICLE_ORDER } from '../src/vehicles.js';
import { models } from '../src/glb.js';
import { sample, WATER_LEVEL } from '../src/world.js';

/* ---------- a DOM just big enough for the HUD bits vehicles.js touches ---------- */
const els = new Map();
const stubEl = () => ({
  hidden: true, innerHTML: '', textContent: '', dataset: {},
  classList: { toggle() {}, add() {}, remove() {} },
  addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
  closest() { return null; }, querySelector() { return null; },
});
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, stubEl()); return els.get(id); } };

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const DH = 1 / 60;
const toasts = [];
let xp = 0, lvl = 1;
const progress = {
  state: { lvl, items: {}, name: 'Tester' },
  count: () => 0, addItem: () => true, takeItem: () => true,
  gain(n) { xp += n; }, toast(k, t, x) { toasts.push([k, t, x]); },
};

/** solids the ride can run into: a test trunk, placed where a test wants it */
const solids = [];
const world = {
  nearestTree: () => null,
  solidsNear(x, z, out) {
    out.length = 0;
    for (const s of solids) if (Math.abs(s.x - x) < 5 && Math.abs(s.z - z) < 5) out.push(s);
    return out;
  },
};
const fxCalls = [];
const fx = { chips() {}, splash() { fxCalls.push('splash'); }, smoke() { fxCalls.push('smoke'); }, sparkle() {}, steam() {} };

const scene = new THREE.Scene();

/* stand-in models: the rides are built from downloaded .glb files, and the test has no network.
   A box of the right footprint is enough to check that a ride is built from its model and that the
   physics does not care what the art is. */
function standInModels() {
  for (const [key, len, wide, tall] of [['scooter', 1.1, 0.63, 1.26], ['quadBike', 1.95, 1.11, 1.26], ['hovercraft', 4.4, 2.34, 1.44]]) {
    const g = new THREE.Group();
    const wheelA = new THREE.Object3D(); wheelA.name = 'wheel-front';
    const wheelB = new THREE.Object3D(); wheelB.name = 'wheel-rear';
    g.add(new THREE.Mesh(new THREE.BoxGeometry(wide, tall, len), new THREE.MeshLambertMaterial()), wheelA, wheelB);
    models.install(key, g);
  }
}
standInModels();

function rig(level = 6) {
  progress.state.lvl = level;
  toasts.length = 0;
  const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false };
  const vehicles = createVehicles({ scene, P, progress, world, fires: { colliders: () => [] }, fx });
  vehicles.syncLevel(); // as after a save loads
  return { P, vehicles };
}

const slope = (x, z, e = 1.2) => Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* ---------- places the tests need ---------- */
function findFlat() { // open, gently sloping ground well above the sea
  for (let r = 40; r < 7000; r += 30) for (let a = 0; a < 6.283; a += 0.15) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (sample(x, z).h < 3 || sample(x, z).h > 12) continue;
    if (slope(x, z) > 0.06) continue;
    let clear = true;
    for (let k = 0; k < 8 && clear; k++) if (slope(x + Math.cos(k) * 6, z + Math.sin(k) * 6) > 0.18) clear = false;
    if (clear) return { x, z };
  }
  return null;
}
function findShore() { // a beach with deep water a few metres off, and the bearing to it
  for (let r = 60; r < 8000; r += 25) for (let a = 0; a < 6.283; a += 0.1) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = sample(x, z).h;
    if (h < 0.6 || h > 2.2) continue;
    for (let b = 0; b < 6.283; b += 0.2) {
      const far = sample(x + Math.sin(b) * 26, z + Math.cos(b) * 26).h;
      const near = sample(x + Math.sin(b) * 8, z + Math.cos(b) * 8).h;
      const back = sample(x - Math.sin(b) * 12, z - Math.cos(b) * 12).h;
      if (far < -3 && near < -0.6 && back > 0.7) return { x, z, face: b };
    }
  }
  return null;
}
function findSteep() { // level ground with a hillside a few metres off, too steep to ride up
  for (let r = 80; r < 8000; r += 30) for (let a = 0; a < 6.283; a += 0.07) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (sample(x, z).h < 2 || sample(x, z).h > 20) continue;
    if (slope(x, z) > 0.1) continue;
    for (let b = 0; b < 6.283; b += 0.2) {
      const sx = Math.sin(b), sz = Math.cos(b);
      const g = (sample(x + sx * 9, z + sz * 9).h - sample(x + sx * 4, z + sz * 4).h) / 5;
      if (g > 1.5 && sample(x + sx * 3, z + sz * 3).h - sample(x, z).h < 1.6) return { x, z, face: b };
    }
  }
  return null;
}

const flat = findFlat(), shore = findShore(), steep = findSteep();

/* ---------- 1. the garage ---------- */
ok('three rides, gated in level order',
  VEHICLE_ORDER.length === 3 && VEHICLES.scooter.lvl < VEHICLES.buggy.lvl && VEHICLES.buggy.lvl < VEHICLES.hover.lvl,
  VEHICLE_ORDER.map((k) => `${k}:Lv.${VEHICLES[k].lvl}`).join(' '));
ok('every ride is quicker than running (4.8 m/s)',
  VEHICLE_ORDER.every((k) => VEHICLES[k].speed > 4.8), VEHICLE_ORDER.map((k) => VEHICLES[k].speed).join(' / '));
ok('one amphibious ride, the other two stop at the water',
  VEHICLES.hover.amphibious && !VEHICLES.buggy.amphibious && !VEHICLES.scooter.amphibious);

/* ---------- 2. locks ---------- */
{
  const { P, vehicles } = rig(1);
  P.x = flat ? flat.x : 0; P.z = flat ? flat.z : 0;
  ok('nothing is unlocked at Lv.1', vehicles.unlocked.length === 0);
  const got = vehicles.summon('scooter');
  ok('a locked ride cannot be summoned', got === false && vehicles.vehicle === null);
  ok('and the player is told when it unlocks', toasts.some((t) => /locked/i.test(t[1]) && /Lv\.2/.test(t[2])), JSON.stringify(toasts.at(-1)));
}

/* ---------- 3. summoning puts it in front, on clear ground ---------- */
{
  const { P, vehicles } = rig(2);
  P.x = flat.x; P.z = flat.z; P.face = 1.1;
  const got = vehicles.summon('scooter');
  const d = vehicles.debug();
  ok('at Lv.2 the scooter is summoned', got && d && d.kind === 'scooter', JSON.stringify(d));
  const gap = d ? Math.hypot(d.x - P.x, d.z - P.z) : 99;
  ok('it lands 1.5–4.5 m in front, not on top of you', gap > 1.5 && gap < 4.5, `${gap.toFixed(2)} m`);
  ok('it stands on the ground it was put on', d && Math.abs(d.clearance - VEHICLES.scooter.clearance) < 0.05, `clearance ${d && d.clearance}`);
  ok('summoning again moves that same ride, it does not stack a second', (() => {
    const before = scene.children.length;
    vehicles.summon('scooter');
    return scene.children.length === before;
  })());
  ok('the buggy is still locked at Lv.2', vehicles.summon('buggy') === false && vehicles.vehicle.kind === 'scooter');
}

/* ---------- 4. boarding and driving ---------- */
const drive = (vehicles, P, wish, secs) => {
  let worst = Infinity, worstFoot = Infinity, water = false;
  for (let t = 0; t < secs; t += DH) {
    vehicles.update(DH, t * 1000, wish);
    const d = vehicles.debug();
    if (d) {
      worst = Math.min(worst, d.clearance);
      worstFoot = Math.min(worstFoot, P.y - sample(P.x, P.z).h);
      if (sample(P.x, P.z).h < -VEHICLES[d.kind].wade) water = true;
    }
  }
  return { worst, worstFoot, water, d: vehicles.debug() };
};

{
  const { P, vehicles } = rig(4);
  P.x = flat.x; P.z = flat.z; P.face = 0.4;
  vehicles.summon('buggy');
  const v = vehicles.vehicle;
  const hdg = v.hdg;
  ok('walking up and pressing E boards it', vehicles.board() === true && vehicles.riding);
  ok('you sit on the buggy, facing the way it faces',
    Math.abs(P.y - (v.y + VEHICLES.buggy.deck)) < 0.02 && Math.abs(P.face - v.hdg) < 1e-6, `P.y ${P.y.toFixed(2)}`);
  const start = { x: v.x, z: v.z };
  const r = drive(vehicles, P, { x: Math.sin(hdg), z: Math.cos(hdg), mag: 1 }, 2.2);
  const went = dist(start, v);
  ok('it drives where the stick points', went > 9, `${went.toFixed(1)} m in 2.2 s`);
  ok('and gets near its top speed', Math.abs(v.spd) > VEHICLES.buggy.speed * 0.72, `${v.spd.toFixed(2)} m/s`);
  ok('the body never sinks into the ground on the way', r.worst > -0.001, `deepest ${r.worst.toFixed(3)} m`);
  ok('your feet stay on the deck, above the land', r.worstFoot > 0.2, `lowest ${r.worstFoot.toFixed(2)} m`);
  ok('it never wandered into deep water', !r.water);
  ok('you can step off beside it onto dry ground', (() => {
    vehicles.dismount();
    const h = sample(P.x, P.z).h;
    return !vehicles.riding && !P.swim && P.grounded && Math.abs(P.y - h) < 0.05 && h > -0.3;
  })(), `P at ${P.x.toFixed(1)},${P.z.toFixed(1)} h=${sample(P.x, P.z).h.toFixed(2)}`);
}

/* ---------- 5. a land ride stops at the water, a hovercraft crosses it ---------- */
if (shore) {
  {
    const { P, vehicles } = rig(6);
    P.x = shore.x; P.z = shore.z; P.face = shore.face;
    vehicles.summon('scooter');
    vehicles.board(); // may fail if the summoned spot is behind; board whatever is nearest
    if (!vehicles.riding) vehicles.board(vehicles.vehicle);
    const v = vehicles.vehicle;
    v.hdg = shore.face;
    const r = drive(vehicles, P, { x: Math.sin(shore.face), z: Math.cos(shore.face), mag: 1 }, 4);
    const h = sample(v.x, v.z).h;
    ok('the scooter is stopped by the sea', h > -VEHICLES.scooter.wade - 0.02, `ground here ${h.toFixed(2)} m, ${dist(v, { x: shore.x, z: shore.z }).toFixed(1)} m out`);
    ok('and it says why, once, instead of shouting every frame',
      toasts.filter((t) => t[0] === 'Deep water').length >= 1 && toasts.filter((t) => t[0] === 'Deep water').length <= 3,
      `${toasts.filter((t) => t[0] === 'Deep water').length} notices`);
    ok('it still never dips under the ground at the shoreline', r.worst > -0.001, r.worst.toFixed(3));
  }
  {
    const { P, vehicles } = rig(6);
    P.x = shore.x; P.z = shore.z; P.face = shore.face;
    vehicles.summon('hover');
    vehicles.board(vehicles.vehicle);
    const v = vehicles.vehicle;
    v.hdg = shore.face;
    const r = drive(vehicles, P, { x: Math.sin(shore.face), z: Math.cos(shore.face), mag: 1 }, 5);
    const h = sample(v.x, v.z).h;
    ok('the hovercraft leaves the shore and crosses open water', h < -0.8, `ground under it ${h.toFixed(2)} m`);
    ok('it rides on the water, clear of the seabed', Math.abs(v.y - (WATER_LEVEL + VEHICLES.hover.clearance)) < 0.25,
      `body ${v.y.toFixed(2)} m, water ${WATER_LEVEL}`);
    ok('and never sinks into the sea floor', r.worst > -0.001, r.worst.toFixed(3));
    ok('stepping off over deep water leaves you swimming', (() => {
      vehicles.dismount();
      return P.swim && Math.abs(P.y - (-1.1)) < 0.05;
    })(), `P.y ${P.y.toFixed(2)} swim=${P.swim}`);
  }
} else ok('found a shore to test the water rules', false);

/* ---------- 6. trunks and boulders are solid ---------- */
{
  const { P, vehicles } = rig(4);
  const sx = flat.x, sz = flat.z, face = 0.9;
  P.x = sx; P.z = sz; P.face = face;
  vehicles.summon('buggy');
  vehicles.board(vehicles.vehicle);
  const v = vehicles.vehicle;
  v.hdg = face;
  const trunk = { x: v.x + Math.sin(face) * 18, z: v.z + Math.cos(face) * 18, r: 0.5, top: Infinity }; // in the road, 18 m on
  solids.push(trunk);
  const from = { x: v.x, z: v.z };
  drive(vehicles, P, { x: Math.sin(face), z: Math.cos(face), mag: 1 }, 4);
  const gap = Math.hypot(v.x - trunk.x, v.z - trunk.z);
  ok('a ride is pushed out of a tree, never through it',
    gap >= VEHICLES.buggy.radius + trunk.r - 0.02 && dist(from, v) > 8,
    `${gap.toFixed(2)} m short of the trunk after ${dist(from, v).toFixed(1)} m of driving (needs ${(VEHICLES.buggy.radius + trunk.r).toFixed(2)})`);
  solids.length = 0;
}

/* ---------- 7. a cliff face is not a road ---------- */
if (steep) {
  const { P, vehicles } = rig(3);
  P.x = steep.x; P.z = steep.z; P.face = steep.face;
  const got = vehicles.summon('scooter') && !!vehicles.vehicle && (vehicles.board(vehicles.vehicle) || vehicles.riding);
  ok('a ride can be parked at the foot of a hill', !!got, JSON.stringify(vehicles.debug()));
  const v = vehicles.vehicle;
  if (!v) { /* nothing to drive up the hill: reported above */ }
  else {
  v.hdg = steep.face;
  const y0 = v.y;
  drive(vehicles, P, { x: Math.sin(steep.face), z: Math.cos(steep.face), mag: 1 }, 3);
  ok('the scooter will not climb a hillside steeper than it can take', v.y - y0 < 2.5, `climbed ${(v.y - y0).toFixed(2)} m`);
  ok('and it is still on the ground it stopped on', Math.abs(v.y - (sample(v.x, v.z).h + VEHICLES.scooter.clearance)) < 0.4);
  }
} else ok('found a steep hillside to test climbing', false);

/* ---------- 8. summoning never drops a ride into the sea or a rock ---------- */
{
  let bad = 0, tried = 0;
  const { P, vehicles } = rig(6);
  const sea = (() => { // somewhere in open water
    for (let r = 200; r < 6000; r += 50) for (let a = 0; a < 6.283; a += 0.3) {
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (sample(x, z).h < -6) return { x, z };
    }
    return null;
  })();
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * 6.283, r = 40 + Math.random() * 3000;
    P.x = Math.cos(a) * r; P.z = Math.sin(a) * r;
    P.face = Math.random() * 6.283;
    P.swim = sample(P.x, P.z).h < -1.2;
    for (const kind of VEHICLE_ORDER) {
      tried++;
      if (!vehicles.summon(kind)) continue;
      const d = vehicles.debug();
      if (!VEHICLES[kind].amphibious && d.ground < -VEHICLES[kind].wade) bad++;
      for (const s of solids) if (Math.hypot(s.x - d.x, s.z - d.z) < VEHICLES[kind].radius + s.r - 0.02) bad++;
    }
  }
  ok('60 random spots: every ride that was summoned landed on ground it can stand on', bad === 0, `${bad} bad of ${tried} tries`);
  if (sea) {
    P.x = sea.x; P.z = sea.z; P.swim = true;
    const got = vehicles.summon('scooter');
    ok('standing in open water, a land ride is refused', got === false, toasts.at(-1) && toasts.at(-1)[1]);
  }
}

/* ---------- 9. levels announce their new ride ---------- */
{
  const { vehicles } = rig(2);
  progress.state.lvl = 4;
  vehicles.update(DH, 0, null);
  ok('reaching Lv.4 announces the Trail Buggy',
    toasts.some((t) => t[0] === 'New ride' && /Trail Buggy/.test(t[1]) && /Lv\.4/.test(t[2])), JSON.stringify(toasts.at(-1)));
  progress.state.lvl = 6;
  vehicles.update(DH, 0, null);
  ok('reaching Lv.6 announces the Hovercraft', toasts.some((t) => /Hovercraft/.test(t[1])), JSON.stringify(toasts.at(-1)));
  ok('a ride unlocked earlier is not announced twice', toasts.filter((t) => /Trail Buggy/.test(t[1])).length === 1);
}

/* ---------- 10. a parked ride is something you walk into ---------- */
{
  const { P, vehicles } = rig(2);
  P.x = flat.x; P.z = flat.z;
  vehicles.summon('scooter');
  const d = vehicles.debug();
  const hulls = vehicles.colliders();
  ok('a parked ride offers hull circles for the walker to bump into', hulls.length >= 3 && hulls.every((h) => Math.hypot(h.x - d.x, h.z - d.z) < 1.6));
  ok('boarding clears them, so you are not pushed out of your own seat', (() => {
    vehicles.board(vehicles.vehicle);
    return vehicles.riding && vehicles.colliders().length === 0;
  })());
}

/* ---------- 11. stepping off stows the ride away ---------- */
{
  const { P, vehicles } = rig(6);
  P.x = flat.x; P.z = flat.z;
  vehicles.summon('buggy');
  vehicles.board(vehicles.vehicle);
  const where = vehicles.debug();
  ok('stepping off works', vehicles.dismount() === true);
  ok('and leaves no ride standing in the field',
    vehicles.vehicle === null && vehicles.colliders().length === 0 && !vehicles.nearVehicle(),
    `vehicle ${vehicles.vehicle ? 'still out' : 'stowed'} · ${vehicles.colliders().length} hulls`);
  ok('the walker is set down where it stopped', Math.hypot(P.x - where.x, P.z - where.z) < 3);
  ok('a ride can be summoned again afterwards', vehicles.summon('buggy') === true && !!vehicles.vehicle);
  ok('the rides are quicker than they were',
    VEHICLES.scooter.speed >= 7.5 && VEHICLES.buggy.speed >= 10.5 && VEHICLES.hover.speed >= 10,
    `scooter ${VEHICLES.scooter.speed} · buggy ${VEHICLES.buggy.speed} · hover ${VEHICLES.hover.speed}`);
}

/* ---------- 12. the game's way: call a ride, wait on the gauge, and you're on it ---------- */
{
  progress.state.lvl = 6; toasts.length = 0;
  const flat = findFlat();
  const P = { x: flat.x, y: sample(flat.x, flat.z).h, z: flat.z, vx: 0, vz: 0, vy: 0, face: 0.4, grounded: true, swim: false, jumping: false, riding: false };
  const jobs = [];
  const build = { start(j) { jobs.push(j); return true; }, anchor() {} };
  const vehicles = createVehicles({ scene, P, progress, world, fires: { colliders: () => [] }, fx, build, mountOnSummon: true });
  vehicles.syncLevel();
  ok('calling a ride starts the gauge, nothing appears yet', vehicles.summon('buggy') === true && jobs.length === 1 && vehicles.vehicle === null && vehicles.calling === 'buggy',
    jobs[0] ? jobs[0].label : '');
  ok('a second call while one is on its way is refused', vehicles.summon('scooter') === false && jobs.length === 1);
  jobs[0].done();
  ok('when the gauge fills you are already aboard', vehicles.riding && !!vehicles.vehicle && vehicles.vehicle.kind === 'buggy' && vehicles.calling === null);
  ok('right where you stood', Math.hypot(vehicles.vehicle.x - flat.x, vehicles.vehicle.z - flat.z) < 3.5);
  // up a slope the rider leans with the hull
  for (let i = 0; i < 90; i++) vehicles.update(DH, 0, { x: Math.sin(0.4), z: Math.cos(0.4), mag: 1 });
  const v = vehicles.vehicle;
  ok('the rider tips with the hull (pitch and roll)', Math.abs(P.tiltX + v.pitch) < 1e-6 && Math.abs(P.tiltZ - v.roll) < 1e-6, `pitch ${(v.pitch || 0).toFixed(3)} roll ${(v.roll || 0).toFixed(3)}`);
  ok('stepping off stows it', vehicles.dismount() === true && vehicles.vehicle === null && P.tiltX === 0 && P.tiltZ === 0);
  jobs.length = 0;
  vehicles.summon('scooter');
  jobs[0].onCancel('You walked away from it');
  ok('walking away from the gauge calls nothing', vehicles.vehicle === null && vehicles.calling === null && vehicles.summon('scooter') === true);
}

/* ---------- the rider's own speed rides along: top speed = the ride's + how fast the rider runs ---------- */
{
  const topWith = (own) => {
    progress.state.lvl = 6; toasts.length = 0;
    const P = { x: flat.x, y: 0, z: flat.z, vx: 0, vz: 0, vy: 0, face: 0.4, grounded: true, swim: false, jumping: false, riding: false };
    const vehicles = createVehicles({ scene, P, progress, world, fires: { colliders: () => [] }, fx, ownSpeed: () => own });
    vehicles.syncLevel();
    vehicles.summon('scooter'); vehicles.board();
    const v = vehicles.vehicle, wish = { x: Math.sin(v.hdg), z: Math.cos(v.hdg), mag: 1 };
    let top = 0;
    for (let t = 0; t < 3; t += DH) { vehicles.update(DH, t * 1000, wish); top = Math.max(top, v.spd); }
    vehicles.stepOff && vehicles.stepOff();
    return top;
  };
  const base = topWith(0), own = 4.8 * 1.3, plus = topWith(own);
  ok('without a rider\'s speed the scooter tops out at its own', base <= VEHICLES.scooter.speed + 1e-6 && base > VEHICLES.scooter.speed * 0.9, `${base.toFixed(2)} m/s`);
  ok('with it, the rider\'s own speed is added on top', plus > VEHICLES.scooter.speed + own * 0.85 && plus <= VEHICLES.scooter.speed + own + 1e-6, `${plus.toFixed(2)} m/s (${VEHICLES.scooter.speed} + ${own.toFixed(2)})`);
}

console.log(failed === 0 ? '\nall checks passed' : `\n${failed} check(s) failed`);
process.exit(failed ? 1 : 0);
