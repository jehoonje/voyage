// A pet that swims (the little whale): its tail drives it, up and down, harder the quicker it goes; it leans into its turns, steers with
// its fins, and the lantern on its head rides the swell. Where it goes is shore.js's.
import * as THREE from 'three';
import { clamp, ss, mix, wrap, ease, turn, spring, springs, createSkeleton, lids, blinker } from './rig.js';

export function createSwimmer(kind, bones) {
  const S = createSkeleton(bones), blink = blinker(), Q = new THREE.Quaternion(), B = new THREE.Quaternion(), zero = new THREE.Vector3();
  const st = { t: 0, beat: 0, yaw: null, yr: 0, clock: 0, bank: 0, pitch: 0, kick: 0, ...springs(['lx', 'lz', 'a0', 'a1', 'a2']) };
  /** a: { yaw, speed, climb (rad: nose up), hush (0…1: lying still), wave (0…1: a fin put up), slap (0…1) } */
  function update(a, dt) {
    dt = Math.max(dt, 1e-4); st.clock += dt; if (st.yaw === null) st.yaw = a.yaw; st.yr += (clamp(wrap(a.yaw - st.yaw) / dt, -3, 3) - st.yr) * ease(5, dt); st.yaw = a.yaw;
    const sp = a.speed, go = ss(0.2, 5, sp); st.beat += dt * mix(1.6, 9.5, clamp(sp / 10, 0, 1)); const amp = mix(0.1, 0.34, go) * (1 - 0.4 * ss(10, 20, sp)), w = (lag) => Math.sin(st.beat - lag) * amp;
    st.bank += (clamp(st.yr * -0.32, -0.65, 0.65) - st.bank) * ease(4, dt); st.pitch += (a.climb - st.pitch) * ease(9, dt);
    turn(B, -st.pitch + w(0.9) * -0.22, 0, st.bank + Math.sin(st.clock * 0.9) * 0.04 * (1 - go)); S.put('body', B, zero);
    const side = clamp(st.yr * 0.16, -0.3, 0.3), arch = clamp((a.climb - st.pitch) * -0.5, -0.4, 0.4) + (a.arch || 0); // (the tail comes after)
    S.on('tail0', turn(Q, w(0) * 0.55 + arch * 0.5, -side, 0)); S.on('tail1', turn(Q, w(0.7) * 0.8 + arch * 0.6, -side, 0)); S.on('tail2', turn(Q, w(1.35) + arch * 0.6, -side * 0.7, 0)); S.on('fluke', turn(Q, w(2.1) * 1.5 + arch * 0.5, 0, 0));
    const pad = Math.sin(st.clock * 2.1) * 0.22 * (1 - go), wave = (a.wave || 0) * (1.0 + 0.35 * Math.sin(st.clock * 9));
    S.on('fin_L', turn(Q, 0, 0.35 * go, pad - 0.12 * go + st.bank * 0.4 + wave)); S.on('fin_R', turn(Q, 0, -0.35 * go, -pad + 0.12 * go + st.bank * 0.4));
    spring(st.lx, st.pitch * 0.12 - w(0.9) * 0.18, dt, 60, 5); spring(st.lz, st.bank * -0.2, dt, 60, 5); S.on('lamp', turn(Q, st.lx.x, 0, st.lz.x));
    S.on('eye_L'); S.on('eye_R'); S.on('lid_L'); S.on('lid_R'); lids(S, Math.max(blink(dt), a.happy || 0));
  }
  return { S, st, update, reset() { st.yaw = null; } };
}
