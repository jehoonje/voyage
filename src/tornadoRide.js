// The tornado in the game (토네이도): which one stands near you, its wind on you, its roar, the sky going dark under
// it; and what happens when it has you (휘말림): the screen's controls gone, you are whirled up round it into the cloud,
// thrown out over the top, carried five kilometres and more across the land, and dropped head over heels on the sand
// or the grass of somewhere else. It is one unbroken shot, no cut and no fade.
//
// tornado.js knows the where, the when and the way; tornadoView.js draws the thing itself. While it has you main.js
// runs a small loop of its own (tornadoStep) and asks here for the body, the eye, and round which spot the ground
// should be made: from inside the cloud on that is already the place you will come down at, so it stands ready when
// you get there, and what you fly over is the far land (farland.js), which is made for being seen from high up.
import * as THREE from 'three';
import { sample } from './world.js';
import { sstep, mix } from './noise.js';
import { DAY_SECS, H, VEIL, SEE, DROP_T, WHIRL_T, tornadoesNear, createScout, tornadoAt, calledTornado, dyingTornado, groundUnder, pullAt, caught, landingFor, clearOf, createRide } from './tornado.js';
import { createTornadoView } from './tornadoView.js';
import { createLanding } from './other/gate.js';
import { TUCK } from './other/passage.js';

export const MARKS = 6000; // m: the map shows the ones this near
export const GRACE = 75; // s: after it has dropped you, no tornado takes you again so soon
const EYE = 8.5, PITCH = 0.3; // the usual camera, where this one hands over to it (main.js placeAt)

/* ---------- the sounds, made here ---------- */
const noiseOf = (ctx, secs) => { const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * secs), ctx.sampleRate), d = b.getChannelData(0); let q = 0; for (let i = 0; i < d.length; i++) { q = q * 0.985 + (Math.random() * 2 - 1) * 0.12; d[i] = q * 2.4 + (Math.random() * 2 - 1) * 0.12; } return b; };
/** the wind taking you: a deep roar swelling and a howl climbing over it, then the long rush across the sky; returns stop() */
function roar(sfx, whirl, fly) {
  let end = () => {};
  sfx.make((ctx, out) => {
    const t = ctx.currentTime, all = whirl + fly, g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 1.4); g.gain.linearRampToValueAtTime(1.35, t + whirl); g.gain.linearRampToValueAtTime(0.75, t + whirl + 3); g.gain.linearRampToValueAtTime(0.6, t + all); g.connect(out);
    const n = ctx.createBufferSource(); n.buffer = noiseOf(ctx, 3); n.loop = true;
    const low = ctx.createBiquadFilter(), lg = ctx.createGain(); low.type = 'lowpass'; low.frequency.setValueAtTime(90, t); low.frequency.linearRampToValueAtTime(260, t + whirl); low.frequency.linearRampToValueAtTime(700, t + whirl + 3); lg.gain.value = 1.5; n.connect(low).connect(lg).connect(g);
    const howl = ctx.createBiquadFilter(), hg = ctx.createGain(), wob = ctx.createOscillator(), wg = ctx.createGain(); howl.type = 'bandpass'; howl.Q.value = 5; howl.frequency.setValueAtTime(240, t); howl.frequency.linearRampToValueAtTime(760, t + whirl); howl.frequency.linearRampToValueAtTime(1150, t + whirl + 5); howl.frequency.linearRampToValueAtTime(620, t + all);
    wob.frequency.value = 0.36; wg.gain.value = 130; wob.connect(wg).connect(howl.frequency); hg.gain.value = 0.9; n.connect(howl).connect(hg).connect(g);
    n.start(t); wob.start(t); n.stop(t + all + 6); wob.stop(t + all + 6);
    end = () => { const q = ctx.currentTime; g.gain.cancelScheduledValues(q); g.gain.setTargetAtTime(0.0001, q, 0.35); };
  });
  return () => end();
}

/**
 * P, camera, cam (the player's view), hero, fx, sfx, buzz; tt; toast(kind, title, text); floor(x, z): the ground one stands on;
 * solids(x, z) → what stands there (once its ground is made); taken(x, z): ground kept for something; warm(view): builds its shaders (a promise); begin(): put everything away; end({ x, z }): on the ground again;
 * force: a number of metres (?tornado): one of your own, that far off, coming to you
 */
export function createTornado({ scene, P, camera, cam, hero, fx, sfx, buzz, tt, toast, floor, solids, taken = null, warm = null, begin, end, force = null, ending = false, rnd = Math.random, early = () => false }) {
  const view = createTornadoView(scene), scout = createScout(), wide = createScout(MARKS), marks = [], body = document.body, list = [];
  let near = null, look = 0, clock = 0, base = 0, baseAt = 0, gloom = 0, mine = null, told = false, buzzT = 0, free = 0, ready = 0; // (ready: 0 its shaders not asked for, 1 being built, 2 there)
  const wind = { x: 0, z: 0 };
  // the ride
  let mode = 'idle', ride = null, land = null, shown = null, t = 0, fov0 = 60, hits = 0, shake = 0, tucked = null, lying = false, puff = 0, quiet = null, at = null, moved = false, aimed = false, sayAt = -1e9;
  const off = new THREE.Vector3(), gaze = new THREE.Vector3(), want = new THREE.Vector3(), wantGaze = new THREE.Vector3(), mid = new THREE.Vector3();

  /* ---------- the one near you ---------- */
  function follow(dt, day) {
    clock = (day * DAY_SECS) % 3600; const secs = day * DAY_SECS;
    if (force !== null) {
      if (!mine || (ending && secs > mine.birth + mine.life + 5) || (mode === 'idle' && Math.hypot(mine.hx - P.x, mine.hz - P.z) > 2500)) { const x = -Math.sin(cam.yaw), z = -Math.cos(cam.yaw); mine = ending ? dyingTornado(P.x, P.z, x, z, secs, force) : calledTornado(P.x, P.z, x, z, secs, force); mine.hx = P.x; mine.hz = P.z; }
      const q = tornadoAt(mine, secs); near = q ? Object.assign(near && near.id === mine.id ? near : {}, mine, q) : null;
    } else {
      if (mode === 'idle' && scout.tick(P.x, P.z)) wide.tick(P.x, P.z, 0.3);
      if ((look -= dt) <= 0) { look = 1; tornadoesNear(P.x, P.z, day, SEE + 300, true, list); let n = list[0]; if (n && near && n.id !== near.id) { const o = list.find((q) => q.id === near.id); if (o && n.d > o.d * 0.8) n = o; } /* (two about as far: it stays with the one it has, or they would change places) */ if (!n) near = null; else if (!near || near.id !== n.id) near = { ...n }; }
      if (near) { const q = tornadoAt(near, secs); if (q) Object.assign(near, q); else near = null; }
    }
    if (!near) return;
    if (!ready) { ready = 1; const done = () => { ready = 2; }; if (warm) { setTimeout(done, 4000); try { warm(view).then(done, done); } catch { done(); } } else done(); } // (it is far off yet: built out of sight)
    near.d = Math.hypot(near.x - P.x, near.z - P.z); near.t = clock;
    if (!baseAt || Math.hypot(near.x - baseAt.x, near.z - baseAt.z) > 6 || baseAt.id !== near.id) { const g = groundUnder(near.x, near.z), jump = !baseAt || baseAt.id !== near.id; baseAt = { id: near.id, x: near.x, z: near.z, to: g }; if (jump) base = g; }
    base += (baseAt.to - base) * Math.min(1, dt * 1.5); near.base = base; // (up and down the dunes without a jolt)
  }

  /* ---------- it has you ---------- */
  function take() {
    const to = landingFor(P.x, P.z, rnd, taken); if (!to) return false;
    begin(); // (off the ride, out of the harness, every window away)
    mode = 'ride'; t = 0; moved = aimed = false; hits = 0; shake = 0; tucked = null; lying = false;
    shown = { ...near }; at = { x: P.x, z: P.z }; to.y = floor(to.x, to.z);
    ride = createRide({ x: P.x, y: P.y, z: P.z }, shown, to, (x, z) => Math.max(0, sample(x, z).h));
    fov0 = camera.fov; mid.set(P.x, P.y, P.z); off.copy(camera.position).sub(mid); gaze.set(0, 1.2, 0);
    P.vx = P.vy = P.vz = 0; P.grounded = false; P.swim = false; P.jumping = false; P.wind = null;
    hero.play('grFall', { loop: true, rate: 1.35 }); quiet = roar(sfx, WHIRL_T, ride.flyT + 2); buzz('heavy');
    body.classList.add('cinema', 'cinema-fade');
    return true;
  }
  /** upright, on the ground, the screen as it was: also the way out if anything goes wrong on the way */
  function finish(broken = false) {
    const to = ride ? ride.to : { x: P.x, z: P.z }; mode = 'idle'; land = null;
    P.x = to.x; P.z = to.z; P.y = Math.max(floor(to.x, to.z), sample(to.x, to.z).h); P.vx = P.vy = P.vz = 0; P.tiltX = P.tiltZ = 0; P.tiltPivot = 0; P.grounded = true; P.swim = false; P.jumping = false; P.land = broken ? 0 : P.land;
    hero.play(null); hero.root.visible = true; tucked = null; lying = false; if (quiet) { quiet(); quiet = null; }
    if (camera.fov !== fov0) { camera.fov = fov0; camera.updateProjectionMatrix(); }
    if (broken) { cam.yaw = P.face + Math.PI; } cam.pitch = PITCH; cam.dist = cam.cur = EYE;
    body.classList.remove('cinema'); setTimeout(() => { if (mode === 'idle') body.classList.remove('cinema-fade'); }, 700);
    free = GRACE; mine = null; ride = null; sayAt = performance.now();
    end({ from: at, to });
  }
  const turnTo = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };

  function stepRide(dt) {
    const s = ride.step(dt); P.x = s.x; P.y = s.y; P.z = s.z; mid.set(s.mx, s.my, s.mz);
    const go = Math.atan2(ride.dir.x, ride.dir.z);
    if (s.phase === 'whirl') { // round and round, and over and over as well
      const k = sstep(0, 1.6, s.t);
      P.face += shown.turn * -(2 + 9.4 * k) * dt;
      P.tiltPivot = 0.9; P.tiltX = k * (-0.5 + Math.sin(s.t * 2.15) * 0.85); P.tiltZ = k * (Math.sin(s.t * 2.9 + 0.7) * 0.75);
      if ((buzzT -= dt) <= 0) { buzzT = s.t < 4 ? 0.35 : 0.8; buzz(s.t < 4 ? 'medium' : 'light'); }
      if (s.t < 2.4 && (puff -= dt) <= 0) { puff = 0.12; fx.dust(P.x, P.y, P.z); }
    } else { // out over the top: still turning, slower and slower, then stretched out into the wind, face to the way ahead
      const u = s.u, ease = sstep(0.12, 0.62, u), spin = (1 - ease) * 10.5;
      P.face += shown.turn * -spin * dt; if (ease > 0.35) P.face = turnTo(P.face, go, Math.min(1, dt * 2.4 * ease));
      P.tiltPivot = 0.9; const roll = Math.sin(s.t * 2.9 + 0.7);
      P.tiltX = mix(-0.5 + Math.sin(s.t * 2.15) * 0.85, 0.12 + Math.sin(s.t * 0.9) * 0.16, ease) * (1 - sstep(0.9, 1, u)); P.tiltZ = mix(roll * 0.75, Math.sin(s.t * 0.74) * 0.42, ease) * (1 - sstep(0.9, 1, u));
      // the place itself, looked over once its trees and stones are there: a few steps aside if one stands in the way
      if (!aimed && u > 0.72) { aimed = true; const c = clearOf(ride.to.x, ride.to.z, solids); if (c.x !== ride.to.x || c.z !== ride.to.z) ride.aim({ x: c.x, z: c.z, y: floor(c.x, c.z) }); }
    }
    if (s.h > VEIL || s.phase === 'fly') moved = true; // (in the cloud: from now on the ground is made where you will come down)
    if (s.done) { // the wind lets go
      ride.to.y = floor(ride.to.x, ride.to.z); const d = ride.dir;
      land = createLanding({ x: s.mx - d.x * 0.86, y: 0, z: s.mz - d.z * 0.86, cy: s.my + 0.4847, r: 1 }, ride.to, floor);
      mode = 'land'; P.face = go; cam.yaw = go + Math.PI; if (quiet) { quiet(); quiet = null; } hero.play('grFall', { loop: true, rate: 1.5 });
    }
  }
  function stepLand(dt) { // as one is spat out of a sky lens (other/passage.js): over and over along the ground, and up again
    const s = land.step(dt), was = tucked; P.x = s.x; P.y = s.y; P.z = s.z; mid.set(s.x, s.y, s.z);
    P.grounded = s.phase !== 'air' && s.phase !== 'hop'; P.tiltPivot = 0.62; P.tiltX = s.spin % (Math.PI * 2); P.tiltZ = Math.sin(s.t * 5.3) * 0.32 * (s.phase === 'air' ? sstep(0, 0.4, s.u) : s.phase === 'hop' ? 0.8 : s.phase === 'roll' ? (1 - s.u) * 0.6 : 0);
    if (s.phase === 'hop' || s.phase === 'roll') { if (!was) hero.play(null); tucked = TUCK; }
    if (s.phase === 'roll' && s.u > 0.5 && !lying) { lying = true; hero.play('lie', { loop: true }); }
    if (s.phase === 'lie') { tucked = null; P.tiltX = 0; P.tiltZ = 0; }
    if (s.phase === 'rise') { if (lying) { lying = false; hero.play(null); } P.tiltX = 0; P.tiltZ = 0; P.land = 0.75 * (1 - s.u) ** 1.5; }
    if (s.hits > hits) { hits = s.hits; shake = s.hard; sfx.thud(0.35 + 0.65 * s.hard); buzz(s.hard > 0.8 ? 'heavy' : s.hard > 0.4 ? 'medium' : 'light'); for (let i = 0; i < (s.hard > 0.8 ? 3 : 1); i++) fx.dust(P.x, P.y, P.z); }
    else if (s.phase === 'roll' && (puff -= dt) <= 0) { puff = 0.16; fx.dust(P.x, P.y, P.z); }
    if (s.done) finish();
  }

  return {
    view, wind,
    get on() { return mode !== 'idle'; },
    get mode() { return mode; },
    get near() { return near; },
    /** the ones standing now within MARKS of you, for the map: [{ x, z, d, k (1, and down to 0 as it dies) }], the nearest first */
    marks(day) {
      if (force !== null) { marks.length = 0; if (near) marks.push(near); } else tornadoesNear(P.x, P.z, day, MARKS, true, marks);
      for (const m of marks) m.k = m.grow * (1 - m.rope); return marks;
    },
    /** 0..1: the sand of a dying one blowing over you, and which way it goes */
    get last() { const n = near; return n && mode === 'idle' ? sstep(0.15, 0.6, n.rope) * (1 - sstep(0.8, 1, n.rope)) * (1 - sstep(700, 1600, n.d)) : 0; },
    /** 0..1: how dark the sky stands under it */
    get gloom() { return gloom; },
    /** 0..1: how loud it is here */
    get loud() { const n = near; return n && mode === 'idle' ? n.grow * (1 - n.rope) * Math.max(0, 1 - Math.max(0, n.d - 140) / 1500) ** 2.2 : 0; },
    /** round where the ground is to be made while it has you */
    get focus() { return moved ? ride.to : at; },
    /** the ground there may be made now (you are in the cloud, or past it) */
    get moved() { return moved; },
    get to() { return ride ? ride.to : null; },
    get state() { return { mode, near, ride: ride && ride.state, land: land && land.state, to: ride && ride.to, view: view.state }; },
    /** what the others are told of you: up the funnel with it, and then nothing more of you until you come down */
    seen() { return mode === 'ride' && ride.state.phase === 'fly' ? { x: shown.x, y: Math.min(1900, shown.base + H), z: shown.z } : { x: P.x, y: Math.min(1900, P.y), z: P.z }; },
    /** each frame. day: clock.js worldDay(); light: env.light; can: may it take you now (on foot, on a ride, on the wing: not indoors …); afoot: does its wind push you */
    update(dt, day, light, { can = true, afoot = true, hidden = false } = {}) {
      free = Math.max(0, free - dt); follow(dt, day);
      { const k = mode !== 'idle' ? 1 : 0; view.thin += (k - view.thin) * Math.min(1, dt * 1.6); }
      const g = near && !hidden ? near.grow * (1 - near.rope) * (1 - sstep(700, SEE - 300, near.d)) : 0; gloom += (g - gloom) * Math.min(1, dt * 0.45);
      view.set(near && !hidden && ready === 2 ? near : null);
      wind.x = wind.z = 0;
      if (!near || mode !== 'idle') return;
      if (afoot && near.d > 1) { const f = pullAt(near.d, near.k), ix = (near.x - P.x) / near.d, iz = (near.z - P.z) / near.d; wind.x = ix * f.inward + iz * f.round * near.turn; wind.z = iz * f.inward - ix * f.round * near.turn; }
      if (!told && !early() && near.d < 1900 && near.grow > 0.35 && !hidden && performance.now() - sayAt > 6000) { told = true; toast('Sandstorm', tt('A great sandstorm is whirling over the desert'), tt('Go near and it takes you up, and far away')); buzz('medium'); }
      if (near.d < 320 && (buzzT -= dt) <= 0) { buzzT = mix(0.5, 1.6, near.d / 320); buzz('light'); }
      if (can && free <= 0 && caught(near, P.x, P.y, P.z, near.base, near.t)) take();
    },
    /** one step of being carried off (main.js tornadoStep) */
    step(dt) {
      t += dt;
      if (t > ride.total + DROP_T + 25) { finish(true); return; } // (never for ever)
      if (mode === 'ride') { Object.assign(shown, near && near.id === shown.id ? { x: near.x, z: near.z, base: near.base, t: near.t } : { t: clock }); stepRide(dt); } else stepLand(dt);
    },
    abort() { if (mode !== 'idle') finish(true); },
    /** how the body is held (hero.animate) */
    get pose() { return mode === 'land' ? tucked : null; },
    /** the eye: outside of you as you go round, so the great wall of it stands behind you; then before you, looking back at it; then behind, looking ahead */
    aim(dt, floorAt) {
      const s = ride ? ride.state : null; let rate = 2.6, fov = fov0;
      if (mode === 'ride' && s.phase === 'whirl') {
        const u = s.u, a = s.a, ox = Math.cos(a), oz = Math.sin(a), back = shown.turn * (3.2 + Math.sin(s.t * 0.62) * 3.4), far = 7.5 + 13 * sstep(0.1, 0.42, u) * (1 - sstep(0.62, 0.95, u));
        want.set(ox * far + oz * back, mix(-0.6, -5.2, sstep(0.05, 0.16, u)) + 9.8 * sstep(0.32, 0.56, u) - 5.4 * sstep(0.6, 0.9, u), oz * far - ox * back); wantGaze.set(-ox * 1.5, 1.1, -oz * 1.5);
        fov = fov0 + 10 * sstep(0.05, 0.5, u); rate = 1.6 + 3 * sstep(0, 0.12, u);
      } else {
        const d = ride.dir, u = mode === 'ride' ? s.u : 1;
        // round you from the side to before you (the tornado standing behind), and on round to behind you
        const behind = Math.atan2(-d.x, -d.z), front = behind + Math.PI * 0.86 * -shown.turn, side = behind + Math.PI / 2 * -shown.turn;
        const b = u < 0.13 ? mix(side, front, sstep(0, 0.13, u)) : mix(front, behind, sstep(0.24, 0.5, u)), far = mix(8.5, 7, Math.sin(Math.min(1, u) * Math.PI)) + (mode === 'land' ? 0 : 1.5 * sstep(0.8, 1, u)), sway = Math.sin(s.t * 0.31) * 0.22 * Math.min(1, u * 3) * (1 - sstep(0.8, 1, u));
        const up = mix(mix(1.2, 3.2, sstep(0.2, 0.55, u)), EYE * Math.sin(PITCH) + 1.3, sstep(0.86, 1, u));
        want.set(Math.sin(b + sway) * far * Math.cos(PITCH), up, Math.cos(b + sway) * far * Math.cos(PITCH)); wantGaze.set(d.x * 3 * sstep(0.4, 0.7, u) * (1 - sstep(0.86, 1, u)), mix(1.2, 1.3, u) - 1.4 * sstep(0.5, 0.75, u) * (1 - sstep(0.88, 1, u)), d.z * 3 * sstep(0.4, 0.7, u) * (1 - sstep(0.86, 1, u)));
        fov = fov0 + 16 * sstep(0, 0.12, u) * (1 - sstep(0.72, 0.98, u)); rate = 3;
        if (mode === 'land') { const l = land.state, w = sstep(0.55, 0.96, l.k); rate = mix(5, 9, w); want.y = mix(want.y + 0.6, want.y, w); }
      }
      const k = 1 - Math.exp(-dt * rate); off.lerp(want, k); gaze.lerp(wantGaze, k);
      camera.position.copy(mid).add(off); const g = floorAt(camera.position.x, camera.position.z) + 0.6; if (camera.position.y < g) { camera.position.y = g; }
      want.copy(mid).add(gaze); camera.lookAt(want);
      const j = mode === 'land' ? (shake *= Math.exp(-dt * 6)) * 0.035 : s.phase === 'whirl' ? 0.006 * sstep(0, 2, s.t) : 0.0045 * (1 - sstep(0.6, 0.95, s.u)); // (buffeted)
      if (j > 1e-4) { const q = mode === 'land' ? land.state.t : s.t; camera.rotateX(Math.sin(q * 61) * j * 0.6 + Math.sin(q * 23) * j); camera.rotateZ(Math.sin(q * 47 + 1) * j * 0.6 + Math.sin(q * 5.3) * j * 3); }
      if (Math.abs(fov - camera.fov) > 0.02) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); if (Math.abs(fov - camera.fov) < 0.05) camera.fov = fov; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
    },
    /** just before the world is drawn */
    set veil(k) { view.veil = mode === 'idle' ? k : 0; },
    draw(renderer, cam3, fog) { view.draw(renderer, cam3, fog, mode === 'idle' ? null : mode === 'ride' && ride.state.phase === 'whirl' ? off.length() + 2.6 : null); },
  };
}
