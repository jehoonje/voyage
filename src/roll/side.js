// Being in the rolled land (말려 올라간 세계에서의 한 걸음): goes in by the hidden way at the end of the autumn walk (gate.js) and comes
// back out there, and steps the game while one is inside. It answers to the same names as the other side of a sky lens does (../other/side.js), so
// main.js asks whichever one is in (either()). Home stands still meanwhile.
//
// The body walks the flat strip (land.js) with home's own physics; bend.js draws it rolled. So walking sideways goes right
// round: C metres on, one stands where one stood. One jumps higher and runs quicker here, as the place is large.
//
// A trial: no ride, wing, hook, making, diving or map in here yet, and nobody else to meet.
import * as THREE from 'three';
import { createRollWorld } from './index.js';
import { SHEET, drawn, near, wrap, C, Z0, WALK0, WALK1, COIL_Z, curl, lakeAt } from './land.js';
import { rolled, unrolled } from './bend.js';
import { gate, byGate, fromGate, hazeIn, crosses, inward, outward, sideIn, IN_Z, OUT_Z, OUT_ON } from './gate.js';
import { createGateView } from './gateView.js';
import { createPhysics, SWIM_Y } from '../physics.js';
import { createFx } from '../fx.js';
import { createEchoCall } from '../echoCall.js';
import { compileFor } from '../warm.js';
import { AIR } from '../airlight.js';
import { sfx } from '../sfx.js';

export const FLEET = 2.6, LEAP = 2.4, LIGHT_G = 0.72; // how much quicker one goes, how much higher one jumps, how much less one weighs
const WAKE = 260, FOUND = 'echo-roll-found', NONE = Object.freeze({ x: 0, z: 0 });
const NAMES = { avenue: 'Where the Avenue Rises', ridge: 'The Winding Ridge', lake: 'Lake That Hangs Overhead', wood: 'The Wood Without a Sky', far: 'Toward the Blue Opening' };

/** d: what it needs of the game (main.js, as other/side.js has it, and canCross) */
export function createRollSide(d) {
  const { renderer, scene, camera, post, hero, P, cam, tt, buzz } = d, body = typeof document !== 'undefined' ? document.body : null;
  let w = null, on = false, phys = null, fx = null, cry = null, stage = 0, mode = 'idle', t = 0, veil = 0, shown = -1, base = null, start = null, moveRef = null, placeT = 0, kind = '', edge = 0, hudT = 0, ctxT = 0, all = 0, thru = false, set = false, px = P.x, pz = P.z, send = null;
  const lookAt = new THREE.Vector3(), flat = { x: 0, y: 0 }, v3 = new THREE.Vector3(), view_ = createGateView(renderer), $ = (id) => document.getElementById(id);
  const veilEl = body ? Object.assign(document.createElement('div'), { id: 'rollVeil' }) : null; if (veilEl) { veilEl.hidden = true; body.appendChild(veilEl); }
  const land = { groundAt: (x, z) => drawn(x, z), drawn };

  function make() {
    if (w) return; w = createRollWorld({ renderer });
    phys = createPhysics(land, { colliders: () => [] }, { plain: true }); fx = createFx(w.scene);
    cry = createEchoCall({ scene: w.scene, camera, P, land: (x, z) => drawn(x, z), ruins: false });
  }
  /** ms of getting ready; true once one can go */
  function prepare(ms) {
    make();
    if (stage === 0) { if (w.prepare(ms)) stage = 1; }
    else if (stage === 1) { stage = 2; const T = post.target, done = () => { stage = 3; }; w.bend(0, 60); w.update(0, 0, 0, drawn(0, 60), 60, camera); Promise.all([compileFor(renderer, w.scene, camera, w.scene, T), compileFor(renderer, hero.root, camera, w.scene, T)]).then(done, done); }
    else if (stage === 3 && !view_.ready) { // its pictures sent to the card one to a frame, and then the look at it that comes through the way in
      if (!send) send = [...pictures()]; else if (send.length) renderer.initTexture(send.pop()); else if (!on) view_.take(w);
    }
    return stage >= 3;
  }
  /** every picture the land is drawn with */
  function pictures() {
    const s = new Set(), add = (t) => { if (t && t.isTexture && !t.isRenderTargetTexture && (t.image || t.isDataTexture)) s.add(t); };
    w.scene.traverse((o) => { for (const m of [o.material].flat()) if (m) { for (const v of Object.values(m)) add(v); if (m.uniforms) for (const u of Object.values(m.uniforms)) add(u && u.value); } }); return s;
  }
  function setVeil(k) { k = Math.max(0, Math.min(1, k)); if (!veilEl || Math.abs(k - shown) < 0.004) return; shown = k; veilEl.hidden = k < 0.004; veilEl.style.opacity = k.toFixed(3); }

  /* ---------- in, and out again ---------- */
  function enter() {
    on = true; body.classList.add('roll'); w.scene.add(hero.root); camera.near = 0.3; camera.far = w.view; camera.updateProjectionMatrix(); d.onEnter();
    P.leap = LEAP; P.light = LIGHT_G; P.pace = 1; P.grip = null; P.surf = 0; P.wind = null; P.dive = false; P.riding = false; P.hooked = false; P.swim = false; moveRef = null; kind = ''; placeT = 1.2; edge = 0;
    post.setUnder(0, 0, new THREE.Color(0, 0, 0)); post.setHeat(0); post.setGlare(0); AIR.uPulseC.value.w = 0; AIR.uPulseC2.value.w = 0; sfx.setEcho([]); sfx.plaza(0);
  }
  function leave() {
    on = false; body.classList.remove('roll'); scene.add(hero.root); camera.far = 3600; camera.near = 0.3; camera.updateProjectionMatrix(); P.leap = 1; P.light = 1; P.surf = 0; P.wind = null; AIR.uPulseC.value.w = 0; AIR.uPulseC2.value.w = 0;
  }
  function goIn() {
    if (start) { // straight in, to a place asked for (testing), home's own place the end of the walk
      const s = start; start = null; base = { x: P.x, z: P.z }; // (what is kept as one's place at home stays what it was)
      enter(); P.x = s.x; P.z = s.z; P.face = s.face; cam.yaw = s.yaw ?? s.face + Math.PI; cam.pitch = s.pitch ?? 0.1; cam.dist = cam.cur = s.dist ?? 11; P.vx = P.vz = 0;
    } else {
      const q = byGate(P.x, P.z), f = fromGate(OUT_ON, 0), a = gate().a, sp = Math.hypot(P.vx, P.vz), h = Math.atan2(P.vx, P.vz); base = { x: f.x, z: f.z };
      enter(); P.x = sideIn(q.side); P.z = IN_Z; P.face = inward(P.face); cam.yaw -= a; if (moveRef !== null) moveRef -= a; P.vx = Math.sin(h - a) * sp; P.vz = Math.cos(h - a) * sp;
    }
    P.vy = 0; P.y = Math.max(drawn(P.x, P.z), SWIM_Y); P.grounded = true; P.jumping = false; d.save();
  }
  function goOut() {
    const f = fromGate(OUT_ON, Math.max(-7, Math.min(7, near(P.x)))), a = gate().a, face = P.face, yaw = cam.yaw, pitch = cam.pitch, dist = cam.dist;
    leave(); d.placeHome(f.x, f.z, outward(face)); cam.yaw = yaw + a; cam.pitch = pitch; cam.dist = cam.cur = dist; d.onHome();
  }
  /** begin going over (either way), and then the lands change places. By the hidden way in (thru), or in the mist */
  function cross(by = false) { mode = 'close'; t = 0; thru = by; if (by) { sfx.play('swish', { jitter: 0.05 }); buzz('medium'); } }
  /** has it been found before, on this device? (and from now on it has) */
  function found() { try { const was = localStorage.getItem(FOUND) === '1'; localStorage.setItem(FOUND, '1'); return was; } catch { return true; } }
  function crossing(dt) {
    t += dt;
    if (mode === 'close') {
      if (thru) all = Math.min(1, all + dt / 0.6); else veil = Math.min(1, veil + dt / 0.55); // (through the hidden way it is the picture seen in it that takes the view; else the mist)
      if (Math.max(all, veil) >= 1 && (on || prepare(on ? 0 : 14))) { if (on) goOut(); else { d.putAway(); goIn(); } mode = 'open'; t = 0; }
    } else if (mode === 'open') {
      if (t > 0.12) all = Math.max(0, all - dt / 1.1); if (t > 0.35) veil = Math.max(0, veil - dt / 1.6);
      if (all <= 0 && veil <= 0) { mode = 'idle'; if (on && thru && !found()) d.toast('Hidden place', tt('The land curls up'), tt('Walk to either side and you go all the way round')); thru = false; }
    }
  }

  /* ---------- a frame of it ---------- */
  function step(dt, now) {
    const inp = d.input().read(), held = mode === 'close' && t > 0.3; if (held) { inp.x = inp.y = inp.mag = 0; inp.run = false; }
    if (inp.mag > 0.15 && d.emotes.current) d.emotes.stop();
    const pose = d.emotes.update(dt), prefs = d.camPrefs();
    if (inp.mag > 0.12 && !prefs.steer) { if (moveRef === null) moveRef = cam.yaw; } else moveRef = null;
    const yaw = moveRef === null ? cam.yaw : moveRef, fx_ = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let mx = fx_ * -inp.y + rx * inp.x, mz = fz * -inp.y + rz * inp.x; const ml = Math.hypot(mx, mz); let wx = 0, wz = 0;
    if (ml > 0.01 && inp.mag > 0.08) { mx /= ml; mz /= ml; wx = mx * inp.mag; wz = mz * inp.mag; let q = Math.atan2(mx, mz) - P.face; q = Math.atan2(Math.sin(q), Math.cos(q)); P.face += q * Math.min(1, dt * 12); }
    d.stride(); const here = 1 + (FLEET - 1) * curl(P.z); P.pace *= here; P.jumpH *= 1 + (LEAP - 1) * curl(P.z);
    const was = P.swim, ph = phys.step(P, dt, wx, wz, inp.run); trunks();
    if (P.z < WALK0) { P.z = WALK0; if (P.vz < 0) P.vz = 0; }
    if (P.z > WALK1) { P.z = WALK1; if (P.vz > 0) P.vz = 0; if (edge <= 0) { edge = 30; d.toast('Autumn', tt('Only mist from here on'), tt('The land draws in toward the light from here')); buzz('light'); } } edge -= dt;
    if (P.x > 4 * C || P.x < -4 * C) { const s = -Math.sign(P.x) * 4 * C; P.x += s; camera.position.x += s; w.trees.again(); }
    if (was && !P.swim && P.grounded && P.y - SWIM_Y > 0.35) { hero.edge(P.y - SWIM_Y); P.vx *= 0.2; P.vz *= 0.2; }
    d.falls(dt); d.landing(ph, fx); if (ph.impact > 11) { P.land = Math.min(1, (ph.impact - 9) / 10); fx.smoke(P.x, P.y + 0.1, P.z, 3, 0xb98a5e); }
    if (ph.splash > 4) { fx.splash(P.x, SWIM_Y + 1.1, P.z, Math.min(14, 4 + ph.splash)); sfx.play('bigSplash', { jitter: 0.08 }); }
    P.land = Math.max(0, P.land - dt * 3); const hs = Math.hypot(P.vx, P.vz); hero.animate(dt, P, hs, pose);
    if (prefs.follow && inp.mag > 0.12 && hs > 0.6 && d.lookIdle()) { const q = Math.atan2(Math.sin(P.face + Math.PI - cam.yaw), Math.cos(P.face + Math.PI - cam.yaw)); if (Math.abs(q) < 2.4) cam.yaw += Math.sign(q) * Math.min(Math.abs(q), 1.5 * Math.min(1, hs / 3) * Math.min(1, Math.abs(q) / 0.6) * dt); }
    if (mode === 'idle' && P.z < OUT_Z && P.vz < -0.3) cross();
    w.bend(P.x, P.z); view(dt); w.update(dt, now, P.x, P.y, P.z, camera, hazeIn(P.z));
    cry.update(); fx.update(dt, camera.position); d.lamp(dt);
    const lake = lakeAt(P.x, P.z); sfx.listen(P.x, P.z); if (lake > -1.2) sfx.loop('beach', Math.min(0.35, (lake + 1.2) * 0.35)); sfx.loop('amb:forest', 0.55); if (P.swim) sfx.loop('swim', 0.25 + 0.75 * Math.min(1, hs / 2.5)); sfx.update();
    d.emoji(dt); d.radio(); hud(dt); d.autoRes(now); draw(now);
  }
  /** out of the trees' trunks, along them */
  function trunks() {
    const l = w.trees.solids; for (let i = 0; i < l.length; i += 4) { const dx = P.x - l[i], dz = P.z - l[i + 1], r = l[i + 2] + 0.34, q = dx * dx + dz * dz; if (q >= r * r || P.y > l[i + 3] + 3.2) continue; const e = Math.sqrt(q) || 1e-4, nx = dx / e, nz = dz / e; P.x = l[i] + nx * r; P.z = l[i + 1] + nz * r; const vn = P.vx * nx + P.vz * nz; if (vn < 0) { P.vx -= vn * nx; P.vz -= vn * nz; } }
  }
  /** behind and above, as at home, kept over the rolled ground */
  function view(dt) {
    const pitch = cam.pitch, up = Math.max(0, -pitch) / 0.95, orbit = pitch > 0 ? pitch : pitch * 0.25, head = P.y + 1.3, ox = Math.sin(cam.yaw) * Math.cos(orbit), oy = Math.sin(orbit), oz = Math.cos(cam.yaw) * Math.cos(orbit), want = cam.dist * (1 - 0.45 * up);
    if (camera.zoom !== 1) { camera.zoom = 1; camera.updateProjectionMatrix(); }
    cam.cur += (want - cam.cur) * Math.min(1, dt * (want < cam.cur ? 22 : 5)); camera.position.set(P.x + ox * cam.cur, head + oy * cam.cur, P.z + oz * cam.cur);
    unrolled(camera.position.x, camera.position.y, flat); const floor = Math.max(drawn(flat.x, camera.position.z), 0) + 0.6; if (flat.y < floor) { rolled(flat.x, floor, camera.position.z, v3); camera.position.x = v3.x; camera.position.y = v3.y; }
    lookAt.set(P.x, head + Math.tan(up * 1.15) * cam.cur, P.z); camera.lookAt(lookAt); camera.updateMatrixWorld();
  }
  function hud(dt) {
    d.clock(dt); if ((ctxT -= dt) <= 0) { ctxT = 0.15; d.context(); } if ((hudT -= dt) <= 0) { hudT = 0.3; d.chips(); }
    if ((placeT -= dt) <= 0) { placeT = 1.5; const q = P.z < 220 ? 'avenue' : P.z > 1560 ? 'far' : lakeAt(P.x, P.z) > -0.6 ? 'lake' : drawn(P.x, P.z) > 15 ? 'ridge' : 'wood'; if (q !== kind) { kind = q; d.progress.showPlaceAs('roll:' + q, tt(NAMES[q]), tt('The Rolled Autumn')); } }
  }
  function draw(now) { d.daze(now); post.setGate(view_.inside(all)); post.setSun(w.skyLike.uDir.value, w.sunColor, 0.35, 0.7, 1500, 0); post.render(w.scene, camera, now / 1000, 0.3, 0, 0, w.skyLike); }

  const passage = { on: false, heard: false, mode: 'idle', pose: null, aim: () => false, called() {}, update() {}, flash: () => ({ k: 0, L: null }), cross() {} };
  return {
    passage, step, draw, FLEET, LEAP, trial: true,
    get on() { return on; }, get busy() { return on || start !== null || (mode === 'close' && !on); }, get held() { return mode === 'close'; }, get covered() { return !on && veil >= 1; },
    get base() { return base || P; }, get world() { return w; }, get gate() { return view_; }, get from() { return null; }, get veil() { return veil; },
    rides: { items: () => [], pick() {} }, get riding() { return false; }, get flying() { return false; }, ufoOff() {}, ufoGhost: () => null, thrown: null, ufo: null,
    sea: () => (on ? (x, z) => ({ h: drawn(x, z) }) : null), chestNear: false, wing: { active: false }, wingGhost: () => null, canWing: false, canLeap: false, openWing() {}, foldWing() {}, opening: false, openChest() {},
    where: () => null, resume() {}, answer: () => ({ k: 0, L: null }),
    /** the way back, from anywhere in there: to the end of the walk at home */
    toLens() { if (mode === 'idle') cross(); return true; },
    /** come to on its shore (out of breath) */
    place(x, z, face) { P.x = x; P.z = z; P.y = Math.max(drawn(x, z), SWIM_Y); P.vx = P.vy = P.vz = 0; P.face = face; P.swim = false; P.grounded = true; cam.yaw = face + Math.PI; },
    splash(x, z) { fx.splash(x, SWIM_Y + 1.1, z, 9); },
    call(pitch) { return cry.fire(P.x, P.y + 1.5, P.z, { mine: true, pitch }); }, hear() {},
    jump(flash) { if (mode === 'close') return; if (!P.grounded && flash && phys.flash(P)) { sfx.play('flashJump', { jitter: 0.04 }); buzz('medium'); fx.flash(P.x, P.y + 0.05, P.z, Math.sin(P.face), Math.cos(P.face)); return; } const g = P.grounded; if (phys.jump(P) && g) sfx.play('jump', { jitter: 0.08 }); },
    /** once a frame, home's or this one's. busy: something else has one (a lens, a tornado): nothing begins */
    tick(dt, busy = false) {
      if (mode !== 'idle') crossing(dt); else if (start) { veil = 1; mode = 'close'; t = 0; }
      if (!on && !start) {
        const q = byGate(P.x, P.z), may = !busy && d.canCross(); if (!busy && q.d < WAKE && !view_.ready && mode === 'idle') prepare(2);
        if (q.d < 90 || all > 0) { post.setGate(view_.home(dt, camera.position, may || all > 0, all)); set = true; } else if (set) { post.setGate(null); set = false; }
        if (may && mode === 'idle' && view_.k > 0.4 && crosses(px, pz, P.x, P.z, P.y)) cross(true); // (only one who sees it can go through it)
      } else set = true;
      px = P.x; pz = P.z; setVeil(veil);
    },
    /** (testing) begin inside: { x, z, face, yaw, pitch, dist } */
    startAt(o) { start = o; veil = 1; setVeil(1); make(); },
  };
}

/** main.js' one `side`: the rolled land while one is in it (or on one's way), or else the other side of the lenses */
export function either(lens, roll) {
  return new Proxy(lens, { get(_, k) { const s = roll.busy ? roll : lens, v = s[k]; return typeof v === 'function' ? v.bind(s) : v; } });
}
/** where ?roll starts one: on the crest of the first ridge, looking in; ?roll=u,z anywhere; ?roll=gate at the way in */
export function rollStart(text) {
  const [x, z, face] = String(text || '').split(',').map(Number);
  if (Number.isFinite(x) && Number.isFinite(z) && text) return { x, z, face: Number.isFinite(face) ? face : 0, pitch: 0.06, dist: 11 };
  if (text === 'gate' || text === 'in') return { x: 0, z: IN_Z + 3, face: 0, pitch: 0.12, dist: 8.5 };
  return { x: 0, z: COIL_Z + 1, face: 0, yaw: Math.PI, pitch: 0.0, dist: 13 };
}
