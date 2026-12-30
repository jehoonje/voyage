// The grapple (Lv.20): a wire shot into a tree, and you are hauled to it like a magnet — then, in the air, the next
// tree and the next, swinging from one to another.
//
// A small physics model rather than a script:
//   · the hook flies out (~140 m/s) to a point high on the trunk of a tree ahead: the FARTHEST one it can reach where you
//     face or steer (chooseTree), 6–30 m off, further with every level past Lv.10 (grappleReach), with nothing standing
//     between you and it; when it bites, you are on the wire
//   · on the wire: a pull along it that takes you quicker and quicker the nearer you come to the tree (pullSpeed), your
//     weight (G_WIRE, lighter than on foot: the wire holds you, and holds you up on its line), and the stick: pushing
//     sideways or back gives a push that way (STEER_A) — the wire turns that into a swing, as a pendulum does (the wire
//     only ever shortens: you are never let out further than you were)
//   · let go (the button again, or Jump) and you fly on with what you had — the air barely slows you (P.flung) —
//     and can fire again in the air, at the next tree
//   · close to the tree you let go by yourself with a little kick up, the last of the speed taken off (ARRIVE_V), to land
//     by it or carry on past it; held up on the way (a trunk, a rock), the wire lets go too (STUCK)
// physics.js still moves you, stops you at trunks and walls, and lands you; this file only says how the wire pulls.
import * as THREE from 'three';
import { sample } from './world.js';

const RANGE = 30, MIN_RANGE = 6;     // m: how far the hook reaches (at first), and the nearest a tree is worth a shot
export const REACH_FROM = 11, REACH_STEP = 2, REACH_MAX = 80; // made at Lv.10; from Lv.11 each level lets it reach 2 m further, to 80 m (Lv.35: the nearest a phone's trees end is 96 m)
/** how far the hook reaches at a level (m) */
export const grappleReach = (lvl) => Math.min(REACH_MAX, RANGE + REACH_STEP * Math.max(0, (lvl | 0) - REACH_FROM + 1));
const CONE = 1.1;                    // rad either side of where you aim that a tree can be picked
const BODY = 0.35, FEET = 1;         // m: half your width past a trunk (physics.js RADIUS), and the room under the wire for your legs
const KEEP = 1.1;                    // the tree already ringed stays so till another is this much better (no hopping about)
const HOOK_V = 140;                  // m/s: the hook in flight
const REEL_A = 34;                   // m/s²: the pull along the wire
const REEL_V = 12;                   // m/s: how fast the wire is wound in
const MAX_V = 26;                    // m/s: the fastest you swing about on the wire
const END_V = 18, END_PER_M = 0.45, END_MAX = 46; // m/s: how fast it has you by the tree: 18, and 0.45 more a metre of wire, to 46
const ARRIVE_V = 26;                 // m/s: and the most you keep as you let go there (so a long haul flings you no further than a short one)
const STUCK = 0.3, STUCK_V = 2;      // s of hardly moving (m/s) on the wire: something is in the way, it lets go
const G_WIRE = 15;                   // m/s²: your weight on the wire
const STEER_A = 16;                  // m/s²: the stick, pushing you about on the wire
const HOLD = 3;                      // s: the longest one wire holds before it lets go
const ANCHOR = 0.62;                 // how far up the tree the hook bites (share of its height; 9 m at most)
export const HIP = 1.35;             // m above P.y where the wire is held: the hands, up over the head (the hang clip)
const LET_GO_KICK = 5.5;             // m/s up as you let go by the tree
export const THROW_LEAD = 0.14;      // s: the arm's whip forward (the throw clip, tools/grapple.blend.py RELEASE) before the hook leaves the hand
const FIST = [0, -0.06, 0];          // the fist: 6 cm down the hand from the wrist (as main.js has it for you)

/** how fast the wire takes you (m/s, along it), d metres from the tree on a wire that bit at len metres: from v0 (as it is
 *  wound in, or what you came with) quicker and quicker to the end, as a magnet has it */
export function pullSpeed(d, len, v0 = REEL_V) {
  const end = Math.max(v0, Math.min(END_MAX, END_V + END_PER_M * len)), far = Math.max(1, len - MIN_RANGE * 0.25);
  return v0 + (end - v0) * Math.min(1, Math.max(0, (len - d) / far));
}

/** where the hook bites a tree: up its trunk (lx, lz: a leaning palm's trunk drifts this far per metre up: chunks.js) */
export const anchorOf = (t) => { const up = Math.min(9, Math.max(2.2, t.top * ANCHOR)); return { x: t.x + (t.lx || 0) * up, y: t.y + up, z: t.z + (t.lz || 0) * up }; };

/** the land in the way? (sampled along the line, every 4 m or so; room: m kept free under it) */
function clearLand(ground, ax, ay, az, bx, by, bz, room) {
  const n = Math.max(8, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
  for (let k = 1; k < n; k++) {
    const f = k / n;
    if (ground(ax + (bx - ax) * f, az + (bz - az) * f) > ay + (by - ay) * f - room) return false;
  }
  return true;
}
/** a trunk in the way of you, hauled along the line to tree t? (flat: a trunk stands taller than you fly) */
function clearTrunks(trees, t, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-6;
  for (const o of trees) {
    if (o === t) continue;
    const ox = o.x - ax, oz = o.z - az, f = (ox * dx + oz * dz) / l2;
    if (f <= 0 || f >= 1) continue;
    const r = o.r + BODY, ex = ox - dx * f, ez = oz - dz * f;
    if (ex * ex + ez * ez < r * r) return false;
  }
  return true;
}

/**
 * Which tree the hook takes: the FARTHEST in reach where you aim. trees: as world.grappleTrees gives them; me: { x, y, z }
 * (y: the hands, HIP over the feet); (ux, uz): the aim, a unit vector; reach: m (grappleReach); ground(x, z): the land's
 * height; walled(ax, ay, az, bx, by, bz): something built between; keep: the key of the tree ringed a moment ago.
 * "Farthest where you aim" is distance times cos² of how far off the aim it stands: straight ahead every metre counts, at
 * 45° half of it, so a turn of the camera or the stick picks another. Tried from the farthest in; the first you can be
 * hauled to in a straight line — no hill, no trunk, no wall in the way — is it. None: the nearest the wire itself gets
 * through to, as it always was. Returns { t, a } (the tree, where the hook bites) or null.
 */
export function chooseTree(trees, me, ux, uz, { reach, ground, walled = () => false, keep = null }) {
  const found = [];
  for (const t of trees) {
    const a = anchorOf(t), dx = a.x - me.x, dz = a.z - me.z, flat = Math.hypot(dx, dz);
    if (flat < MIN_RANGE + t.r) continue;
    const d = Math.hypot(flat, a.y - me.y);
    if (d > reach) continue;
    const cos = (dx * ux + dz * uz) / flat;
    if (cos < COS_CONE) continue;
    found.push({ t, a, d, score: d * cos * cos * (t.key === keep ? KEEP : 1) });
  }
  found.sort((p, q) => q.score - p.score);
  for (const { t, a } of found) {
    if (clearTrunks(trees, t, me.x, me.z, a.x, a.z) && clearLand(ground, me.x, me.y, me.z, a.x, a.y, a.z, FEET) && !walled(me.x, me.y, me.z, a.x, a.y, a.z)) return { t, a };
  }
  found.sort((p, q) => p.d - q.d);
  for (const { t, a } of found) if (clearLand(ground, me.x, me.y, me.z, a.x, a.y, a.z, 0.2) && !walled(me.x, me.y, me.z, a.x, a.y, a.z)) return { t, a };
  return null;
}
const COS_CONE = Math.cos(CONE);

/** what another player's game is told of your grapple (net.js 'md'): 'h:t:<x>:<y>:<z>' while the hook is thrown and on
 *  its way to (x, y, z), 'h:k:…' while you hang from it there; '' otherwise. To a tenth of a metre. */
export function grappleMd(state, anchor) {
  if (!anchor || state === 'idle') return '';
  const n = (v) => String(Math.round(v * 10) / 10);
  return `h:${state === 'hooked' ? 'k' : 't'}:${n(anchor.x)}:${n(anchor.y)}:${n(anchor.z)}`;
}
/** back again: { k: 't' | 'k', x, y, z }, or null */
export function parseGrappleMd(md) {
  const m = /^h:([tk]):(-?\d{1,6}(?:\.\d)?):(-?\d{1,5}(?:\.\d)?):(-?\d{1,6}(?:\.\d)?)$/.exec(md || '');
  return m ? { k: m[1], x: +m[2], y: +m[3], z: +m[4] } : null;
}
// after a let-go (or a throw that came to nothing), another player's body comes back to itself once it has landed
function settleLater(char, peerP, name) {
  char._grClip = name;
  const t0 = performance.now();
  const tick = () => {
    if (char._grClip !== name) return; // (a new move of theirs took over)
    if (char.clipDone || (name === 'grLetGo' && peerP && peerP.grounded && performance.now() - t0 > 250) || performance.now() - t0 > 3000) {
      char._grClip = null; char.play(null); return;
    }
    setTimeout(tick, 100);
  };
  setTimeout(tick, 100);
}

/** canUse(): whether you have it on (the item, worn: main.js); hands(top, low, hooked): where the fists hold the line
 *  this frame (world; top: the fist the line leaves from, low: the other one on it; false: no body drawn, use HIP);
 *  hookModel(): a copy of the hook to fly out, or null for a plain one */
export function createGrapple({ scene, P, world, fx, sfx, buzz = () => {}, canUse = () => true, hands = null, hookModel = null, level = () => 1,
  lineBlocked = null, moveTo = null, choose = null, floorAt = null }) {
  // choose(me, ux, uz, reach, keep) → { t, a, onto } or null: what there is to hook in another land than home's (other/hook.js), and where it sets
  // one down: hauled up to it, one is swung over its edge and stands there. floorAt(x, z): the ground there
  // lineBlocked(ax, ay, az, bx, by, bz): a wall, a roof (a mine's, the museum's, a home's...) between the two points
  // (physics.js); moveTo(x, y, z): P drawn there as far as the walls let it (physics.js). Without them: the land only
  const walled = (ax, ay, az, bx, by, bz) => !!lineBlocked && lineBlocked(ax, ay, az, bx, by, bz);
  /* ---------- the wire and the hook, drawn ---------- */
  const wireMat = new THREE.MeshLambertMaterial({ color: 0x3a3f45 });
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1, 5, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), wireMat);
  const hookHead = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8c9196 }));
  // on the wire, the line runs on through the lower fist and hangs a little below it
  const tail = new THREE.Mesh(wire.geometry, wireMat);
  wire.visible = hookHead.visible = tail.visible = false;
  wire.frustumCulled = tail.frustumCulled = false;
  scene.add(wire, hookHead, tail);
  // where the hook would go: a small ring on the tree, so you can see what you'll hit
  const markMat = new THREE.MeshBasicMaterial({ color: 0xf2b53c, transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide });
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 24), markMat);
  mark.renderOrder = 960; mark.visible = false;
  scene.add(mark);

  const trees = [];
  let state = 'idle'; // idle · winding (the arm swings) · flying (the hook on its way) · hooked · over (swung up over an edge)
  let onto = null, overT = 0; const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), OVER = 0.62; // s
  let windT = 0;
  let anchor = null, tree = null, len = 0, len0 = 0, v0 = REEL_V, rise = 0, stuckT = 0, lastX = 0, lastY = 0, lastZ = 0, holdFor = HOLD, flyT = 0, flyDur = 0, heldT = 0, lookT = 0, aimed = null, cool = 0;
  const from = new THREE.Vector3(), to = new THREE.Vector3(), tip = new THREE.Vector3();

  const unlocked = () => !!canUse();

  const ground = floorAt || ((x, z) => sample(x, z).h), me = { x: 0, y: 0, z: 0 };
  /** the farthest tree to shoot at from here, aiming along (ax, az): chooseTree */
  function pick(ax, az) {
    const al = Math.hypot(ax, az) || 1, reach = grappleReach(level());
    me.x = P.x; me.y = P.y + HIP; me.z = P.z;
    if (choose) return choose(me, ax / al, az / al, reach, aimed && aimed.t.key);
    world.grappleTrees(P.x, P.z, reach, trees);
    return chooseTree(trees, me, ax / al, az / al, { reach, ground, walled, keep: aimed && aimed.t.key });
  }

  let realHook = null, flyF = 0, letGo = false;
  const top = new THREE.Vector3(), low = new THREE.Vector3(), lowEnd = new THREE.Vector3();
  /** the line from the fist (from: set by render) to (hx, hy, hz) */
  function drawWire(hx, hy, hz) {
    to.set(hx, hy, hz);
    if (!realHook && hookModel) { const m = hookModel(); if (m) { realHook = m; hookHead.add(m); hookHead.material.visible = false; m.scale.setScalar(1.6); m.rotation.set(-Math.PI / 2, 0, 0); } }
    const d = from.distanceTo(to);
    wire.position.copy(from); wire.lookAt(to); wire.scale.set(1, 1, Math.max(0.01, d));
    hookHead.position.copy(to); hookHead.lookAt(from); hookHead.rotateY(Math.PI);
  }

  function release(kick = 0, most = Infinity) {
    if (state === 'idle') return;
    const sp = Math.hypot(P.vx, P.vy, P.vz);
    if (state === 'hooked' && sp > most) { const k = most / sp; P.vx *= k; P.vy *= k; P.vz *= k; }
    letGo = state === 'hooked'; // (let go of the rope: the body shows it — main.js plays grLetGo)
    state = 'idle'; anchor = tree = onto = null;
    wire.visible = hookHead.visible = tail.visible = false;
    P.hooked = false; P.ropeYaw = undefined;
    if (!P.grounded) { P.flung = true; P.jumping = true; }
    if (kick) P.vy = Math.max(P.vy, kick);
    cool = 0.2;
  }

  /** there: let go, with a little kick up; or, where there is something to stand on, up over its edge */
  function arrive() {
    if (!onto || Math.hypot(anchor.x - P.x, anchor.y - P.y, anchor.z - P.z) > 9) { release(LET_GO_KICK, ARRIVE_V); return; }
    state = 'over'; overT = 0; letGo = true; wire.visible = hookHead.visible = tail.visible = false; P.ropeYaw = undefined; P.hooked = true; P.grounded = false; P.jumping = true;
    const ox = anchor.x - onto.x, oz = anchor.z - onto.z, o = Math.hypot(ox, oz) || 1; p0.set(P.x, P.y, P.z); p1.set(anchor.x + (ox / o) * 2.4, Math.max(anchor.y, onto.y) + 2.6, anchor.z + (oz / o) * 2.4); // (out round the edge, not through it)
  }
  function goOver(dt) {
    overT += dt; const u = Math.min(1, overT / OVER), k = 1 - u, x = P.x, y = P.y, z = P.z, f = (a, b, c) => k * k * a + 2 * k * u * b + u * u * c;
    P.x = f(p0.x, p1.x, onto.x); P.y = f(p0.y, p1.y, onto.y); P.z = f(p0.z, p1.z, onto.z); P.face = Math.atan2(onto.x - p1.x, onto.z - p1.z);
    if (u < 1) { if (dt > 0) { P.vx = (P.x - x) / dt; P.vy = (P.y - y) / dt; P.vz = (P.z - z) / dt; } return; }
    state = 'idle'; anchor = tree = onto = null; cool = 0.2; P.hooked = P.jumping = P.flung = false; P.grounded = true; P.land = 0.4; P.vy = 0; const v = Math.hypot(P.vx, P.vz), q = v > 4 ? 4 / v : 1; P.vx *= q; P.vz *= q; buzz('light');
  }

  return {
    /** being swung up over an edge: this file alone moves you (no step of physics.js meanwhile) */
    get over() { return state === 'over'; },
    get unlocked() { return unlocked(); },
    /** a tree is in reach, where you aim (the button lights up) */
    get ready() { return !!aimed && state === 'idle'; },
    get hooked() { return state === 'hooked'; },
    /** true once, just after you let go of the rope (for the let-go move) */
    takeLetGo() { const v = letGo; letGo = false; return v; },
    /** the arm is swinging to throw (the throw clip plays) */
    get winding() { return state === 'winding'; },
    get busy() { return state !== 'idle'; },
    /** for checking: where the hook is, and how long the wire is */
    get debug() { return { state, anchor: anchor && { ...anchor }, len, tree: tree && tree.key }; },

    /** the button (or the key): fire at the tree you aim at; on a wire already, let go */
    fire(ax, az) {
      if (!unlocked()) return false;
      if (state === 'over') return true;
      if (state !== 'idle') { release(); return true; }
      if (cool > 0) return false;
      const got = pick(ax, az) || aimed; // (aimed: looked for a moment ago, clear of walls too)
      if (!got) return false;
      tree = got.t; anchor = got.a; onto = got.onto || null;
      state = 'winding'; windT = 0; heldT = 0; mark.visible = false; // the arm swings first; the hook leaves at THROW_LEAD
      buzz('light');
      return true;
    },
    release,

    /** each frame before physics.step: (ax, az) where you aim (the stick, or the camera); (wx, wz) the stick */
    pre(dt, ax, az, wx = 0, wz = 0, allowed = true) {
      cool = Math.max(0, cool - dt);
      if (!allowed || P.swim) { release(); aimed = null; mark.visible = false; return; }
      if (state === 'idle') {
        // what you'd hit: looked for a few times a second
        lookT -= dt;
        if (lookT <= 0) { lookT = 0.12; aimed = unlocked() ? pick(ax, az) : null; }
        mark.visible = !!aimed;
        if (aimed) {
          mark.position.set(aimed.a.x, aimed.a.y, aimed.a.z);
          mark.lookAt(P.x, P.y + HIP, P.z);
          const k = 1 + Math.sin(performance.now() * 0.008) * 0.08;
          mark.scale.setScalar(k * (1 + Math.hypot(aimed.a.x - P.x, aimed.a.z - P.z) / 30));
        }
        return;
      }
      mark.visible = false;
      if (state === 'over') { goOver(dt); return; }
      if (state === 'winding') {
        windT += dt;
        P.face = Math.atan2(anchor.x - P.x, anchor.z - P.z); // turned to the tree as you throw
        if (windT < THROW_LEAD) return;
        const d = Math.hypot(anchor.x - P.x, anchor.y - (P.y + HIP), anchor.z - P.z);
        state = 'flying'; flyT = 0; flyDur = d / HOOK_V;
        wire.visible = hookHead.visible = true;
        if (sfx) sfx.play('fishCast', { rate: 1.35, vol: 0.9 });
        return;
      }
      if (state === 'flying') {
        flyT += dt;
        if (walled(P.x, P.y + HIP, P.z, anchor.x, anchor.y, anchor.z)) { release(); return; } // a wall came between: it falls short
        const f = Math.min(1, flyT / Math.max(1e-3, flyDur));
        flyF = f; // (drawn from the fist in render, once the body is posed)
        if (f >= 1) { // it bites
          state = 'hooked';
          len = Math.hypot(anchor.x - P.x, anchor.y - (P.y + HIP), anchor.z - P.z);
          holdFor = HOLD + Math.max(0, len - RANGE) / MAX_V; // (a longer wire: held long enough to get there)
          if (fx) fx.chips(anchor.x, anchor.y, anchor.z, 6, tree ? tree.y : anchor.y - 3);
          if (sfx) sfx.play('chop', { vol: 0.55, rate: 1.4, at: { x: anchor.x, z: anchor.z } });
          buzz('medium');
          P.grounded = false; P.jumping = true; P.flung = false;
          if (P.vy < 2) P.vy = Math.max(P.vy, 2.5); // off the ground as the wire takes you
          // the haul: how long it is, how steeply it rises, and what speed toward the tree you came with (in the air, off the last one)
          len0 = len; rise = (anchor.y - (P.y + HIP)) / Math.max(0.1, len); stuckT = 0; lastX = P.x; lastY = P.y - 1; lastZ = P.z;
          v0 = Math.max(REEL_V, Math.min(MAX_V, (P.vx * (anchor.x - P.x) + P.vz * (anchor.z - P.z)) / Math.max(0.1, len)));
        }
        return;
      }
      // on the wire
      heldT += dt;
      const hx = P.x, hy = P.y + HIP, hz = P.z;
      let dx = anchor.x - hx, dy = anchor.y - hy, dz = anchor.z - hz;
      const d = Math.hypot(dx, dy, dz) || 1e-3;
      dx /= d; dy /= d; dz /= d;
      const toward = P.vx * dx + P.vy * dy + P.vz * dz, most = pullSpeed(d, len0, v0);
      // there (or there before the next look at it): let go, a little kick up
      if (d < (tree ? tree.r : 0.4) + 1.3 + Math.max(0, toward) * dt * 0.5 || heldT > holdFor) { arrive(); return; }
      if (walled(hx, hy, hz, anchor.x, anchor.y, anchor.z)) { release(); return; } // swung behind a wall, or one came between: the wire slips off
      stuckT = Math.hypot(P.x - lastX, P.y - lastY, P.z - lastZ) < STUCK_V * dt ? stuckT + dt : 0;
      lastX = P.x; lastY = P.y; lastZ = P.z;
      if (stuckT > STUCK) { arrive(); return; }
      // the pull (stronger near the tree, as the speed it makes for: pullSpeed), your weight, and the stick (sideways or
      // back; what points along the wire only adds to the pull)
      const near = Math.min(1, Math.max(0, 1 - d / len0)), pull = REEL_A * (1 + near);
      // sagging below the straight line you were shot along: the taut wire holds you up on it
      const under = (dy - rise) * d, lift = under > 0 ? Math.max(0, Math.min(2 * G_WIRE, G_WIRE + under * 30 - (P.vy - toward * rise) * 8)) : 0;
      const ax2 = dx * pull + wx * STEER_A, ay2 = dy * pull - G_WIRE + lift, az2 = dz * pull + wz * STEER_A;
      P.vx += ax2 * dt; P.vy += ay2 * dt; P.vz += az2 * dt;
      const over = P.vx * dx + P.vy * dy + P.vz * dz - most; // no quicker toward it than the pull has you by now
      if (over > 0) { P.vx -= over * dx; P.vy -= over * dy; P.vz -= over * dz; }
      const sp = Math.hypot(P.vx, P.vy, P.vz), top = Math.max(MAX_V, most);
      if (sp > top) { const k = top / sp; P.vx *= k; P.vy *= k; P.vz *= k; }
      len = Math.max(0.5, Math.min(len, d) - REEL_V * dt); // wound in, never let out
      P.hooked = true; P.jumping = true; P.flung = false;
      // the body faces where you steer (the stick; let go of it and it turns to where you're flying), and the chest
      // turns toward the rope so the hands stay on it (P.ropeYaw: the rope's bearing from the body, character.js)
      const sw = Math.hypot(wx, wz), hv = Math.hypot(P.vx, P.vz);
      if (sw > 0.2 || hv > 1.5) {
        const want = sw > 0.2 ? Math.atan2(wx, wz) : Math.atan2(P.vx, P.vz);
        const d = Math.atan2(Math.sin(want - P.face), Math.cos(want - P.face));
        P.face += d * Math.min(1, dt * 8);
      }
      const rb = Math.atan2(dx, dz) - P.face;
      P.ropeYaw = Math.atan2(Math.sin(rb), Math.cos(rb));
    },
    /** each frame after physics.step: the wire as a rope (no further than its length), and drawn */
    post() {
      if (state !== 'hooked') return;
      const hx = P.x, hy = P.y + HIP, hz = P.z;
      const ex = hx - anchor.x, ey = hy - anchor.y, ez = hz - anchor.z, d = Math.hypot(ex, ey, ez) || 1e-3;
      if (d > len) {
        const nx = ex / d, ny = ey / d, nz = ez / d;
        const tx = anchor.x + nx * len, tz = anchor.z + nz * len, ty = anchor.y + ny * len - HIP;
        if (moveTo) moveTo(tx, ty, tz); // drawn in, but stopped at walls and under roofs (physics.js)
        else { P.x = tx; P.z = tz; P.y = Math.max(ground(tx, tz), ty); }
        const out = P.vx * nx + P.vy * ny + P.vz * nz; // moving away along the wire: the wire takes it (a swing)
        if (out > 0) { P.vx -= out * nx; P.vy -= out * ny; P.vz -= out * nz; }
      }
    },
    /** each frame after the body is posed (hero.animate): the line drawn from the fist, wherever it is now — round a
     *  trunk, turning, swinging — so its end never comes away from the hand */
    render() {
      if (state === 'idle' || state === 'winding' || state === 'over') { tail.visible = false; return; }
      const hooked = state === 'hooked';
      if (!(hands && hands(top, low, hooked))) { top.set(P.x, P.y + HIP, P.z); low.copy(top); }
      from.copy(top);
      if (state === 'flying') { tip.copy(top).lerp(to.set(anchor.x, anchor.y, anchor.z), flyF); drawWire(tip.x, tip.y, tip.z); tail.visible = false; return; }
      drawWire(anchor.x, anchor.y, anchor.z);
      // through the lower fist: from the upper one, past the lower, a hand's breadth on
      lowEnd.copy(low).sub(top);
      const k = lowEnd.length();
      if (k > 0.02) {
        lowEnd.multiplyScalar((k + 0.25) / k).add(top);
        tail.position.copy(top); tail.lookAt(lowEnd); tail.scale.set(1, 1, top.distanceTo(lowEnd)); tail.visible = true;
      } else tail.visible = false;
    },
    /** for the players around you (net.js): what your grapple is doing, and where the hook is */
    get md() { return state === 'over' ? '' : grappleMd(state, anchor); },
    /**
     * another player on their grapple (md from grappleMd): the throw and the hang on their body (getChar()), their line
     * from their fists to the tree (the hook flying out first), and the sounds where they are. Made again each time
     * their md changes (net.js): thrown → hooked → '' (let go)
     */
    ghost(md, getChar) {
      const g = parseGrappleMd(md);
      if (!g) return null;
      const char = getChar ? getChar() : null;
      const w = new THREE.Mesh(wire.geometry, wireMat), hk = new THREE.Group(), tl = new THREE.Mesh(wire.geometry, wireMat);
      const head = new THREE.Mesh(hookHead.geometry, hookHead.material);
      const real = hookModel && hookModel();
      if (real) { real.scale.setScalar(1.6); real.rotation.set(-Math.PI / 2, 0, 0); hk.add(real); } else hk.add(head);
      w.frustumCulled = tl.frustumCulled = false;
      w.visible = hk.visible = tl.visible = false;
      scene.add(w, hk, tl);
      const a = new THREE.Vector3(g.x, g.y, g.z), f0 = new THREE.Vector3(), f1 = new THREE.Vector3(), end = new THREE.Vector3();
      let t = 0, cast = false, shown = true, PP = null, flyDur = 0;
      if (char) {
        if (g.k === 't') { char._grClip = 'grThrow'; char.play('grThrow', { upper: true, snap: true }); }
        else { char._grClip = 'grHang'; char.play('grHang', { loop: true }); }
      }
      if (g.k === 'k' && sfx) sfx.play('chop', { vol: 0.55, rate: 1.4, at: { x: a.x, z: a.z } }); // it bites
      const line = (from, to, m) => { m.position.copy(from); m.lookAt(to); m.scale.set(1, 1, Math.max(0.01, from.distanceTo(to))); };
      return {
        place(q, dt, peerP) {
          PP = peerP || PP;
          t += dt;
          if (g.k === 't' && !cast && t >= THROW_LEAD) { // the hook leaves the hand
            cast = true;
            flyDur = Math.hypot(a.x - q.x, a.y - (q.y + HIP), a.z - q.z) / HOOK_V;
            if (sfx) sfx.play('fishCast', { rate: 1.35, vol: 0.9, at: { x: q.x, z: q.z } });
          }
          if (PP && g.k === 'k') { const rb = Math.atan2(a.x - q.x, a.z - q.z) - q.f; PP.ropeYaw = Math.atan2(Math.sin(rb), Math.cos(rb)); }
          return null; // (the body walks, falls and swings as sent; the moves are clips on it)
        },
        /** after the body is posed this frame: the line from its fists */
        after() {
          const c = getChar ? getChar() : null;
          if (!shown || !c || !PP || (g.k === 't' && !cast)) { w.visible = hk.visible = tl.visible = false; return; }
          c.point('handR', FIST, f0); c.point('handL', FIST, f1);
          let to = a;
          if (g.k === 't') { const k = Math.min(1, (t - THROW_LEAD) / Math.max(1e-3, flyDur)); to = end.copy(f0).lerp(a, k); }
          line(f0, to, w); w.visible = true;
          hk.position.copy(to); hk.lookAt(f0); hk.rotateY(Math.PI); hk.visible = true;
          if (g.k === 'k') { // through the lower fist, a hand's breadth on
            end.copy(f1).sub(f0); const k = end.length();
            if (k > 0.02) { end.multiplyScalar((k + 0.25) / k).add(f0); line(f0, end, tl); tl.visible = true; } else tl.visible = false;
          } else tl.visible = false;
        },
        show(on) { shown = on; if (!on) w.visible = hk.visible = tl.visible = false; },
        dispose() {
          scene.remove(w, hk, tl);
          if (PP) PP.ropeYaw = undefined;
          const c = getChar ? getChar() : null;
          if (!c) return;
          if (g.k === 'k' && c._grClip === 'grHang') { c.play('grLetGo', { snap: true }); settleLater(c, PP, 'grLetGo'); } // let go: hands open
          else if (g.k === 't' && c._grClip === 'grThrow') settleLater(c, PP, 'grThrow');
        },
      };
    },
    /** one's place on the map is moved so far (round the ring of the blossom hills: curl/loop.js): the hook and its tree go with it */
    shift(dx, dz) { if (anchor) anchor = { ...anchor, x: anchor.x + dx, z: anchor.z + dz }; if (tree) tree = { ...tree, x: tree.x + dx, z: tree.z + dz }; aimed = null; lookT = 0; },
    /** stow it all (a respawn, a ride, the title screen) */
    reset() { release(); letGo = false; aimed = null; mark.visible = false; P.hooked = false; P.flung = false; },
  };
}
