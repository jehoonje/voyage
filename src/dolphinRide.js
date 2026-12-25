// Riding a dolphin (돌고래 타기). Out on the safe sea a pod comes to a swimmer (seaLife.js) and one keeps close beside them: climb on,
// and it carries you off to some far shore, drawn by lot (dolphinRoute.js), at ten times the pace a dolphin goes about its business,
// the others racing along and leaping beside. Get off whenever you like: it slows, and leaves you swimming there with the pod about you.
// Where the water ends its last leap throws you onto the sand.
//
//   off → mount (it comes under you) → swim → (get off: slow → off) or (the shore: hop → off)
//
// It only ever crosses safe, deep water, so nothing hunts one on its back, and one may always get off.
import { backLift } from './seaSwim.js';
import * as THREE from 'three';
import { sample } from './world.js';
import { clearOf } from './tornado.js';
import { findWay, wayFrom, joinAt, TOP } from './dolphinRoute.js';
import { createWake } from './wake.js';
import { noiseSource } from './noiseLoop.js';

const G = 9.81, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** where one sits, in the dolphin's own measure (its length = 1, nose at -X): just behind the fin on its back */
export const SEAT = { x: 0.155, y: 0.058 };
const SIT = 0.1; // (hips over the seat: the body's own thickness)
const LEAP = { vy: 7.4, every: [6, 11], tip: 2.2 }; // m/s up; s between; how much more steeply it is drawn than it flies
const HULL = [[0, 0.7, 0.16], [0, 0.1, 0.22], [0, -0.6, 0.14]];
/** the others beside and behind: [to the side, along] m */
const SLOTS = [[4.2, -2.5], [-4.8, -1], [7.6, -7], [-8.4, -5.5]];

/** the rider's body: astride, bent low over its back, both hands on the fin. t: s; up: 0..1 how much of it is out of the water (a leap: the knees grip, the head comes up) */
export function ridePose(t, up = 0, k = 1) {
  const b = Math.sin(t * 5.2) * 0.03 * k;
  return {
    drop: -0.45, back: 0, lean: 0.72 + b - up * 0.16, twist: Math.sin(t * 1.3) * 0.03, hipYaw: 0,
    legL: -1 + b, legR: -0.96 - b, kneeL: 1.25 + up * 0.12, kneeR: 1.25 + up * 0.12, legLZ: 0.82 - up * 0.04, legRZ: -0.82 + up * 0.04, toeL: 0.45, toeR: 0.45,
    armLX: -1.22 - b, armRX: -1.2 + b, armLZ: 0.38, armRZ: -0.38, elbowL: -0.3 + b, elbowR: -0.32 - b, headX: -0.5 + up * 0.1,
  };
}
/** thrown up onto the sand: arms out, knees gathered, then the feet down */
export function hopPose(u) {
  const o = ease(u * 4) * (1 - ease((u - 0.72) / 0.28));
  return { drop: -0.05, lean: 0.15 + 0.2 * o, legL: -0.25 - 0.85 * o, legR: -0.05 - 0.55 * o, kneeL: 0.35 + 1.1 * o, kneeR: 0.25 + 0.9 * o, armLX: -0.2 - 0.5 * o, armRX: -0.2 - 0.3 * o, armLZ: -0.3 - 1.2 * o, armRZ: 0.3 + 1.2 * o, elbowL: -0.25, elbowR: -0.25, headX: 0.05 };
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _u = new THREE.Vector3();
/** sets the rider (P) astride the dolphin a (x, y, z, yaw, pitch, roll, len); hip: how high the hips stand over the feet in the pose */
export function seatOn(a, P, hip) {
  _e.set(-(a.pitch || 0), a.yaw, -(a.roll || 0), 'YXZ'); _q.setFromEuler(_e); // (as its body is turned: seaLife.js place; the body's +z is the way it goes)
  _v.set(0, (SEAT.y + backLift(a, SEAT.x)) * a.len + SIT, -SEAT.x * a.len).applyQuaternion(_q); _u.set(0, hip, 0);
  _u.applyQuaternion(_q);
  P.x = a.x + _v.x - _u.x; P.y = a.y + _v.y - _u.y; P.z = a.z + _v.z - _u.z; P.face = a.yaw; P.tiltX = _e.x; P.tiltZ = _e.z; P.tiltPivot = 0;
}

/** the rush of water, louder with speed; and what a dolphin says */
function voices(sfx) {
  let rush = null;
  return {
    rush(k, out) {
      if (!sfx || !sfx.make) return;
      if (!rush && k > 0.02) sfx.make((ctx, bus) => {
        const n = noiseSource(ctx, 4), bp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
        bp.type = 'lowpass'; bp.frequency.value = 500; hp.type = 'highpass'; hp.frequency.value = 140; g.gain.value = 0; n.connect(bp).connect(hp).connect(g).connect(bus); n.start(); rush = { ctx, n, bp, g };
      });
      if (!rush) return;
      const t = rush.ctx.currentTime; rush.g.gain.setTargetAtTime(0.1 * k * (out ? 0.35 : 1), t, 0.12); rush.bp.frequency.setTargetAtTime(420 + 1500 * k * (out ? 0.6 : 1), t, 0.15);
    },
    still() { if (!rush) return; const r = rush; rush = null; try { r.g.gain.setTargetAtTime(0, r.ctx.currentTime, 0.15); r.n.stop(r.ctx.currentTime + 1); } catch { /* gone already */ } },
    /** a whistle or two, sliding up and down, and a run of clicks */
    call(k = 1) {
      sfx && sfx.make && sfx.make((ctx, bus) => {
        let t = ctx.currentTime + 0.02;
        for (let i = 0, n = 1 + Math.floor(Math.random() * 2); i < n; i++) {
          const o = ctx.createOscillator(), g = ctx.createGain(), d = 0.3 + Math.random() * 0.3, f = 3600 + Math.random() * 1400;
          o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.75, t + d * 0.45); o.frequency.exponentialRampToValueAtTime(f * 1.15, t + d);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * k, t + 0.05); g.gain.setValueAtTime(0.05 * k, t + d - 0.08); g.gain.linearRampToValueAtTime(0, t + d);
          o.connect(g).connect(bus); o.start(t); o.stop(t + d + 0.02); t += d + 0.07;
        }
        const n = noiseSource(ctx, 1), bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 3; g.gain.value = 0;
        for (let i = 0; i < 9; i++) { const c = t + i * (0.034 - i * 0.0018); g.gain.setValueAtTime(0.09 * k, c); g.gain.exponentialRampToValueAtTime(0.0008, c + 0.014); }
        n.connect(bp).connect(g).connect(bus); n.start(t); n.stop(t + 0.4);
      });
    },
  };
}

/**
 * P: the player; hero: their body (character.js); seaLife, ocean; camera (a wider view at speed);
 * can(): may one climb on now?; taken(x, z): ground kept for something; solids(x, z): what stands there; floor(x, z): the ground as it lies;
 * told: { offer(), start(far m), arrive(far m), off() }; swimY: how far under the surface a swimmer's feet are
 */
export function createDolphinRide({ scene, P, hero, seaLife, ocean, camera, sfx, buzz = () => {}, fx = null, can = () => true, taken = null, solids = () => [], floor = (x, z) => sample(x, z).h, told = {}, swimY = -1.05, rnd = Math.random }) {
  let mode = 'off', t = 0, now = 0; // s in this mode; s
  let way = null, s = 0, v = 0, team = null, from = null, base = 0, up = 0, vy = 0, air = false, leapT = 4, bob = 0, wet = 0, hop = null, resting = [], wakeKey = {}, fov0 = 0, fovK = 0, k0 = 0, offered = false, callT = 5, near = false;
  let look = null, found = null, looked = null, nextLook = 0, joinT = 0; // the search for a way
  let wake = null; const say = voices(sfx), at = {}, side = {};
  const hip = () => hero.hipHeight - 0.45 * hero.poseUnit;
  const surf = (x, z) => ocean.heightAt(x, z);
  const spray = (x, z, n, p, w) => ocean.spray(x, surf(x, z) + 0.05, z, n, p, w);
  const deepAt = (x, z) => -sample(x, z).h;

  /* ---------- looking for a way, a slice a frame, while the pod is about ---------- */
  function seek(dt) {
    if (found) { // still to be joined from here?
      if ((joinT -= dt) <= 0) { joinT = 1; if (Math.hypot(P.x - found.from.x, P.z - found.from.z) > 12 && joinAt(found, P.x, P.z) < 0) found = null; }
      return;
    }
    if (!look) {
      if (now < nextLook && looked && Math.hypot(P.x - looked.x, P.z - looked.z) < 60) return;
      looked = { x: P.x, z: P.z }; look = findWay(P.x, P.z, rnd, taken);
    }
    const t0 = performance.now(); let q;
    do { q = look.next(); } while (!q.done && performance.now() - t0 < 1.4);
    if (q.done) { look = null; found = q.value; joinT = 0; nextLook = now + 20; }
  }

  /* ---------- on, and off ---------- */
  function mount() {
    if (mode !== 'off' || !found || !can()) return false;
    const a = seaLife.mateNear(P.x, P.y, P.z, 6); if (!a) return false;
    way = wayFrom(found, P.x, P.z, 2.5); if (!way) { found = null; return false; }
    team = seaLife.hold(a, SLOTS.length); found = null; look = null;
    for (const [i, b] of team.others.entries()) b.race = { slot: SLOTS[i], dx: 0, dz: 0, dy: 0, set: false, up: 0, vy: 0, wait: 0, bob: i * 1.7 };
    from = { x: P.x, y: P.y, z: P.z, face: P.face, ax: a.x, ay: a.y, az: a.z, yaw: a.yaw };
    Object.assign(P, { riding: true, dive: false, swim: false, grounded: true, jumping: false, vy: 0, vx: 0, vz: 0, land: 0, grip: null, wind: null });
    mode = 'mount'; t = 0; s = 0; v = 0; up = vy = 0; air = false; leapT = 5; base = surf(P.x, P.z); fov0 = camera ? camera.fov : 0; fovK = 0; k0 = 0; wakeKey = {}; callT = 6;
    say.call(1); buzz('medium'); told.start && told.start(way.far); return true;
  }
  /** let the pod go, and the rider with it */
  function done() {
    P.riding = false; P.tiltX = P.tiltZ = 0; P.tiltPivot = 0; mode = 'off'; t = 0; way = null; hop = null; nextLook = 0; looked = null;
    if (camera && fov0 && camera.fov !== fov0) { camera.fov = fov0; camera.updateProjectionMatrix(); } fov0 = 0; say.still();
  }
  function getOff() { if (mode !== 'swim' && mode !== 'mount') return false; mode = 'slow'; t = 0; buzz('light'); return true; }
  function intoWater() {
    const a = team.mount, yaw = a.yaw; spray(P.x, P.z, 26, 3.6, 0.8); sfx && sfx.play('bigSplash', { jitter: 0.08 });
    const x = a.x + Math.cos(yaw) * 0.9, z = a.z - Math.sin(yaw) * 0.9, back = [team.mount, ...team.others]; team = null; seaLife.release(back); done();
    Object.assign(P, { x, z, y: surf(x, z) + swimY, swim: true, grounded: false, vx: Math.sin(yaw) * 3, vz: Math.cos(yaw) * 3, vy: 0, face: yaw }); told.off && told.off();
  }
  function toShore() { // the last leap: from its back up onto the sand
    const a = team.mount, c = clearOf(way.land.x, way.land.z, solids), g = Math.hypot(c.x - P.x, c.z - P.z) < 21 ? c : way.land, y1 = floor(g.x, g.z), d = Math.hypot(g.x - P.x, g.z - P.z), T = clamp(d / 11, 0.95, 1.5);
    hop = { x: P.x, y: P.y, z: P.z, gx: g.x, gz: g.z, y1, T, vy: (y1 - P.y + 0.5 * G * T * T) / T, vx: (g.x - P.x) / T, vz: (g.z - P.z) / T, face: P.face, to: Math.atan2(g.x - P.x, g.z - P.z), tx: P.tiltX, tz: P.tiltZ, far: way.far };
    spray(a.x, a.z, 34, 5.2, 0.9); sfx && sfx.play('bigSplash', { jitter: 0.08 }); say.call(1); buzz('medium'); const f = way.far;
    const held = [team.mount, ...team.others]; resting.push({ as: held, t: 0 }); team = null; say.still(); mode = 'hop'; t = 0; P.grounded = false; hop.far = f;
  }

  /* ---------- a frame ---------- */
  /** the body at height h over the water, heading yaw, at speed: the porpoising, the leaps, the roll into a bend */
  function carry(a, x, z, yaw, dt, st, speed, bend) {
    a.x = x; a.z = z; a.yaw = yaw; a.speed = speed; a.t += dt;
    const w = clamp(speed / TOP, 0, 1), y0 = st.base + 0.04 + Math.sin(st.bob) * (0.05 + 0.17 * w); st.bob += dt * (2.2 + 3.6 * w);
    let pitch = Math.cos(st.bob) * (0.04 + 0.1 * w);
    if (st.air) {
      st.vy -= G * dt; st.up += st.vy * dt; pitch = Math.atan2(st.vy, Math.max(8, speed)) * LEAP.tip;
      if (st.up <= 0 && st.vy < 0) { st.up = 0; st.air = false; st.vy = 0; st.in = 1; }
    }
    a.y = y0 + st.up; a.pitch += (clamp(pitch, -0.75, 0.75) - a.pitch) * Math.min(1, dt * (st.air ? 9 : 6));
    a.roll = (a.roll || 0) + (clamp(bend * speed * 1.7, -0.6, 0.6) - (a.roll || 0)) * Math.min(1, dt * 3.5);
  }
  const me = { base: 0, bob: 0, up: 0, vy: 0, air: false, in: 0 };

  function swim(dt) {
    const a = team.mount;
    way.at(s, at);
    const want = mode === 'slow' ? 2 : at.v; // (the pace of the way; getting off: down to nothing much)
    v += clamp(want - v, -(mode !== 'slow' ? 11 : me.air ? 10 : 30) * dt, 10 * dt);
    const s0 = s; s = Math.min(way.len, s + v * dt); way.at(s, at);
    me.base += (surf(at.x, at.z) - me.base) * Math.min(1, dt * 2.6);
    // a leap now and then, where it is deep all the way under it
    leapT -= dt;
    if (mode === 'swim' && leapT <= 0 && !me.air && v > 24 && way.len - s > 190) {
      let deep = true; for (let d = 6; d < 75 && deep; d += 12) { way.at(s + d, side); deep = deepAt(side.x, side.z) > 3 && Math.abs(side.bend) < 0.01; }
      if (deep) { me.air = true; me.vy = LEAP.vy * (0.88 + rnd() * 0.24); me.up = 0.01; leapT = LEAP.every[0] + rnd() * (LEAP.every[1] - LEAP.every[0]); spray(at.x, at.z, 26, 4.6, 0.8); sfx && sfx.play('fishSplash', { jitter: 0.12, vol: 0.5 }); buzz('light'); for (const b of team.others) b.race.wait = 0.15 + rnd() * 0.9; } else leapT = 1.2;
    }
    me.in = 0; carry(a, at.x, at.z, at.yaw, dt, me, v, at.bend);
    if (me.in) { spray(a.x, a.z, 40, 5.4, 1); sfx && sfx.play('bigSplash', { jitter: 0.1, vol: 0.6 }); buzz('medium'); wakeKey = {}; } // (a new wake where it comes down)
    team.others.forEach((b) => pace(b, dt));
    if (!me.air) {
      water(dt, a);
      if (v > 9 && (wet -= dt) <= 0) { wet = 0.055; const sd = rnd() < 0.5 ? 1 : -1, w = v / TOP; ocean.spray(a.x + Math.cos(a.yaw) * sd * 0.35 + Math.sin(a.yaw) * a.len * 0.2, me.base + 0.1, a.z - Math.sin(a.yaw) * sd * 0.35 + Math.cos(a.yaw) * a.len * 0.2, 2 + Math.round(w * 3), 1.2 + w * 2.2, 0.35); }
    }
    if ((callT -= dt) <= 0) { callT = 9 + rnd() * 12; say.call(0.6); }
    say.rush(ease(v / TOP), me.air);
    return s - s0;
  }
  /** one of the others: at its own place beside the way, its own leaps */
  function pace(b, dt) {
    const r = b.race, q = side; way.at(Math.max(0, s + r.slot[1]), q); let lat = r.slot[0];
    if (s + r.slot[1] < 0) { q.x += Math.sin(q.yaw) * (s + r.slot[1]); q.z += Math.cos(q.yaw) * (s + r.slot[1]); }
    lat += Math.sin(now * 0.45 + r.bob) * 1.1;
    const rx = Math.cos(q.yaw), rz = -Math.sin(q.yaw); for (let i = 0; i < 4 && deepAt(q.x + rx * lat, q.z + rz * lat) < 1.6; i++) lat *= 0.55; // (narrow water: in closer)
    r.lat = r.lat === undefined ? lat : r.lat + (lat - r.lat) * Math.min(1, dt * 1.6);
    const x = q.x + rx * r.lat, z = q.z + rz * r.lat;
    if (!r.set) { r.set = true; r.dx = b.x - x; r.dz = b.z - z; r.base = b.y; r.yaw = turn(b.yaw - q.yaw); r.air = false; r.next = 2 + rnd() * 6; }
    const k = Math.exp(-dt / 0.9); r.dx *= k; r.dz *= k; r.yaw *= k; r.base += (surf(x, z) - 0.12 - r.base) * Math.min(1, dt * 2);
    if (r.wait > 0 && (r.wait -= dt) <= 0) r.next = 0;
    if (!r.air && (r.next -= dt) <= 0 && v > 14 && way.len - s > 120) { if (deepAt(x, z) > 2.6) { r.air = true; r.vy = LEAP.vy * (0.75 + rnd() * 0.35); r.up = 0.01; if (rnd() < 0.7) spray(x, z, 12, 3.6, 0.6); } r.next = 4 + rnd() * 7; }
    r.in = 0; carry(b, x + r.dx, z + r.dz, q.yaw + r.yaw, dt, r, Math.max(3, v), q.bend); if (r.in) spray(b.x, b.z, 16, 4, 0.8);
  }
  function water(dt, a) { if (!wake) wake = createWake(scene); wake.emit({ x: a.x, z: a.z, y: me.base, hdg: a.yaw, speed: v, halfL: a.len * 0.42, halfW: 0.3, top: TOP, turn: clamp(at.bend * v, -1.5, 1.5), motor: false, hull: HULL }, dt, wakeKey); }

  /** back out to sea after a landing (or wherever one was put down): round and away, then their own again */
  function restStep(dt) {
    for (const r of resting.slice()) {
      r.t += dt; const back = r.back ?? (r.back = r.as[0].yaw + Math.PI * (rnd() < 0.5 ? 0.98 : -0.98));
      r.as.forEach((b, i) => {
        if (b.state !== 'held') return; const d = turn(back - b.yaw); b.yaw += clamp(d, -2.7 * dt, 2.7 * dt); b.speed = Math.max(4.5, (b.speed > 9 ? 9 : b.speed) - 5 * dt); b.t += dt;
        b.x += Math.sin(b.yaw) * b.speed * dt; b.z += Math.cos(b.yaw) * b.speed * dt; const top = surf(b.x, b.z) - 0.35 - 0.1 * i, fl = sample(b.x, b.z).h + b.len * 0.16; b.y += (Math.max(fl, top) - b.y) * Math.min(1, dt * 3); b.pitch *= 1 - Math.min(1, dt * 4); b.roll = (b.roll || 0) * (1 - Math.min(1, dt * 3));
      });
      if (r.t > 3.2) { resting.splice(resting.indexOf(r), 1); seaLife.release(r.as); }
    }
  }

  return {
    get riding() { return mode !== 'off'; },
    get mode() { return mode; },
    /** m/s */
    get speed() { return mode === 'off' ? 0 : v; },
    /** may it be let go of (not in the last leap, nor while it already slows)? */
    get canGetOff() { return mode === 'swim' || mode === 'mount'; },
    /** one keeps beside you, and it knows a way */
    get ready() { return near && !!found; },
    get found() { return found; }, get way() { return way; }, get at() { return s; }, get team() { return team; },
    /** testing aid: on along the way */
    skip(m) { if (way) s = clamp(s + m, 0, Math.max(0, way.len - 5)); },
    /** where one goes on from if the game stops now: the shore it was bound for */
    get landing() { return way ? way.land : hop ? { x: hop.gx, z: hop.gz } : null; },
    /** how far one is over the smooth height of the ride (m): the eye keeps out of a part of it */
    get lift() { return mode === 'swim' || mode === 'slow' ? me.up + Math.sin(me.bob) * 0.12 * (v / TOP) : 0; },
    pose: null,
    mount, getOff,
    /** taken off it at once (travel, a faint): the pod is let go where it is */
    abort() { if (mode === 'off') return; if (team) { seaLife.release([team.mount, ...team.others]); team = null; } done(); },
    /** before the body is posed. swimming: one is in the sea, free to climb on */
    update(dt, clock, swimming) {
      now = clock / 1000; this.pose = null;
      if (wake) wake.update(dt);
      restStep(dt);
      if (mode === 'off') {
        near = false;
        if (!swimming || !seaLife.pod.length || !can()) { look = null; return; }
        seek(dt); const a = seaLife.mateNear(P.x, P.y, P.z, 5); near = !!a;
        if (a && found) { if (!wake) { wake = createWake(scene); k0 = 3; } if (k0 > 0) { k0--; wake.emit({ x: P.x, y: -400, z: P.z, hdg: 0, speed: 20, halfL: 1, halfW: 0.3, top: TOP, hull: HULL }, dt, wakeKey); } } // (its shaders built beforehand, out of sight)
        if (a && found && !offered) { offered = true; say.call(0.8); told.offer && told.offer(); }
        return;
      }
      t += dt;
      if (mode === 'hop') {
        const u = Math.min(1, t / hop.T), q = Math.min(t, hop.T); P.x = hop.x + hop.vx * q; P.z = hop.z + hop.vz * q; P.y = Math.max(hop.y + hop.vy * q - 0.5 * G * q * q, u >= 1 ? hop.y1 : -9); P.vx = hop.vx; P.vz = hop.vz;
        P.face = hop.face + turn(hop.to - hop.face) * ease(u * 2.5); const k = 1 - ease(u * 2.5); P.tiltX = hop.tx * k; P.tiltZ = hop.tz * k; this.pose = hopPose(u); view(dt, 0);
        if (u >= 1) { const far = hop.far, g = hop; done(); Object.assign(P, { x: g.gx, z: g.gz, y: g.y1, grounded: true, vx: g.vx * 0.25, vz: g.vz * 0.25, vy: 0, land: 0.75 }); fx && fx.smoke && fx.smoke(P.x, P.y + 0.1, P.z, 4, 0xe0d2b0); sfx && sfx.play('jump', { jitter: 0.08, vol: 0.7 }); buzz('heavy'); told.arrive && told.arrive(far); }
        return;
      }
      const a = team.mount, H = hip();
      if (mode === 'mount' || (mode === 'slow' && s === 0)) { // it comes round under one, and one swings a leg over
        const T = 1.05, u = ease(t / T); way.at(0, at); me.base = surf(P.x, P.z); me.bob = 0; me.up = 0; me.air = false;
        const turned = from.yaw + turn(at.yaw - from.yaw) * u; a.x = mix(from.ax, at.x, u); a.z = mix(from.az, at.z, u); a.y = mix(from.ay, me.base + 0.04, u) - Math.sin(u * Math.PI) * 0.35; a.yaw = turned; a.pitch *= 1 - Math.min(1, dt * 5); a.roll = 0; a.speed = 2.5; a.t += dt;
        const sx = {}; seatOn(a, sx, H); const w = ease((t / T - 0.15) / 0.85); P.x = mix(from.x, sx.x, w); P.z = mix(from.z, sx.z, w); P.y = mix(from.y, sx.y, w) + Math.sin(w * Math.PI) * 0.25; P.face = from.face + turn(sx.face - from.face) * w; P.tiltX = sx.tiltX * w; P.tiltZ = sx.tiltZ * w;
        this.pose = ridePose(now, 0, u); team.others.forEach((b) => pace(b, dt));
        if (t >= T) { if (mode === 'slow') { intoWater(); return; } mode = 'swim'; t = 0; v = 2; spray(P.x, P.z, 16, 2.6, 0.6); }
        return;
      }
      swim(dt); seatOn(a, P, H); P.vx = Math.sin(a.yaw) * v; P.vz = Math.cos(a.yaw) * v; this.pose = ridePose(now, me.air ? 1 : 0, v / TOP);
      view(dt, v);
      if (mode === 'slow') { if (v <= 4 && !me.air) intoWater(); } else if (s >= way.len - 0.4 && !me.air) toShore();
    },
    /** a stand-in for a dolphin another player rides (md 'd'): under them, turned the way they go */
    ghost(char) {
      let a = null, py = null, pz = 0, r = 0, lf = null, PP = null, key = {}, was = 0; const T = Math.random() * 9;
      const gone = () => { if (a) seaLife.letGo(a); a = null; };
      return {
        place(q, dt, p) {
          PP = p; const c = char && char(), H = (c ? c.hipHeight : 0.88) - 0.45 * (c ? c.poseUnit : 0.42), vel = Math.max(1, q.v || 0), tm = performance.now() / 1000;
          if (!a || !seaLife.list.includes(a)) a = seaLife.stand(q.x, q.y, q.z); // (nothing to show yet, or it was let go of: again)
          const up = py === null || dt <= 0 ? 0 : (q.y - py) / dt; py = q.y; pz += (clamp(Math.atan2(up, Math.max(8, vel)) * LEAP.tip, -0.7, 0.7) - pz) * Math.min(1, dt * 5);
          const w = lf === null || dt <= 0 ? 0 : turn(q.f - lf) / dt; lf = q.f; r += (clamp(w * 1.7, -0.6, 0.6) - r) * Math.min(1, dt * 3);
          if (a) {
            Object.assign(a, { yaw: q.f, pitch: pz, roll: r, speed: vel, x: 0, y: 0, z: 0 }); const o = {}; seatOn(a, o, H); a.x = q.x - o.x; a.y = q.y - o.y; a.z = q.z - o.z; a.t += dt; if (p) seatOn(a, p, H);
            const sf = surf(a.x, a.z), out = a.y > sf + 0.6; if (out !== was) { was = out; spray(a.x, a.z, 20, 4.2, 0.8); if (!out) key = {}; }
            if (!out && vel > 3) { if (!wake) wake = createWake(scene); wake.emit({ x: a.x, z: a.z, hdg: q.f, speed: vel, halfL: a.len * 0.42, halfW: 0.3, top: TOP, turn: 0, motor: false, hull: HULL }, dt, key); }
          }
          return ridePose(tm + T, was ? 1 : 0, vel / TOP);
        },
        show(on) { if (!on) gone(); },
        dispose() { gone(); if (PP) { PP.tiltX = PP.tiltZ = 0; PP.tiltPivot = 0; } },
      };
    },
  };
  /** the view widens a little with the speed, and comes back */
  function view(dt, sp) { if (!camera || !fov0) return; fovK += (ease((sp - 6) / (TOP - 8)) - fovK) * Math.min(1, dt * 1.6); const f = fov0 + 11 * fovK; if (Math.abs(f - camera.fov) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } }
}
