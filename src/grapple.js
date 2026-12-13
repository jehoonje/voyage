// The grapple (Lv.20): a wire shot into a tree, and you are hauled to it like a magnet — then, in the air, the next
// tree and the next, swinging from one to another.
//
// A small physics model rather than a script:
//   · the hook flies out (~140 m/s) to a point high on the trunk of a tree ahead (the one you face or steer toward,
//     6–30 m off, not hidden behind a hill); when it bites, you are on the wire
//   · on the wire: a steady pull along it (REEL_A), your weight (G_WIRE, lighter than on foot: the wire holds you),
//     and the stick: pushing sideways or back gives a push that way (STEER_A) — the wire turns that into a swing,
//     as a pendulum does (the wire only ever shortens: you are never let out further than you were)
//   · let go (the button again, or Jump) and you fly on with what you had — the air barely slows you (P.flung) —
//     and can fire again in the air, at the next tree
//   · close to the tree you let go by yourself with a little kick up, to land on it or carry on past it
// physics.js still moves you, stops you at trunks and walls, and lands you; this file only says how the wire pulls.
import * as THREE from 'three';
import { sample } from './world.js';

const RANGE = 30, MIN_RANGE = 6;     // m: how far the hook reaches, and the nearest a tree is worth a shot
const CONE = 1.1;                    // rad either side of where you aim that a tree can be picked
const HOOK_V = 140;                  // m/s: the hook in flight
const REEL_A = 34;                   // m/s²: the pull along the wire
const REEL_V = 12;                   // m/s: how fast the wire is wound in
const MAX_V = 26;                    // m/s: the fastest the wire takes you
const G_WIRE = 15;                   // m/s²: your weight on the wire
const STEER_A = 16;                  // m/s²: the stick, pushing you about on the wire
const HOLD = 3;                      // s: the longest one wire holds before it lets go
const ANCHOR = 0.62;                 // how far up the tree the hook bites (share of its height; 9 m at most)
export const HIP = 1.35;             // m above P.y where the wire is held: the hands, up over the head (the hang clip)
const LET_GO_KICK = 5.5;             // m/s up as you let go by the tree
export const THROW_LEAD = 0.14;      // s: the arm's whip forward (the throw clip, tools/grapple.blend.py RELEASE) before the hook leaves the hand

/** canUse(): whether you have it on (the item, worn: main.js); hands(top, low, hooked): where the fists hold the line
 *  this frame (world; top: the fist the line leaves from, low: the other one on it; false: no body drawn, use HIP);
 *  hookModel(): a copy of the hook to fly out, or null for a plain one */
export function createGrapple({ scene, P, world, fx, sfx, buzz = () => {}, canUse = () => true, hands = null, hookModel = null }) {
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
  let state = 'idle'; // idle · winding (the arm swings) · flying (the hook on its way) · hooked
  let windT = 0;
  let anchor = null, tree = null, len = 0, flyT = 0, flyDur = 0, heldT = 0, lookT = 0, aimed = null, cool = 0;
  const from = new THREE.Vector3(), to = new THREE.Vector3(), tip = new THREE.Vector3();

  const unlocked = () => !!canUse();
  const anchorOf = (t) => ({ x: t.x, y: t.y + Math.min(9, Math.max(2.2, t.top * ANCHOR)), z: t.z });

  /** the hill in the way? (the terrain between your hip and the point, sampled along the line) */
  function clearLine(ax, ay, az, bx, by, bz) {
    for (let k = 1; k < 8; k++) {
      const f = k / 8, x = ax + (bx - ax) * f, z = az + (bz - az) * f, y = ay + (by - ay) * f;
      if (sample(x, z).h > y - 0.2) return false;
    }
    return true;
  }

  /** the best tree to shoot at from here, aiming along (ax, az): near the middle of the aim, a good way off, above you */
  function pick(ax, az) {
    const al = Math.hypot(ax, az) || 1, ux = ax / al, uz = az / al;
    world.grappleTrees(P.x, P.z, RANGE, trees);
    let best = null, bestScore = Infinity;
    const hy = P.y + HIP;
    for (const t of trees) {
      const a = anchorOf(t), dx = a.x - P.x, dz = a.z - P.z, flat = Math.hypot(dx, dz);
      if (flat < MIN_RANGE + t.r) continue;
      const d = Math.hypot(flat, a.y - hy);
      if (d > RANGE) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * ux + dz * uz) / flat)));
      if (ang > CONE) continue;
      if (!clearLine(P.x, hy, P.z, a.x, a.y, a.z)) continue;
      const score = ang * 9 + Math.abs(d - 16) * 0.35 - Math.max(0, Math.min(4, a.y - hy)) * 0.5;
      if (score < bestScore) { bestScore = score; best = { t, a }; }
    }
    return best;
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

  function release(kick = 0) {
    if (state === 'idle') return;
    letGo = state === 'hooked'; // (let go of the rope: the body shows it — main.js plays grLetGo)
    state = 'idle'; anchor = tree = null;
    wire.visible = hookHead.visible = tail.visible = false;
    P.hooked = false; P.ropeYaw = undefined;
    if (!P.grounded) { P.flung = true; P.jumping = true; }
    if (kick) P.vy = Math.max(P.vy, kick);
    cool = 0.2;
  }

  return {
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
      if (state !== 'idle') { release(); return true; }
      if (cool > 0) return false;
      const got = pick(ax, az) || aimed;
      if (!got) return false;
      tree = got.t; anchor = got.a;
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
        const f = Math.min(1, flyT / Math.max(1e-3, flyDur));
        flyF = f; // (drawn from the fist in render, once the body is posed)
        if (f >= 1) { // it bites
          state = 'hooked';
          len = Math.hypot(anchor.x - P.x, anchor.y - (P.y + HIP), anchor.z - P.z);
          if (fx) fx.chips(anchor.x, anchor.y, anchor.z, 6, tree ? tree.y : anchor.y - 3);
          if (sfx) sfx.play('chop', { vol: 0.55, rate: 1.4, at: { x: anchor.x, z: anchor.z } });
          buzz('medium');
          P.grounded = false; P.jumping = true; P.flung = false;
          if (P.vy < 2) P.vy = Math.max(P.vy, 2.5); // off the ground as the wire takes you
        }
        return;
      }
      // on the wire
      heldT += dt;
      const hx = P.x, hy = P.y + HIP, hz = P.z;
      let dx = anchor.x - hx, dy = anchor.y - hy, dz = anchor.z - hz;
      const d = Math.hypot(dx, dy, dz) || 1e-3;
      dx /= d; dy /= d; dz /= d;
      if (d < (tree ? tree.r : 0.4) + 1.3 || heldT > HOLD) { release(LET_GO_KICK); return; } // there: let go, a little kick up
      // the pull, your weight, and the stick (sideways or back; what points along the wire only adds to the pull)
      let ax2 = dx * REEL_A + wx * STEER_A, ay2 = dy * REEL_A - G_WIRE, az2 = dz * REEL_A + wz * STEER_A;
      P.vx += ax2 * dt; P.vy += ay2 * dt; P.vz += az2 * dt;
      const sp = Math.hypot(P.vx, P.vy, P.vz);
      if (sp > MAX_V) { const k = MAX_V / sp; P.vx *= k; P.vy *= k; P.vz *= k; }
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
        P.x = anchor.x + nx * len; P.z = anchor.z + nz * len;
        const ny2 = anchor.y + ny * len - HIP, g = sample(P.x, P.z).h;
        P.y = Math.max(g, ny2);
        const out = P.vx * nx + P.vy * ny + P.vz * nz; // moving away along the wire: the wire takes it (a swing)
        if (out > 0) { P.vx -= out * nx; P.vy -= out * ny; P.vz -= out * nz; }
      }
    },
    /** each frame after the body is posed (hero.animate): the line drawn from the fist, wherever it is now — round a
     *  trunk, turning, swinging — so its end never comes away from the hand */
    render() {
      if (state === 'idle' || state === 'winding') { tail.visible = false; return; }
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
    /** stow it all (a respawn, a ride, the title screen) */
    reset() { release(); letGo = false; aimed = null; mark.visible = false; P.hooked = false; P.flung = false; },
  };
}
