// Treehouse lookouts: a great oak in the forest or the jungle with a cabin and a deck in its arms, a
// ladder up to it, a brass spyglass on the deck and a hammock slung in the shade below.
//
//   E at the ladder's foot   climb up (and E at its head, climb down: the ladder is the only way down — the rail
//                            runs all round the deck, too high to jump)
//   E at the spyglass        look out over the treetops: the land all around is charted at once, and
//                            the ruins, mines and other explorers' fires within sight go on your map
//   E by the hammock         lie in it: a gentle swing, and after a little while the road feels shorter
//
// Like the ruins, a lookout's place is a hash on a grid, so it is the same tree for everyone (and
// everyone can climb it at once); only the ones near the player are built. Everything below is laid
// out in the treehouse's own frame (x across, z along, y up from the foot of the trunk), measured off
// the model at SIZE, and turned with the tree.
import { wonderClear } from './wonders.js';
import * as THREE from 'three';
import { mergeByMaterial } from './mergeModel.js';
import { hash2 } from './noise.js';
import { models } from './glb.js';
import { land as sample, biome } from './world.js';
import { sitesNear as mineSites } from './mines.js';
import { sitesNear as ruinSites } from './ruins.js';
import { t as tt } from './i18n.js';

export const LOOKOUT_CELL = 420; // one great tree in a stretch of forest, not a treehouse round every corner
const SCAN = 1;
const SIZE = 20; // the tree, foot to crown (m): a head taller than the forest round it
const K = SIZE / 14; // the plan below was measured at 14 m
// ---- the plan (treehouse frame, metres)
const DECK_Y = 3.5 * K;
const DECK = { x0: -1.9 * K, x1: 3.5 * K, z0: -1.5 * K, z1: 2.9 * K };
const CABIN = { x0: 0.3 * K, x1: 3.5 * K, z0: -0.55 * K, z1: 2.85 * K };
const TRUNK = { x: -0.4 * K, z: -0.2 * K, r: 0.7 * K };
const LADDER = { x: -1.0 * K, top: 2.9 * K, foot: 4.35 * K }; // its rails meet the deck at z = top, the ground at z = foot
const SCOPE = { x: -1.45 * K, z: 1.35 * K, stand: -0.42 * K }; // the spyglass, and where you stand at it (x)
const SCOPE_H = 1.5; // the tube's axis above the deck: over the rail, at eye height
const HAMMOCK = { x: 5.6 * K, z: 0.7 * K, len: 3.4, bed: 0.62 }; // along z; the bed this high at its middle
const REACH = 1.5;
// ---- what the spyglass does
export const SCOPE_CELLS = 18; // charts this many 16 m cells around the tree (≈ 290 m)
export const SPOT_M = 1000; // ruins, mines and fires this close are spotted
export const SPOT_FIRE_MS = 10 * 60e3; // a spotted fire stays on the map this long
const SCOPE_XP = 20;
// ---- the hammock
export const HAMMOCK_REST = 4; // seconds lying in it before you are rested
export const HAMMOCK_BUFF = { k: 0.1, secs: 180 }; // +10% pace for three minutes

const slope = (x, z, e = 2) => Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);

/** the lookout of a grid cell: deep in a forest or jungle, on ground level enough for the ladder and the hammock */
export function site(ci, cj) {
  const r = hash2(ci * 23 - 11, cj * 41 + 3);
  if (r > 0.62) return null;
  const x = (ci + 0.25 + hash2(ci + 5, cj - 17) * 0.5) * LOOKOUT_CELL;
  const z = (cj + 0.25 + hash2(ci - 37, cj + 9) * 0.5) * LOOKOUT_CELL;
  const s = sample(x, z), b = biome(s);
  if (b !== 'forest' && b !== 'jungle') return null;
  if (s.h < 2 || s.h > 60 || s.riv) return null;
  if (wonderClear(x, z) > 0.2) return null; // (not in the open ground round a great falls: wonders.js)
  // the ground under the whole thing, ladder to hammock, has to be dry and gentle
  for (const [dx, dz] of [[0, 0], [6, 0], [-4, 0], [0, 6], [0, -4], [3, 4]]) {
    const q = sample(x + dx, z + dz);
    if (q.h < 1 || q.riv || slope(x + dx, z + dz) > 0.28) return null;
  }
  // not on top of a ruin or a mine's mouth
  for (const near of [ruinSites(x, z, 1), mineSites(x, z, 1)]) if (near.some((q) => Math.hypot(q.x - x, q.z - z) < 45)) return null;
  const face = hash2(ci + 3, cj + 7) * Math.PI * 2;
  return { key: ci + ',' + cj, x, z, y: s.h, face, biome: b };
}

export function sitesNear(px, pz, scan = SCAN) {
  const ci0 = Math.floor(px / LOOKOUT_CELL), cj0 = Math.floor(pz / LOOKOUT_CELL), out = [];
  for (let dj = -scan; dj <= scan; dj++) for (let di = -scan; di <= scan; di++) {
    const s = site(ci0 + di, cj0 + dj);
    if (s) out.push(s);
  }
  return out.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
}

/** where one stands to climb a treehouse */
export function ladderFoot(s) { const c = Math.cos(s.face), n = Math.sin(s.face), z = LADDER.foot + 0.15; return { x: s.x + LADDER.x * c + z * n, z: s.z - LADDER.x * n + z * c }; }

/* ---------------- poses ---------------- */
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** hand over hand up the rungs; ph runs with the height climbed */
function climbPose(ph, k = 1) {
  const s = Math.sin(ph);
  return { ...STAND,
    lean: 0.12 * k, headX: -0.25 * k,
    armLX: (-2.35 + 0.42 * s) * k, armRX: (-2.35 - 0.42 * s) * k, armLZ: -0.12 * k, armRZ: 0.12 * k, elbowL: (-0.55 - 0.35 * Math.max(0, s)) * k, elbowR: (-0.55 - 0.35 * Math.max(0, -s)) * k,
    legL: (-0.55 - 0.5 * s) * k, legR: (-0.55 + 0.5 * s) * k, kneeL: (0.75 + 0.55 * s) * k, kneeR: (0.75 - 0.55 * s) * k,
  };
}
/** bent to the eyepiece, one hand on the tube, one steadying it */
function scopePose(k) {
  return { ...STAND, lean: 0.34 * k, drop: -0.05 * k, kneeL: 0.04 + 0.12 * k, kneeR: 0.04 + 0.12 * k, headX: -0.12 * k,
    armLX: -1.25 * k, armRX: -1.05 * k, armLZ: 0.32 * k, armRZ: -0.22 * k, elbowL: -1.35 * k, elbowR: -0.9 * k };
}
/** lying back in the hammock (the body is laid flat by tiltX): legs long, hands folded on the chest */
function hammockPose(t) {
  const b = Math.sin(t * 1.3) * 0.02;
  return { ...STAND, lean: -0.08 + b, legL: -0.18, legR: -0.1, kneeL: 0.22, kneeR: 0.12,
    armLX: -0.6, armRX: -0.6, armLZ: 0.42, armRZ: -0.42, elbowL: -1.5, elbowR: -1.5, headX: -0.35 };
}

/** sitesWithin: landmarks.js's (handed in, so the two modules do not import each other) */
export function createLookouts({ scene, world, P, progress, sitesWithin = () => [], otherFires = () => [] }) {
  const group = new THREE.Group();
  scene.add(group); group.name ||= 'lookouts'; // (?perf names it)
  const built = new Map();
  let houseTpl = null; // the treehouse, merged (mergeModel.js)
  const spotted = []; // { x, z, until }: other explorers' fires seen through a spyglass
  let act = null, scanT = 2, camRef = null, fov0 = 0;

  /** treehouse frame → world */
  const toWorld = (L, lx, lz) => {
    const c = Math.cos(L.face), s = Math.sin(L.face);
    return { x: L.x + lx * c + lz * s, z: L.z - lx * s + lz * c };
  };
  /** world → treehouse frame */
  const toLocal = (L, x, z) => {
    const c = Math.cos(L.face), s = Math.sin(L.face), dx = x - L.x, dz = z - L.z;
    return { x: dx * c - dz * s, z: dx * s + dz * c };
  };
  /** the facing (P.face) that looks along the treehouse frame's (dx, dz) */
  const faceAlong = (L, dx, dz) => { const a = toWorld(L, dx, dz), o = toWorld(L, 0, 0); return Math.atan2(a.x - o.x, a.z - o.z); };

  function build(site) {
    const L = { ...site, solids: [], g: new THREE.Group() };
    L.g.position.set(site.x, site.y - 0.1, site.z);
    L.g.rotation.y = site.face;
    group.add(L.g);
    L.deckY = site.y - 0.1 + DECK_Y;
    // (the treehouse comes in as some 730 small meshes: merged once, one mesh per material, and copied for each tree)
    if (!houseTpl) { const raw = models.make('treehouse', { fit: 'y', size: SIZE }); if (raw) houseTpl = mergeByMaterial(raw); }
    const house = houseTpl ? houseTpl.clone() : null;
    if (house) L.g.add(house);
    const scope = models.make('spyglass', { fit: 'y', size: SCOPE_H + 0.08 });
    if (scope) { scope.position.set(SCOPE.x, DECK_Y, SCOPE.z); L.g.add(scope); } // the wide lens looks out over the rail (−x)
    const hx = toWorld(L, HAMMOCK.x, HAMMOCK.z);
    L.hammockAt = { ...hx, y: sample(hx.x, hx.z).h };
    const ham = models.make('hammock', { fit: 'x', size: HAMMOCK.len, yaw: Math.PI / 2 });
    if (ham) { ham.position.set(HAMMOCK.x, L.hammockAt.y - (site.y - 0.1), HAMMOCK.z); L.g.add(ham); }
    L.ready = !!(house && scope && ham);

    // ---- what you walk on and into
    const top = L.deckY, S = L.solids;
    const push = (lx, lz, r, t) => { const w = toWorld(L, lx, lz); S.push({ x: w.x, z: w.z, r, top: t, lookout: site.key }); };
    // the deck: overlapping discs you stand on from above and walk into from below
    for (let lz = DECK.z0 + 0.6; lz <= DECK.z1 - 0.55; lz += 0.9) for (let lx = DECK.x0 + 0.6; lx <= DECK.x1 - 0.55; lx += 0.9) push(lx, lz, 0.85, top);
    // the cabin and the trunk: walls all the way up
    for (let lz = CABIN.z0 + 0.5; lz <= CABIN.z1 - 0.4; lz += 0.8) for (let lx = CABIN.x0 + 0.5; lx <= CABIN.x1 - 0.4; lx += 0.8) push(lx, lz, 0.6, Infinity);
    push(TRUNK.x, TRUNK.z, TRUNK.r, Infinity);
    push(SCOPE.x, SCOPE.z, 0.22, top + 1.3); // the spyglass's post
    // the railing round the open sides: walls a deck-walker can neither step nor jump over, and across the head of
    // the ladder too (the way down is the ladder: Climb down)
    const railTop = top + 2.6;
    for (let lz = DECK.z0 + 0.15; lz <= DECK.z1 - 0.1; lz += 0.35) push(DECK.x0 + 0.12, lz, 0.22, railTop); // west
    for (let lx = DECK.x0 + 0.15; lx <= CABIN.x1; lx += 0.35) push(lx, DECK.z0 + 0.12, 0.22, railTop); // north
    for (let lx = DECK.x0 + 0.15; lx <= CABIN.x0; lx += 0.35) push(lx, DECK.z1 - 0.12, 0.22, railTop); // south, the ladder's head included
    // the hammock's stand: its two ends
    for (const e of [-1, 1]) push(HAMMOCK.x, HAMMOCK.z + e * (HAMMOCK.len / 2 - 0.2), 0.3, L.hammockAt.y + 1.4);
    return L;
  }

  function place(L) { built.set(L.key, L); if (world.hideTreesNear) world.hideTreesNear(L.x, L.z, 10.5); return L; }
  function drop(L) { group.remove(L.g); built.delete(L.key); }
  function scan() {
    const keep = new Set();
    for (const s of sitesNear(P.x, P.z)) { keep.add(s.key); if (!built.has(s.key)) place(build(s)); }
    for (const L of [...built.values()]) if (!keep.has(L.key) && !(act && act.L === L)) drop(L);
    if (world.hideTreesNear) for (const L of built.values()) world.hideTreesNear(L.x, L.z, 10.5); // (again: the woods may have come in after it)
    // a model that was still loading when its tree was built: build it again now
    for (const L of [...built.values()]) if (!L.ready && !(act && act.L === L) && models.make('treehouse')) { drop(L); place(build(L)); }
  }

  /** what E would do here: { kind: 'up' | 'down' | 'scope' | 'hammock', L } */
  function nearest(px = P.x, pz = P.z, py = P.y) {
    for (const L of built.values()) {
      if (Math.abs(L.x - px) > 14 || Math.abs(L.z - pz) > 14) continue;
      const q = toLocal(L, px, pz), onDeck = py > L.deckY - 0.4;
      if (onDeck) {
        if (Math.hypot(q.x - SCOPE.stand, q.z - SCOPE.z) < REACH * 0.8) return { kind: 'scope', L };
        if (Math.hypot(q.x - LADDER.x, q.z - (LADDER.top - 0.45)) < REACH * 0.8) return { kind: 'down', L };
      } else {
        if (Math.hypot(q.x - LADDER.x, q.z - (LADDER.foot + 0.15)) < REACH) return { kind: 'up', L };
        if (Math.abs(q.x - HAMMOCK.x) < 1.8 && Math.abs(q.z - HAMMOCK.z) < HAMMOCK.len / 2 + 0.3 && py < L.hammockAt.y + 1) return { kind: 'hammock', L };
      }
    }
    return null;
  }

  function use(node) {
    if (act || !node) return false;
    const { L, kind } = node;
    P.vx = P.vz = P.vy = 0;
    const q = toLocal(L, P.x, P.z);
    act = { L, kind, t: 0, from: { x: q.x, z: q.z, y: P.y }, ground: sample(toWorld(L, LADDER.x, LADDER.foot + 0.3).x, toWorld(L, LADDER.x, LADDER.foot + 0.3).z).h, done: false };
    return true;
  }
  function stop() {
    if (!act) return false;
    if (act.kind === 'scope') { document.body.classList.remove('scoping'); if (camRef) { camRef.fov = fov0; camRef.updateProjectionMatrix(); } }
    if (act.kind === 'hammock') { P.tiltX = P.tiltZ = 0; const w = toWorld(act.L, HAMMOCK.x - 1.05, HAMMOCK.z); P.x = w.x; P.z = w.z; P.y = sample(w.x, w.z).h; }
    act = null;
    return true;
  }

  /** set the walker in the treehouse frame */
  function put(L, lx, lz, y, faceDx, faceDz) {
    const w = toWorld(L, lx, lz);
    P.x = w.x; P.z = w.z; P.y = y; P.vx = P.vz = P.vy = 0;
    if (faceDx !== undefined) P.face = faceAlong(L, faceDx, faceDz);
    P.grounded = true;
  }

  /** looking through the glass: what it shows you */
  function lookOut(L) {
    const o = toWorld(L, SCOPE.x, SCOPE.z);
    const cells = progress.revealAround ? progress.revealAround(o.x, o.z, SCOPE_CELLS, 0.25) : 0; // a quarter of the XP the walk would pay
    let marks = 0;
    for (const kind of ['ruin', 'mine', 'lookout']) for (const s of sitesWithin(kind, o.x, o.z, SPOT_M)) if (progress.spot && progress.spot(kind, s.key)) marks++;
    let fires = 0;
    const now = Date.now();
    for (const f of otherFires()) {
      if (Math.hypot(f.x - o.x, f.z - o.z) > SPOT_M) continue;
      const had = spotted.find((s) => Math.hypot(s.x - f.x, s.z - f.z) < 2);
      if (had) had.until = now + SPOT_FIRE_MS; else spotted.push({ x: f.x, z: f.z, until: now + SPOT_FIRE_MS });
      fires++;
    }
    const first = !(progress.state.lookouts || (progress.state.lookouts = [])).includes(L.key);
    if (first) { progress.state.lookouts.push(L.key); progress.gain(SCOPE_XP); }
    const bits = [];
    if (cells) bits.push(tt('{n} km² charted', { n: ((cells * 256) / 1e6).toFixed(2) }));
    if (marks) bits.push(tt('{n} landmarks spotted', { n: marks }));
    if (fires) bits.push(tt('{n} campfires in sight', { n: fires }));
    if (first) bits.push(`+${SCOPE_XP} XP`);
    progress.toast('Spyglass', bits.length ? tt('Over the treetops') : tt('Nothing new out there'), bits.join(' · ') || tt('You have seen all this from here before'));
    return { cells, marks, fires };
  }

  return {
    get busy() { return !!act && act.kind !== 'hammock'; },
    /** climbing, at the glass or in the hammock: the walker is placed by hand, not by the physics */
    get holding() { return !!act; },
    get scoping() { return !!act && act.kind === 'scope' && act.t > 0.45; },
    /** the spyglass's eye, out over the treetops (as aim() takes it): { x, y, z }, or null when not at the glass */
    get eye() {
      if (!act || act.kind !== 'scope') return null;
      const L = act.L, lens = toWorld(L, SCOPE.x - 7.5 * K, SCOPE.z);
      return { x: lens.x, y: Math.max(L.deckY + SCOPE_H, sample(lens.x, lens.z).h) + 11 * K, z: lens.z };
    },
    get lying() { return !!act && act.kind === 'hammock'; },
    get list() { return [...built.values()]; },
    /** other explorers' fires seen through a spyglass, still worth a pin */
    get spottedFires() { const now = Date.now(); return spotted.filter((s) => s.until > now); },
    colliders() {
      const out = [];
      for (const L of built.values()) if (Math.abs(L.x - P.x) < 30 && Math.abs(L.z - P.z) < 30) for (const s of L.solids) out.push(s);
      return out;
    },
    nearest, use, stop, sitesNear, lookOut,
    /** up on a deck the camera stays close, under the crown rather than in it */
    cameraMax() {
      for (const L of built.values()) {
        if (Math.abs(L.x - P.x) > 12 || Math.abs(L.z - P.z) > 12 || P.y < L.deckY - 1.5) continue;
        const q = toLocal(L, P.x, P.z);
        if (q.x > DECK.x0 - 1 && q.x < DECK.x1 + 1 && q.z > DECK.z0 - 1 && q.z < LADDER.foot) return 4.2;
      }
      return Infinity;
    },
    deckY: (L) => L.deckY,
    toWorld, toLocal,
    debug() { return { lookouts: [...built.values()].map((L) => ({ key: L.key, x: +L.x.toFixed(1), z: +L.z.toFixed(1), deckY: +L.deckY.toFixed(2), ready: L.ready })), act: act && act.kind }; },
    /** the camera in the spyglass: out over the rail, sweeping slowly along the horizon */
    aim(camera, now) {
      if (!act || act.kind !== 'scope' || act.t < 0.45) return;
      if (camRef !== camera || !fov0) { camRef = camera; fov0 = camera.fov; }
      const L = act.L, u = act.t - 0.45;
      // what the glass shows is the view over the treetops: taken from out past the crown and up above the
      // canopy (from the deck itself the forest round it would fill the glass)
      const lens = toWorld(L, SCOPE.x - 7.5 * K, SCOPE.z);
      const sweep = Math.sin(u * 0.32) * 0.95; // a slow look left and right
      const yaw = faceAlong(L, -1, 0) + sweep;
      const pitch = -0.1 + Math.sin(u * 0.21) * 0.03;
      const y = Math.max(L.deckY + SCOPE_H, sample(lens.x, lens.z).h) + 11 * K;
      camera.position.set(lens.x, y, lens.z);
      camera.lookAt(lens.x + Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), lens.z + Math.cos(yaw) * Math.cos(pitch));
      const zoom = 1 - 0.68 * ease(u / 0.8);
      camera.fov = fov0 * zoom; camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
    update(dt) {
      scanT += dt;
      if (scanT >= 1.5) { scanT = 0; scan(); }
      if (!act) return null;
      act.t += dt;
      const L = act.L, t = act.t;
      if (act.kind === 'up') {
        // to the foot of the ladder, up the rungs, and a step onto the deck
        const T0 = 0.35, T1 = T0 + 2.1 * K, T2 = T1 + 0.45;
        if (t < T0) {
          const k = ease(t / T0), f = act.from;
          put(L, f.x + (LADDER.x - f.x) * k, f.z + (LADDER.foot + 0.3 - f.z) * k, f.y + (act.ground - f.y) * k, 0, -1);
          return STAND;
        }
        if (t < T1) {
          const k = (t - T0) / (T1 - T0), y = act.ground + (L.deckY - act.ground) * k;
          put(L, LADDER.x, LADDER.foot + 0.3 - (LADDER.foot - LADDER.top) * k, y, 0, -1);
          return climbPose(k * 9 * K, Math.min(1, (t - T0) / 0.2));
        }
        const k = ease((t - T1) / (T2 - T1));
        put(L, LADDER.x, LADDER.top + 0.3 - 0.75 * k, L.deckY, 0, -1);
        if (t >= T2) { act = null; return STAND; }
        return climbPose(9 * K, 1 - k);
      }
      if (act.kind === 'down') {
        // back to the head of the ladder, then down it facing the rungs
        const T0 = 0.4, T1 = T0 + 1.8 * K, T2 = T1 + 0.25;
        if (t < T0) {
          const k = ease(t / T0), f = act.from;
          put(L, f.x + (LADDER.x - f.x) * k, f.z + (LADDER.top + 0.3 - f.z) * k, L.deckY, 0, -1);
          return climbPose(0, k);
        }
        if (t < T1) {
          const k = (t - T0) / (T1 - T0), y = L.deckY + (act.ground - L.deckY) * k;
          put(L, LADDER.x, LADDER.top + 0.3 + (LADDER.foot - LADDER.top) * k, y, 0, -1);
          return climbPose(-k * 9 * K, 1);
        }
        const k = ease((t - T1) / (T2 - T1));
        put(L, LADDER.x, LADDER.foot + 0.3 + 0.35 * k, act.ground, 0, -1);
        if (t >= T2) { act = null; return STAND; }
        return climbPose(-9 * K, 1 - k);
      }
      if (act.kind === 'scope') {
        const k = ease(t / 0.45), f = act.from;
        put(L, f.x + (SCOPE.stand - f.x) * k, f.z + (SCOPE.z - f.z) * k, L.deckY, -1, 0);
        if (t >= 0.45) document.body.classList.add('scoping');
        if (!act.done && t > 1.0) { act.done = true; act.result = lookOut(L); }
        return scopePose(k);
      }
      if (act.kind === 'hammock') {
        // step to its side, sit, swing up and lie back; rested after a little while
        const k = ease(t / 0.9), sw = Math.sin(t * 1.25) * 0.05 * ease((t - 0.9) / 1.5);
        const bedY = L.hammockAt.y + HAMMOCK.bed - 0.05;
        // laid along the bed: the feet toward +z, so the head rests at −z (the root sits at the hips once flat)
        const lz = HAMMOCK.z + 0.75 * k, lx = HAMMOCK.x + sw * 2;
        const f = act.from;
        put(L, f.x + (lx - f.x) * k, f.z + (lz - f.z) * k, f.y + (bedY - f.y) * k, 0, 1);
        P.tiltX = -1.5 * k;
        P.tiltZ = sw * 0.6;
        if (!act.done && t > HAMMOCK_REST) {
          act.done = true;
          progress.addBuff('speed', HAMMOCK_BUFF.k, HAMMOCK_BUFF.secs);
          progress.toast('Rested', tt('A swing in the shade'), tt('+{p}% pace for {m} min', { p: Math.round(HAMMOCK_BUFF.k * 100), m: Math.round(HAMMOCK_BUFF.secs / 60) }));
        }
        return hammockPose(t);
      }
      return null;
    },
  };
}
