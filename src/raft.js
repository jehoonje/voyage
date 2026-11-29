// Rafts: bind a few logs together with wood from your bag at the water's edge,
// climb on with E, and row across a river or out to sea. A raft has two seats —
// the stern seat rows and steers, the bow seat rides along and is left open for a
// second player (the shared world can seat someone there; see setSeat/clearSeat).
// Rowing beats swimming (6.2 m/s against ~2.6 m/s) and carries you over deep water
// to islands you could not reach on foot.
import * as THREE from 'three';
import { sample, WATER_LEVEL } from './world.js';
import { SWIM_Y, SWIM_DEPTH } from './physics.js';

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

/**
 * Standing at the oar: lean into the catch, pull back with both arms, sweep the
 * blade, and come forward again. u is the stroke phase (0..1), effort 0..1 how
 * hard you are pulling. Keys left out of the pose rest at 0 (see character.animate).
 */
function rowPose(u, effort) {
  const e = 0.45 + 0.55 * effort;
  const pull = ease(u < 0.55 ? u / 0.55 : 1 - (u - 0.55) / 0.45); // 0 catch → 1 finish
  const arm = -1.15 + 1.45 * pull;
  return {
    drop: -0.05 - 0.055 * (1 - pull),
    lean: (0.26 - 0.42 * pull) * e,
    twist: (0.52 - pull) * 0.3 * e,
    legL: -0.3, kneeL: 0.34 + 0.22 * (1 - pull),
    legR: 0.22, kneeR: 0.2 + 0.16 * (1 - pull),
    armLX: arm - 0.1, armRX: arm + 0.05,
    armLZ: 0.34, armRZ: -0.3,
    elbowL: -0.75 - 0.35 * (1 - pull), elbowR: -0.7 - 0.35 * (1 - pull),
    shiftX: Math.sin(u * 6.283) * 0.05,
    headX: -0.1 + 0.16 * pull,
  };
}

export function createRafts({ scene, P, hero, progress, fx, onPickup }) {
  const rafts = [];
  let riding = null, seatId = 0;
  let wakeT = 0, hudKey = '';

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
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.55, 6), woodAlt);
  shaft.position.y = -0.62;
  shaft.castShadow = true;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.42, 0.24), woodAlt);
  blade.position.y = -1.3;
  blade.castShadow = true;
  oar.add(shaft, blade);
  oar.visible = false;
  scene.add(oar);
  const hL = new THREE.Vector3(), hR = new THREE.Vector3(), grip = new THREE.Vector3(), tip = new THREE.Vector3();

  /* ---------- seats, for the shared world as much as for the local player ---------- */
  const freeSeat = (r) => SEATS.find((s) => !r.taken[s.id]);

  function seatWorld(r, lz, out = {}) {
    const c = Math.cos(r.hdg), s = Math.sin(r.hdg);
    out.x = r.x + lz * s;
    out.z = r.z + lz * c;
    return out;
  }

  const elSeats = document.getElementById('raftSeats'), elList = document.getElementById('raftSeatList');
  // the camp menu quotes the price: keep it in step with RAFT_COST
  const buildBtn = document.getElementById('raftBtn');
  if (buildBtn && buildBtn.lastElementChild) buildBtn.lastElementChild.textContent = `Row across water · ${RAFT_COST} wood`;

  function hud() {
    const el = elSeats, list = elList;
    if (!riding) {
      if (hudKey !== '') { el.hidden = true; hudKey = ''; }
      return;
    }
    const key = SEATS.map((s) => s.id + ':' + (riderName(riding, s) || '')).join('|') + ':' + seatId;
    if (key === hudKey) { el.hidden = false; return; }
    hudKey = key;
    el.hidden = false;
    list.innerHTML = SEATS.map((s) => {
      const who = riderName(riding, s);
      const cls = who ? 'on' : '';
      const seatName = `Seat ${s.id + 1}`;
      const label = who === 'You' ? `${seatName} · you` : who ? `${seatName} · ${who}` : `${seatName} · empty`;
      const job = who === 'You' && s.id === seatId ? SEATS[s.id].job : who ? s.job : 'Open for a second traveller';
      return `<li class="${cls}"><span class="dot"></span><span class="txt"><b>${label}</b><small>${job}</small></span></li>`;
    }).join('');
  }

  function riderName(r, s) {
    const by = r.taken[s.id];
    if (!by) return '';
    return by.kind === 'you' ? 'You' : by.name || 'A traveller';
  }

  /* ---------- building one ---------- */
  const launchSpot = () => findLaunchSpot(P, depth);

  function build() {
    if (riding) { progress.toast('Raft', 'Step off first', 'You are already aboard one'); return null; }
    const spot = launchSpot();
    if (!spot) {
      progress.toast('Raft', 'No water to launch on', `Find a beach, a river or the sea — within ${LAUNCH_REACH} m`);
      return null;
    }
    const have = progress.count('wood');
    if (!progress.takeItem('wood', RAFT_COST)) {
      progress.toast('Raft', 'Not enough wood', `${have} / ${RAFT_COST} · chop trees to gather more`);
      return null;
    }
    onPickup && onPickup(`Wood −${RAFT_COST}`);
    const r = makeRaft(spot.x, spot.z, spot.a);
    rafts.push(r);
    progress.toast('Raft', 'Raft launched', spot.d > BOARD_DIST ? 'Wade out and press E to climb aboard' : 'Press E to climb aboard');
    progress.gain(8);
    return r;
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
    P.riding = true;
    P.swim = false; P.grounded = true; P.vy = 0;
    P.face = r.hdg;
    const w = seatWorld(r, seat.lz);
    P.x = w.x; P.z = w.z; P.y = r.deckY;
    P.vx = Math.sin(r.hdg) * r.speed; P.vz = Math.cos(r.hdg) * r.speed;
    fx.splash(w.x, WATER_LEVEL + 0.18, w.z, 5);
    progress.toast('Raft', seat.id === 0 ? 'Aboard' : 'Aboard · bow seat',
      seat.id === 0 ? 'Push the stick to row · E to step off' : 'Watching the water ahead');
    hud();
    return true;
  }

  /** nearest shore deep enough to stand on, within a few metres of the raft */
  function landingNear(cx, cz) {
    for (let rad = 1.2; rad <= 3.6; rad += 0.4) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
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
    const land = landingNear(r.x, r.z);
    if (land) {
      const s = sample(land.x, land.z);
      P.x = land.x; P.z = land.z; P.y = s.h;
      P.swim = false; P.grounded = true; P.vy = 0; P.vx = P.vz = 0;
      progress.toast('Raft', 'Ashore', 'The raft waits out on the water');
    } else {
      const c = Math.cos(r.hdg), s = Math.sin(r.hdg);
      P.x = r.x + c * HALF_W; P.z = r.z - s * HALF_W;
      const h = sample(P.x, P.z).h;
      P.y = Math.max(h, SWIM_Y);
      P.swim = h < SWIM_DEPTH; P.grounded = true; P.vy = 0; P.vx = P.vz = 0;
      progress.toast('Raft', 'Over the side', 'No landing here — you swim');
    }
    hud();
    return true;
  }

  const clearWater = (x, z, hdg) => hullAfloat(x, z, hdg, depth);

  return {
    get aboard() { return !!riding; },
    get raft() { return riding; },
    /** seats of a raft: [{ id, role, job, rider }], for the shared world */
    seatsOf(r = riding) {
      if (!r) return [];
      return SEATS.map((s) => ({ id: s.id, role: s.role, job: s.job, rider: riderName(r, s) || null }));
    },
    /** seat a remote traveller or bot on a raft (not called yet; see feat/social) */
    setSeat(r, id, who) { if (r && SEATS.some((s) => s.id === id)) r.taken[id] = who || { kind: 'other' }; hud(); },
    clearSeat(r, id) { if (r) { r.taken[id] = null; hud(); } },
    get cost() { return RAFT_COST; },
    canBuild() { return progress.count('wood') >= RAFT_COST && !!launchSpot(); },
    /** the spot a raft would go to right now, for the UI (null if none) */
    launchSpot,
    build, board, stepOff, nearRaft,

    /** move the hero (and every raft's bob) — returns the rowing pose while aboard */
    update(dt, now, wish) {
      for (const r of rafts) {
        if (r !== riding) { r.speed += (0 - r.speed) * Math.min(1, dt * 3); r.turn *= 0.9; }
        const tr = Math.min(1, Math.abs(r.speed) / SPEED);
        r.pitch += ((-0.02 - 0.05 * tr + Math.sin(now * 0.0011 + r.seed) * 0.012) - r.pitch) * Math.min(1, dt * 3);
        r.roll += ((-r.turn * 0.04) - r.roll) * Math.min(1, dt * 3);
        r.g.position.set(r.x, WATER_LEVEL + wave(now, r.seed), r.z);
        r.g.rotation.set(r.pitch, r.hdg, r.roll);
        r.deckY = r.g.position.y + DECK;
      }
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

      // the stroke keeps its own rhythm, quicker the harder you pull
      r.u = (r.u + dt * (0.55 + 0.85 * Math.min(1, Math.abs(r.speed) / SPEED))) % 1;

      // the hero rides on their seat
      const seat = SEATS.find((s) => s.id === seatId) || SEATS[0];
      const w = seatWorld(r, seat.lz);
      P.x = w.x; P.z = w.z; P.y = r.deckY;
      P.vx = Math.sin(r.hdg) * r.speed; P.vz = Math.cos(r.hdg) * r.speed;
      P.face = r.hdg; P.swim = false; P.grounded = true; P.vy = 0;
      hud();
      return rowPose(r.u, Math.min(1, Math.abs(r.speed) / SPEED));
    },

    /** after the hero has been posed: put the oar in those hands, and the water to work */
    postUpdate(now, dt) {
      if (!riding) { oar.visible = false; return; }
      const r = riding;
      hero.hand('L', hL); hero.hand('R', hR);
      grip.addVectors(hL, hR).multiplyScalar(0.5);
      oar.visible = true;
      oar.position.copy(grip);
      const stroke = ease(r.u < 0.55 ? r.u / 0.55 : 1 - (r.u - 0.55) / 0.45);
      oar.rotation.set(0.5 + 0.45 * stroke, r.hdg, Math.sin(r.u * 6.283) * 0.22);
      oar.updateMatrixWorld(true);

      // spray off the blade at the finish of each stroke
      const effort = Math.min(1, Math.abs(r.speed) / SPEED);
      if (effort > 0.25 && r.u > 0.44 && r.u < 0.5) {
        tip.set(0, -1.4, 0);
        oar.localToWorld(tip);
        if (tip.y < WATER_LEVEL + 0.25) fx.splash(tip.x, WATER_LEVEL + 0.06, tip.z, 3);
      }
      // a bow wave while under way
      wakeT -= dt;
      if (wakeT <= 0 && Math.abs(r.speed) > 2.6) {
        wakeT = 0.35;
        const bx = r.x + Math.sin(r.hdg) * (HALF_L + 0.15), bz = r.z + Math.cos(r.hdg) * (HALF_L + 0.15);
        fx.splash(bx, WATER_LEVEL + 0.05, bz, 2);
      }
    },
  };
}
