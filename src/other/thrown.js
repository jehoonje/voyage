// You in the whirl's hands (소용돌이): fling.js says where you are; here is how it looks, sounds and ends. While it lasts nothing you
// press does anything, and the land you will come down on is made ready.
import * as THREE from 'three';
import { createFling, pickSpot, SPIN, FLY } from './fling.js';
import { createLanding } from './gate.js';
import { TUCK } from './passage.js';
import { sstep, mix } from '../noise.js';
import { noiseSource } from '../noiseLoop.js';

/** d: { P, camera, cam, hero, world (stand.js), ground (ground.js), whirls, sfx, buzz, fx, begin(), end(q) } */
export function createThrown(d) {
  const { P, camera, cam, hero, sfx, buzz } = d, body = document.body;
  let mode = '', f = null, to = null, from = null, whirl = null, land = null, hits = 0, tucked = null, lying = false, puff = 0, shake = 0, t = 0, calm = 0, lift = 0, wet = false, wind = null;
  const off = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3(), aim = new THREE.Vector3(), gaze = new THREE.Vector3();
  const floor = (x, z) => Math.max(0, d.world.drawn(x, z));
  /** the air: a rush going up as you are spun, holding while you fly, dying away as you come down */
  function rush() {
    let stop = null;
    sfx.make((ctx, out) => {
      const T = ctx.currentTime, n = noiseSource(ctx, 4);
      const q = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); q.type = 'bandpass'; q.Q.value = 1.1; q.frequency.setValueAtTime(180, T); q.frequency.exponentialRampToValueAtTime(1500, T + SPIN); q.frequency.exponentialRampToValueAtTime(420, T + SPIN + FLY);
      g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(0.5, T + SPIN * 0.9); g.gain.linearRampToValueAtTime(0.75, T + SPIN + 0.3); g.gain.linearRampToValueAtTime(0.16, T + SPIN + FLY); g.gain.linearRampToValueAtTime(0, T + SPIN + FLY + 2);
      l.frequency.setValueAtTime(0.6, T); l.frequency.linearRampToValueAtTime(3, T + SPIN); lg.gain.value = 0.22; l.connect(lg).connect(g.gain); // (round and round)
      n.connect(q).connect(g).connect(out); n.start(T); l.start(T); lg.gain.setValueAtTime(0.22, T + SPIN); lg.gain.linearRampToValueAtTime(0, T + SPIN + 0.6); n.stop(T + SPIN + FLY + 2.2); l.stop(T + SPIN + FLY + 2.2); stop = () => { try { n.stop(); l.stop(); } catch { /* already */ } };
    });
    return () => stop && stop();
  }
  function level() { P.tiltX = P.tiltZ = P.tiltPivot = 0; hero.play(null); tucked = null; lying = false; }
  function over() { level(); mode = ''; calm = 5; P.vx = P.vz = 0; body.classList.remove('cinema'); setTimeout(() => body.classList.remove('cinema-fade'), 700); if (camera.zoom !== 1) { camera.zoom = 1; camera.updateProjectionMatrix(); } d.end({ d: Math.hypot(to.x - from.x, to.z - from.z) }); }
  function start(w, rnd) {
    whirl = w; from = { x: P.x, y: P.y, z: P.z }; d.begin();
    to = pickSpot(P.x, P.z, rnd, (x, z) => d.world.groundAt(x, z) - d.world.drawn(x, z) < 0.35); wet = d.world.drawn(to.x, to.z) < -1; to.y = floor(to.x, to.z);
    f = createFling(w, from, to, floor); mode = 'fling'; t = 0; hits = 0; land = null; P.swim = P.dive = false; P.grounded = false; P.vx = P.vy = P.vz = 0;
    hero.play('grFall', { loop: true, rate: 1.7 }); body.classList.add('cinema', 'cinema-fade'); off.copy(camera.position).sub(eye.set(P.x, P.y, P.z)); wind = rush(); buzz('medium');
  }
  return {
    get on() { return !!mode; }, get pose() { return tucked; }, get to() { return to; }, get state() { return f && f.state; },
    /** going by in a blur: what is small need not be set out */
    get fast() { return mode === 'fling' && f.state.phase === 'fly' && f.state.v > 150; },
    /** each frame: has a whirl got you? */
    feel(dt, free) { calm = Math.max(0, calm - dt); if (!free || mode || calm > 0) return false; const w = d.whirls.holds(P.x, P.z); if (!w || P.y - w.y > 5) return false; start(w); return true; },
    start,
    stop() { if (!mode) return; if (wind) wind(); level(); mode = ''; calm = 5; body.classList.remove('cinema', 'cinema-fade'); if (camera.zoom !== 1) { camera.zoom = 1; camera.updateProjectionMatrix(); } },
    step(dt) {
      t += dt; P.vx = P.vy = P.vz = 0;
      if (mode === 'fling') {
        const s = f.step(dt), was = s.phase; d.ground.ahead(to.x, to.z, s.phase === 'spin' ? 5 : 9);
        P.x = s.x; P.y = s.y; P.z = s.z; P.grounded = false; P.tiltPivot = 0.8;
        if (s.phase === 'spin') { P.face = -whirl.spin * s.turn + Math.atan2(from.x - whirl.x, from.z - whirl.z) + 1.2; const k = sstep(0.1, 0.9, s.u); P.tiltX = k * 1.25; P.tiltZ = Math.sin(t * 5) * 0.4 * k; if (s.u > 0.55 && (puff -= dt) <= 0) { puff = 0.12; buzz('light'); } }
        else { let q = to.dir - P.face; q = Math.atan2(Math.sin(q), Math.cos(q)); P.face += q * Math.min(1, dt * 4); P.tiltX = (s.turn * 1.15) % (Math.PI * 2); P.tiltZ = Math.sin(t * 2.3) * 0.5; if (hits === 0) { hits = 1; buzz('heavy'); sfx.thud(0.6); } }
        if (was === 'done') {
          if (wet) { P.vy = -18; P.vx = Math.sin(to.dir) * 14; P.vz = Math.cos(to.dir) * 14; const v = [P.vx, P.vy, P.vz]; over(); [P.vx, P.vy, P.vz] = v; return; } // (nothing but sea: into it)
          mode = 'land'; hits = 0; land = createLanding({ x: f.end.x, z: f.end.z, cy: f.end.y, r: 0.4 }, to, floor); cam.yaw = to.dir + Math.PI; cam.pitch = 0.12; cam.dist = cam.cur = 8.5; P.face = land.state.dir;
        }
        return;
      }
      const s = land.step(dt); P.x = s.x; P.y = s.y; P.z = s.z; P.grounded = s.phase !== 'air' && s.phase !== 'hop'; P.face = s.dir; P.tiltPivot = 0.62; P.tiltX = s.spin % (Math.PI * 2);
      P.tiltZ = Math.sin(s.t * 5.3) * 0.32 * (s.phase === 'air' ? 1 : s.phase === 'hop' ? 0.8 : s.phase === 'roll' ? (1 - s.u) * 0.6 : 0);
      if (s.phase === 'hop' || s.phase === 'roll') { if (!tucked) hero.play(null); tucked = TUCK; }
      if (s.phase === 'roll' && s.u > 0.5 && !lying) { lying = true; hero.play('lie', { loop: true }); }
      if (s.phase === 'lie') { tucked = null; P.tiltX = 0; }
      if (s.phase === 'rise') { if (lying) { lying = false; hero.play(null); } P.tiltX = 0; P.land = 0.75 * (1 - s.u) ** 1.5; }
      if (s.hits > hits) { hits = s.hits; shake = s.hard; sfx.thud(0.35 + 0.65 * s.hard); buzz(s.hard > 0.8 ? 'heavy' : 'medium'); if (s.hard > 0.8) d.fx.smoke(P.x, P.y + 0.1, P.z, 3, 0x5a50b0); }
      if (s.done) { P.grounded = true; P.land = 0; over(); }
    },
    /** the camera, while it has you */
    aim(dt) {
      if (!mode) return false;
      look.set(P.x, P.y + 0.9, P.z); let zoom = 1;
      if (mode === 'fling' && f.state.phase === 'spin') { // from beside the whirl, all of it in sight
        const r = whirl.r * 0.36 + 10, u = f.state.u, y = cam.yaw; aim.set(whirl.x + Math.sin(y) * r, Math.max(floor(whirl.x + Math.sin(y) * r, whirl.z + Math.cos(y) * r) + 1.6, from.y + 4.5 + 3 * u), whirl.z + Math.cos(y) * r);
        eye.copy(camera.position).lerp(aim, Math.min(1, dt * 3)); look.set(mix(whirl.x, P.x, 0.7), P.y * 0.7 + from.y * 0.3 + 1.2, mix(whirl.z, P.z, 0.7)); shake = Math.max(shake, 0.35 * u * u); off.copy(eye).sub(aim.set(P.x, P.y, P.z)); gaze.copy(look).sub(aim); lift = 0;
      } else if (mode === 'fling') { // thrown along with you, a little behind
        const u = f.state.u, back = 6.5 - 1.5 * u, sx = Math.sin(to.dir), cz = Math.cos(to.dir); aim.set(-sx * back + cz * 1.6, 2.4 + 1.2 * (1 - u), -cz * back - sx * 1.6); { // (round you to behind, never through you)
          const k = 1 - Math.exp(-dt * 3.4), a = Math.atan2(off.x, off.z), b = Math.atan2(aim.x, aim.z), q = Math.atan2(Math.sin(b - a), Math.cos(b - a)), r = mix(Math.hypot(off.x, off.z), Math.hypot(aim.x, aim.z), k); off.set(Math.sin(a + q * k) * r, mix(off.y, aim.y, k), Math.cos(a + q * k) * r); }
        eye.set(P.x, P.y, P.z).add(off); { const need = Math.max(0, floor(eye.x, eye.z) + 1.4 - eye.y); lift += (need - lift) * (1 - Math.exp(-dt * (need > lift ? 10 : 1.5))); eye.y += lift; } // (over a rise in the land, not up and down with every one gone by)
        gaze.lerp(aim.set(sx * 5, -0.3 - 1.5 * u, cz * 5), 1 - Math.exp(-dt * 4)); look.set(P.x, P.y, P.z).add(gaze); shake *= Math.exp(-dt * 12); zoom = 1 - 0.3 * Math.min(1, f.state.v / 900); // (and steady: no shaking up here)
      } else { // and over your shoulder as you go tumbling on, to where the usual one is
        const s = land.state, y = cam.yaw, w = sstep(0.6, 0.97, s.k), back = mix(7, 8.5, w); aim.set(Math.sin(y) * back, 1.3 + 0.9 + Math.sin(0.12) * back * w, Math.cos(y) * back); off.lerp(aim, Math.min(1, dt * 4)); eye.set(P.x, s.phase === 'hop' ? floor(P.x, P.z) : P.y, P.z).add(off); if (w > 0.9) eye.y = mix(eye.y, P.y + 1.3 + Math.sin(0.12) * 8.5, (w - 0.9) * 10); eye.y = Math.max(eye.y, floor(eye.x, eye.z) + 0.6); look.y = mix(P.y + 0.7, P.y + 1.3, w);
      }
      camera.position.copy(eye); camera.lookAt(look);
      if (shake > 0.01) { shake *= Math.exp(-dt * 5); const j = shake * 0.03; camera.rotateX(Math.sin(t * 61) * j); camera.rotateZ(Math.sin(t * 47 + 1) * j); }
      const z = camera.zoom + (zoom - camera.zoom) * Math.min(1, dt * 4); if (Math.abs(z - camera.zoom) > 1e-4) { camera.zoom = z; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld(); return true;
    },
  };
}
