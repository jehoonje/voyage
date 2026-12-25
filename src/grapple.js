// The grapple (Lv.20): a wire shot into a tree, and you are hauled to it like a magnet — then, in the air, the next
// tree and the next, swinging from one to another.
//
// A small physics model rather than a script:
//   · the hook flies out (~140 m/s) to a point high on the trunk of a tree ahead (the one you face or steer toward,
//     6–30 m off (further from Lv.15: grappleReach), not hidden behind a hill); when it bites, you are on the wire
//   · on the wire: a steady pull along it (REEL_A), your weight (G_WIRE, lighter than on foot: the wire holds you),
//     and the stick: pushing sideways or back gives a push that way (STEER_A) — the wire turns that into a swing,
//     as a pendulum does (the wire only ever shortens: you are never let out further than you were)
//   · let go (the button again, or Jump) and you fly on with what you had — the air barely slows you (P.flung) —
//     and can fire again in the air, at the next tree
//   · close to the tree you let go by yourself with a little kick up, to land on it or carry on past it
// physics.js still moves you, stops you at trunks and walls, and lands you; this file only says how the wire pulls.
import * as THREE from 'three';
import { sample } from './world.js';

const RANGE = 30, MIN_RANGE = 6;     // m: how far the hook reaches (at first), and the nearest a tree is worth a shot
export const REACH_FROM = 15, REACH_STEP = 1.5, REACH_MAX = 60; // from Lv.15 each level lets it reach 1.5 m further, to 60 m (Lv.34)
/** how far the hook reaches at a level (m) */
export const grappleReach = (lvl) => Math.min(REACH_MAX, RANGE + REACH_STEP * Math.max(0, (lvl | 0) - REACH_FROM + 1));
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
const FIST = [0, -0.06, 0];          // the fist: 6 cm down the hand from the wrist (as main.js has it for you)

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
  lineBlocked = null, moveTo = null }) {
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
  let state = 'idle'; // idle · winding (the arm swings) · flying (the hook on its way) · hooked
  let windT = 0;
  let anchor = null, tree = null, len = 0, holdFor = HOLD, flyT = 0, flyDur = 0, heldT = 0, lookT = 0, aimed = null, cool = 0;
  const from = new THREE.Vector3(), to = new THREE.Vector3(), tip = new THREE.Vector3();

  const unlocked = () => !!canUse();
  const anchorOf = (t) => { const up = Math.min(9, Math.max(2.2, t.top * ANCHOR)); return { x: t.x + (t.lx || 0) * up, y: t.y + up, z: t.z + (t.lz || 0) * up }; }; // (lx, lz: a leaning palm's trunk drifts this far per metre up: chunks.js)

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
    const reach = grappleReach(level());
    world.grappleTrees(P.x, P.z, reach, trees);
    const found = [];
    const hy = P.y + HIP;
    for (const t of trees) {
      const a = anchorOf(t), dx = a.x - P.x, dz = a.z - P.z, flat = Math.hypot(dx, dz);
      if (flat < MIN_RANGE + t.r) continue;
      const d = Math.hypot(flat, a.y - hy);
      if (d > reach) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * ux + dz * uz) / flat)));
      if (ang > CONE) continue;
      if (!clearLine(P.x, hy, P.z, a.x, a.y, a.z)) continue;
      const score = ang * 9 + Math.abs(d - 16) * 0.35 - Math.max(0, Math.min(4, a.y - hy)) * 0.5;
      found.push({ t, a, score });
    }
    // the best one with nothing built in the way (no tree hooked through a wall or a roof)
    found.sort((p, q) => p.score - q.score);
    for (let k = 0; k < found.length && k < 6; k++) if (!walled(P.x, hy, P.z, found[k].a.x, found[k].a.y, found[k].a.z)) return { t: found[k].t, a: found[k].a };
    return null;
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
      const got = pick(ax, az) || aimed; // (aimed: looked for a moment ago, clear of walls too)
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
        if (walled(P.x, P.y + HIP, P.z, anchor.x, anchor.y, anchor.z)) { release(); return; } // a wall came between: it falls short
        const f = Math.min(1, flyT / Math.max(1e-3, flyDur));
        flyF = f; // (drawn from the fist in render, once the body is posed)
        if (f >= 1) { // it bites
          state = 'hooked';
          len = Math.hypot(anchor.x - P.x, anchor.y - (P.y + HIP), anchor.z - P.z);
          holdFor = HOLD + Math.max(0, len - RANGE) / MAX_V; // (a longer wire, from Lv.15: held long enough to get there)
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
      if (d < (tree ? tree.r : 0.4) + 1.3 || heldT > holdFor) { release(LET_GO_KICK); return; } // there: let go, a little kick up
      if (walled(hx, hy, hz, anchor.x, anchor.y, anchor.z)) { release(); return; } // swung behind a wall, or one came between: the wire slips off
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
        const tx = anchor.x + nx * len, tz = anchor.z + nz * len, ty = anchor.y + ny * len - HIP;
        if (moveTo) moveTo(tx, ty, tz); // drawn in, but stopped at walls and under roofs (physics.js)
        else { P.x = tx; P.z = tz; P.y = Math.max(sample(tx, tz).h, ty); }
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
    /** for the players around you (net.js): what your grapple is doing, and where the hook is */
    get md() { return grappleMd(state, anchor); },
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
    /** stow it all (a respawn, a ride, the title screen) */
    reset() { release(); letGo = false; aimed = null; mark.visible = false; P.hooked = false; P.flung = false; },
  };
}
