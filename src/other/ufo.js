// The UFO (UFO): the one ride of the other side, from Lv.30. Two smooth cones of bare cement grown together at the waist, their
// ends cut off flat; one sits astride the waist, a little stick on a hump of the same cement before one. Nothing on it
// turns, shines or opens.
//
// Called from Ride it comes down out of the sky to where you stand and takes you up. The stick, Up (Jump, Space) and Down
// (its neighbour, C) fly it (ufoFlight.js: how). Getting off, it sets you down first, wherever you are; over the sea, on the
// water, where it will not go itself. Then it is off again.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flyUfo, speedOf, UFO_LVL, CLEAR } from './ufoFlight.js';
import { sstep, mix, clamp } from '../noise.js';
import { SWIM_Y } from '../physics.js';

const MID = -0.24; // m: the hull's middle, from the rider's feet as they would stand (the hips come out on the waist)
const COME = 1.5, GO = 1.3; // s
const ENDS = 0.46, WAIST = 0.55, BROAD = 0.75, HALF = 1.68, RING = 0.84, HUMP = 0.45; // m: its measures

/* ---------- what it is made of ---------- */
/** r at z along the hull */
export function hullAt(z) { const a = Math.abs(z); if (a > RING) return mix(BROAD, ENDS, (a - RING) / (HALF - RING)); const t = a / RING, s = (Math.sqrt(t * t + 0.03) - 0.1732) / (Math.sqrt(1.03) - 0.1732); return mix(WAIST, BROAD, s); }
let SHAPE = null, STICK = null, CEMENT = null, RUBBER = null;
function shapes() {
  if (SHAPE) return;
  const lathe = (pts, n = 72) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n); g.rotateX(Math.PI / 2); return g; }, run = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(a, b, i / n); return [hullAt(z), z]; });
  const e = 0.02, parts = [lathe(run(-HALF + e, -RING, 6)), lathe(run(-RING, RING, 26)), lathe(run(RING, HALF - e, 6)), // (each its own: the edges between stay crisp)
    lathe([[0, -HALF], [ENDS - e, -HALF], [ENDS, -HALF + e]]), lathe([[ENDS, HALF - e], [ENDS - e, HALF], [0, HALF]])];
  const hump = new THREE.LatheGeometry([[0.29, -0.2], [0.265, 0.1], [0.245, 0.17], [0.2, 0.215], [0.12, 0.235], [0, 0.24]].map(([r, y]) => new THREE.Vector2(r, y)), 32); hump.scale(0.68, 0.62, 0.84); hump.translate(0, hullAt(HUMP) - 0.01, HUMP); parts.push(hump);
  SHAPE = mergeGeometries(parts.map((g) => { const q = g.toNonIndexed(); q.deleteAttribute('uv'); return q; }));
  const cyl = (r0, r1, h, y) => new THREE.CylinderGeometry(r1, r0, h, 14).translate(0, y, 0);
  STICK = mergeGeometries([cyl(0.075, 0.07, 0.03, 0.01), cyl(0.06, 0.058, 0.025, 0.035), cyl(0.048, 0.044, 0.025, 0.06), cyl(0.014, 0.014, 0.17, 0.14), cyl(0.026, 0.03, 0.095, 0.26), new THREE.SphereGeometry(0.031, 14, 10).translate(0, 0.31, 0)].map((g) => { const q = g.toNonIndexed(); q.deleteAttribute('uv'); return q; }));
  CEMENT = new THREE.MeshLambertMaterial({ color: 0x5f625b }); RUBBER = new THREE.MeshLambertMaterial({ color: 0x191a1d });
  CEMENT.onBeforeCompile = (sh) => { // smoothed by hand: broad faint clouds in the grey, and a grain one sees only close to
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHull;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHull = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vHull;
float cH(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float cN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(cH(i), cH(i + vec3(1,0,0)), f.x), mix(cH(i + vec3(0,1,0)), cH(i + vec3(1,1,0)), f.x), f.y), mix(mix(cH(i + vec3(0,0,1)), cH(i + vec3(1,0,1)), f.x), mix(cH(i + vec3(0,1,1)), cH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 q = vHull + 7.; float a = cN(q * vec3(1.7, 1.7, 2.6)) * .6 + cN(q * 5.3) * .4, g = cN(q * 46.) * .5 + cN(q * 90.) * .5, d = length(vViewPosition);
  diffuseColor.rgb *= (.9 + .2 * a) * (1. + (g - .5) * .16 * (1. - smoothstep(4., 16., d))); }`);
  };
  CEMENT.customProgramCacheKey = () => 'ufo-cement';
}
export function buildUfo() {
  shapes(); const g = new THREE.Group(); g.name = 'ufo'; g.rotation.order = 'YXZ';
  const hull = new THREE.Mesh(SHAPE, CEMENT), stick = new THREE.Mesh(STICK, RUBBER); stick.position.set(0, hullAt(HUMP) + 0.125, HUMP); stick.scale.setScalar(0.66);
  for (const m of [hull, stick]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  return { g, stick };
}

/** astride it: legs down either side, a hand on the stick, the other on the hump before one */
export function ridePose(way = 0, climb = 0, now = 0) {
  const b = Math.sin(now * 0.0021) * 0.02;
  return { drop: 0, back: 0, lean: 0.1 + climb * 0.08, twist: -0.06, legL: -0.5, legR: -0.5, kneeL: 0.5, kneeR: 0.5, legLZ: -1.12, legRZ: 1.12, toeL: 0.1, toeR: 0.1,
    armLX: -1.0 + b, armLZ: 0.1, elbowL: -0.2, armRX: -1.34 - climb * 0.05, armRZ: -0.3 + way * 0.06, elbowR: -0.2, headX: -0.05 - climb * 0.12, headY: way * 0.18 };
}

/** d: { P, hero, cam, tt, buzz, sfx, fx, scene, world (stand.js), sea(x, z), fleet, level(), toast, onOff() } */
export function createUfo(d) {
  const { P, tt, buzz, sfx } = d, $ = (id) => document.getElementById(id), body = document.body;
  let built = null, mode = 'none', t = 0, up = false, down = false, label = null, from = null, way = 0, climb = 0, roll = 0, pitch = 0, puff = 0, voice = null, hush = 0, landing = false, last = 0;
  const v = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, want = { x: 0, z: 0, up: 0 }, top = speedOf(d.fleet), world = { groundAt: (x, z, y) => d.world.groundAt(x, z, y), ceilingAt: (x, z, y) => d.world.ceilingAt(x, z, y), sea: (x, z) => Math.max(0, d.sea(x, z)) };

  const hold = (el, set) => { if (!el) return; el.addEventListener('pointerdown', (e) => { if (mode !== 'ride') return; e.preventDefault(); set(true); }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => set(false)); };
  if (typeof document !== 'undefined') {
    hold($('jumpBtn'), (q) => { up = q; }); hold($('diveDown'), (q) => { down = q; });
    addEventListener('keydown', (e) => { if (mode !== 'ride' || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return; if (e.code === 'Space') { up = true; e.preventDefault(); } if (e.code === 'KeyC' || e.code === 'ControlLeft') { down = true; e.preventDefault(); } });
    addEventListener('keyup', (e) => { if (e.code === 'Space') up = false; if (e.code === 'KeyC' || e.code === 'ControlLeft') down = false; });
    addEventListener('blur', () => { up = down = false; });
  }
  function buttons(on) {
    body.classList.toggle('ufo', on); up = down = false; const b = $('jumpBtn'); if (!b) return;
    if (on) { label = b.textContent; b.textContent = tt('Up'); } else if (label !== null) { b.textContent = label; label = null; }
  }
  /** its voice: two low notes a little apart, and the air it goes through */
  function hum() {
    let stop = null, set = () => {};
    sfx.make((ctx, out) => {
      const g = ctx.createGain(), T = ctx.currentTime, all = []; g.gain.value = 0; g.connect(out);
      const os = [[58, 0.5], [87.4, 0.28], [116.6, 0.12]].map(([f, a]) => { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; q.gain.value = a; o.connect(q).connect(g); o.start(T); all.push(o); return [o, f]; });
      const n = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), e = b.getChannelData(0); for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * Math.min(1, i / 3000, (e.length - i) / 3000);
      const f = ctx.createBiquadFilter(), w = ctx.createGain(); f.type = 'bandpass'; f.Q.value = 0.6; f.frequency.value = 300; w.gain.value = 0; n.buffer = b; n.loop = true; n.connect(f).connect(w).connect(g); n.start(T); all.push(n);
      set = (k, c) => { const u = ctx.currentTime; g.gain.setTargetAtTime(0.13 + 0.05 * k, u, 0.25); for (const [o, q] of os) o.frequency.setTargetAtTime(q * (1 + 0.5 * k + 0.12 * c), u, 0.3); w.gain.setTargetAtTime(1.1 * k * k, u, 0.3); f.frequency.setTargetAtTime(260 + 900 * k, u, 0.3); };
      stop = () => { const u = ctx.currentTime; g.gain.cancelScheduledValues(u); g.gain.setTargetAtTime(0, u, 0.35); setTimeout(() => { for (const o of all) try { o.stop(); } catch { /* already */ } g.disconnect(); }, 2500); };
    });
    return { set: (k, c) => set(k, c), stop: () => stop && stop() };
  }
  const place = (x, y, z, face) => { built.g.position.set(x, y + MID, z); built.g.rotation.set(pitch, face, roll); };
  /** why it can't be called here, or '' */
  function why() {
    if (d.level() < UFO_LVL) return tt('Unlocks at Lv.{n}', { n: UFO_LVL });
    if (mode === 'come') return tt('On its way…');
    if (mode === 'none' || mode === 'away') { if (P.swim || P.dive) return tt('It will not go into the water · come ashore'); if (d.world.ceilingAt(P.x, P.z, P.y) < 1e6) return tt('Only under the open sky'); }
    return '';
  }
  function finish() { // you are down: it goes
    mode = 'away'; t = 0; buttons(false); from = { x: P.x, y: P.y, z: P.z, face: P.face }; P.tiltX = P.tiltZ = 0; P.tiltPivot = 0; P.vx = P.vz = 0; P.vy = 0; P.grounded = false; P.jumping = false; P.riding = false; landing = false;
    if (voice) { voice.stop(); voice = null; } d.onOff();
  }
  return {
    get riding() { return mode === 'ride' || mode === 'come'; }, get flying() { return mode === 'ride'; }, get landing() { return landing; },
    /** how fast, 0..1 (the camera) */
    get rush() { return mode === 'ride' ? Math.min(1, Math.hypot(v.vx, v.vz) / top) : 0; }, get kmh() { return Math.round(Math.hypot(v.vx, v.vy, v.vz) * 3.6); }, top, why,
    call() {
      if (why() || this.riding) return false;
      if (!built) built = buildUfo(); d.scene.add(built.g); built.g.visible = true; mode = 'come'; t = 0; P.vx = P.vy = P.vz = 0; P.riding = true; landing = false; hush = 0;
      const a = d.cam.yaw + 2.4; from = { x: P.x + Math.sin(a) * 70, z: P.z + Math.cos(a) * 70, y: P.y + 95, y0: P.y }; voice = hum(); buzz('light'); return true;
    },
    /** you want down: wherever that is */
    off() { if (mode === 'ride') landing = true; },
    /** at once, no goodbyes (taken by a lens, sent somewhere) */
    drop() { if (mode === 'none') return; const was = this.riding; if (was) { finish(); } mode = 'none'; if (built) { d.scene.remove(built.g); } },
    /** inp: the stick, with wx, wz the way it points; → the rider's pose, or null (not up on it) */
    update(dt, now, wx, wz, ahead, held) {
      if (mode === 'none') return null; t += dt;
      if (mode === 'away') { const u = t / GO, k = u * u * u; roll *= 0.94; pitch = mix(pitch, -0.5, Math.min(1, dt * 4)); place(from.x + Math.sin(from.face) * 260 * k, from.y + 0.6 * u + 240 * k, from.z + Math.cos(from.face) * 260 * k, from.face + u * 0.4); if (u >= 1) { mode = 'none'; d.scene.remove(built.g); } return null; }
      if (mode === 'come') { // down out of the sky, round to you, and up under you
        const u = Math.min(1, t / COME), k = 1 - (1 - u) ** 3, y1 = Math.max(world.groundAt(P.x, P.z, P.y), world.sea(P.x, P.z)) + CLEAR + 0.25, up1 = sstep(0.55, 1, u); P.y = mix(from.y0, y1, up1); P.vy = 0; P.grounded = false;
        roll = -(1 - k) * 0.8; pitch = (1 - k) * 0.5; place(mix(from.x, P.x, k), Math.max(mix(from.y, y1, k), P.y - 0.05), mix(from.z, P.z, k), P.face + (1 - k) * 2.2);
        if (u >= 1) { mode = 'ride'; Object.assign(v, { x: P.x, y: P.y, z: P.z, vx: 0, vy: 0, vz: 0 }); buttons(true); buzz('medium'); if (!last) { last = 1; d.toast('UFO', tt('Fly anywhere'), tt('Stick to go · Up and Down to climb and sink')); } }
        return up1 > 0.15 ? ridePose(0, 0, now) : null;
      }
      // flying
      const p = d.cam.pitch; want.x = held || landing ? 0 : wx; want.z = held || landing ? 0 : wz; want.up = held ? 0 : (up ? 1 : 0) - (down ? 1 : 0);
      if (!held && !want.up) { if (p > 0.6) want.up = -Math.min(1, (p - 0.6) * 2.2) * ahead; else if (p < -0.12) want.up = Math.min(1, (-0.12 - p) * 2.4) * ahead; }
      const face0 = P.face, low = Math.max(world.groundAt(P.x, P.z, P.y), world.sea(P.x, P.z)) + CLEAR;
      if (landing) want.up = -clamp((P.y - low) / 26, 0.12, 1.6);
      v.x = P.x; v.y = P.y; v.z = P.z; const hit = flyUfo(v, dt, want, world, top);
      if (hit > 14 && now > hush) { hush = now + 500; buzz(hit > 45 ? 'heavy' : 'medium'); sfx.thud(Math.min(1, 0.25 + hit / 90)); for (let i = 0; i < 3; i++) d.fx.smoke(v.x, v.y, v.z, 3, 0x8d82cf); }
      P.x = v.x; P.y = v.y; P.z = v.z; P.vx = v.vx; P.vz = v.vz; P.vy = 0; P.grounded = false; P.swim = false; P.dive = false;
      const hs = Math.hypot(v.vx, v.vz), k = hs / top;
      if (hs > 1.5) { let q = Math.atan2(v.vx, v.vz) - P.face; q = Math.atan2(Math.sin(q), Math.cos(q)); P.face += q * Math.min(1, dt * 3.4); }
      let turn = P.face - face0; turn = Math.atan2(Math.sin(turn), Math.cos(turn)) / Math.max(dt, 1e-3);
      way += (clamp(turn / 2, -1, 1) - way) * Math.min(1, dt * 5); climb += (clamp(v.vy / 46, -1, 1) - climb) * Math.min(1, dt * 5);
      roll = -way * 0.42 * (0.35 + 0.65 * k) + Math.sin(now * 0.0011) * 0.012; pitch = -climb * 0.34 + k * 0.05 + Math.sin(now * 0.0015) * 0.01;
      P.tiltX = pitch; P.tiltZ = roll; P.tiltPivot = MID;
      place(P.x, P.y, P.z, P.face); built.stick.rotation.set(clamp(k * 0.3 + (ahead > 0 ? 0.12 : 0), 0, 0.4), 0, -way * 0.3);
      if (voice) voice.set(k, climb);
      if ((puff -= dt) <= 0 && P.y - low < 5 && k > 0.08) { puff = 0.12 + 0.25 * (1 - k); const wet = d.world.drawn(P.x, P.z) < -0.4; if (wet) { if (k > 0.1) d.fx.splash(P.x, 0.1, P.z, 3 + 5 * k); } else d.fx.smoke(P.x, low - CLEAR + 0.15, P.z, 2, 0x8d82cf); }
      if (landing && P.y - low < 0.2 && hs < 6) { const wet = d.world.drawn(P.x, P.z) < SWIM_Y; finish(); buzz('light'); if (wet) d.toast('UFO', tt('It will not go into the water'), tt('From here you swim')); }
      return ridePose(way, climb, now);
    },
    /** another player's, drawn under them (net.js ghost) */
    ghost(scene) {
      const o = buildUfo(); scene.add(o.g); let f = null, y = null, roll_ = 0, pitch_ = 0, body_ = null;
      return {
        place(q, dt, who) {
          const e = Math.max(dt, 1e-3), df = f === null ? 0 : Math.atan2(Math.sin(q.f - f), Math.cos(q.f - f)), vy = y === null ? 0 : (q.y - y) / e; f = q.f; y = q.y;
          roll_ += (clamp((-df / e) * 0.2, -0.42, 0.42) - roll_) * Math.min(1, dt * 5); pitch_ += (clamp(-vy / 140, -0.34, 0.34) - pitch_) * Math.min(1, dt * 5);
          if (who) { body_ = who; who.tiltX = pitch_; who.tiltZ = roll_; who.tiltPivot = MID; }
          o.g.position.set(q.x, q.y + MID, q.z); o.g.rotation.set(pitch_, q.f, roll_); return ridePose(0, 0, performance.now());
        },
        show(on) { o.g.visible = on; }, dispose() { scene.remove(o.g); if (body_) { body_.tiltX = body_.tiltZ = body_.tiltPivot = 0; } },
      };
    },
  };
}
