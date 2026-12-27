// The rope bridges (출렁다리), alive: drawn, swaying, and walked on. Where they hang and their maths: bridgeSites.js;
// their shape: bridgeShape.js.
//
// The sway is a handful of slow waves. The wind's share is worked out from the shared clock, so every player sees the
// bridge swing the same way at the same moment. On top of that, near you, each wave is a weight on a spring: whoever is
// on the bridge presses the middle down, every step gives it a small kick (up and down, and to the side the foot falls
// on), a jump's landing a big one, and it swings on by itself and dies away. The shader bends the whole bridge by the
// same sum the feet go by (MOVE_GLSL / heave, sway, roll), so the planks are always right under them.
//
// The broad timber bridges by the plazas (b.timber: plazaCrossings.js, timberBridge.js) are the same thing standing still: no waves, and
// the rides may go over them (rideAt, gate).
//
// For the walking (physics.js): the deck is a thin slab (roofsAt, ceilingAt), its lie (grade) rather than the ground's
// far below decides the going, and the side ropes hold you in (hold) unless you jump over them. You swing with it.
import * as THREE from 'three';
import { bridgeList, bridgesAt, toBridge, fromBridge, restY, deckAt, heave, sway, roll, stillness, MOVE_GLSL, RAIL } from './bridgeSites.js';
import { buildBridge, bridgePaint, POST_AT, POST_V, POST_H } from './bridgeShape.js';
import { buildTimber, GATE_AT, GATE_V, GATE_H } from './timberBridge.js';
import { sample, peakSnow } from './world.js';
import { SHADOW_ONLY } from './layers.js';

export const SEE = 1100, NEAR = 85, SHADE = 130; // m: drawn at all; plank by plank; throwing a shadow
const FEEL = 260;                                // m: the springs run only for a bridge this near
const HEAVY = 0.14;                              // m: how far one person draws the middle down (a little more on a long bridge)
const STEP_WALK = 0.75, STEP_RUN = 1.15;         // m between footfalls
const G = 9.8, RIDE_UP = 1.2; // m/s²; m: how far under the planks a ride still counts as on them

/** how a bridge swings by itself: its waves' natural pace (rad/s) from how deep it hangs, as a hanging rope's is */
function paces(b) {
  const w = Math.sqrt(G / (8 * b.sag)) * Math.PI; // (a rope's wave n goes round n times this)
  return { v: [w * 1.7, w * 2, w * 3, w * 4], l: [Math.sqrt(G / (0.8 * b.sag)), Math.sqrt(G / (0.8 * b.sag)) * 1.9], r: [w * 1.35, w * 2.5] };
}
/** what the wind alone does to it at t (s, the shared clock); gust 1: an ordinary day, 2.2: a storm. Written into m */
export function windMove(b, t, gust, m) {
  const p = b.pace || (b.pace = paces(b)), f = b.i * 1.7, L = b.L;
  // (breaths of wind: it freshens and falls off over some tens of seconds)
  const k = gust * (0.45 + 0.35 * Math.sin(t * 0.13 + f) + 0.2 * Math.sin(t * 0.31 + f * 2.3));
  m.l[0] = k * (0.03 + L * 0.0013) * (0.7 * Math.sin(p.l[0] * t + f) + 0.45 * Math.sin(p.l[0] * 0.83 * t + f * 3) + 0.35);
  m.l[1] = k * (0.012 + L * 0.0004) * Math.sin(p.l[1] * t + f * 2);
  m.v[0] = k * (0.004 + L * 0.0002) * Math.sin(p.v[0] * t * 0.9 + f);
  m.v[1] = k * (0.012 + L * 0.0004) * Math.sin(p.v[1] * t + f * 4);
  m.v[2] = k * (0.009 + L * 0.0002) * Math.sin(p.v[2] * t * 0.97 + f * 5);
  m.v[3] = 0;
  m.r[0] = k * 0.022 * Math.sin(p.l[0] * t + f + 0.8);
  m.r[1] = k * 0.012 * Math.sin(p.r[0] * 0.6 * t + f * 6);
  return m;
}

/** bends a Lambert (or depth) material's vertices by the bridge's motion. px: a rope is never drawn thinner than this
 *  many metres for each metre away (0: as it is) */
export function bend(mat, U, fat) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aMove; uniform float uPx;\n${MOVE_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec3 bm = bridgeMove(aMove.x);
    transformed.y += bm.y + bm.z * transformed.x; transformed.x += bm.x - bm.z * aMove.y;
    ${fat ? `if (aMove.z > 0.) transformed += normal * max(0., distance((modelMatrix * vec4(transformed, 1.)).xyz, cameraPosition) * uPx - aMove.z);` : ''} }`);
  };
  mat.customProgramCacheKey = () => 'ropebridge' + (fat ? 'F' : '');
  return mat;
}

/** warm(mesh) → a promise: its shaders built for the picture it goes into (main.js) */
export function createBridges(scene, { warm = null } = {}) {
  const list = bridgeList();
  const tex = new THREE.DataTexture(bridgePaint(256), 256, 256, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  const uPx = { value: 0.00018 }; // (0.3 of a pixel to each side of the rope's middle, on a phone's screen)

  for (const b of list) {
    b.move = stillness(); b.wind = stillness(); b.q = [0, 0, 0, 0, 0, 0, 0, 0]; b.w = [0, 0, 0, 0, 0, 0, 0, 0]; // (the springs: four up and down, two to the side, two of roll; where they are, how fast)
    b.pace = b.timber ? null : paces(b); b.people = new Map(); b.slots = [null, null, null, null]; b.live = false; b.d = Infinity;
  }

  /* ---------- the picture ---------- */
  let ready = false, warming = false;
  function makeView(b) {
    const U = { uV: { value: new THREE.Vector4() }, uLR: { value: new THREE.Vector4() }, uOn1: { value: new THREE.Vector4() }, uOn2: { value: new THREE.Vector4() }, uSpan: { value: b.L }, uPx };
    const mat = bend(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true }), U, true);
    const depth = bend(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U, false);
    const g = new THREE.Group(); g.name = 'rope bridge'; g.position.set(b.ax, b.ya, b.az); g.rotation.y = Math.atan2(b.dx, b.dz); g.visible = false;
    g.updateMatrixWorld(true); scene.add(g);
    b.view = { U, mat, depth, g, far: null, near: null, shade: null, job: null, near_: false };
  }
  const ground = (b) => (s, v) => { const [x, z] = fromBridge(b, s, v); return sample(x, z).h; };
  const snowOn = (b) => { const [x, z] = fromBridge(b, 0); return peakSnow(sample(x, z)); };
  function mesh(b, a, mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(a.color, 3)); g.setAttribute('aMove', new THREE.BufferAttribute(a.move, 3));
    g.setIndex(new THREE.BufferAttribute(a.index, 1)); g.computeBoundingSphere(); g.boundingSphere.radius += 2; // (room to swing)
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; b.view.g.add(m); m.updateMatrixWorld(true);
    return m;
  }
  function dropView(b) {
    const v = b.view; if (!v) return;
    for (const m of [v.far, v.near]) if (m) m.geometry.dispose();
    v.mat.dispose(); v.depth.dispose(); scene.remove(v.g); b.view = null;
  }
  /** one step of the making, for the nearest bridge that wants one */
  function make(b) {
    if (!b.view) { makeView(b); return; }
    const v = b.view;
    if (!v.job) v.job = { it: (b.timber ? buildTimber : buildBridge)(b, { far: !v.far, ground: ground(b), snow: snowOn(b) }), far: !v.far };
    const r = v.job.it.next();
    if (!r.done) return;
    const m = mesh(b, r.value, v.mat);
    if (v.job.far) {
      v.far = m; m.name = 'rope bridge (far)';
      const s = v.shade = new THREE.Mesh(m.geometry, v.mat); s.name = 'rope bridge (shadow)'; s.customDepthMaterial = v.depth; s.castShadow = true; s.layers.set(SHADOW_ONLY); s.visible = false; v.g.add(s); s.updateMatrixWorld(true);
      if (!ready && !warming) { // the first one: its shaders built before it is shown
        warming = true; Promise.resolve(warm ? warm(v.g) : null).catch(() => {}).then(() => { ready = true; });
      }
    } else { v.near = m; m.name = 'rope bridge (near)'; m.visible = false; }
    v.job = null;
  }
  const wants = (b) => (b.d < SEE && (!b.view || !b.view.far)) || (b.d < NEAR + 60 && b.view && !b.view.near);
  function show(b) {
    const v = b.view; if (!v || !v.far) return;
    v.g.visible = ready && b.d < SEE;
    if (!v.g.visible) return;
    const close = !!v.near && b.d < NEAR + (v.near_ ? 8 : 0); v.near_ = close; // (a little slack, so it doesn't flicker between the two)
    v.far.visible = !close; if (v.near) v.near.visible = close;
    v.shade.visible = b.d < SHADE;
    const m = b.move, U = v.U;
    U.uV.value.fromArray(m.v); U.uLR.value.set(m.l[0], m.l[1], m.r[0], m.r[1]); U.uOn1.value.fromArray(m.on, 0); U.uOn2.value.fromArray(m.on, 4);
  }

  /* ---------- the motion ---------- */
  function kick(b, u, v, up, side = 0) { // a push at u: up (m/s, < 0 down), and to the side
    if (u <= 0 || u >= 1) return;
    const w = b.w;
    w[0] += up * 0.35 * Math.sin(Math.PI * u); w[1] += up * Math.sin(2 * Math.PI * u); w[2] += up * Math.sin(3 * Math.PI * u); w[3] += up * 0.8 * Math.sin(4 * Math.PI * u);
    w[4] += side * Math.sin(Math.PI * u); w[5] += side * 0.6 * Math.sin(2 * Math.PI * u);
    const turn = up * v * 0.35 + side * 0.3; w[6] += turn * Math.sin(Math.PI * u); w[7] += turn * Math.sin(2 * Math.PI * u);
  }
  /** someone on (or over) the bridge this frame: x along (m), across, how fast, feet down */
  function person(b, id, s, v, speed, down, dt) {
    let p = b.people.get(id);
    if (!p) { p = { u: 0, v: 0, w: 0, go: 0, foot: 1, down: false, seen: 0, slot: -1 }; b.people.set(id, p); }
    const u = s / b.L; p.v = v; p.seen = 2; p.want = down ? (HEAVY + b.L * 0.0008) * 0.5 : 0; p.u = u;
    if (down && speed > 0.3) {
      p.go += speed * dt;
      const run = Math.max(0, Math.min(1, (speed - 2.6) / 2.2)), stride = STEP_WALK + (STEP_RUN - STEP_WALK) * run;
      if (p.go >= stride) { p.go %= stride; p.foot = -p.foot; kick(b, u, v, -(0.05 + 0.11 * run), p.foot * (0.028 + 0.05 * run)); }
    }
    p.down = down;
  }
  function settle(b, dt) {
    const m = b.move, c = b.wind, P = b.pace, W = [...P.v, ...P.l, ...P.r];
    // those on it: their weight comes on and off smoothly; the four heaviest press the ropes down, the rest only step
    let lean = 0;
    for (const [id, p] of b.people) {
      p.seen--; const want = p.seen >= 0 ? p.want : 0;
      p.w += (want - p.w) * Math.min(1, dt * (want > p.w ? 9 : 6)); lean += -p.v * p.w;
      if (p.seen < 0 && p.w < 0.002) { if (p.slot >= 0) { b.slots[p.slot] = null; m.on[p.slot * 2 + 1] = 0; } b.people.delete(id); continue; }
      if (p.slot < 0) { const k = b.slots.indexOf(null); if (k >= 0) { b.slots[k] = p; p.slot = k; } }
      if (p.slot >= 0) { m.on[p.slot * 2] = Math.max(0.001, Math.min(0.999, p.u)); m.on[p.slot * 2 + 1] = p.w; }
    }
    // (roll > 0 lifts the side v > 0: a weight off the middle presses its own side down)
    const rest = [0, 0, 0, 0, 0, 0, Math.max(-0.07, Math.min(0.07, lean * 0.7)), 0], n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
    for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) {
      const w = Math.min(9, W[k]), z = k < 4 ? 0.055 : k < 6 ? 0.07 : 0.12; // (how quickly it dies away)
      b.w[k] += (-(w * w) * (b.q[k] - rest[k]) - 2 * z * w * b.w[k]) * h; b.q[k] += b.w[k] * h;
      const top = k < 4 ? 0.34 : k < 6 ? 0.45 : 0.16; if (Math.abs(b.q[k]) > top) { b.q[k] = Math.sign(b.q[k]) * top; b.w[k] *= 0.5; } // (the ropes only give so far)
    }
    for (let k = 0; k < 4; k++) m.v[k] = c.v[k] + b.q[k];
    m.l[0] = c.l[0] + b.q[4]; m.l[1] = c.l[1] + b.q[5]; m.r[0] = c.r[0] + b.q[6]; m.r[1] = c.r[1] + b.q[7];
    b.live = b.people.size > 0 || b.q.some((q) => Math.abs(q) > 0.0008);
  }

  /* ---------- you ---------- */
  const sv = [0, 0], sv0 = [0, 0];
  let on = null, onS = 0, drop = 0, bob = 0, wasDown = true;
  /** the bridge whose deck lies over or under (x, z), its height there and where on it: { b, s, v, top } or null */
  const hit = { b: null, s: 0, v: 0, top: 0 };
  function find(x, z) {
    for (const b of bridgesAt(x, z)) {
      const [s, v] = toBridge(b, x, z, sv), top = deckAt(b, b.move, s, v);
      if (top !== null) { hit.b = b; hit.s = s; hit.v = v - sway(b.move, s / b.L); hit.top = top; return hit; }
    }
    return null;
  }
  const NONE = [], SLAB = [{ under: 0, top: 0 }];

  return {
    list,
    /** you stand on one */
    get on() { return !!on; },
    /** …with the ground far below: nothing down there is at hand (main.js refreshContext) */
    get over() { return !!on && drop > 2.2; },
    /** how much of your height just now is the bridge bouncing (m): the camera takes only a part of it */
    get bob() { return on ? bob : 0; },
    /** each frame before the walking. t: the shared clock (s); gust: how hard it blows (1 an ordinary day) */
    update(dt, t, x, z, gust = 1) {
      let best = null;
      for (const b of list) {
        const [s, v] = toBridge(b, x, z, sv);
        b.d = Math.hypot(Math.max(0, -s, s - b.L), v);
        if (b.timber && b.d < SEE + 50) { if (wants(b) && (!best || b.d < best.d)) best = b; } // (it stands still)
        else if (b.d < SEE + 50) {
          const u = on === b ? onS / b.L : 0, was = on === b ? sway(b.move, u) : 0;
          windMove(b, t, gust, b.wind);
          if (b.d < FEEL || b.live) settle(b, dt); else { const m = b.move, c = b.wind; for (let k = 0; k < 4; k++) m.v[k] = c.v[k]; m.l[0] = c.l[0]; m.l[1] = c.l[1]; m.r[0] = c.r[0]; m.r[1] = c.r[1]; }
          if (on === b) b.carry = sway(b.move, u) - was;
          if (wants(b) && (!best || b.d < best.d)) best = b;
        } else if (b.view && b.d > SEE + 400) dropView(b);
        show(b);
      }
      if (best) make(best);
    },
    /** you swing with it: P moved as far as the deck went to the side since the last frame (before physics.step) */
    carry(P) { if (on && P.grounded && on.carry) { P.x += on.dz * on.carry; P.z -= on.dx * on.carry; on.carry = 0; } },
    /** after the walking: are you on one, and what your feet do to it. free: on foot; impact: how hard you came down */
    feel(P, dt, free, impact = 0) {
      const f = free && !P.swim ? find(P.x, P.z) : null, stood = !!f && P.grounded && Math.abs(P.y - f.top) < 0.3;
      if (stood) {
        on = f.b; onS = f.s; drop = f.top - sample(P.x, P.z).h; bob = heave(f.b, f.b.move, f.s / f.b.L); const u = f.s / f.b.L;
        for (let k = 0; k < 8; k += 2) { const w = f.b.move.on[k + 1]; if (w > 0) bob += 4 * w * Math.min(u * (1 - f.b.move.on[k]), f.b.move.on[k] * (1 - u)); } // (its slow sinking under your weight is no bounce)
        if (!f.b.timber && !wasDown && impact > 1) kick(f.b, u, f.v, -Math.min(1.1, 0.12 + impact * 0.055), 0);
        if (!f.b.timber) person(f.b, 'me', f.s, f.v, Math.hypot(P.vx, P.vz), true, dt);
      } else on = null;
      P.deck = stood ? (f.b.timber ? 'timber' : 'rope') : false; wasDown = stood || (!!P.grounded && !f);
    },
    /** another player who may be on one: their feet put on its deck as it lies here (net.js), and their steps in it */
    peer(id, q, speed, dt) {
      const f = find(q.x, q.z);
      if (!f || Math.abs(q.y - f.top) > 0.75) return;
      q.y = f.top; if (!f.b.timber) person(f.b, id, f.s, f.v, speed, true, dt);
    },

    /* ---- for physics.js ---- */
    /** the deck over (x, z) as a slab */
    roofsAt(x, z) { const f = find(x, z); if (!f) return NONE; SLAB[0].under = f.top - f.b.thick; SLAB[0].top = f.top; return SLAB; },
    ceilingAt(x, z) { const f = find(x, z); return f ? f.top - f.b.thick : Infinity; },
    /** standing on (or just over) the deck: its lie, rise per metre along x and z, into out; false: not on one */
    grade(P, out) {
      const f = find(P.x, P.z);
      if (!f || Math.abs(P.y - f.top) > 0.45) return false;
      const b = f.b, u = f.s / b.L, e = 0.35, a = (restY(b, f.s + e) + heave(b, b.move, u + e / b.L) - restY(b, f.s - e) - heave(b, b.move, u - e / b.L)) / (2 * e), r = roll(b.move, u);
      out[0] = a * b.dx + r * b.dz; out[1] = a * b.dz - r * b.dx;
      return true;
    },
    /** the side ropes: gone from (x0, z0) to where P is, you stay between them (or outside them), unless over their top */
    hold(P, x0, z0) {
      for (const b of bridgesAt(P.x, P.z)) {
        const [s, v] = toBridge(b, P.x, P.z, sv);
        if (s < 0.2 || s > b.L - 0.2 || Math.abs(v) > b.half + 2) continue;
        const u = s / b.L, l = sway(b.move, u), top = restY(b, s) + heave(b, b.move, u) + roll(b.move, u) * Math.max(-b.half, Math.min(b.half, v - l));
        if (P.y < top - 0.35 || P.y > top + RAIL - 0.12) continue; // (under it, or over the hand rope: a jump takes you out)
        const [s0, v0] = toBridge(b, x0, z0, sv0), a = v - l, a0 = v0 - l;
        let to = a;
        if (Math.abs(a0) <= b.half || s0 < 0.2 || s0 > b.L - 0.2) { if (Math.abs(a) > b.walk && Math.abs(a0) <= b.half) to = Math.sign(a) * Math.max(b.walk, Math.min(Math.abs(a), Math.abs(a0) - 0.01)); }
        else if (Math.abs(a) < b.half + 0.3) to = Math.sign(a0) * (b.half + 0.3); // (from outside: the net is a wall)
        if (to === a) continue;
        P.x += b.dz * (to - a); P.z -= b.dx * (to - a);
        const out = P.vx * b.dz - P.vz * b.dx; // how fast it was going across
        if (out * (a - to) > 0) { P.vx -= out * b.dz; P.vz += out * b.dx; }
      }
    },
    /** the posts, solid: [{ x, z, r, top }] of the bridges close by */
    colliders(x, z) {
      const near = bridgesAt(x, z); if (!near.length) return NONE;
      const res = [];
      for (const b of near) { const at = b.timber ? GATE_AT : POST_AT, off = b.timber ? GATE_V : POST_V, high = b.timber ? GATE_H : POST_H; b.posts = b.posts || [[-at, b.ya], [b.L + at, b.yb]].flatMap(([s, y]) => [-off, off].map((v) => { const [px, pz] = fromBridge(b, s, v); return { x: px, z: pz, r: 0.15, top: y + high }; })); res.push(...b.posts); }
      return res;
    },
    /** does the straight line between the two points go through a deck? (a grapple's wire) */
    crosses(ax, ay, az, bx, by, bz) {
      const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6)); let was = 0;
      for (let k = 0; k <= n; k++) {
        const q = k / n, f = find(ax + (bx - ax) * q, az + (bz - az) * q), side = f ? Math.sign(ay + (by - ay) * q - f.top) : 0;
        if (side && was && side !== was) return true;
        was = side;
      }
      return false;
    },

    /* ---- for whoever else asks ---- */
    /** the deck under feet at height y over (x, z) (up to `reach` below its top counts too), or null */
    floorAt(x, z, y = Infinity, reach = 0.5) { const f = find(x, z); return f && y >= f.top - reach ? f.top : null; },
    /** flown into its side from below or beside (a glider: feet at y, head at y + tall): the way out, [nx, nz, x, z], or null */
    bump(x, z, y, tall) {
      for (const b of bridgesAt(x, z)) {
        const [s, v] = toBridge(b, x, z, sv); if (s < -0.6 || s > b.L + 0.6) continue;
        const u = s / b.L, a = v - sway(b.move, u), top = restY(b, s) + heave(b, b.move, u); if (Math.abs(a) > b.half + 0.5 || y > top - 0.5 || y + tall < top - b.thick) continue;
        const o = Math.sign(a) || 1, d = b.half + 0.52 - Math.abs(a);
        return [b.dz * o, -b.dx * o, x + b.dz * o * d, z - b.dx * o * d];
      }
      return null;
    },
    /** may a ride (at height y) go here? Not up a rope bridge's ramp and between its posts: too narrow. On a timber bridge
     *  all the way over, between its rails; and not in under one with too little room (a hovercraft on the river) */
    gate(x, z, y = Infinity) {
      for (const b of bridgesAt(x, z)) {
        const [s, v] = toBridge(b, x, z, sv);
        if (b.timber) {
          if (s < -0.6 || s > b.L + 0.6) continue;
          const a = Math.abs(v), top = restY(b, s);
          if (y < top - RIDE_UP) { if (a < b.half + 0.9 && y + 2.7 > top - b.thick) return 'rail'; } else if (y < top + 2.5 && a > b.half - 0.75 && a < b.half + 0.9) return 'rail';
          continue;
        }
        if (Math.abs(v) < 2 && ((s > -b.ramp - 1 && s < 2) || (s > b.L - 2 && s < b.L + b.ramp + 1))) return 'bridge';
      }
      return '';
    },
    /** a timber bridge's planks for a ride at height y over (x, z) (it may roll up onto them from a little below), or null */
    rideAt(x, z, y = Infinity) { const f = find(x, z); return f && f.b.timber && y >= f.top - RIDE_UP ? f.top : null; },
    /** the camera's height at (cx, cz): not down through the deck you stand on */
    eye(cx, cz, cy) { const f = on ? find(cx, cz) : null; return f && f.b === on ? Math.max(cy, f.top + 0.55) : cy; },
    /** where to stand at (x, z): on the deck, or null */
    standY(x, z) { const f = find(x, z); return f ? f.top : null; },
  };
}
