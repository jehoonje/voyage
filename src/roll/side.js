// Being in the rolled land (말려 올라간 세계에서의 한 걸음): goes in by the hidden way at the end of the autumn walk (gate.js) and comes
// back out there, and steps the game while one is inside. It answers to the same names as the other side of a sky lens does (../other/side.js), so
// main.js asks whichever one is in (either()). Home stands still meanwhile.
//
// The body walks the flat strip (land.js) with home's own physics; bend.js draws it rolled. So walking down the road goes right
// round: C metres on, one stands where one stood. One jumps higher and runs quicker here, as the place is large.
//
// Going in (or out): the screen is cleared, the view goes white for a moment, and in it the lands change places (../flash.js). One is on the same avenue, as far along it
// and as far to its side, going the same way as quickly, and the land is all the way up
// ahead and behind already: the white does not clear till every bit of it is there (index.js settled). It stays up, whatever one does (jumps, swims, runs out of
// breath, shuts the game or puts it away: `kept`); one is on flat land again only when one has gone out by the way out. That is on the road where one came in, and the map
// (map.js), nothing in the land or on the screen, shows the way to it. It leads out from either side.
//
// A trial: no ride, wing, hook, making or diving in here yet, and nobody else to meet.
import * as THREE from 'three';
import { createRollWorld } from './index.js';
import { drawn, near, C, WALK0, WALK1, ROAD, roadY, roadZ, offRoad, lakeAt } from './land.js';
import * as LAND from './land.js'; // (whole: for looking at it from outside)
import { rolled, unrolled, bends } from './bend.js';
import { gate, byGate, fromGate, crosses, through, inward, outward, sideIn, TURN, LIP } from './gate.js';
import { createGateView } from './gateView.js';
import { createRollMap } from './map.js';
import { createFlash } from '../flash.js';
import { keepIn, keptIn, forget } from './kept.js';
import { createPhysics, SWIM_Y } from '../physics.js';
import { createFx } from '../fx.js';
import { createEchoCall } from '../echoCall.js';
import { compileFor } from '../warm.js';
import { AIR } from '../airlight.js';
import { sfx } from '../sfx.js';

export const FLEET = 2.6, LEAP = 2.4, LIGHT_G = 0.72; // how much quicker one goes, how much higher one jumps, how much less one weighs
const WAKE = 260, KNOWN = 'ow:roll'; // (m from the way in: from here on it is made ready; what one's save says once one has been in: map.js marks the place)
const NAMES = { avenue: 'Where the Avenue Rises', ridge: 'The Winding Ridge', lake: 'Lake That Hangs Overhead', wood: 'The Wood Without a Sky', far: 'Toward the Blue Opening' };

/** d: what it needs of the game (main.js, as other/side.js has it, and canCross) */
export function createRollSide(d) {
  const { renderer, scene, camera, post, hero, P, cam, tt, buzz } = d, body = typeof document !== 'undefined' ? document.body : null;
  let w = null, on = false, was0 = null, phys = null, fx = null, cry = null, stage = 0, base = null, start = null, moveRef = null, placeT = 0, kind = '', edge = 0, hudT = 0, radarT = 0, ctxT = 0, stride = 1, frames = 0, came = false, set = false, keepT = 0, px = P.x, pz = P.z, send = null;
  const lookAt = new THREE.Vector3(), flat = { x: 0, y: 0 }, v3 = new THREE.Vector3(), view_ = createGateView(), $ = (id) => document.getElementById(id);
  const flash = createFlash({ onStart() { sfx.play('swish', { jitter: 0.05 }); buzz('medium'); } }), map = createRollMap({ P, tt });
  const land = { groundAt: (x, z) => drawn(x, z), drawn };

  function make() {
    if (w) return; w = createRollWorld({ renderer, env: d.env });
    phys = createPhysics(land, { colliders: () => [] }, { plain: true }); fx = createFx(w.scene);
    cry = createEchoCall({ scene: w.scene, camera, P, land: (x, z) => drawn(x, z), ruins: false });
  }
  /** ms of getting ready; true once one can go */
  function prepare(ms) {
    make();
    if (stage === 0) { if (w.prepare(ms)) stage = 1; }
    else if (stage === 1) { stage = 2; const T = post.target, done = () => { stage = 3; }; w.bend(0); w.update(0, 0, 0, drawn(0, ROAD), ROAD, camera); Promise.all([compileFor(renderer, w.scene, camera, w.scene, T), compileFor(renderer, hero.root, camera, w.scene, T)]).then(done, done); }
    else if (stage === 3) { if (!send) send = [...pictures()]; else if (send.length) renderer.initTexture(send.pop()); else stage = 4; } // (its pictures sent to the card, one to a frame)
    return stage >= 4;
  }
  /** every picture the land is drawn with */
  function pictures() {
    const s = new Set(), add = (t) => { if (t && t.isTexture && !t.isRenderTargetTexture && (t.image || t.isDataTexture)) s.add(t); };
    w.scene.traverse((o) => { for (const m of [o.material].flat()) if (m) { for (const v of Object.values(m)) add(v); if (m.uniforms) for (const u of Object.values(m.uniforms)) add(u && u.value); } }); return s;
  }

  /* ---------- in, and out again ---------- */
  function enter() {
    on = true; body.classList.add('roll'); w.scene.add(hero.root); camera.near = 0.3; camera.far = w.view; camera.updateProjectionMatrix(); d.onEnter(); d.map.setOver(map);
    P.leap = LEAP; P.light = LIGHT_G; P.pace = 1; P.grip = null; P.surf = 0; P.wind = null; P.dive = false; P.riding = false; stride = 1; P.hooked = false; P.swim = false; moveRef = null; was0 = null; kind = ''; placeT = 1.2; edge = 0;
    if (d.pets) d.pets.move({ scene: w.scene, look() {}, floor: (x, z) => drawn(x, z), nudge: (q) => { trunks(q, 0.2); return -Infinity; }, dry: (x, z, y) => y > -0.25, wear: bends }); // (the little one that goes along: ../pets/)
    post.setUnder(0, 0, new THREE.Color(0, 0, 0)); post.setHeat(0); post.setGlare(0); AIR.uPulseC.value.w = 0; AIR.uPulseC2.value.w = 0; sfx.setEcho([]); sfx.plaza(0);
  }
  function leave() {
    on = false; forget(); if (d.pets) d.pets.move(null); d.map.setOver(null); body.classList.remove('roll'); scene.add(hero.root); camera.far = 3600; camera.near = 0.3; camera.updateProjectionMatrix(); P.leap = 1; P.light = 1; P.surf = 0; P.wind = null; AIR.uPulseC.value.w = 0; AIR.uPulseC2.value.w = 0;
  }
  function goIn() {
    const asked = start; start = null; came = !asked; w.take();
    if (asked) { // straight in, to a place asked for (testing); home's own place stays what it was
      const s = asked; base = s.base || { x: P.x, z: P.z }; enter(); P.x = s.x; P.z = s.z; P.face = s.face; cam.yaw = s.yaw ?? s.face + Math.PI; cam.pitch = s.pitch ?? 0.1; cam.dist = cam.cur = s.dist ?? 11; P.vx = P.vz = 0;
    } else {
      const q = byGate(P.x, P.z), f = fromGate(-6.5, 0), a = TURN(), sp = Math.hypot(P.vx, P.vz), h = Math.atan2(P.vx, P.vz), keep = moveRef, rise = P.y - d.floor(P.x, P.z); base = { x: f.x, z: f.z };
      enter(); P.x = Math.max(q.on + LIP * 2, LIP + 0.1); P.z = ROAD - sideIn(q.side); P.face = inward(P.face); cam.yaw += a; moveRef = keep; P.vx = Math.sin(h + a) * sp; P.vz = Math.cos(h + a) * sp; stride = 0;
      if (rise > 0.3 && !P.grounded) { P.y = drawn(P.x, P.z) + rise; d.save(); return; } // (in the middle of a jump: it goes on)
      P.vy = 0;
    }
    P.y = Math.max(drawn(P.x, P.z), SWIM_Y); P.grounded = true; P.jumping = false; d.save();
  }
  function goOut() {
    // (by the way out: just as far along the avenue, and as one was going, whichever side one came to it from. Otherwise: before it, looking down the avenue)
    const u = near(P.x), by = Math.abs(u) < 6 && Math.abs(P.z - ROAD) < 9, on_ = P.vx > 0 ? Math.max(u + LIP * 2, LIP + 0.1) : Math.min(u - LIP * 2, -LIP - 0.1);
    const a = TURN(), f = fromGate(by ? on_ : -6.5, by ? sideIn(ROAD - P.z) : 0), face = P.face, yaw = cam.yaw, pitch = cam.pitch, dist = cam.dist, cur = cam.cur, sp = by ? Math.hypot(P.vx, P.vz) : 0, h = Math.atan2(P.vx, P.vz);
    leave(); d.placeHome(f.x, f.z, by ? outward(face) : gate().a); cam.dist = dist; cam.cur = cur; cam.pitch = pitch; cam.yaw = by ? yaw - a : gate().a + Math.PI; P.vx = Math.sin(h - a) * sp; P.vz = Math.cos(h - a) * sp; d.onHome();
  }
  const tell = () => d.toast('Hidden place', tt('The land curls up'), tt('The map shows the way out'));
  /** begin going over (either way): the screen cleared, white, and then the lands change places */
  const cross = (at) => flash.start({
    ready: () => on || prepare(14), act() { frames = 0; if (on) goOut(); else { d.putAway(true); goIn(); } },
    clear: () => ++frames > 5 && (!on || w.settled),
    done() { if (on && came && d.progress.know(KNOWN)) { d.map.request?.(); d.save(); tell(); } },
  }, at);
  /** what is needed to be back in here, just so, after the game was shut (kept.js): on this device */
  const keep = () => { if (on) keepIn({ x: P.x, z: P.z, face: P.face, yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist, base }); };

  /* ---------- a frame of it ---------- */
  function step(dt, now) {
    const inp = d.input().read(), held = (flash.mode === 'close' && flash.t > 0.6) || d.map.open; if (held) { inp.x = inp.y = inp.mag = 0; inp.run = false; }
    if (inp.mag > 0.15 && d.emotes.current) d.emotes.stop();
    const pose = d.emotes.update(dt), prefs = d.camPrefs();
    if (inp.mag > 0.12 && !prefs.steer) { if (moveRef === null) moveRef = cam.yaw; } else moveRef = null;
    const yaw = moveRef === null ? cam.yaw : moveRef, fx_ = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let mx = fx_ * -inp.y + rx * inp.x, mz = fz * -inp.y + rz * inp.x; const ml = Math.hypot(mx, mz); let wx = 0, wz = 0;
    if (ml > 0.01 && inp.mag > 0.08) { mx /= ml; mz /= ml; wx = mx * inp.mag; wz = mz * inp.mag; let q = Math.atan2(mx, mz) - P.face; q = Math.atan2(Math.sin(q), Math.cos(q)); P.face += q * Math.min(1, dt * 12); }
    stride = Math.min(1, stride + dt / 2.5); d.stride(); P.pace *= 1 + (FLEET - 1) * stride; P.jumpH *= LEAP; P.light = LIGHT_G; // (one who has just walked in gets into one's stride, not all at once)
    const was = P.swim, ph = phys.step(P, dt, wx, wz, inp.run); trunks();
    const out = P.z < WALK0 ? -1 : P.z > WALK1 ? 1 : 0; if (out) { P.z = out < 0 ? WALK0 : WALK1; if (P.vz * out > 0) P.vz = 0; if (edge <= 0) { edge = 30; d.toast('Autumn', tt('Only mist from here on'), tt('The land draws in toward the light from here')); buzz('light'); } } edge -= dt;
    if (P.x > 4 * C || P.x < -4 * C) { const s = -Math.sign(P.x) * 4 * C; P.x += s; camera.position.x += s; if (d.pets) d.pets.shift(s, 0); w.trees.again(); }
    if (was && !P.swim && P.grounded && P.y - SWIM_Y > 0.35) { hero.edge(P.y - SWIM_Y); P.vx *= 0.2; P.vz *= 0.2; }
    d.falls(dt); d.landing(ph, fx); if (ph.impact > 11) { P.land = Math.min(1, (ph.impact - 9) / 10); fx.smoke(P.x, P.y + 0.1, P.z, 3, 0xb98a5e); }
    if (ph.splash > 4) { fx.splash(P.x, SWIM_Y + 1.1, P.z, Math.min(14, 4 + ph.splash)); sfx.play('bigSplash', { jitter: 0.08 }); }
    P.land = Math.max(0, P.land - dt * 3); const hs = Math.hypot(P.vx, P.vz); hero.animate(dt, P, hs, pose);
    if (prefs.follow && inp.mag > 0.12 && hs > 0.6 && d.lookIdle()) { const q = Math.atan2(Math.sin(P.face + Math.PI - cam.yaw), Math.cos(P.face + Math.PI - cam.yaw)); if (Math.abs(q) < 2.4) cam.yaw += Math.sign(q) * Math.min(Math.abs(q), 1.5 * Math.min(1, hs / 3) * Math.min(1, Math.abs(q) / 0.6) * dt); }
    if (!flash.busy && was0 !== null && Math.abs(P.x - was0) < 5) { const a = near(was0), b = near(P.x), s = P.z - roadZ(0), y = P.y - roadY(0); if (through(a, b, s, y) || through(-a, -b, s, y)) cross(); } // (from either side)
    was0 = P.x; w.bend(P.x); view(dt); if (d.pets) d.petStep(dt); w.update(dt, now, P.x, P.y, P.z, camera);
    cry.update(); fx.update(dt, camera.position); d.lamp(dt);
    const lake = lakeAt(P.x, P.z); sfx.listen(P.x, P.z); if (lake > -1.2) sfx.loop('beach', Math.min(0.35, (lake + 1.2) * 0.35)); sfx.loop('amb:forest', 0.55); if (P.swim) sfx.loop('swim', 0.25 + 0.75 * Math.min(1, hs / 2.5)); sfx.update();
    d.emoji(dt); d.radio(); hud(dt); d.autoRes(now); draw(now);
  }
  /** out of the trees' trunks, along them */
  function trunks(P_ = P, wide = 0.34) {
    const P = P_;
    const l = w.trees.solids; for (let i = 0; i < l.length; i += 4) { const dx = P.x - l[i], dz = P.z - l[i + 1], r = l[i + 2] + wide, q = dx * dx + dz * dz; if (q >= r * r || P.y > l[i + 3] + 3.2) continue; const e = Math.sqrt(q) || 1e-4, nx = dx / e, nz = dz / e; P.x = l[i] + nx * r; P.z = l[i + 1] + nz * r; const vn = P.vx * nx + P.vz * nz; if (vn < 0) { P.vx -= vn * nx; P.vz -= vn * nz; } }
  }
  /** behind and above, as at home, kept over the rolled ground */
  function view(dt) {
    const pitch = cam.pitch, lift = Math.max(0, -pitch) / 0.95, orbit = pitch > 0 ? pitch : pitch * 0.25, head = P.y + 1.3, ox = Math.sin(cam.yaw) * Math.cos(orbit), oy = Math.sin(orbit), oz = Math.cos(cam.yaw) * Math.cos(orbit), want = cam.dist * (1 - 0.45 * lift);
    if (camera.zoom !== 1) { camera.zoom = 1; camera.updateProjectionMatrix(); }
    cam.cur += (want - cam.cur) * Math.min(1, dt * (want < cam.cur ? 22 : 5)); camera.position.set(P.x + ox * cam.cur, head + oy * cam.cur, P.z + oz * cam.cur);
    unrolled(camera.position.x, camera.position.y, flat); const floor = Math.max(drawn(flat.x, camera.position.z), 0) + 0.6; if (flat.y < floor) { rolled(flat.x, floor, camera.position.z, v3); camera.position.x = v3.x; camera.position.y = v3.y; }
    lookAt.set(P.x, head + Math.tan(lift * 1.15) * cam.cur, P.z); camera.lookAt(lookAt); camera.updateMatrixWorld();
  }
  function hud(dt) {
    d.clock(dt); if ((ctxT -= dt) <= 0) { ctxT = 0.15; d.context(); } if ((hudT -= dt) <= 0) { hudT = 0.3; d.chips(); }
    if ((radarT -= dt) <= 0) { radarT = 0.2; map.warm(400); if (!body.classList.contains('cinema') && !d.map.open) { if (body.classList.contains('radar-min')) d.arrow(); else d.map.radar(d.radarCv); } }
    if ((placeT -= dt) <= 0) { placeT = flash.busy ? 0.1 : 1.5; if (flash.busy) return; const q = offRoad(P.x, P.z) < 26 ? 'avenue' : P.z > 1560 || P.z < 420 ? 'far' : lakeAt(P.x, P.z) > -0.6 ? 'lake' : drawn(P.x, P.z) > 15 ? 'ridge' : 'wood'; if (q !== kind) { kind = q; d.progress.showPlaceAs('roll:' + q, tt(NAMES[q]), tt('The Rolled Autumn')); } }
  }
  function draw(now) { d.daze(now); const g = w.grade; post.setGate(view_.inside(0.016, camera.position, flash.mode !== 'open')); post.setSun(w.skyLike.uDir.value, w.sunColor, g.dusk, g.day, 1500, 0); post.render(w.scene, camera, now / 1000, g.dusk, g.night, 0, w.skyLike); }

  const passage = { on: false, heard: false, mode: 'idle', pose: null, aim: () => false, called() {}, update() {}, flash: () => ({ k: 0, L: null }), cross() {} };
  return {
    passage, step, draw, FLEET, LEAP, trial: true, mapped: true,
    get on() { return on; }, get busy() { return on || start !== null || (flash.held && !on); }, get held() { return flash.held; }, get covered() { return !on && flash.veil >= 1; },
    get base() { return base || P; }, get world() { return w; }, get gate() { return view_; }, land: LAND, get ready() { return stage >= 4; }, get from() { return null; }, get veil() { return flash.veil; }, flash, keep,
    rides: { items: () => [], pick() {} }, get riding() { return false; }, get flying() { return false; }, ufoOff() {}, ufoGhost: () => null, thrown: null, ufo: null,
    sea: () => (on ? (x, z) => ({ h: drawn(x, z) }) : null), chestNear: false, wing: { active: false }, wingGhost: () => null, canWing: false, canLeap: false, openWing() {}, foldWing() {}, opening: false, openChest() {},
    where: () => null, resume() {}, answer: () => ({ k: 0, L: null }),
    /** the way back, from anywhere in there: to the end of the walk at home */
    toLens() { cross(); return true; },
    /** come to on its shore (out of breath) */
    place(x, z, face) { P.x = x; P.z = z; P.y = Math.max(drawn(x, z), SWIM_Y); P.vx = P.vy = P.vz = 0; P.face = face; P.swim = false; P.grounded = true; cam.yaw = face + Math.PI; },
    splash(x, z) { fx.splash(x, SWIM_Y + 1.1, z, 9); },
    call(pitch) { return cry.fire(P.x, P.y + 1.5, P.z, { mine: true, pitch }); }, hear() {},
    jump(again) { if (flash.held) return; if (!P.grounded && again && phys.flash(P)) { sfx.play('flashJump', { jitter: 0.04 }); buzz('medium'); fx.flash(P.x, P.y + 0.05, P.z, Math.sin(P.face), Math.cos(P.face)); return; } const g = P.grounded; if (phys.jump(P) && g) sfx.play('jump', { jitter: 0.08 }); },
    /** once a frame, home's or this one's. busy: something else has one (a lens, a tornado): nothing begins */
    tick(dt, busy = false) {
      if (!flash.busy && start) cross('white'); flash.tick(dt); if (on && (keepT -= dt) <= 0) { keepT = 2; keep(); }
      if (!on && !start) {
        const q = byGate(P.x, P.z), may = !busy && d.canCross(); if (!busy && q.d < WAKE && stage < 4 && !flash.busy) prepare(2);
        if (q.d < 90 || flash.busy) { post.setGate(view_.home(dt, camera.position, may || flash.held)); set = true; } else if (set) { post.setGate(null); set = false; }
        if (may && !flash.busy && view_.k > 0.4 && crosses(px, pz, P.x, P.z, P.y)) cross(); // (only one who sees it can go through it)
      } else set = true;
      px = P.x; pz = P.z;
    },
    /** (testing) begin inside: { x, z, face, yaw, pitch, dist } */
    startAt(o) { start = o; make(); cross('white'); },
    /** the game opens for one whose place at home is (x, z), looking for `at` (a place asked for in the address): were they in here when it was shut? Then back in, just so */
    resumeIn(x, z, at) { const k = keptIn(x, z, at); if (!k) return false; this.startAt(k); return true; },
  };
}

/** main.js' one `side`: the rolled land while one is in it (or on one's way), or else the other side of the lenses */
export function either(lens, roll) {
  return new Proxy(lens, { get(_, k) { const s = roll.busy ? roll : lens, v = s[k]; return typeof v === 'function' ? v.bind(s) : v; } });
}
/** where ?roll starts one: out on the road, the land all the way up; ?roll=u,z[,face[,pitch]] anywhere; ?roll=in just come in */
export function rollStart(text) {
  const [x, z, face, pitch] = String(text || '').split(',').map(Number);
  if (Number.isFinite(x) && Number.isFinite(z) && text) return { x, z, face: Number.isFinite(face) ? face : 0, pitch: Number.isFinite(pitch) ? pitch : 0.06, dist: 11 };
  if (text === 'gate' || text === 'in') return { x: 6, z: ROAD, face: Math.PI / 2, pitch: 0.12, dist: 8.5 };
  return { x: 300, z: roadZ(300), face: Math.PI / 2, pitch: 0.02, dist: 10 };
}
