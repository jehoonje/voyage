// Rafts: bind a few logs together with wood from your bag at the water's edge,
// climb on with E, and row across a river or out to sea. A raft has two seats —
// the stern seat rows and steers, the bow seat rides along and is left open for a
// second player (the shared world can seat someone there; see setSeat/clearSeat).
// Rowing beats swimming (6.2 m/s against ~2.6 m/s) and carries you over deep water
// to islands you could not reach on foot.
//
// The oar: the rower holds it with both hands and the shaft is drawn through them,
// so the hands are always on the wood; the blade then hangs 1.45 m below the grip
// and sweeps its own arc — into the water at the catch, aft through the drive,
// lifted and feathered on the way forward again (see rowPose / postUpdate).
import * as THREE from 'three';
import { sample, WATER_LEVEL } from './world.js';
import { SWIM_Y, SWIM_DEPTH } from './physics.js';
import { bridgeLow } from './timberBridge.js';
import { skinGround } from './fallsCliff.js';
import { fallsCurrent } from './wonders.js';

import { t as tt } from './i18n.js';
import { sfx } from './sfx.js';
import { createWake } from './wake.js';
import { makeProp } from './folk/props.js';
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const RAFT_COST = 4; // wood, against 6 for a campfire
const BOARD_DIST = 5.2, SWIM_BOARD_DIST = 3.0;
const SPEED = 6.2; // m/s at full effort (run 4.8)
const TURN_RATE = 2.0; // rad/s
const ACCEL = 1.5, DRAG = 1.1;
const MIN_DEPTH = 0.35; // a log raft draws almost nothing: knee-deep water will float it
const LAUNCH_DEPTH = 0.18; // water this shallow still takes one, once it is shoved off the edge
const LAUNCH_REACH = 14; // metres around the player searched for water
const DECK = 0.17; // deck height above the raft's waterline origin
const HALF_W = 0.9, HALF_L = 1.3;
export const LEFT_FOR = 60; // seconds a raft you stepped off waits for you before it drifts away and is gone
const SINK_SECS = 2.5; // how long it takes to slip under at the end
export const CRAFT_TIME = 3.2; // seconds spent lashing the logs together at the water's edge
const OAR_BLADE = 1.45; // blade centre, metres down the shaft from the grip
const OAR_TOP = 0.17; // a little handle above the hands

/** the hull as four overlapping circles (local x, local z, radius), for walking into a raft */
const HULL = [[0, 0.9, 0.64], [0, 0.32, 0.86], [0, -0.32, 0.9], [0, -0.9, 0.66]];

/** bearings tried first: where the character faces, then a little either side */
const AIM = [0, 0.22, -0.22, 0.45, -0.45, 0.7, -0.7, 1.0, -1.0];
/** the rest of the circle, nearest the facing first */
const AROUND = (() => {
  const list = [];
  for (let k = 1; k < 24; k++) {
    const da = (k / 24) * Math.PI * 2;
    list.push(da > Math.PI ? da - Math.PI * 2 : da);
  }
  return list.sort((a, b) => Math.abs(a) - Math.abs(b));
})();

/**
 * Does the hull float at (x,z) heading hdg? Only the bow, the middle and a point
 * aft of the stern are tested, against water a touch shallower than it floats in:
 * the raft can be shoved off a shallow bank and slide along it, but not rowed up
 * onto dry land. `depth(x,z)` is metres of water under the ground point.
 */
function hullAfloat(x, z, hdg, depth, k = { halfL: HALF_L, minDepth: MIN_DEPTH }) {
  const c = Math.cos(hdg), s = Math.sin(hdg);
  for (const [lx, lz] of [[0, k.halfL * 0.85], [0, 0], [0, -k.halfL * 0.55]]) {
    if (depth(x + lx * c + lz * s, z - lx * s + lz * c) < k.minDepth - 0.25) return false;
  }
  return true;
}

/**
 * Where a raft can be put down from where the player stands, or null.
 * `depth(x,z)` is metres of water (negative on dry land).
 *
 * The character only turns while walking, so a player who stopped on a beach
 * after walking along it is looking across the bay, not at it; searching only a
 * narrow fan ahead of the feet is why the camp menu used to answer "No open
 * water here" at the water's edge. So: the water you are facing first, then
 * every bearing within LAUNCH_REACH, nearest one first. Shallow water at the
 * edge counts too, and the spot is nudged out along the launch heading until
 * the whole hull floats, so a gently shelving beach still works.
 */
export function findLaunchSpot(P, depth, k = { halfL: HALF_L, minDepth: MIN_DEPTH }) {
  if (P.riding) return null;
  if (!P.swim && !P.grounded) return null; // mid-jump: no footing to push from
  if (!P.swim && depth(P.x, P.z) < -12) return null; // well up a cliff, not at the water

  const search = (minDepth) => {
    const valid = (x, z, a) => depth(x, z) > minDepth && hullAfloat(x, z, a, depth, k);
    const at = (r, bearings) => {
      for (const da of bearings) {
        const a = P.face + da, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
        if (valid(x, z, a)) return { x, z, a, d: r };
      }
      return null;
    };
    let spot = null;
    for (let r = 1.4; r <= 9 && !spot; r += 0.4) spot = at(r, AIM);
    if (!spot) for (let r = 1.2; r <= LAUNCH_REACH && !spot; r += 0.6) spot = at(r, AROUND);
    return spot;
  };

  // knee-deep first; if the only water around is a puddle at the edge, take it
  const spot = search(Math.max(LAUNCH_DEPTH, k.minDepth - 0.17)) || search(k.minDepth - 0.25 + 0.02);
  if (!spot) return null;

  // shove it off the shallows: step out along the heading while the water deepens
  const sx = Math.sin(spot.a), sz = Math.cos(spot.a);
  if (depth(spot.x, spot.z) < k.minDepth) {
    for (let q = 0.5; q <= 3.001; q += 0.5) {
      const x = spot.x + sx * q, z = spot.z + sz * q;
      if (depth(x, z) >= k.minDepth && hullAfloat(x, z, spot.a, depth, k)) {
        spot.x = x; spot.z = z;
        break;
      }
    }
    spot.d = Math.hypot(spot.x - P.x, spot.z - P.z);
  }
  return spot;
}

/** a raft's two seats: local z from the middle of the deck, +z being forward */
const SEATS = [
  { id: 0, role: 'rower', lz: -0.7, job: 'Rows and steers' },
  { id: 1, role: 'guide', lz: 0.76, job: 'Rides along' },
];

/**
 * What you can put on the water grows with your level: a log raft, then a wooden rowboat (two oars, quicker),
 * then a motorboat (an outboard and a wheel, quickest). Building at the water gives the best one you can
 * afford. Models: public/assets/models/rowboat.glb, motorboat.glb (fitted here; bow is +z in both files).
 * deck: metres above the waterline where a rider's feet / seat are; y: how deep the model sits.
 */
export const BOATS = {
  raft: { lvl: 1, cost: 4, speed: SPEED, accel: ACCEL, name: 'Raft', deck: DECK, halfL: HALF_L, halfW: HALF_W, minDepth: MIN_DEPTH,
    hull: HULL, seats: SEATS },
  rowboat: { lvl: 5, cost: 6, speed: 8.6, accel: 1.8, name: 'Rowboat', deck: 0.06, halfL: 1.7, halfW: 0.68, minDepth: 0.5,
    model: { key: 'rowboat', size: 3.4, y: -0.3 },
    hull: [[0, 1.15, 0.45], [0, 0.4, 0.66], [0, -0.4, 0.68], [0, -1.2, 0.6]],
    seats: [{ id: 0, role: 'oars', lz: -0.78, job: 'Rows and steers' }, { id: 1, role: 'sit', lz: 0.92, job: 'Rides along' }] },
  motor: { lvl: 7, cost: 8, speed: 15, accel: 3.2, name: 'Motorboat', deck: 0.12, halfL: 2.6, halfW: 0.95, minDepth: 0.8,
    model: { key: 'motorboat', size: 5.2, y: -0.42 },
    hull: [[0, 1.9, 0.6], [0, 0.8, 0.95], [0, -0.4, 0.95], [0, -1.6, 0.95]],
    seats: [{ id: 0, role: 'helm', lz: -0.42, job: 'Drives' }, { id: 1, role: 'sit', lz: -1.45, job: 'Rides along' }] },
};
export const BOAT_ORDER = ['raft', 'rowboat', 'motor'];
const seatsOf = (r) => (BOATS[r && r.kind] || BOATS.raft).seats;

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** periodic track through [t, value] keys (t in 0..1), smooth Catmull-Rom between them */
function track(keys) {
  const n = keys.length;
  const at = (k) => { const m = ((k % n) + n) % n; return [keys[m][0] + Math.floor(k / n), keys[m][1]]; };
  return (u) => {
    u -= Math.floor(u);
    let i = -1;
    while (i + 1 < n && keys[i + 1][0] <= u) i++;
    const [t0, p0] = at(i - 1), [t1, p1] = at(i), [t2, p2] = at(i + 1), [t3, p3] = at(i + 2);
    const span = t2 - t1, x = (u - t1) / span;
    const m1 = ((p2 - p0) / (t2 - t0)) * span, m2 = ((p3 - p1) / (t3 - t1)) * span;
    const x2 = x * x, x3 = x2 * x;
    return (2 * x3 - 3 * x2 + 1) * p1 + (x3 - 2 * x2 + x) * m1 + (-2 * x3 + 3 * x2) * p2 + (x3 - x2) * m2;
  };
}

/*
 * One stroke, u = 0 at the catch:
 *   0    catch — hands forward and low on the right, blade just planted
 *   0.10 the blade bites; the body starts to unwind
 *   ~0.5 the drive ends, hands drawn back past the hip, blade aft and deep
 *   0.6  the blade lifts clear and feathers
 *   0.78 hands swing forward again over the water
 *   1    back at the catch
 * twist is what sweeps the blade: the shaft is long, so a shoulder turn moves the
 * blade far more than the hands do. Keys are read through `track` (looping).
 */
const STROKE = {
  twist: track([[0, -0.42], [0.12, -0.5], [0.45, 0.16], [0.58, 0.34], [0.72, 0.1], [0.9, -0.34]]),
  lean: track([[0, 0.34], [0.15, 0.4], [0.5, -0.04], [0.6, -0.12], [0.78, 0.16], [0.92, 0.32]]),
  drop: track([[0, -0.24], [0.2, -0.31], [0.5, -0.19], [0.62, -0.1], [0.8, -0.22]]),
  armLX: track([[0, -1.15], [0.2, -1.0], [0.5, -0.35], [0.62, -0.25], [0.8, -0.85]]),
  armRX: track([[0, -0.72], [0.2, -0.62], [0.5, 0.2], [0.62, 0.05], [0.78, -0.4]]),
  armLZ: track([[0, 1.0], [0.3, 1.05], [0.55, 1.15], [0.75, 1.1]]),
  armRZ: track([[0, 0.45], [0.3, 0.5], [0.55, 0.62], [0.75, 0.6]]),
  elbowL: track([[0, -0.95], [0.2, -0.75], [0.5, -1.6], [0.62, -1.5], [0.8, -1.1]]),
  elbowR: track([[0, -0.5], [0.2, -0.35], [0.5, -0.25], [0.62, -0.55], [0.78, -0.7]]),
};

/** hands still on the oar, body straight: the oar rests with the blade just clear of the water */
const REST = {
  drop: -0.1, lean: 0.06, twist: 0, hipYaw: 0, legL: -0.16, kneeL: 0.2, legR: 0.08, kneeR: 0.12,
  armLX: -0.85, armRX: -0.6, armLZ: 1.1, armRZ: 0.4, elbowL: -1.3, elbowR: -0.7, headX: 0,
};

/** the bow seat: standing in the bows, a hand on the line, watching the water ahead */
const GUIDE = {
  drop: -0.04, lean: 0.05, twist: 0.04, hipYaw: 0, legL: -0.14, kneeL: 0.12, legR: 0.12, kneeR: 0.1,
  armLX: -0.5, armRX: -0.7, armLZ: 0.26, armRZ: 0.3, elbowL: -0.85, elbowR: -0.95, headX: 0.04,
};

/** sitting on a thwart or bench, hands resting on the knees, swaying a little with the water */
function seatPose(now) {
  const sway = Math.sin(now * 0.0012) * 0.04;
  return {
    drop: -0.44, back: -0.06, lean: 0.08 + sway * 0.4, twist: sway, legL: -1.22, legR: -1.18, kneeL: 1.25, kneeR: 1.2,
    armLX: -0.55, armRX: -0.55, armLZ: 0.18, armRZ: -0.18, elbowL: -0.75, elbowR: -0.75, headX: 0.06,
  };
}

/** both oars at once, seated: reach forward at the catch, draw the handles in to the chest on the drive */
function oarsPose(u, effort) {
  const k = clamp01((effort - 0.02) / 0.26);
  const c = Math.cos(u * Math.PI * 2); // 1 at the catch (arms long), −1 at the finish (hands at the chest)
  const reach = 0.5 + 0.5 * c * (0.4 + 0.6 * k);
  return {
    drop: -0.44, back: -0.06, lean: -0.08 + 0.42 * reach, twist: 0,
    legL: -1.25, legR: -1.25, kneeL: 1.05 + 0.25 * (1 - reach), kneeR: 1.05 + 0.25 * (1 - reach),
    armLX: -0.7 - 0.8 * reach, armRX: -0.7 - 0.8 * reach, armLZ: 0.32, armRZ: -0.32,
    elbowL: -1.5 + 1.25 * reach, elbowR: -1.5 + 1.25 * reach, headX: -0.04,
  };
}

/** at the motorboat's wheel, seated, leaning a touch into turns */
function helmPose(now, turn) {
  const lean = Math.max(-0.12, Math.min(0.12, turn * 0.08));
  return {
    drop: -0.4, back: -0.04, lean: 0.14, twist: -lean, legL: -1.2, legR: -1.2, kneeL: 1.15, kneeR: 1.15,
    armLX: -1.25, armRX: -1.25, armLZ: 0.16 + lean, armRZ: -0.16 + lean, elbowL: -0.55, elbowR: -0.55, headX: 0.04,
  };
}

/**
 * Standing at the oar. u is the stroke phase (0..1), effort 0..1 how hard you are
 * pulling; a raft standing still eases back to REST. Keys left out of the pose
 * rest at 0 (see character.animate).
 */
function rowPose(u, effort) {
  const k = clamp01((effort - 0.02) / 0.26); // 0 still · 1 under way
  const e = 0.5 + 0.5 * k;
  const twist = STROKE.twist(u) * e, lean = STROKE.lean(u) * e;
  const mix = (a, b) => b + (a - b) * k;
  return {
    drop: mix(STROKE.drop(u), REST.drop),
    lean: mix(lean, REST.lean),
    twist: mix(twist, REST.twist),
    hipYaw: twist * 0.35,
    legL: mix(-0.5, REST.legL), kneeL: mix(0.7 + 0.15 * (1 - STROKE.lean(u)), REST.kneeL),
    legR: mix(0.16, REST.legR), kneeR: mix(0.3, REST.kneeR),
    armLX: mix(STROKE.armLX(u) * e, REST.armLX),
    armRX: mix(STROKE.armRX(u) * e, REST.armRX),
    armLZ: mix(STROKE.armLZ(u), REST.armLZ),
    armRZ: mix(STROKE.armRZ(u), REST.armRZ),
    elbowL: mix(STROKE.elbowL(u), REST.elbowL),
    elbowR: mix(STROKE.elbowR(u), REST.elbowR),
    headX: -0.05,
  };
}

/**
 * Lashing the logs together at the water's edge: down on one knee, both hands
 * working the seams, then a shove that sends it off the shallows. `t` seconds
 * into CRAFT_TIME.
 */
function craftPose(t) {
  const down = ease(clamp01(t / 0.26)) * ease(clamp01((CRAFT_TIME + 0.05 - t) / 0.22));
  const beat = t > 0.28 && t < 0.86 ? Math.sin((t - 0.28) * 19) : 0;
  const shove = ease(clamp01((t - 0.8) / 0.18));
  const hands = -1.12 - 0.24 * shove;
  return {
    drop: -0.58 * down,
    lean: (0.52 + 0.16 * shove) * down,
    twist: 0.07 * beat * down,
    legL: -0.55 * down, kneeL: 1.05 * down,
    legR: 0.22 * down, kneeR: 0.95 * down,
    armLX: (hands + 0.15 * beat) * down, armRX: (hands - 0.15 * beat) * down,
    armLZ: (0.32 + 0.04 * beat) * down, armRZ: (-0.32 + 0.04 * beat) * down,
    elbowL: (-0.7 + 0.28 * Math.abs(beat)) * down, elbowR: (-0.7 - 0.28 * Math.abs(beat)) * down,
    headX: -0.18 * down,
  };
}

export function createRafts({ scene, P, hero, progress, fx, onPickup, work = null, models = null, sail = () => 0 }) {
  const rafts = [];
  let riding = null, seatId = 0;
  let wakeT = 0, hudKey = '';
  const wake = createWake(scene);
  let craft = null; // the raft being built: { t, x, z, a, d, chip }

  /* ---------- what a raft is made of (shared between rafts) ---------- */
  const wood = new THREE.MeshLambertMaterial({ color: 0x8c5f38 });
  const woodAlt = new THREE.MeshLambertMaterial({ color: 0x7b5130 });
  const rope = new THREE.MeshLambertMaterial({ color: 0xb8a37a });
  const cloth = new THREE.MeshLambertMaterial({ color: 0xa2946f });
  const logGeo = new THREE.CylinderGeometry(0.135, 0.135, 1.8, 7).rotateZ(Math.PI / 2);
  const beamGeo = new THREE.BoxGeometry(1.9, 0.1, 0.15);
  const ropeGeo = new THREE.BoxGeometry(0.05, 0.05, 2.34);
  const matGeo = new THREE.PlaneGeometry(0.96, 0.5).rotateX(-Math.PI / 2);
  const coilGeo = new THREE.TorusGeometry(0.14, 0.038, 5, 12).rotateX(-Math.PI / 2);

  const depth = (x, z) => (bridgeLow(x, z) ? -1 : -Math.max(sample(x, z).h, skinGround(x, z))); // metres of water under (x,z) (none where a great falls' rock stands: fallsCliff.js; nor where a bridge's legs do, or its low ends: timberBridge.js)
  const wave = (now, seed) => Math.sin(now * 0.0015 + seed) * 0.045 + Math.sin(now * 0.0031 + seed * 2.3) * 0.018;

  function makeRaft(x, z, hdg, kind = 'raft') {
    const K = BOATS[kind];
    if (K.model) { // a boat from a model file, its oars on pivots at the rowlocks
      const g = new THREE.Group();
      g.rotation.order = 'YXZ';
      const m = models && models.make(K.model.key, { fit: 'z', size: K.model.size });
      if (m) {
        m.position.y = K.model.y;
        m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        g.add(m);
      }
      const oars = [];
      if (m && kind === 'rowboat') {
        g.updateMatrixWorld(true);
        for (const [name, side] of [['rowboat_oar_port', 1], ['rowboat_oar_starboard', -1]]) {
          const node = m.getObjectByName(name);
          if (!node || !node.parent) continue;
          const box = new THREE.Box3().setFromObject(node);
          // the rowlock: a quarter of the way out from the handle along the shaft
          const inner = new THREE.Vector3(side > 0 ? box.min.x : box.max.x, box.max.y, box.max.z);
          const outer = new THREE.Vector3(side > 0 ? box.max.x : box.min.x, box.min.y, box.min.z);
          const at = inner.lerp(outer, 0.26);
          const pivot = new THREE.Object3D();
          node.parent.add(pivot);
          node.parent.updateMatrixWorld(true);
          pivot.position.copy(node.parent.worldToLocal(at.clone()));
          pivot.updateMatrixWorld(true);
          pivot.attach(node);
          oars.push({ pivot, side });
        }
      }
      g.position.set(x, WATER_LEVEL, z);
      g.rotation.y = hdg;
      scene.add(g);
      return {
        g, x, z, hdg, kind, oars, speed: 0, turn: 0, pitch: 0, roll: 0,
        u: Math.random(), seed: Math.random() * 10, deckY: WATER_LEVEL + K.deck, taken: {},
      };
    }
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';
    for (let i = 0; i < 9; i++) { // nine logs laid across, lashed side by side
      const m = new THREE.Mesh(logGeo, i % 3 === 1 ? woodAlt : wood);
      m.position.set(0, 0.015 + (i % 2) * 0.012, -1.08 + i * 0.27);
      m.rotation.y = (i % 2 ? 1 : -1) * 0.008;
      m.castShadow = true;
      g.add(m);
    }
    for (const bz of [-0.82, 0.82]) { // two cross beams underneath
      const b = new THREE.Mesh(beamGeo, woodAlt);
      b.position.set(0, -0.1, bz);
      b.castShadow = true;
      g.add(b);
    }
    for (const rx of [-0.5, 0.5]) { // rope lashings over the deck
      const r = new THREE.Mesh(ropeGeo, rope);
      r.position.set(rx, 0.15, 0);
      g.add(r);
    }
    for (const s of SEATS) { // a woven mat marks each seat
      const m = new THREE.Mesh(matGeo, cloth);
      m.position.set(0, DECK - 0.005, s.lz);
      m.receiveShadow = true;
      g.add(m);
    }
    const coil = new THREE.Mesh(coilGeo, rope); // a coiled line by the bow seat
    coil.position.set(0.56, DECK + 0.03, 0.62);
    g.add(coil);
    g.position.set(x, WATER_LEVEL, z);
    g.rotation.y = hdg;
    scene.add(g);
    return {
      g, x, z, hdg, kind: 'raft', oars: [], speed: 0, turn: 0, pitch: 0, roll: 0,
      u: Math.random(), seed: Math.random() * 10, deckY: WATER_LEVEL + DECK, taken: {},
    };
  }

  /* ---------- the oar in the rower's hands ---------- */
  const oar = new THREE.Group();
  oar.rotation.order = 'YXZ';
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, OAR_BLADE + OAR_TOP + 0.2, 6), woodAlt);
  shaft.position.y = (OAR_TOP - OAR_BLADE) / 2;
  shaft.castShadow = true;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.4, 0.26), woodAlt);
  blade.position.y = -OAR_BLADE;
  blade.castShadow = true;
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.07), rope); // the leather at the collar
  collar.position.y = 0;
  oar.add(shaft, blade, collar);
  oar.visible = false;
  scene.add(oar);
  // scratch vectors: the oar is rebuilt from the hands every frame
  const hL = new THREE.Vector3(), hR = new THREE.Vector3(), grip = new THREE.Vector3();
  const dir = new THREE.Vector3(), tip = new THREE.Vector3();
  const axis = new THREE.Vector3(1, 0, 0), fore = new THREE.Vector3(), xNow = new THREE.Vector3(), roll = new THREE.Vector3();
  const qOar = new THREE.Quaternion(), qRoll = new THREE.Quaternion();
  const DOWN = new THREE.Vector3(0, -1, 0);

  /* ---------- seats, for the shared world as much as for the local player ---------- */
  const freeSeat = (r) => seatsOf(r).find((s) => !r.taken[s.id]);

  function seatWorld(r, lz, out = {}) {
    const c = Math.cos(r.hdg), s = Math.sin(r.hdg);
    out.x = r.x + lz * s;
    out.z = r.z + lz * c;
    return out;
  }

  /* ---------- the raft panel: folded under the character card, above the touch layer ---------- */
  const elSeats = document.getElementById('raftSeats'), elList = document.getElementById('raftSeatList');
  const elToggle = document.getElementById('raftToggle'), elBody = document.getElementById('raftBody');
  const elOff = document.getElementById('raftOff'), elTag = document.getElementById('raftSeatTag');
  let folded = false;
  // mobile taps must land on the panel, never on the joystick / camera layer below it
  elSeats && elSeats.addEventListener('pointerdown', (e) => e.stopPropagation());
  elSeats && elSeats.addEventListener('click', (e) => e.stopPropagation());
  if (elToggle) elToggle.addEventListener('click', () => { folded = !folded; paintPanel(); });
  if (elOff) elOff.addEventListener('click', () => stepOff());
  if (elList) elList.addEventListener('click', (e) => {
    const b = e.target.closest('[data-seat]');
    if (b) switchSeat(Number(b.dataset.seat));
  });

  function paintPanel() {
    if (!elSeats) return;
    if (elToggle) elToggle.setAttribute('aria-expanded', folded ? 'false' : 'true');
    if (elBody) elBody.hidden = folded;
    if (elTag) elTag.textContent = folded ? `${seatsOf(riding).filter((s) => riding && riding.taken[s.id]).length}/2` : ''; // (unfolded, the seats show it)
    const nm = document.getElementById('raftName');
    if (nm && riding) nm.textContent = tt(BOATS[riding.kind].name);
  }

  function hud() {
    if (!elSeats) return;
    if (!riding) {
      if (!elSeats.hidden) { elSeats.hidden = true; hudKey = ''; }
      return;
    }
    const key = seatsOf(riding).map((s) => s.id + ':' + (riderName(riding, s) || '')).join('|') + ':' + seatId;
    if (key === hudKey && !elSeats.hidden) return;
    hudKey = key;
    elSeats.hidden = false;
    if (elList) elList.innerHTML = seatsOf(riding).map((s) => {
      const who = riderName(riding, s);
      const on = s.id === seatId;
      const seatName = tt('Seat {n}', { n: s.id + 1 });
      const label = esc(who === 'You' ? `${seatName} · ${tt('you')}` : who ? `${seatName} · ${who === 'A traveller' ? tt(who) : who}` : `${seatName} · ${tt('empty')}`); // (a rider's name is theirs to choose)
      const job = who || on ? tt(s.job) : tt('Tap to sit here');
      return `<li><button type="button" class="rs-seat${on ? ' on' : ''}${who && !on ? ' taken' : ''}" data-seat="${s.id}" aria-pressed="${on}">`
        + `<span class="dot"></span><span class="txt"><b>${label}</b><small>${esc(job)}</small></span></button></li>`;
    }).join('');
    paintPanel();
  }

  function riderName(r, s) {
    const by = r.taken[s.id];
    if (!by) return '';
    return by.kind === 'you' ? 'You' : by.name || 'A traveller';
  }

  /* ---------- building one ---------- */
  /** the best boat your level allows that your wood can pay for (else the best your level allows, to name it) */
  function bestKind() {
    const lvl = (progress.state && progress.state.lvl) || 1, wood = progress.count('wood');
    const open = BOAT_ORDER.filter((k) => lvl >= BOATS[k].lvl);
    return [...open].reverse().find((k) => wood >= BOATS[k].cost) || open[open.length - 1];
  }
  const launchSpot = (kind = bestKind()) => findLaunchSpot(P, depth, BOATS[kind]);

  /** start lashing a raft together; it is launched as the animation finishes (raft.busy until then) */
  function build() {
    if (riding) { progress.toast('Raft', tt('Step off first'), tt("You're already on a raft")); return null; }
    if (craft) return null; // already building
    if (work && work.busy) { progress.toast('Raft', tt('Your hands are full'), tt('Finish what you are making first')); return null; }
    let kind = bestKind();
    let spot = launchSpot(kind);
    while (!spot && kind !== 'raft') { kind = BOAT_ORDER[BOAT_ORDER.indexOf(kind) - 1]; spot = launchSpot(kind); } // too shallow for the bigger hull
    if (!spot) {
      progress.toast('Raft', tt('No water to launch on'), tt('Find a beach, river or sea within {n} m', { n: LAUNCH_REACH }));
      return null;
    }
    const cost = BOATS[kind].cost;
    const have = progress.count('wood');
    if (!progress.takeItem('wood', cost)) {
      progress.toast('Raft', tt('Not enough wood'), tt('{have} / {need} · chop trees for more', { have, need: cost }));
      return null;
    }
    onPickup && onPickup(`Wood −${cost}`);
    P.vx = P.vz = 0; // feet planted: craftStep turns the body toward the water
    craft = { t: 0, x: spot.x, z: spot.z, a: spot.a, d: spot.d, chip: 0.34, kind };
    // the lashing runs behind the work gauge; walking off gives the wood back
    if (work && work.start) {
      work.start({
        label: kind === 'raft' ? tt('Lashing the raft together') : tt('Building the {boat}', { boat: tt(BOATS[kind].name).toLowerCase() }),
        secs: CRAFT_TIME,
        done: () => { if (craft) launchCraft(); },
        onCancel: () => {
          craft = null;
          progress.addItem('wood', cost);
          progress.toast('Raft', tt('Raft left unfinished'), tt('Your {n} wood is back in your bag', { n: cost }));
        },
      });
      work.anchor(P.x, P.z);
    }
    hud();
    return null;
  }

  /** the logs are lashed: let it slide off the shallows */
  function launchCraft() {
    if (!craft) return null;
    const c = craft;
    craft = null;
    const r = makeRaft(c.x, c.z, c.a, c.kind || 'raft');
    rafts.push(r);
    const cw = Math.cos(c.a), sw = Math.sin(c.a);
    fx.splash(r.x, WATER_LEVEL + 0.14, r.z, 16);
    for (const lz of [0.9, -0.9]) fx.splash(r.x + lz * sw, WATER_LEVEL + 0.08, r.z + lz * cw, 6);
    progress.toast('Raft', tt('{boat} launched', { boat: tt(BOATS[r.kind].name) }), '');
    progress.gain(8);
    return r;
  }

  /** the building animation; returns the pose to show */
  function craftStep(dt) {
    craft.t += dt;
    const t = craft.t;
    // turn to face the water while the hands go down to the logs
    let d = craft.a - P.face;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    P.face += d * Math.min(1, dt * 9);
    // shavings off the chisel work, at the hands
    if (t > craft.chip) {
      craft.chip = t + 0.13;
      hero.hand('R', hR);
      fx.chips(hR.x, hR.y + 0.05, hR.z, 3, P.y + 0.04);
    }
    if (!work && t >= CRAFT_TIME) { launchCraft(); return null; } // without a gauge the old timer still runs
    return craftPose(t);
  }

  /* ---------- boarding, stepping off ---------- */
  const ghosts = new Set(), ghostById = new Map(); // other players' boats (you could climb into), by their peer id
  const alongMine = new Map(); // riders along on your own boat (their stand-ins) → when last seen there
  /** take over the boat you were riding along on (its driver stepped off): a boat of your own, in the same place */
  function adopt(g) {
    const nr = makeRaft(g.x, g.z, g.hdg, g.kind);
    nr.speed = g.speed || 0; nr.left = null;
    rafts.push(nr);
    nr.taken[seatId] = { kind: 'you' };
    riding = nr;
    nr.g.position.copy(g.g.position); nr.g.rotation.set(0, g.hdg, 0); nr.deckY = g.deckY;
    progress.toast('Raft', tt('The boat is yours now'), tt('Move to the front seat to drive'));
    hud();
  }
  let myId = () => null;
  function nearRaft() {
    let best = null, bd = Infinity;
    const reach = P.swim ? SWIM_BOARD_DIST : BOARD_DIST;
    for (const r of rafts) {
      const d = Math.hypot(r.x - P.x, r.z - P.z);
      if (d <= reach && d < bd && freeSeat(r)) { bd = d; best = r; }
    }
    // someone else's boat with a seat free: ride along (only with its driver at the helm / oars)
    const now = performance.now();
    for (const e of ghosts) {
      if (e.st.id !== 0 || now - e.t > 1500 || !e.r.g.visible) continue;
      const d = Math.hypot(e.r.x - P.x, e.r.z - P.z);
      if (d <= reach + 0.6 && d < bd && freeSeat(e.r)) { bd = d; best = e.r; }
    }
    return best;
  }
  /** your place on a boat: on your seat, at its deck, going its way */
  function sitOn(r) {
    const seat = seatsOf(r).find((s) => s.id === seatId) || seatsOf(r)[0];
    const w = seatWorld(r, seat.lz);
    P.x = w.x; P.z = w.z; P.y = r.deckY;
    P.vx = Math.sin(r.hdg) * r.speed; P.vz = Math.cos(r.hdg) * r.speed;
    P.face = r.hdg; P.swim = false; P.grounded = true; P.vy = 0;
  }

  function board(r = nearRaft()) {
    if (!r || riding) return false;
    const seat = freeSeat(r);
    if (!seat) return false;
    r.taken[seat.id] = { kind: 'you' };
    riding = r; seatId = seat.id;
    r.sx = r.sz = undefined; // (a boat you ride along on: picked up from where its driver is)
    r.left = null; // aboard again: it stays
    P.riding = true;
    P.swim = false; P.grounded = true; P.vy = 0;
    P.face = r.hdg;
    const w = seatWorld(r, seat.lz);
    P.x = w.x; P.z = w.z; P.y = r.deckY;
    P.vx = Math.sin(r.hdg) * r.speed; P.vz = Math.cos(r.hdg) * r.speed;
    fx.splash(w.x, WATER_LEVEL + 0.18, w.z, 5);
    if (r.remote) progress.toast('Raft', tt('Riding along'), tt('They drive · step off any time'));
    else progress.toast('Raft', tt(seat.id === 0 ? 'Aboard' : 'Aboard · bow seat'), '');
    hud();
    return true;
  }

  /** change seats aboard the same raft (the rower's oar comes with Seat 1) */
  function switchSeat(id) {
    if (!riding || id === seatId || riding.remote) return false;
    const s = seatsOf(riding).find((x) => x.id === id);
    if (!s) return false;
    if (riding.taken[id]) {
      progress.toast('Raft', tt('That seat is taken'), tt('{name} is sitting there', { name: riderName(riding, s) }));
      return false;
    }
    riding.taken[seatId] = null;
    riding.taken[id] = { kind: 'you' };
    seatId = id;
    const w = seatWorld(riding, s.lz);
    P.x = w.x; P.z = w.z; P.y = riding.deckY;
    P.vx = P.vz = 0; P.swim = false; P.grounded = true; P.vy = 0; P.face = riding.hdg;
    fx.splash(w.x, WATER_LEVEL + 0.12, w.z, 3);
    hud();
    return true;
  }

  /** nearest shore deep enough to stand on, clear of the hull */
  function landingNear(cx, cz) {
    for (let rad = 1.9; rad <= 4.2; rad += 0.4) {
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        const x = cx + Math.sin(a) * rad, z = cz + Math.cos(a) * rad;
        if (sample(x, z).h > -0.35) return { x, z };
      }
    }
    return null;
  }

  function stepOff() {
    const r = riding;
    if (!r) return false;
    r.taken[seatId] = null;
    riding = null; P.riding = false;
    if (!r.remote) r.left = 0; // your own: the clock starts, a minute, then it drifts off
    // someone still riding along: it's theirs now (their screen keeps it, under them), not left behind on yours too
    const t = performance.now();
    if (!r.remote && [...alongMine.values()].some((at) => t - at < 1500)) {
      const i = rafts.indexOf(r); if (i >= 0) rafts.splice(i, 1);
      scene.remove(r.g);
    }
    const land = landingNear(r.x, r.z);
    if (land) {
      const s = sample(land.x, land.z);
      P.x = land.x; P.z = land.z; P.y = s.h;
      P.swim = false; P.grounded = true; P.vy = 0; P.vx = P.vz = 0;
      progress.toast('Raft', tt('Ashore'), r.remote ? '' : tt('The raft waits a minute, then drifts away'));
    } else {
      const c = Math.cos(r.hdg), s = Math.sin(r.hdg);
      const hw = BOATS[r.kind].halfW;
      P.x = r.x + c * (hw + 0.55); P.z = r.z - s * (hw + 0.55);
      const h = sample(P.x, P.z).h;
      P.y = Math.max(h, SWIM_Y);
      P.swim = h < SWIM_DEPTH; P.grounded = true; P.vy = 0; P.vx = P.vz = 0;
      progress.toast('Raft', tt('Over the side'), tt('No place to land here · swim for it'));
    }
    hud();
    return true;
  }

  let shoalT = 0, shoalAt = -1e9; // seconds spent pushing into the shallows, and when we last said so
  // the current under a great falls (wonders.js fallsCurrent) takes a boat along, ridden or left there, and brings its
  // bow round a little to lie with it when nobody is steering
  const flow = [0, 0];
  function carry(r, dt) {
    if (r.sinking || (r === riding && r.remote)) return; // (on someone else's boat: theirs to be carried)
    if (fallsCurrent(r.x, r.z, flow) !== 2) return;
    const v = Math.hypot(flow[0], flow[1]);
    if (v < (r === riding ? 0.05 : 1.4)) return; // (left lying by the bank, out of the rush, it stays there for you)
    const free = (x, z) => hullAfloat(x, z, r.hdg, depth, BOATS[r.kind]);
    const dx = flow[0] * dt, dz = flow[1] * dt;
    if (free(r.x + dx, r.z + dz)) { r.x += dx; r.z += dz; } else if (free(r.x + dx, r.z)) r.x += dx; else if (free(r.x, r.z + dz)) r.z += dz;
    if (Math.abs(r.speed) < 0.6) { const d = Math.atan2(flow[0], flow[1]) - r.hdg, a = Math.atan2(Math.sin(d), Math.cos(d)); r.hdg += Math.max(-0.35, Math.min(0.35, a)) * Math.min(1, v / 3) * dt; }
  }
  const clearWater = (x, z, hdg) => hullAfloat(x, z, hdg, depth, BOATS[riding ? riding.kind : 'raft']);

  /** the boat's water under way (wake.js): the wake on the water, the curl off the hull, spray (the raft's comes with its oar) */
  function boatWake(dt) {
    const r = riding;
    if (!r || r.kind === 'raft') return;
    const K = BOATS[r.kind];
    wake.emit({ x: r.x, z: r.z, hdg: r.hdg, speed: r.speed, halfL: K.halfL, halfW: K.halfW, top: K.speed, turn: r.turn, motor: r.kind === 'motor', hull: K.hull }, dt, r);
  }

  return {
    /** a stand-in for another player's boat (md 'b:<kind>:<seat>'): drawn under them, sailed by them. You can climb
     *  into its free seat and ride along (they drive). A rider along on someone's boat sends 'b:<kind>:<seat>:p':
     *  drawn sitting, with no hull of their own (the driver's is the boat) */
    ghost(kind, seat = 0, driver = null, id = null) {
      if (!BOATS[kind]) return null;
      const passenger = !!driver;
      const r = makeRaft(0, 0, 0, kind);
      const st = seatsOf(r).find((q) => q.id === seat) || seatsOf(r)[0];
      const entry = { r, st, kind, t: 0, id, q: null };
      r.remote = entry; r.taken[st.id] = { kind: 'other' };
      if (passenger) r.g.visible = false; else { ghosts.add(entry); if (id) ghostById.set(id, entry); }
      const pin = (PP, b, lz) => { const w = seatWorld(b, lz); PP.x = w.x; PP.z = w.z; PP.y = b.deckY; PP.face = b.hdg; };
      return {
        place(q, dt, PP) {
          const now = performance.now();
          entry.t = now; entry.q = q;
          // along on someone's boat: sat on it where that boat is drawn this frame (theirs as you see it, or yours)
          if (passenger) {
            const mine = riding && !riding.remote && driver === myId() ? riding : null;
            if (driver === myId()) alongMine.set(entry, now); else alongMine.delete(entry);
            const on = mine || (ghostById.get(driver) || {}).r;
            if (on && PP && on.deckY !== undefined) pin(PP, on, st.lz);
            return kind === 'raft' ? GUIDE : seatPose(now);
          }
          // the boat you're riding along on is moved by raft.update with you on it (hull, you and its driver all in
          // the same frame's place): here it only notes where they are
          if (riding === r) { if (PP && r.deckY !== undefined) pin(PP, r, st.lz); }
          else {
            r.hdg = q.f; r.speed = q.v || 0;
            // they sit on a seat: the boat's middle is back (or ahead) along its heading from them
            r.x = q.x - Math.sin(q.f) * st.lz; r.z = q.z - Math.cos(q.f) * st.lz;
            r.g.position.set(r.x, WATER_LEVEL + wave(now, r.seed), r.z);
            r.g.rotation.set(0, q.f, 0);
            r.deckY = r.g.position.y + BOATS[kind].deck;
          }
          if (kind !== 'raft') { const K = BOATS[kind]; wake.emit({ x: r.x, z: r.z, hdg: q.f, speed: q.v || 0, halfL: K.halfL, halfW: K.halfW, top: K.speed, turn: 0, motor: kind === 'motor', hull: K.hull }, dt, r); }
          const effort = Math.min(1, q.v / 2);
          r.u = (r.u + dt * (0.45 + q.v * 0.12) * (effort > 0.05 ? 1 : 0)) % 1;
          for (const o of r.oars) o.pivot.rotation.set(0, o.side * Math.sin(r.u * Math.PI * 2) * 0.55 * (0.25 + 0.75 * effort), 0);
          if (kind === 'rowboat' && st.id === 0) return oarsPose(r.u, effort);
          if (kind === 'motor' && st.id === 0) return helmPose(now, 0);
          if (kind !== 'raft') return seatPose(now);
          return GUIDE; // a raft's rower without the oar in hand: sitting, watching the water
        },
        show(on) { r.g.visible = on && !passenger; },
        // the driver got off (or left): the boat is yours now, where it is, you still in your seat
        dispose() { if (riding === r) adopt(r); alongMine.delete(entry); ghosts.delete(entry); if (id && ghostById.get(id) === entry) ghostById.delete(id); scene.remove(r.g); },
      };
    },
    get aboard() { return !!riding; },
    /** (round the ring of the blossom hills: vehicles.js shift) */
    shift(dx, dz) { if (riding) { riding.x += dx; riding.z += dz; riding.g.position.x += dx; riding.g.position.z += dz; } },
    /** who you are on the shared world (net's peer id), to know a rider along on your own boat */
    setMe(fn) { myId = fn; },
    /** lying still on the water (you can fish from it) */
    get still() { return !!riding && Math.abs(riding.speed) < 0.35; },
    /** hands on a rod: the raft's paddle is laid down */
    handsBusy: false,
    get raft() { return riding; },
    get busy() { return !!craft; },
    get seat() { return seatId; },
    all: rafts, // every raft afloat (shared world, checks)
    /** seats of a raft: [{ id, role, job, rider }], for the shared world */
    seatsOf(r = riding) {
      if (!r) return [];
      return seatsOf(r).map((s) => ({ id: s.id, role: s.role, job: s.job, rider: riderName(r, s) || null }));
    },
    /** seat a remote traveller or bot on a raft (not called yet; see feat/social) */
    setSeat(r, id, who) { if (r && seatsOf(r).some((s) => s.id === id)) r.taken[id] = who || { kind: 'other' }; hud(); },
    clearSeat(r, id) { if (r) { r.taken[id] = null; hud(); } },
    /** where a seat is in the world right now: { x, y, z, hdg } (a bot riding along stands there) */
    seatPos(r, id) {
      const s = seatsOf(r).find((q) => q.id === id) || seatsOf(r)[1];
      const w = seatWorld(r, s.lz);
      return { x: w.x, y: r.deckY, z: w.z, hdg: r.hdg };
    },
    /** the bow rider's pose: a hand on the line, watching the water ahead */
    bowPose(now, r = riding) {
      if (r && r.kind !== 'raft') return seatPose(now);
      const sway = Math.sin(now * 0.0013) * 0.05;
      return { ...GUIDE, twist: GUIDE.twist + sway, lean: GUIDE.lean + sway * 0.4, headX: GUIDE.headX + sway * 0.6 };
    },
    /** solid hulls to walk into: [{ x, z, r }] in world space (physics) */
    colliders() {
      const out = [];
      for (const r of rafts) {
        if (r === riding) continue;
        const c = Math.cos(r.hdg), s = Math.sin(r.hdg);
        for (const [lx, lz, rad] of BOATS[r.kind].hull) out.push({ x: r.x + lx * c + lz * s, z: r.z - lx * s + lz * c, r: rad });
      }
      return out;
    },
    get cost() { return BOATS[bestKind()].cost; },
    /** the boat building would make now: 'raft' | 'rowboat' | 'motor' */
    get kind() { return bestKind(); },
    canBuild() { return !craft && !riding && progress.count('wood') >= BOATS[bestKind()].cost && !!launchSpot(); },
    /** the spot a raft would go to right now, for the UI (null if none) */
    launchSpot,
    build, board, stepOff, nearRaft, switchSeat,

    /** move the hero (and every raft's bob) — returns the rowing pose while aboard */
    update(dt, now, wish) {
      wake.update(dt);
      // a raft left behind waits a minute, then slips under with a splash and is gone
      for (let i = rafts.length - 1; i >= 0; i--) {
        const r = rafts[i];
        if (r === riding || r.left === null || r.left === undefined) continue;
        if (Object.values(r.taken).some(Boolean)) { r.left = 0; continue; } // someone else is still aboard
        r.left += dt;
        if (r.left >= LEFT_FOR && !r.sinking) { r.sinking = true; fx.splash(r.x, WATER_LEVEL + 0.1, r.z, 10); }
        if (r.left >= LEFT_FOR + SINK_SECS) { scene.remove(r.g); rafts.splice(i, 1); }
      }
      for (const r of rafts) {
        carry(r, dt);
        if (r !== riding) { r.speed += (0 - r.speed) * Math.min(1, dt * 3); r.turn *= 0.9; }
        const K = BOATS[r.kind];
        const tr = Math.min(1, Math.abs(r.speed) / K.speed);
        r.pitch += ((-0.02 - 0.05 * tr + Math.sin(now * 0.0011 + r.seed) * 0.012) - r.pitch) * Math.min(1, dt * 3);
        r.roll += ((-r.turn * 0.04) - r.roll) * Math.min(1, dt * 3);
        const under = r.sinking ? Math.min(1, (r.left - LEFT_FOR) / SINK_SECS) : 0;
        r.g.position.set(r.x, WATER_LEVEL + wave(now, r.seed) - under * under * 0.9, r.z);
        r.g.rotation.set(r.pitch, r.hdg, r.roll);
        r.deckY = r.g.position.y + K.deck;
      }
      if (craft) return craftStep(dt);
      if (!riding) { oar.visible = false; hud(); return null; }
      const r = riding;
      // riding along on someone else's boat: they drive it; you sit (and get off if it's gone)
      if (r.remote) {
        const e = r.remote, q = e.q;
        if (!q || performance.now() - e.t > 2500) { stepOff(); return null; }
        // the hull goes where its driver is (as last heard, smoothed: no surging fore and aft), and you with it
        const tx = q.x - Math.sin(q.f) * e.st.lz, tz = q.z - Math.cos(q.f) * e.st.lz;
        if (r.sx === undefined || Math.hypot(tx - r.sx, tz - r.sz) > 6) { r.sx = tx; r.sz = tz; }
        r.speed = q.v || 0;
        let dh = q.f - r.hdg; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        r.hdg += dh * Math.min(1, dt * 8);
        r.sx += Math.sin(r.hdg) * r.speed * dt; r.sz += Math.cos(r.hdg) * r.speed * dt; // carried on its way…
        const pull = Math.min(1, dt * 3); r.sx += (tx - r.sx) * pull; r.sz += (tz - r.sz) * pull; // …and eased onto where it is
        r.x = r.sx; r.z = r.sz;
        r.g.position.set(r.x, WATER_LEVEL + wave(now, r.seed), r.z); r.g.rotation.set(0, r.hdg, 0);
        r.deckY = r.g.position.y + BOATS[r.kind].deck;
        sitOn(r); hud();
        if (r.kind === 'motor') sfx.loop('boatMotor', 0.35 + 0.65 * Math.min(1, Math.abs(r.speed) / BOATS.motor.speed), 0.85);
        return r.kind === 'raft' ? GUIDE : seatPose(now);
      }
      // only the front seat (helm, oars) drives: from the other you ride along and the boat drifts to a stop
      if (seatId !== 0) wish = null;

      // steer toward where the stick points (camera-relative, like walking) and pull
      if (wish && wish.mag > 0.08) {
        const want = Math.atan2(wish.x, wish.z);
        let d = want - r.hdg;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const step = Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, d)) * (0.4 + 0.6 * Math.min(1, Math.abs(r.speed) / 2));
        r.hdg += step;
        r.turn = step / Math.max(dt, 1e-4);
        const pull = Math.max(0, Math.cos(Math.min(Math.PI, Math.abs(d)))); // full thrust when pointed the right way
        if (r.kind === 'raft' && !!r.sail !== !!sail()) { if (r.sail) { r.g.remove(r.sail); r.sail = null; } else { r.sail = makeProp('mysail'); r.sail.position.set(0, DECK - 0.02, 0.98); r.g.add(r.sail); } }
        const target = (r.kind === 'raft' && sail() ? sail() : BOATS[r.kind].speed) * wish.mag * (0.35 + 0.65 * pull);
        r.speed += (target - r.speed) * Math.min(1, dt * BOATS[r.kind].accel);
      } else {
        r.speed += (0 - r.speed) * Math.min(1, dt * DRAG);
        r.turn *= 0.9;
      }

      // row only where the hull still floats; a bank stops you with a small nudge back,
      // and the bow sliding along a shallow edge keeps you moving instead of dead in the water
      if (Math.abs(r.speed) > 0.02) {
        const sx = Math.sin(r.hdg) * r.speed * dt, sz = Math.cos(r.hdg) * r.speed * dt;
        const nx = r.x + sx, nz = r.z + sz;
        let grounded = true;
        if (clearWater(nx, nz, r.hdg)) { r.x = nx; r.z = nz; grounded = false; }
        else if (clearWater(r.x + sx, r.z, r.hdg)) { r.x += sx; r.speed *= 0.85; }
        else if (clearWater(r.x, r.z + sz, r.hdg)) { r.z += sz; r.speed *= 0.85; }
        else { r.speed *= -0.15; r.turn = 0; }
        // still pushing on into the shallows: say so (once in a while, not every bump)
        shoalT = grounded && wish && wish.mag > 0.3 ? shoalT + dt : Math.max(0, shoalT - dt * 0.5);
      } else if (!(wish && wish.mag > 0.3)) shoalT = Math.max(0, shoalT - dt * 0.5);
      if (shoalT > 0.9 && now - shoalAt > 7000) {
        shoalAt = now; shoalT = 0;
        progress.toast('Raft', tt('The water is too shallow'), r.kind === 'raft' ? tt('Turn back toward deeper water')
          : tt('The {boat} needs deeper water · turn back out', { boat: tt(BOATS[r.kind].name) }));
      }

      // knocked by another boat or a hovercraft (bumps.js): thrown back across the water, spinning a little
      if (r.kx || r.kz || r.kspin) {
        const nx = r.x + (r.kx || 0) * dt, nz = r.z + (r.kz || 0) * dt;
        if (clearWater(nx, nz, r.hdg)) { r.x = nx; r.z = nz; } else { r.kx = 0; r.kz = 0; }
        r.hdg += (r.kspin || 0) * dt;
        const k = Math.exp(-2.4 * dt); r.kx = (r.kx || 0) * k; r.kz = (r.kz || 0) * k; r.kspin = (r.kspin || 0) * Math.exp(-3 * dt);
        if (Math.hypot(r.kx, r.kz) < 0.05 && Math.abs(r.kspin) < 0.05) r.kx = r.kz = r.kspin = 0;
      }

      // the hull where it is now: it was set above from last frame's place, and the hero is about to sit at this
      // frame's (the boat would trail them by a frame's run — a jitter fore and aft at speed)
      r.g.position.set(r.x, WATER_LEVEL + wave(now, r.seed), r.z);
      r.g.rotation.set(r.pitch, r.hdg, r.roll);
      r.deckY = r.g.position.y + BOATS[r.kind].deck;

      // the stroke keeps its own rhythm, quicker the harder you pull; at rest it
      // eases back to the phase where the blade is carried clear of the water
      const effort = Math.min(1, Math.abs(r.speed) / BOATS[r.kind].speed);
      const u0 = r.u;
      if (effort > 0.05) r.u = (r.u + dt * (0.42 + 0.7 * effort)) % 1;
      // sound: the motor's hum, or the blade going in at the catch of each stroke
      if (r.kind === 'motor') sfx.loop('boatMotor', 0.35 + 0.65 * effort, 0.85 + 0.4 * effort);
      else if (effort > 0.12 && u0 < 0.1 && r.u >= 0.1) sfx.play('row', { vol: 0.45 + 0.55 * effort, rate: r.kind === 'rowboat' ? 1.05 : 1 });
      else {
        let d = 0.72 - r.u;
        d -= Math.round(d);
        r.u = (r.u + d * Math.min(1, dt * 2.2) + 1) % 1;
      }

      // the hero rides on their seat
      const seat = seatsOf(r).find((s) => s.id === seatId) || seatsOf(r)[0];
      const w = seatWorld(r, seat.lz);
      P.x = w.x; P.z = w.z; P.y = r.deckY;
      P.vx = Math.sin(r.hdg) * r.speed; P.vz = Math.cos(r.hdg) * r.speed;
      P.face = r.hdg; P.swim = false; P.grounded = true; P.vy = 0;
      hud();
      // the rowboat's two oars sweep on their rowlocks in time with the stroke
      for (const o of r.oars) {
        const sweep = Math.sin(r.u * Math.PI * 2) * 0.55 * (0.25 + 0.75 * effort);
        const lift = Math.max(0, Math.cos(r.u * Math.PI * 2)) * 0.18 * effort; // blades out of the water on the way back
        o.pivot.rotation.set(0, o.side * sweep, -o.side * lift);
      }
      if (r.kind === 'rowboat' && seatId === 0) return oarsPose(r.u, effort);
      if (r.kind === 'motor' && seatId === 0) return helmPose(now, r.turn);
      if (r.kind !== 'raft') return seatPose(now);
      if (seatId !== 0) { // the bow seat watches the water; no oar in those hands
        const sway = Math.sin(now * 0.0013) * 0.05;
        return { ...GUIDE, twist: GUIDE.twist + sway, lean: GUIDE.lean + sway * 0.4, headX: GUIDE.headX + sway * 0.6 };
      }
      return rowPose(r.u, effort);
    },

    /** after the hero has been posed: draw the shaft through those hands, and set the blade to the water */
    postUpdate(now, dt) {
      if (!riding || seatId !== 0 || riding.kind !== 'raft' || this.handsBusy) { oar.visible = false; boatWake(dt); return; }
      const r = riding;
      hero.hand('L', hL); hero.hand('R', hR);
      grip.addVectors(hL, hR).multiplyScalar(0.5);
      dir.subVectors(hR, hL); // from the upper hand down the shaft
      const span = dir.length() || 1;
      dir.multiplyScalar(1 / span);
      if (dir.y > -0.18) { dir.y = -0.18; dir.normalize(); } // the blade always hangs below the hands
      oar.visible = true;
      oar.position.copy(grip);
      qOar.setFromUnitVectors(DOWN, dir); // oar local −y → down the shaft
      // roll the shaft so the paddle's flat face lies across the stroke, and feather it on the way forward
      fore.set(Math.sin(r.hdg), 0, Math.cos(r.hdg));
      xNow.copy(axis).applyQuaternion(qOar);
      fore.addScaledVector(dir, -fore.dot(dir)).normalize();
      xNow.addScaledVector(dir, -xNow.dot(dir)).normalize();
      const spread = Math.atan2(roll.crossVectors(xNow, fore).dot(dir), xNow.dot(fore));
      const lift = clamp01((r.u - 0.5) / 0.14) * clamp01((0.95 - r.u) / 0.2); // blade out of the water
      qRoll.setFromAxisAngle(dir, spread + lift * 1.15); // feather while it swings forward
      oar.quaternion.copy(qRoll).multiply(qOar);
      oar.updateMatrixWorld(true);

      // the blade bites: spray where it meets the water, and a bow wave under way
      const effort = Math.min(1, Math.abs(r.speed) / SPEED);
      tip.set(0, -OAR_BLADE, 0);
      oar.localToWorld(tip);
      const wet = tip.y < WATER_LEVEL + 0.05;
      if (wet && effort > 0.18 && r.u > 0.08 && r.u < 0.5) {
        if (Math.random() < dt * 26) fx.splash(tip.x, WATER_LEVEL + 0.04, tip.z, 2);
      }
      wakeT -= dt;
      if (wakeT <= 0 && Math.abs(r.speed) > 2.6) {
        wakeT = 0.35;
        const bx = r.x + Math.sin(r.hdg) * (BOATS[r.kind].halfL + 0.15), bz = r.z + Math.cos(r.hdg) * (BOATS[r.kind].halfL + 0.15);
        fx.splash(bx, WATER_LEVEL + 0.05, bz, 2);
      }
    },
  };
}
