// Level-gated rides: a kick scooter at Lv.2, a trail buggy at Lv.4, a hovercraft at Lv.6.
//
// Each one is summoned in front of you (Ride panel, or V), boarded with E, steered with the same
// stick that walks you — camera-relative, so pushing forward always goes where you look — and
// left standing where you step off. They are the first things in the world faster than running:
//
//   Kick Scooter  6.4 m/s   open ground, kicks along, stops at the water
//   Trail Buggy   9.2 m/s   takes rough ground and fords a shallow ford, stops at deep water
//   Hovercraft    8.8 m/s   skims over land and water alike, slowly settles off a ledge
//
// Physics: a ride never sinks into the terrain. Its body is held at the highest ground under its
// hull plus its own clearance, a move is refused when the ground ahead climbs steeper than the
// ride can take (or falls away in a cliff), and trunks, boulders and campfires are circles it is
// pushed out of and slides along — the same solids the walker uses (world.solidsNear).
import * as THREE from 'three';
import { sample, WATER_LEVEL } from './world.js';
import { SWIM_Y, SWIM_DEPTH } from './physics.js';

const REACH = 2.6; // how close you stand to board
const SUMMON_REACH = 4.2; // how far ahead a summoned ride will look for room
const BLOCK_SAY = 2.6; // seconds between "too deep" / "too steep" messages

export const VEHICLE_ORDER = ['scooter', 'buggy', 'hover'];

/**
 * speed  top speed (m/s); accel/brake 1/s toward it; turn rad/s; climb  steepest grade
 * (rise/run) it will take; stepUp  highest single ledge; drop  deepest ledge it will roll off;
 * wade  deepest water it will enter (m); clearance  body height above the ground; deck  feet height;
 * hull  half length/width of the ground probe.
 */
export const VEHICLES = {
  scooter: {
    name: 'Kick Scooter', lvl: 2, art: 'scooter',
    blurb: 'Faster than running · kicks along · stops at the water',
    speed: 6.4, accel: 3.4, brake: 5.2, turn: 2.5, radius: 0.5,
    climb: 0.62, stepUp: 0.34, drop: 1.1, wade: 0.2, clearance: 0, deck: 0.21,
    hull: { l: 0.55, w: 0.24 }, seat: 'stand',
  },
  buggy: {
    name: 'Trail Buggy', lvl: 4, art: 'buggy',
    blurb: 'Takes rough ground and shallow fords · quickest of the three',
    speed: 9.2, accel: 2.0, brake: 3.6, turn: 1.7, radius: 0.95,
    climb: 0.9, stepUp: 0.55, drop: 1.6, wade: 0.45, clearance: 0.04, deck: 0.42,
    hull: { l: 1.2, w: 0.55 }, seat: 'sit',
  },
  hover: {
    name: 'Hovercraft', lvl: 6, art: 'hover',
    blurb: 'Skims over land and water alike',
    speed: 8.8, accel: 2.4, brake: 3.2, turn: 1.5, radius: 1.15,
    climb: 1.05, stepUp: 0.7, drop: Infinity, wade: Infinity, clearance: 0.3, deck: 0.72,
    hull: { l: 1.35, w: 0.78 }, seat: 'stand', amphibious: true,
  },
};

const GRADE_E = 0.9; // metres ahead the climb is measured over

/* ------------------------------- materials ------------------------------- */

const M = {
  teal: new THREE.MeshLambertMaterial({ color: 0x2f6f68 }),
  tealDark: new THREE.MeshLambertMaterial({ color: 0x235650 }),
  deckWood: new THREE.MeshLambertMaterial({ color: 0xb98a55 }),
  steel: new THREE.MeshLambertMaterial({ color: 0x9aa3a8 }),
  dark: new THREE.MeshLambertMaterial({ color: 0x2b2d2e }),
  tyre: new THREE.MeshLambertMaterial({ color: 0x232526 }),
  hub: new THREE.MeshLambertMaterial({ color: 0xd8b56a }),
  rust: new THREE.MeshLambertMaterial({ color: 0xb5562f }),
  rustDark: new THREE.MeshLambertMaterial({ color: 0x8b3f22 }),
  canvas: new THREE.MeshLambertMaterial({ color: 0xd9cdb0 }),
  sand: new THREE.MeshLambertMaterial({ color: 0xd9c9a3 }),
  sandDark: new THREE.MeshLambertMaterial({ color: 0xb8a880 }),
  glass: new THREE.MeshLambertMaterial({ color: 0x9fd0e0, transparent: true, opacity: 0.42 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xffe9ae }),
  fan: new THREE.MeshLambertMaterial({ color: 0x7f8a8d }),
};

const wheelGeo = (r, w, seg = 10) => new THREE.CylinderGeometry(r, r, w, seg).rotateZ(Math.PI / 2);
const hubGeo = (r, w) => new THREE.CylinderGeometry(r * 0.45, r * 0.45, w * 1.06, 8).rotateZ(Math.PI / 2);
const tube = (r, len, seg = 7) => new THREE.CylinderGeometry(r, r, len, seg);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

function mesh(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

/** a spoked wheel that spins around local X; returns { spin(rpm) } */
function wheel(r, w, mat = M.tyre, on = M.hub) {
  const g = new THREE.Group();
  mesh(wheelGeo(r, w), mat, [0, 0, 0], [0, 0, 0], g);
  mesh(hubGeo(r, w), on, [0, 0, 0], [0, 0, 0], g);
  for (let i = 0; i < 3; i++) mesh(box(0.02, r * 1.5, w * 0.28), M.steel, [0, 0, 0], [i * Math.PI / 3, 0, 0], g);
  g.userData.roll = 0;
  return g;
}

/* ------------------------------- the models ------------------------------- */
/** origin at the ground contact plane, +z is forward (the hero's own facing) */

function buildScooter() {
  const g = new THREE.Group();
  const wheels = [], steer = [];
  mesh(box(0.34, 0.06, 1.12), M.teal, [0, 0.16, -0.06], [0, 0, 0], g); // deck
  mesh(box(0.3, 0.025, 1.04), M.deckWood, [0, 0.2, -0.06], [0, 0, 0], g); // wooden deck top
  mesh(box(0.38, 0.07, 0.2), M.tealDark, [0, 0.2, -0.6], [0, 0, 0], g); // rear mudguard
  // rear wheel
  const rear = wheel(0.15, 0.085);
  rear.position.set(0, 0.15, -0.52);
  g.add(rear);
  wheels.push(rear);
  // steering head: fork + stem + bar, all turning together
  const head = new THREE.Group();
  head.position.set(0, 0.19, 0.42);
  head.rotation.x = -0.08;
  g.add(head);
  mesh(tube(0.032, 0.78), M.steel, [0, 0.37, 0], [0, 0, 0], head);
  // the bar sits exactly at the rider's hands (see the scooterPose arms)
  mesh(box(0.44, 0.04, 0.04), M.steel, [0, 0.73, 0], [0, 0, 0], head).userData.tag = 'bar';
  mesh(tube(0.032, 0.11, 6), M.dark, [-0.198, 0.73, 0], [0, 0, Math.PI / 2], head).userData.tag = 'gripL';
  mesh(tube(0.032, 0.11, 6), M.dark, [0.198, 0.73, 0], [0, 0, Math.PI / 2], head).userData.tag = 'gripR';
  mesh(box(0.05, 0.3, 0.05), M.tealDark, [0, 0.5, 0.03], [0, 0, 0], head); // plate on the stem
  mesh(box(0.26, 0.1, 0.12), M.teal, [0, 0.52, -0.06], [0.2, 0, 0], head); // a little basket on the stem, under the hands
  const front = wheel(0.15, 0.085);
  front.position.set(0, -0.04, 0.02);
  head.add(front);
  wheels.push(front);
  steer.push(head);
  return { group: g, wheels, steer, fans: [] };
}

function buildBuggy() {
  const g = new THREE.Group();
  const wheels = [], steer = [];
  const W = 0.54;
  // an open chassis: floor plate, side sills and a front bulkhead, so the rider's legs sit in the cockpit
  mesh(box(1.06, 0.06, 2.04), M.rustDark, [0, 0.33, 0], [0, 0, 0], g); // floor
  for (const x of [-0.52, 0.52]) mesh(box(0.1, 0.34, 2.04), M.rust, [x, 0.5, 0], [0, 0, 0], g);
  mesh(box(1.06, 0.42, 0.14), M.rust, [0, 0.55, 0.66], [0, 0, 0], g); // bulkhead under the wheel
  mesh(box(1.06, 0.34, 0.12), M.rustDark, [0, 0.52, -0.8], [0, 0, 0], g);
  // nose and bonnet, lights on the front
  mesh(box(0.88, 0.24, 0.56), M.rust, [0, 0.62, 0.95], [0.16, 0, 0], g);
  mesh(box(0.74, 0.1, 0.26), M.rustDark, [0, 0.74, 1.08], [0.16, 0, 0], g);
  mesh(new THREE.SphereGeometry(0.07, 7, 5), M.lamp, [-0.28, 0.63, 1.2], [0, 0, 0], g);
  mesh(new THREE.SphereGeometry(0.07, 7, 5), M.lamp, [0.28, 0.63, 1.2], [0, 0, 0], g);
  // bench seat at the top of the tub, with a footrest on each side
  mesh(box(0.5, 0.42, 0.44), M.rustDark, [0, 0.52, -0.2], [0, 0, 0], g); // seat pedestal
  mesh(box(0.54, 0.13, 0.5), M.canvas, [0, 0.72, -0.2], [0, 0, 0], g);
  mesh(box(0.54, 0.46, 0.11), M.canvas, [0, 0.92, -0.46], [0.16, 0, 0], g);
  for (const x of [-0.44, 0.44]) mesh(box(0.24, 0.05, 0.52), M.dark, [x, 0.5, 0.5], [0, 0, 0], g);
  // roll cage over the seat
  const bar = 0.04;
  for (const [x, z] of [[-W, -0.62], [W, -0.62], [-W, 0.42], [W, 0.42]]) mesh(tube(bar, 1.16), M.steel, [x, 1.24, z], [0, 0, 0], g);
  for (const z of [-0.62, 0.42]) mesh(tube(bar, W * 2), M.steel, [0, 1.82, z], [0, 0, Math.PI / 2], g);
  for (const x of [-W, W]) mesh(tube(bar, 1.04), M.steel, [x, 1.82, -0.1], [Math.PI / 2, 0, 0], g);
  // a canvas roof over the seats, clear of a hat
  mesh(box(W * 2 - 0.04, 0.05, 1.06), M.canvas, [0, 1.86, -0.1], [0, 0, 0], g).userData.tag = 'roof';
  // steering wheel, set at the rider's hands
  const wheelRim = mesh(new THREE.TorusGeometry(0.2, 0.032, 5, 14), M.dark, [0, 0.95, 0.29], [-0.5, 0, 0], g);
  mesh(tube(0.024, 0.36, 6), M.steel, [0, 0.76, 0.42], [0.8, 0, 0], g);
  wheelRim.castShadow = false;
  // spare wheel on the back
  const spare = mesh(wheelGeo(0.3, 0.14, 10), M.tyre, [0, 0.78, -1.0], [0, 0, 0], g);
  spare.rotation.x = Math.PI / 2;
  // four wheels on stub axles (front pair steers)
  for (const [x, z, front] of [[-0.66, 0.72, 1], [0.66, 0.72, 1], [-0.66, -0.72, 0], [0.66, -0.72, 0]]) {
    const w = wheel(0.33, 0.22, M.tyre, M.hub);
    if (front) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.33, z);
      pivot.add(w);
      g.add(pivot);
      steer.push(pivot);
    } else {
      w.position.set(x, 0.33, z);
      g.add(w);
    }
    mesh(tube(0.055, 0.34, 6), M.dark, [x * 0.72, 0.33, z], [0, 0, Math.PI / 2], g);
    wheels.push(w);
  }
  // exhaust
  mesh(tube(0.05, 0.55, 6), M.dark, [0.36, 0.42, -1.0], [Math.PI / 2, 0, 0], g);
  return { group: g, wheels, steer, fans: [] };
}

function buildHovercraft() {
  const g = new THREE.Group();
  const wheels = [], steer = [], fans = [];
  // skirt: a fat rubber ring under the hull
  const skirt = mesh(new THREE.CylinderGeometry(1.0, 1.16, 0.3, 16), M.tyre, [0, 0.16, 0], [0, 0, 0], g);
  skirt.scale.set(1, 1, 1.34);
  const skirtRing = mesh(new THREE.TorusGeometry(1.04, 0.1, 5, 18), M.dark, [0, 0.08, 0], [Math.PI / 2, 0, 0], g);
  skirtRing.scale.set(1, 1.34, 1);
  // hull
  const hull = mesh(new THREE.CylinderGeometry(0.94, 1.02, 0.42, 16), M.sand, [0, 0.48, 0], [0, 0, 0], g);
  hull.scale.set(1, 1, 1.3);
  mesh(new THREE.SphereGeometry(0.62, 12, 8, 0, 6.283, 0, 1.2), M.sandDark, [0, 0.52, 0.5], [0.2, 0, 0], g).scale.set(1, 0.5, 1.1);
  // a painted band and gunwale: the hull is read against pale sand and dark water alike
  const band = mesh(new THREE.CylinderGeometry(0.985, 0.99, 0.1, 16), M.teal, [0, 0.5, 0], [0, 0, 0], g);
  band.scale.set(1, 1, 1.3);
  const rim = mesh(new THREE.TorusGeometry(0.94, 0.035, 5, 20), M.deckWood, [0, 0.68, 0], [Math.PI / 2, 0, 0], g);
  rim.scale.set(1, 1.28, 1);
  rim.userData.tag = 'deckTop';
  mesh(new THREE.CircleGeometry(0.9, 16).rotateX(-Math.PI / 2), M.sandDark, [0, 0.69, 0], [0, 0, 0], g).userData.tag = 'deckFloor';
  // cockpit screen
  mesh(box(0.74, 0.3, 0.05), M.glass, [0, 0.82, 0.34], [-0.42, 0, 0], g).castShadow = false;
  // tiller: a column from the deck up to where the rider's hands are
  mesh(tube(0.026, 0.62, 6), M.steel, [0, 1.02, 0.17], [0.28, 0, 0], g);
  mesh(box(0.38, 0.04, 0.04), M.dark, [0, 1.34, 0.3], [0, 0, 0], g).userData.tag = 'tiller';
  mesh(tube(0.032, 0.1, 6), M.dark, [-0.17, 1.34, 0.3], [0, 0, Math.PI / 2], g);
  // two ducted fans astern
  for (const x of [-0.52, 0.52]) {
    const duct = mesh(new THREE.TorusGeometry(0.3, 0.055, 6, 14), M.steel, [x, 0.58, -0.95], [0, 0, 0], g);
    duct.rotation.y = Math.PI / 2;
    const fan = new THREE.Group();
    fan.position.set(x, 0.58, -0.95);
    fan.rotation.y = Math.PI / 2;
    for (let i = 0; i < 4; i++) mesh(box(0.5, 0.13, 0.02), M.fan, [0, 0, 0], [0, 0, (i * Math.PI) / 4], fan);
    mesh(new THREE.SphereGeometry(0.07, 6, 4), M.dark, [0, 0, 0], [0, 0, 0], fan);
    g.add(fan);
    fans.push(fan);
  }
  // a rope rail along the deck
  mesh(new THREE.TorusGeometry(0.95, 0.02, 4, 20), M.canvas, [0, 0.62, 0], [Math.PI / 2, 0, 0], g).scale.set(1, 1.24, 1);
  return { group: g, wheels, steer, fans };
}

const BUILDERS = { scooter: buildScooter, buggy: buildBuggy, hover: buildHovercraft };

/* --------------------------------- poses --------------------------------- */
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };

/** standing on the deck, one foot kicking, both hands on the bar */
function scooterPose(kick, lean) {
  const s = Math.sin(kick * Math.PI * 2);
  const push = Math.max(0, s); // the kick only drives the foot back, never forward
  return { ...STAND,
    drop: -0.04, lean: 0.09 + lean, twist: -0.04 + 0.05 * s,
    legL: -0.3 + 0.05 * s, kneeL: 0.24, legR: 0.2 - 0.62 * push, kneeR: 0.42 + 0.5 * push,
    armLX: -0.92, armRX: -0.92, elbowL: -0.5, elbowR: -0.5, armLZ: 0.16, armRZ: -0.16,
    headX: 0.04,
  };
}
/** sitting in the buggy, hands on the wheel */
function buggyPose(bump, lean) {
  return { ...STAND,
    drop: -0.52 + bump, back: -0.12, lean: 0.12 + lean, twist: -0.05 + lean * 0.6,
    legL: -1.25, legR: -1.18, kneeL: 1.3, kneeR: 1.22,
    armLX: -0.98, armRX: -0.98, elbowL: -0.44, elbowR: -0.44, armLZ: 0.2, armRZ: -0.2,
    headX: 0.03,
  };
}
/** standing at the tiller, knees soft over the skids */
function hoverPose(bob, lean) {
  return { ...STAND,
    drop: -0.1 + bob, lean: 0.16 + lean, twist: -0.06 + lean * 0.8,
    legL: -0.2, legR: -0.16, kneeL: 0.34, kneeR: 0.3,
    armLX: -0.84, armRX: -0.84, elbowL: -0.58, elbowR: -0.58, armLZ: 0.13, armRZ: -0.13,
    headX: 0.05,
  };
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angle = (d) => Math.atan2(Math.sin(d), Math.cos(d));

/* ------------------------------- the system ------------------------------- */

export function createVehicles({ scene, P, progress, world, fires, fx }) {
  const els = new Map();
  const el = (id) => {
    if (!els.has(id)) {
      const d = document.getElementById(id);
      if (d) els.set(id, d);
    }
    return els.get(id);
  };


  let ride = null; // { kind, g, x, z, y, hdg, spd, kick, bump, seed, wheels, steer, fans }
  let aboard = false;
  let summonKey = 'scooter', lastLvl = progress.state.lvl || 1, blockSay = 0, sayReason = '', dustT = 0;

  const list = (id) => VEHICLES[id];
  const unlocked = (id) => (progress.state.lvl || 1) >= VEHICLES[id].lvl;
  const hullPts = (D) => [[0, D.hull.l], [0, -D.hull.l], [D.hull.w, 0], [-D.hull.w, 0], [0, 0]];

  /** the highest ground under the hull at (x, z) facing hdg */
  function topAt(kind, x, z, hdg) {
    const D = VEHICLES[kind], c = Math.cos(hdg), s = Math.sin(hdg);
    let top = -Infinity;
    for (const [lx, lz] of hullPts(D)) top = Math.max(top, sample(x + lx * c + lz * s, z - lx * s + lz * c).h);
    return top;
  }

  /** is a ride of this kind clear to stand at (x, z) facing hdg? '' when it is */
  function room(kind, x, z, hdg, fromY) {
    const D = VEHICLES[kind];
    const top = topAt(kind, x, z, hdg);
    if (!D.amphibious && (top < -D.wade || sample(x, z).h < -D.wade)) return 'water'; // its own wheels must stay out of it
    const here = fromY === undefined ? top : fromY;
    const rise = top - here;
    if (rise > D.stepUp) return 'wall';
    if (rise > 0) {
      // measured over the hull's front, so a long buggy feels the hill before its nose does
      const ahead = topAt(kind, x + Math.sin(hdg) * GRADE_E, z + Math.cos(hdg) * GRADE_E, hdg);
      if ((ahead - top) / GRADE_E > D.climb) return 'steep';
    }
    if (fromY !== undefined && here - top > D.drop) return 'cliff';
    // trunks, boulders, campfires: pushed out of, never through
    const solids = [];
    world.solidsNear(x, z, solids);
    if (fires) for (const f of fires.colliders()) solids.push(f);
    for (const s of solids) {
      if (s.top !== undefined && s.top !== Infinity && s.top < top + 0.25) continue; // low enough to roll over
      const rr = D.radius + (s.r || 0.4);
      if ((s.x - x) ** 2 + (s.z - z) ** 2 < rr * rr) return 'rock';
    }
    return '';
  }

  /** ground height to sit on: terrain, or the water's surface for a hovercraft over the sea */
  const baseAt = (kind, x, z) => (VEHICLES[kind].amphibious ? Math.max(sample(x, z).h, WATER_LEVEL + 0.02) : sample(x, z).h);

  function make(kind, x, z, hdg) {
    const built = BUILDERS[VEHICLES[kind].art]();
    built.group.rotation.order = 'YXZ';
    scene.add(built.group);
    return {
      kind, x, z, hdg, spd: 0, turnLean: 0, kick: 0, bump: 0, seed: Math.random() * 10,
      g: built.group, wheels: built.wheels, steer: built.steer, fans: built.fans,
      y: baseAt(kind, x, z) + VEHICLES[kind].clearance,
    };
  }

  function remove() {
    if (!ride) return;
    scene.remove(ride.g); // geometry and materials are per-ride or shared by kind; the GC takes them
    ride = null;
    aboard = false;
    P.riding = false;
    paint();
  }

  /* ---------- where a ride can be put down ---------- */

  /** a clear spot in front of the player (never on top of them, never in the sea) */
  function parkSpot(kind) {
    const D = VEHICLES[kind];
    const bearings = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, Math.PI];
    for (let r = REACH - 0.4; r <= SUMMON_REACH; r += 0.5) {
      for (const da of bearings) {
        const a = P.face + da, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
        if (room(kind, x, z, a) !== '') continue;
        // level enough to stand parked (a ride left on a cliff edge would slide off in real life)
        const e = 1.1, gx = sample(x + e, z).h - sample(x - e, z).h, gz = sample(x, z + e).h - sample(x, z - e).h;
        if (Math.hypot(gx, gz) / (2 * e) > 0.5) continue;
        return { x, z, hdg: a };
      }
    }
    return null;
  }

  /* ---------- summoning, boarding, stepping off ---------- */

  function summon(kind = summonKey) {
    if (!VEHICLES[kind]) return false;
    if (!unlocked(kind)) {
      progress.toast('Ride', `${VEHICLES[kind].name} is locked`, `It unlocks at Lv.${VEHICLES[kind].lvl} · you are Lv.${progress.state.lvl}`);
      return false;
    }
    if (aboard) { progress.toast('Ride', 'Step off first', 'You are steering one right now'); return false; }
    summonKey = kind;
    if (ride && ride.kind === kind) { // already out: bring it to your side
      const spot = parkSpot(kind);
      if (!spot) { progress.toast('Ride', 'No room here', 'A few steps into the open will do'); return false; }
      ride.x = spot.x; ride.z = spot.z; ride.hdg = spot.hdg; ride.spd = 0;
      ride.y = baseAt(kind, ride.x, ride.z) + VEHICLES[kind].clearance;
      place(ride, 0);
      progress.toast('Ride', `${VEHICLES[kind].name} brought over`, 'Press E to ride it');
      return true;
    }
    const spot = parkSpot(kind);
    if (!spot) { progress.toast('Ride', 'No room here', 'Open ground a few steps away will do'); return false; }
    if (ride) remove(); // one ride out at a time: the last one goes back in the bag of tricks
    ride = make(kind, spot.x, spot.z, spot.hdg);
    place(ride, 0);
    P.face = spot.hdg;
    if (kind === 'hover') fx.splash(ride.x, ride.y + 0.1, ride.z, 6);
    progress.toast('Ride', `${VEHICLES[kind].name} ready`, 'Press E (or the action button) to climb on');
    progress.gain(3);
    paint();
    return true;
  }

  function nearVehicle() {
    if (!ride || aboard) return null;
    return Math.hypot(ride.x - P.x, ride.z - P.z) <= REACH ? ride : null;
  }

  function board(v = nearVehicle()) {
    if (!v || aboard) return false;
    if (P.swim) { progress.toast('Ride', 'Climb out of the water first', 'Wade to the bank to get on'); return false; }
    const D = VEHICLES[v.kind];
    aboard = true;
    P.riding = true;
    P.swim = false; P.grounded = true; P.vy = 0;
    P.face = v.hdg;
    P.x = v.x; P.z = v.z; P.y = v.y + D.deck;
    P.vx = Math.sin(v.hdg) * v.spd; P.vz = Math.cos(v.hdg) * v.spd;
    progress.toast('Ride', `Aboard the ${D.name.toLowerCase()}`, D.seat === 'sit' ? 'Push the stick to drive · E to step off' : 'Push the stick to go · E to step off');
    paint();
    return true;
  }

  /** a spot beside the ride on dry, clear ground (else in front, else you wade) */
  function stepSpot(v) {
    const D = VEHICLES[v.kind];
    const side = v.hdg + Math.PI / 2;
    const order = [
      [side, D.hull.w + 0.8], [v.hdg + Math.PI - Math.PI / 2, D.hull.w + 0.8],
      [v.hdg, D.hull.l + 0.9], [v.hdg + Math.PI, D.hull.l + 0.9],
    ];
    for (const [a, r] of order) {
      const x = v.x + Math.sin(a) * r, z = v.z + Math.cos(a) * r;
      const h = sample(x, z).h;
      if (h < -0.25 && !VEHICLES[v.kind].amphibious) continue; // don't step into the sea off a scooter
      const solids = [];
      world.solidsNear(x, z, solids);
      let blocked = false;
      for (const s of solids) if ((s.x - x) ** 2 + (s.z - z) ** 2 < (0.5 + (s.r || 0.4)) ** 2 && !(s.top !== Infinity && s.top < h + 0.2)) { blocked = true; break; }
      if (blocked) continue;
      return { x, z, h };
    }
    const a = v.hdg + Math.PI / 2, r = D.hull.w + 0.8;
    const x = v.x + Math.sin(a) * r, z = v.z + Math.cos(a) * r;
    return { x, z, h: sample(x, z).h };
  }

  function dismount() {
    if (!aboard || !ride) return false;
    const v = ride;
    const s = stepSpot(v);
    aboard = false;
    P.riding = false;
    P.x = s.x; P.z = s.z;
    P.y = Math.max(s.h, SWIM_Y);
    P.swim = s.h < SWIM_DEPTH;
    P.grounded = !P.swim; P.vy = 0; P.vx = P.vz = 0;
    v.spd = 0;
    progress.toast('Ride', P.swim ? 'Over the side' : 'Stepped off', `The ${VEHICLES[v.kind].name.toLowerCase()} waits here`);
    paint();
    return true;
  }

  /* ---------- the physics of riding ---------- */

  /** put the body on its hull, following the ground under it (never below it) */
  function place(v, dt) {
    const D = VEHICLES[v.kind];
    const target = baseAt(v.kind, v.x, v.z) + D.clearance;
    const top = topAt(v.kind, v.x, v.z, v.hdg);
    const rest = Math.max(target, top + D.clearance);
    if (dt <= 0 || rest > v.y) v.y = rest; // snap up: never sink into a rise
    else v.y += Math.max((rest - v.y) * Math.min(1, dt * 9), -dt * (D.amphibious ? 6 : 14)); // settle down a slope
    // pitch and roll read the ground under the axles
    const c = Math.cos(v.hdg), s = Math.sin(v.hdg), hf = D.hull.l, hw = D.hull.w;
    const front = sample(v.x + s * hf, v.z + c * hf).h, back = sample(v.x - s * hf, v.z - c * hf).h;
    const left = sample(v.x - c * hw, v.z + s * hw).h, right = sample(v.x + c * hw, v.z - s * hw).h;
    const pitch = Math.atan2(front - back, hf * 2) * (D.amphibious ? 0.5 : 0.75);
    const roll = Math.atan2(right - left, hw * 2) * 0.55 - clamp(-v.turnLean * 0.5, -0.1, 0.1);
    v.g.position.set(v.x, v.y, v.z);
    v.g.rotation.set(-pitch, v.hdg, roll);
    v.pitch = pitch; v.roll = roll;
  }

  function say(v, reason) {
    const D = VEHICLES[v.kind], now = performance.now();
    if (reason === sayReason && now - blockSay < BLOCK_SAY * 1000) return;
    sayReason = reason; blockSay = now;
    const msg = {
      water: ['Deep water', `The ${D.name.toLowerCase()} stays on dry land`],
      steep: ['Too steep', `The ${D.name.toLowerCase()} cannot climb that`],
      wall: ['A wall of ground', 'Turn aside and look for a gentler way up'],
      cliff: ['A drop', 'The edge falls away — find another way down'],
      rock: ['Blocked', 'A tree or a boulder is in the way'],
    }[reason];
    if (msg) progress.toast(msg[0], msg[1], '');
  }

  /** can the ride be at (x, z) heading hdg? '' when yes */
  function clear(v, x, z, hdg) {
    const D = VEHICLES[v.kind];
    const top = topAt(v.kind, x, z, hdg);
    if (!D.amphibious && (top < -D.wade || sample(x, z).h < -D.wade)) return 'water';
    const rise = top - v.y;
    if (rise > D.stepUp) return 'wall';
    if (rise > 0) {
      const ahead = topAt(v.kind, x + Math.sin(hdg) * GRADE_E, z + Math.cos(hdg) * GRADE_E, hdg);
      if ((ahead - top) / GRADE_E > D.climb) return 'steep';
    }
    if (v.y - top > D.drop) return 'cliff';
    const solids = [];
    world.solidsNear(x, z, solids);
    if (fires) for (const f of fires.colliders()) solids.push(f);
    for (const s of solids) {
      if (s.top !== undefined && s.top !== Infinity && s.top < top + 0.25) continue;
      const rr = D.radius + (s.r || 0.4);
      if ((s.x - x) ** 2 + (s.z - z) ** 2 < rr * rr) return 'rock';
    }
    return '';
  }

  /** step forward along hdg by dist, sliding along whatever stops it */
  function advance(v, dist) {
    const sx = Math.sin(v.hdg) * dist, sz = Math.cos(v.hdg) * dist;
    let reason = clear(v, v.x + sx, v.z + sz, v.hdg);
    if (!reason) { v.x += sx; v.z += sz; return ''; }
    // a glancing hit: slip along the x or z axis instead of stopping dead
    const ax = clear(v, v.x + sx, v.z, v.hdg);
    if (!ax) { v.x += sx; return ''; }
    const az = clear(v, v.x, v.z + sz, v.hdg);
    if (!az) { v.z += sz; return ''; }
    if (ax !== reason) reason = ax;
    else if (az !== reason) reason = az;
    v.spd *= 0.25;
    return reason;
  }

  function drive(dt, wish) {
    const v = ride, D = VEHICLES[v.kind];
    const mag = wish ? Math.min(1, wish.mag || 0) : 0;
    let turn = 0;
    if (mag > 0.08) {
      const want = Math.atan2(wish.x, wish.z);
      let d = angle(want - v.hdg);
      const moving = Math.min(1, Math.abs(v.spd) / D.speed);
      const rate = D.turn * (0.55 + 0.45 * moving); // a still ride turns on the spot, a flying one banks wide
      const maxStep = rate * dt;
      turn = clamp(d, -maxStep, maxStep) * (D.seat === 'sit' ? 1 : 0.9);
      v.hdg = angle(v.hdg + turn);
      const pull = Math.max(0, Math.cos(d)); // thrust only where the nose points
      const reverse = Math.cos(d) < -0.55 && D.seat === 'sit';
      const target = (reverse ? -0.32 : 1) * D.speed * mag * (0.3 + 0.7 * pull);
      const uphill = Math.max(0, (topAt(v.kind, v.x + Math.sin(v.hdg) * GRADE_E, v.z + Math.cos(v.hdg) * GRADE_E, v.hdg) - v.y) / GRADE_E);
      const slope = uphill > 0.18 ? 1 / (1 + uphill * 1.1) : 1 + Math.min(0.12, -uphill * 0.12);
      v.spd += (target * slope - v.spd) * Math.min(1, dt * (Math.abs(target) > Math.abs(v.spd) ? D.accel : D.brake));
    } else {
      v.spd += (0 - v.spd) * Math.min(1, dt * D.brake);
    }
    v.spd = clamp(v.spd, -D.speed * 0.35, D.speed);
    v.turnLean = turn / Math.max(dt, 1e-4);

    if (Math.abs(v.spd) > 0.02) {
      const reason = advance(v, v.spd * dt);
      if (reason) { say(v, reason); v.spd *= 0.6; }
      v.lastReason = reason;
    } else v.lastReason = '';
    place(v, dt);

    // a ride is not a walk: it carries you, so your feet go where it goes
    P.x = v.x; P.z = v.z;
    P.y = v.y + D.deck;
    P.face = v.hdg;
    P.vx = Math.sin(v.hdg) * v.spd; P.vz = Math.cos(v.hdg) * v.spd;
    P.vy = 0; P.swim = false; P.grounded = true;

    // wheels and fans turn with the going
    for (const w of v.wheels) w.rotation.x += (v.spd * dt) / 0.26;
    for (const s of v.steer) s.rotation.y = clamp(turn / Math.max(dt, 1e-4) * 0.13, -0.42, 0.42);
    for (const f of v.fans) f.rotation.z += dt * (6 + Math.abs(v.spd) * 2.2);

    // dust off the wheels, spray under a hovercraft
    dustT -= dt;
    if (dustT <= 0 && Math.abs(v.spd) > 3) {
      dustT = 0.12;
      const back = v.hdg + Math.PI;
      const bx = v.x + Math.sin(back) * D.hull.l * 0.8, bz = v.z + Math.cos(back) * D.hull.l * 0.8;
      if (D.amphibious && sample(v.x, v.z).h < -0.2) fx.splash(bx, WATER_LEVEL + 0.12, bz, 2);
      else fx.smoke(bx, v.y + 0.12, bz, 1, 0xb5a58c);
    }
    return pose(v, dt);
  }

  function pose(v, dt) {
    const D = VEHICLES[v.kind];
    const leanIn = clamp((v.turnLean || 0) * -0.09 * Math.min(1, Math.abs(v.spd) / 3), -0.28, 0.28);
    if (v.kind === 'scooter') {
      v.kick = (v.kick + dt * (0.35 + Math.abs(v.spd) * 0.34)) % 1; // a kick per metre or so
      return scooterPose(v.kick, leanIn);
    }
    if (v.kind === 'buggy') {
      // body rolls a little over the ground under the wheels
      const bump = Math.sin(performance.now() * 0.009 + v.seed) * 0.012 * Math.min(1, Math.abs(v.spd) / 4);
      return buggyPose(bump, leanIn);
    }
    const bob = Math.sin(performance.now() * 0.0035 + v.seed) * 0.02 + Math.sin(performance.now() * 0.011 + v.seed) * 0.008 * Math.min(1, Math.abs(v.spd) / 5);
    return hoverPose(bob, leanIn);
  }

  /* ---------- the Ride panel ---------- */

  const btn = el('rideBtn'), menu = el('rideMenu');
  const shortName = (kind) => (kind === 'scooter' ? 'Scooter' : kind === 'buggy' ? 'Buggy' : 'Hover');

  function paint() {
    if (btn) {
      btn.textContent = aboard && ride ? shortName(ride.kind) : 'Ride';
      btn.classList.toggle('on', aboard);
    }
    if (menu && !menu.hidden) renderMenu();
  }

  function items() {
    return VEHICLE_ORDER.map((kind) => {
      const D = VEHICLES[kind];
      if (!unlocked(kind)) return [kind, D.name, `Unlocks at Lv.${D.lvl}`, true];
      if (aboard) {
        if (ride && ride.kind === kind) return [kind, D.name, `Aboard · ${Math.round(Math.abs(ride.spd) * 3.6)} km/h · tap to get off`, false];
        return [kind, D.name, 'Step off this ride first', true];
      }
      if (ride && ride.kind === kind) {
        const d = Math.round(Math.hypot(ride.x - P.x, ride.z - P.z));
        return [kind, D.name, d <= REACH ? 'Right here · press E to ride' : `Out · ${d} m away · tap to bring it over`, false];
      }
      return [kind, D.name, D.blurb, false];
    });
  }

  function renderMenu() {
    if (!menu) return;
    menu.innerHTML = items().map(([k, b, sm, off]) => `<button class="mi" data-ride="${k}"${off ? ' disabled' : ''}><b>${b}</b><small>${sm}</small></button>`).join('');
  }

  function setMenu(open) {
    if (!menu) return;
    if (open) { renderMenu(); if (el('campMenu')) el('campMenu').hidden = true; if (el('emoteMenu')) el('emoteMenu').hidden = true; }
    menu.hidden = !open;
    if (btn) btn.setAttribute('aria-expanded', open);
  }

  if (menu) menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ride]');
    if (!b || b.disabled) return;
    const kind = b.dataset.ride;
    setMenu(false);
    if (aboard && ride && ride.kind === kind) dismount();
    else summon(kind);
  });

  /* ---------- unlocks and the loop ---------- */

  function checkUnlocks() {
    const lvl = progress.state.lvl || 1;
    if (lvl === lastLvl) return;
    for (const kind of VEHICLE_ORDER) {
      const D = VEHICLES[kind];
      if (D.lvl > lastLvl && D.lvl <= lvl) progress.toast('New ride', D.name, `Unlocked at Lv.${D.lvl} · open Ride to call it over`);
    }
    lastLvl = lvl;
    if (menu && !menu.hidden) renderMenu();
  }

  return {
    get riding() { return aboard; },
    get vehicle() { return ride; },
    get list() { return VEHICLE_ORDER.map((id) => ({ ...VEHICLES[id], id, unlocked: unlocked(id), out: !!ride && ride.kind === id })); },
    /** solid hulls to walk into: [{ x, z, r }] (physics) */
    colliders() {
      if (!ride || aboard) return []; // aboard, the ride carries you: no pushing out of your own seat
      const D = VEHICLES[ride.kind], out = [];
      const c = Math.cos(ride.hdg), s = Math.sin(ride.hdg);
      for (const [lx, lz, k] of [[0, D.hull.l * 0.7, 0.75], [0, 0, 1], [0, -D.hull.l * 0.7, 0.75]]) {
        out.push({ x: ride.x + lx * c + lz * s, z: ride.z - lx * s + lz * c, r: D.radius * k });
      }
      return out;
    },
    summon, board, dismount, nearVehicle,
    /** after a save loads: take the level as read, without a burst of unlock messages */
    syncLevel() { lastLvl = progress.state.lvl || 1; },
    get unlocked() { return VEHICLE_ORDER.filter(unlocked); },
    /** for the Camp menu's disabled reason */
    get outName() { return ride ? VEHICLES[ride.kind].name : ''; },
    toggleMenu() { setMenu(menu ? menu.hidden : false); },
    closeMenu() { setMenu(false); },
    /** step the ride; returns the rider's pose while aboard, else null */
    update(dt, now, wish) {
      checkUnlocks();
      if (!ride) return null;
      if (!aboard) { // parked: settle and let the fans wind down
        place(ride, dt);
        for (const f of ride.fans) f.rotation.z += dt * 1.2;
        ride.spd += (0 - ride.spd) * Math.min(1, dt * 4);
      }
      if (aboard) return drive(dt, wish || null);
      void now;
      return null;
    },
    /** testing aid: where the ride is and how it sits */
    debug() {
      if (!ride) return null;
      const D = VEHICLES[ride.kind];
      return {
        kind: ride.kind, x: +ride.x.toFixed(2), z: +ride.z.toFixed(2), y: +ride.y.toFixed(2), hdg: +ride.hdg.toFixed(2),
        spd: +ride.spd.toFixed(2), aboard, reason: ride.lastReason || '', ground: +sample(ride.x, ride.z).h.toFixed(2), clearance: +(ride.y - sample(ride.x, ride.z).h).toFixed(2),
        top: +topAt(ride.kind, ride.x, ride.z, ride.hdg).toFixed(2), deck: D.deck,
      };
    },
  };
}
