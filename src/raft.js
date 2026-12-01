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

import { t as tt } from './i18n.js';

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
function hullAfloat(x, z, hdg, depth) {
  const c = Math.cos(hdg), s = Math.sin(hdg);
  for (const [lx, lz] of [[0, HALF_L * 0.85], [0, 0], [0, -HALF_L * 0.55]]) {
    if (depth(x + lx * c + lz * s, z - lx * s + lz * c) < MIN_DEPTH - 0.25) return false;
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
export function findLaunchSpot(P, depth) {
  if (P.riding) return null;
  if (!P.swim && !P.grounded) return null; // mid-jump: no footing to push from
  if (!P.swim && depth(P.x, P.z) < -12) return null; // well up a cliff, not at the water

  const search = (minDepth) => {
    const valid = (x, z, a) => depth(x, z) > minDepth && hullAfloat(x, z, a, depth);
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
  const spot = search(LAUNCH_DEPTH) || search(MIN_DEPTH - 0.25 + 0.02);
  if (!spot) return null;

  // shove it off the shallows: step out along the heading while the water deepens
  const sx = Math.sin(spot.a), sz = Math.cos(spot.a);
  if (depth(spot.x, spot.z) < MIN_DEPTH) {
    for (let k = 0.5; k <= 2.001; k += 0.5) {
      const x = spot.x + sx * k, z = spot.z + sz * k;
      if (depth(x, z) >= MIN_DEPTH && hullAfloat(x, z, spot.a, depth)) {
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

export function createRafts({ scene, P, hero, progress, fx, onPickup, work = null }) {
  const rafts = [];
  let riding = null, seatId = 0;
  let wakeT = 0, hudKey = '';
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

  const depth = (x, z) => -sample(x, z).h; // metres of water under (x,z)
  const wave = (now, seed) => Math.sin(now * 0.0015 + seed) * 0.045 + Math.sin(now * 0.0031 + seed * 2.3) * 0.018;

  function makeRaft(x, z, hdg) {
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
      g, x, z, hdg, speed: 0, turn: 0, pitch: 0, roll: 0,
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
  const freeSeat = (r) => SEATS.find((s) => !r.taken[s.id]);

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
    if (elTag) elTag.textContent = folded ? `${SEATS.filter((s) => riding && riding.taken[s.id]).length} / 2` : tt('2 seats');
  }

  function hud() {
    if (!elSeats) return;
    if (!riding) {
      if (!elSeats.hidden) { elSeats.hidden = true; hudKey = ''; }
      return;
    }
    const key = SEATS.map((s) => s.id + ':' + (riderName(riding, s) || '')).join('|') + ':' + seatId;
    if (key === hudKey && !elSeats.hidden) return;
    hudKey = key;
    elSeats.hidden = false;
    if (elList) elList.innerHTML = SEATS.map((s) => {
      const who = riderName(riding, s);
      const on = s.id === seatId;
      const seatName = tt('Seat {n}', { n: s.id + 1 });
      const label = who === 'You' ? `${seatName} · ${tt('you')}` : who ? `${seatName} · ${who === 'A traveller' ? tt(who) : who}` : `${seatName} · ${tt('empty')}`;
      const job = who || on ? tt(s.job) : tt('Tap to sit here');
      return `<li><button type="button" class="rs-seat${on ? ' on' : ''}${who && !on ? ' taken' : ''}" data-seat="${s.id}" aria-pressed="${on}">`
        + `<span class="dot"></span><span class="txt"><b>${label}</b><small>${job}</small></span></button></li>`;
    }).join('');
    paintPanel();
  }

  function riderName(r, s) {
    const by = r.taken[s.id];
    if (!by) return '';
    return by.kind === 'you' ? 'You' : by.name || 'A traveller';
  }

  /* ---------- building one ---------- */
  const launchSpot = () => findLaunchSpot(P, depth);

  /** start lashing a raft together; it is launched as the animation finishes (raft.busy until then) */
  function build() {
    if (riding) { progress.toast('Raft', tt('Step off first'), tt("You're already on a raft")); return null; }
    if (craft) return null; // already building
    if (work && work.busy) { progress.toast('Raft', tt('Your hands are full'), tt('Finish what you are making first')); return null; }
    const spot = launchSpot();
    if (!spot) {
      progress.toast('Raft', tt('No water to launch on'), tt('Find a beach, river or sea within {n} m', { n: LAUNCH_REACH }));
      return null;
    }
    const have = progress.count('wood');
    if (!progress.takeItem('wood', RAFT_COST)) {
      progress.toast('Raft', tt('Not enough wood'), tt('{have} / {need} · chop trees for more', { have, need: RAFT_COST }));
      return null;
    }
    onPickup && onPickup(`Wood −${RAFT_COST}`);
    P.vx = P.vz = 0; // feet planted: craftStep turns the body toward the water
    craft = { t: 0, x: spot.x, z: spot.z, a: spot.a, d: spot.d, chip: 0.34 };
    // the lashing runs behind the work gauge; walking off gives the wood back
    if (work && work.start) {
      work.start({
        label: tt('Lashing the raft together'),
        secs: CRAFT_TIME,
        done: () => { if (craft) launchCraft(); },
        onCancel: () => {
          craft = null;
          progress.addItem('wood', RAFT_COST);
          progress.toast('Raft', tt('Raft left unfinished'), tt('Your {n} wood is back in your bag', { n: RAFT_COST }));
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
    const r = makeRaft(c.x, c.z, c.a);
    rafts.push(r);
    const cw = Math.cos(c.a), sw = Math.sin(c.a);
    fx.splash(r.x, WATER_LEVEL + 0.14, r.z, 16);
    for (const lz of [0.9, -0.9]) fx.splash(r.x + lz * sw, WATER_LEVEL + 0.08, r.z + lz * cw, 6);
    progress.toast('Raft', tt('Raft launched'), '');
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
  function nearRaft() {
    let best = null, bd = Infinity;
    const reach = P.swim ? SWIM_BOARD_DIST : BOARD_DIST;
    for (const r of rafts) {
      const d = Math.hypot(r.x - P.x, r.z - P.z);
      if (d <= reach && d < bd && freeSeat(r)) { bd = d; best = r; }
    }
    return best;
  }

  function board(r = nearRaft()) {
    if (!r || riding) return false;
    const seat = freeSeat(r);
    if (!seat) return false;
    r.taken[seat.id] = { kind: 'you' };
    riding = r; seatId = seat.id;
    r.left = null; // aboard again: it stays
    P.riding = true;
    P.swim = false; P.grounded = true; P.vy = 0;
    P.face = r.hdg;
    const w = seatWorld(r, seat.lz);
    P.x = w.x; P.z = w.z; P.y = r.deckY;
    P.vx = Math.sin(r.hdg) * r.speed; P.vz = Math.cos(r.hdg) * r.speed;
    fx.splash(w.x, WATER_LEVEL + 0.18, w.z, 5);
    progress.toast('Raft', tt(seat.id === 0 ? 'Aboard' : 'Aboard · bow seat'),
      '');
    hud();
    return true;
  }

  /** change seats aboard the same raft (the rower's oar comes with Seat 1) */
  function switchSeat(id) {
    if (!riding || id === seatId) return false;
    const s = SEATS.find((x) => x.id === id);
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
    r.left = 0; // the clock starts: a minute, then it drifts off
    const land = landingNear(r.x, r.z);
    if (land) {
      const s = sample(land.x, land.z);
      P.x = land.x; P.z = land.z; P.y = s.h;
      P.swim = false; P.grounded = true; P.vy = 0; P.vx = P.vz = 0;
      progress.toast('Raft', tt('Ashore'), tt('The raft waits a minute, then drifts away'));
    } else {
      const c = Math.cos(r.hdg), s = Math.sin(r.hdg);
      P.x = r.x + c * (HALF_W + 0.55); P.z = r.z - s * (HALF_W + 0.55);
      const h = sample(P.x, P.z).h;
      P.y = Math.max(h, SWIM_Y);
      P.swim = h < SWIM_DEPTH; P.grounded = true; P.vy = 0; P.vx = P.vz = 0;
      progress.toast('Raft', tt('Over the side'), tt('No place to land here · swim for it'));
    }
    hud();
    return true;
  }

  const clearWater = (x, z, hdg) => hullAfloat(x, z, hdg, depth);

  return {
    get aboard() { return !!riding; },
    get raft() { return riding; },
    get busy() { return !!craft; },
    get seat() { return seatId; },
    all: rafts, // every raft afloat (shared world, checks)
    /** seats of a raft: [{ id, role, job, rider }], for the shared world */
    seatsOf(r = riding) {
      if (!r) return [];
      return SEATS.map((s) => ({ id: s.id, role: s.role, job: s.job, rider: riderName(r, s) || null }));
    },
    /** seat a remote traveller or bot on a raft (not called yet; see feat/social) */
    setSeat(r, id, who) { if (r && SEATS.some((s) => s.id === id)) r.taken[id] = who || { kind: 'other' }; hud(); },
    clearSeat(r, id) { if (r) { r.taken[id] = null; hud(); } },
    /** where a seat is in the world right now: { x, y, z, hdg } (a bot riding along stands there) */
    seatPos(r, id) {
      const s = SEATS.find((q) => q.id === id) || SEATS[1];
      const w = seatWorld(r, s.lz);
      return { x: w.x, y: r.deckY, z: w.z, hdg: r.hdg };
    },
    /** the bow rider's pose: a hand on the line, watching the water ahead */
    bowPose(now) {
      const sway = Math.sin(now * 0.0013) * 0.05;
      return { ...GUIDE, twist: GUIDE.twist + sway, lean: GUIDE.lean + sway * 0.4, headX: GUIDE.headX + sway * 0.6 };
    },
    /** solid hulls to walk into: [{ x, z, r }] in world space (physics) */
    colliders() {
      const out = [];
      for (const r of rafts) {
        if (r === riding) continue;
        const c = Math.cos(r.hdg), s = Math.sin(r.hdg);
        for (const [lx, lz, rad] of HULL) out.push({ x: r.x + lx * c + lz * s, z: r.z - lx * s + lz * c, r: rad });
      }
      return out;
    },
    get cost() { return RAFT_COST; },
    canBuild() { return !craft && !riding && progress.count('wood') >= RAFT_COST && !!launchSpot(); },
    /** the spot a raft would go to right now, for the UI (null if none) */
    launchSpot,
    build, board, stepOff, nearRaft, switchSeat,

    /** move the hero (and every raft's bob) — returns the rowing pose while aboard */
    update(dt, now, wish) {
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
        if (r !== riding) { r.speed += (0 - r.speed) * Math.min(1, dt * 3); r.turn *= 0.9; }
        const tr = Math.min(1, Math.abs(r.speed) / SPEED);
        r.pitch += ((-0.02 - 0.05 * tr + Math.sin(now * 0.0011 + r.seed) * 0.012) - r.pitch) * Math.min(1, dt * 3);
        r.roll += ((-r.turn * 0.04) - r.roll) * Math.min(1, dt * 3);
        const under = r.sinking ? Math.min(1, (r.left - LEFT_FOR) / SINK_SECS) : 0;
        r.g.position.set(r.x, WATER_LEVEL + wave(now, r.seed) - under * under * 0.9, r.z);
        r.g.rotation.set(r.pitch, r.hdg, r.roll);
        r.deckY = r.g.position.y + DECK;
      }
      if (craft) return craftStep(dt);
      if (!riding) { oar.visible = false; hud(); return null; }
      const r = riding;

      // steer toward where the stick points (camera-relative, like walking) and pull
      if (wish && wish.mag > 0.08) {
        const want = Math.atan2(wish.x, wish.z);
        let d = want - r.hdg;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const step = Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, d)) * (0.4 + 0.6 * Math.min(1, Math.abs(r.speed) / 2));
        r.hdg += step;
        r.turn = step / Math.max(dt, 1e-4);
        const pull = Math.max(0, Math.cos(Math.min(Math.PI, Math.abs(d)))); // full thrust when pointed the right way
        const target = SPEED * wish.mag * (0.35 + 0.65 * pull);
        r.speed += (target - r.speed) * Math.min(1, dt * ACCEL);
      } else {
        r.speed += (0 - r.speed) * Math.min(1, dt * DRAG);
        r.turn *= 0.9;
      }

      // row only where the hull still floats; a bank stops you with a small nudge back,
      // and the bow sliding along a shallow edge keeps you moving instead of dead in the water
      if (Math.abs(r.speed) > 0.02) {
        const sx = Math.sin(r.hdg) * r.speed * dt, sz = Math.cos(r.hdg) * r.speed * dt;
        const nx = r.x + sx, nz = r.z + sz;
        if (clearWater(nx, nz, r.hdg)) { r.x = nx; r.z = nz; }
        else if (clearWater(r.x + sx, r.z, r.hdg)) { r.x += sx; r.speed *= 0.85; }
        else if (clearWater(r.x, r.z + sz, r.hdg)) { r.z += sz; r.speed *= 0.85; }
        else { r.speed *= -0.15; r.turn = 0; }
      }

      // the stroke keeps its own rhythm, quicker the harder you pull; at rest it
      // eases back to the phase where the blade is carried clear of the water
      const effort = Math.min(1, Math.abs(r.speed) / SPEED);
      if (effort > 0.05) r.u = (r.u + dt * (0.42 + 0.7 * effort)) % 1;
      else {
        let d = 0.72 - r.u;
        d -= Math.round(d);
        r.u = (r.u + d * Math.min(1, dt * 2.2) + 1) % 1;
      }

      // the hero rides on their seat
      const seat = SEATS.find((s) => s.id === seatId) || SEATS[0];
      const w = seatWorld(r, seat.lz);
      P.x = w.x; P.z = w.z; P.y = r.deckY;
      P.vx = Math.sin(r.hdg) * r.speed; P.vz = Math.cos(r.hdg) * r.speed;
      P.face = r.hdg; P.swim = false; P.grounded = true; P.vy = 0;
      hud();
      if (seatId !== 0) { // the bow seat watches the water; no oar in those hands
        const sway = Math.sin(now * 0.0013) * 0.05;
        return { ...GUIDE, twist: GUIDE.twist + sway, lean: GUIDE.lean + sway * 0.4, headX: GUIDE.headX + sway * 0.6 };
      }
      return rowPose(r.u, effort);
    },

    /** after the hero has been posed: draw the shaft through those hands, and set the blade to the water */
    postUpdate(now, dt) {
      if (!riding || seatId !== 0) { oar.visible = false; return; }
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
        const bx = r.x + Math.sin(r.hdg) * (HALF_L + 0.15), bz = r.z + Math.cos(r.hdg) * (HALF_L + 0.15);
        fx.splash(bx, WATER_LEVEL + 0.05, bz, 2);
      }
    },
  };
}
