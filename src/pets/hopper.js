// A pet that hops (the frog under its leaf): it goes only in the air. Down on its feet it stays where it is, bent low, and is off again to where
// the way it goes (follow.js) will have got to by the time it lands; so whatever the pace, no foot slides. Its leaf is up over it on a day without
// rain and trails behind every leap; when it rains the leaf is folded down on its shoulder, and it hops on the spot for joy.
import * as THREE from 'three';
import { clamp, ss, mix, wrap, ease, turn, spring, springs, createSkeleton, lids, blinker } from './rig.js';

const RIBS = 8;
export const HOP = { ground: 0.15, quick: 0.05, air: 0.3, far: 0.42, start: 0.16 }; // s down between two hops (at a run); s in the air (a long one); m it lets itself be left behind before it goes

export function createHopper(kind, bones) {
  const S = createSkeleton(bones), at = S.at, blink = blinker(), Q = new THREE.Quaternion(), B = new THREE.Quaternion(), W = new THREE.Quaternion(), T = new THREE.Vector3(), pos = { x: 0, y: 0, z: 0 }, v = new THREE.Vector3(), hip = new THREE.Vector3();
  const st = { set: false, mode: 'sit', t: 0, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, yaw0: 0, yaw1: 0, air: 0.3, apex: 0.1, u: 0, h: 0, vy: 0, clock: 0, breath: 0, fold: 0, joy: 0, wait: 0, ...springs(['sq', 'lx', 'lz', 'nx', 'ny', 'tip']) };
  const FEET = ['L', 'R'].map((s) => ({ s, k: s === 'L' ? 1 : -1, sit: new THREE.Vector3((s === 'L' ? 1 : -1) * 0.15, at['foot_' + s].y * 0.55, -0.055) })); // (where the ankles are, sitting: close by its sides)
  const HIP = at.hips.y; let yaw = 0;
  function off(a, dt, joy) {
    const sp = Math.hypot(st.vx, st.vz), far = Math.hypot(a.x - pos.x, a.z - pos.z); st.mode = 'air'; st.t = 0; st.x0 = pos.x; st.y0 = pos.y; st.z0 = pos.z; st.yaw0 = yaw; st.joy = joy ? 1 : 0;
    st.air = joy ? 0.3 : clamp(0.2 + 0.05 * Math.max(sp, far * 2), 0.22, HOP.far); st.apex = joy ? 0.13 + Math.random() * 0.06 : clamp(0.05 + 0.055 * sp + far * 0.05, 0.05, 0.55);
  }
  /** as walker.js; a.speed: how quickly it is to go. rain (0…1), glad. It stands at `pos`, turned `yaw`: not just where `a` is */
  function update(a, dt, ground) {
    dt = Math.max(dt, 1e-4); st.clock += dt;
    if (!st.set || Math.hypot(a.x - pos.x, a.z - pos.z) > 3.5 + a.speed) { st.set = true; pos.x = a.x; pos.y = a.y; pos.z = a.z; yaw = a.yaw; st.px = a.x; st.pz = a.z; st.vx = st.vz = 0; st.mode = 'sit'; st.t = 1; }
    const r = ease(16, dt); st.vx += ((a.x - st.px) / dt - st.vx) * r; st.vz += ((a.z - st.pz) / dt - st.vz) * r; st.px = a.x; st.pz = a.z; st.t += dt; const sp = Math.hypot(st.vx, st.vz), rain = a.rain || 0;
    let lift = 0, stretch = 0, tuck = 0, tip = 0;
    if (a.flying > 0) { pos.x = a.x; pos.y = a.y + a.air; pos.z = a.z; yaw = a.yaw; st.mode = 'fly'; stretch = ss(0.45, 0.05, a.flying); tuck = ss(0.4, 0.9, a.flying); lift = 1; tip = -Math.cos(a.flying * Math.PI) * 0.4; } else if (st.mode === 'fly') { st.mode = 'sit'; st.t = 0; pos.x = a.x; pos.y = a.y; pos.z = a.z; st.sq.v = 5; }
    if (st.mode === 'sit') {
      const far = Math.hypot(a.x - pos.x, a.z - pos.z), round = Math.abs(wrap(a.yaw - yaw)), rest = mix(HOP.ground, HOP.quick, ss(1, 8, sp)); pos.y = ground(pos.x, pos.z);
      if (st.t > rest && (sp > 0.5 ? far > HOP.start * 0.5 : far > HOP.start || round > 0.5)) off(a, dt, false);
      else if (rain > 0.6 && sp < 0.2 && st.t > 0.35 && (st.wait -= dt) < 0) { off(a, dt, true); st.wait = Math.random() < 0.6 ? 0.1 : 1.2 + Math.random() * 2; }
    }
    if (st.mode === 'air') {
      const k = clamp(st.t / st.air, 0, 1), left = Math.max(0, st.air - st.t), hold = sp > 0.5 ? mix(HOP.ground, HOP.quick, ss(1, 8, sp)) * 0.5 : 0;
      if (!st.joy) { const gx = a.x + st.vx * (left + hold), gz = a.z + st.vz * (left + hold), e = k < 0.08 ? 1 : ease(14, dt); if (k < 0.08) { st.x1 = gx; st.z1 = gz; } else { st.x1 += (gx - st.x1) * e; st.z1 += (gz - st.z1) * e; } } else if (k < 0.08) { st.x1 = st.x0; st.z1 = st.z0; }
      st.y1 = ground(st.x1, st.z1); st.yaw1 = st.yaw0 + wrap(a.yaw - st.yaw0);
      pos.x = mix(st.x0, st.x1, k); pos.z = mix(st.z0, st.z1, k); pos.y = Math.max(mix(st.y0, st.y1, k) + st.apex * 4 * k * (1 - k), ground(pos.x, pos.z)); yaw = mix(st.yaw0, st.yaw1, ss(0, 0.8, k)) + (st.joy ? 0 : 0);
      stretch = ss(0.0, 0.16, k) * ss(0.72, 0.4, k); tuck = ss(0.5, 0.85, k); lift = 1; const run = clamp(Math.hypot(st.x1 - st.x0, st.z1 - st.z0) * 1.4, 0, 1); tip = (-0.5 * (1 - k * 1.7)) * run;
      if (k >= 1) { st.mode = 'sit'; st.t = 0; pos.x = st.x1; pos.y = st.y1; pos.z = st.z1; yaw = st.yaw1; st.sq.v = 3 + st.apex * 9; lift = 0; stretch = tuck = 0; }
    }
    // about to go: bent low
    const ready = st.mode === 'sit' && sp > 0.5 ? 0.5 : 0; spring(st.sq, lift ? -0.35 * stretch : ready, dt, 520, 24); const sq = clamp(st.sq.x, -0.5, 1);
    spring(st.tip, tip, dt, 420, 34);
    const slope = lift ? 0 : clamp(Math.atan((ground(pos.x + Math.sin(yaw) * 0.12, pos.z + Math.cos(yaw) * 0.12) - ground(pos.x - Math.sin(yaw) * 0.12, pos.z - Math.cos(yaw) * 0.12)) / 0.24), -0.6, 0.6) * 0.7;
    const breath = Math.sin(st.breath += dt * (sp > 1 ? 9 : 3)) * 0.5 + 0.5, low = 0.028 * (1 - lift);
    // the body
    turn(B, st.tip.x - slope - 0.05 + sq * 0.12, 0, 0); hip.set(0, HIP - low - sq * 0.05 + (lift ? 0.03 * stretch : 0), at.hips.z - sq * 0.01); S.put('hips', B, hip); S.scale('hips', 1);
    spring(st.nx, a.look[1] * 0.8, dt, 90, 16); spring(st.ny, clamp(a.look[0], -1.1, 1.1), dt, 80, 16);
    S.on('chest', turn(Q, -st.tip.x * 0.25 + sq * 0.1, st.ny.x * 0.35, 0)); S.on('head', turn(Q, -st.tip.x * 0.35 + slope * 0.6 - sq * 0.12 + st.nx.x - 0.35 * st.fold * (lift ? 0.5 : 1), st.ny.x * 0.65, (a.tilt || 0) * 0.8)); S.on('throat'); { const t = 1 + breath * 0.09 + (a.croak || 0) * 0.55; S.scale('throat', t, t, t); }
    // the legs: planted under it, straight out behind as it springs, drawn up before it lands
    for (const f of FEET) {
      const y = lift ? 0 : ground(pos.x, pos.z), c = Math.cos(yaw), s = Math.sin(yaw); T.copy(f.sit);
      if (!lift) { const wx = pos.x + T.x * c + T.z * s, wz = pos.z + T.z * c - T.x * s; T.y += clamp(ground(wx, wz) - y, -0.09, 0.09); }
      if (lift) { v.set(f.k * 0.1, HIP - 0.2, at.hips.z - 0.2).lerp(T, 1 - stretch); T.copy(v); T.y = mix(T.y, f.sit.y + 0.045, tuck * (1 - stretch)); T.z += 0.05 * tuck; if (st.mode === 'air' && st.t < st.air * 0.14) { const k = 1 - st.t / (st.air * 0.14); T.y -= 0; void k; } T.applyQuaternion(turn(Q, st.tip.x * 0.8)); }
      S.reach('thigh_' + f.s, 'shin_' + f.s, 'foot_' + f.s, T, W.copy(B).multiply(turn(Q, 0, f.k * mix(0.32, -0.5, stretch), f.k * mix(0.35, 0, stretch))));
      S.put('foot_' + f.s, turn(Q, lift ? mix(0.25 * tuck * -1, 1.75, stretch) + st.tip.x * 0.5 : -slope * 1.3, f.k * mix(0.28, 0.0, stretch), 0));
    }
    // the free hand: on the ground before it, back along its side in the air
    S.on('arm_R', turn(Q, lift ? mix(0.1, 0.95, stretch) - 0.5 * tuck : 0.02 + sq * 0.25, lift ? 0.2 : 0, lift ? 0.1 : -0.1)); S.on('fore_R', turn(Q, lift ? 0.4 * stretch : 0.12 + sq * 0.1, 0, 0));
    // the leaf
    st.fold += (rain - st.fold) * ease(2.6, dt); const fo = st.fold * st.fold * (3 - 2 * st.fold), vy = clamp((pos.y - (st.wy ?? pos.y)) / dt, -6, 6); st.wy = pos.y; st.vy += (vy - st.vy) * ease(20, dt);
    const ax = clamp(sp * (lift ? 1 : 0.45), 0, 9), sway = Math.sin(st.clock * 1.3) * 0.025;
    spring(st.lx, clamp(-0.045 * ax, -0.42, 0.1) + st.vy * 0.012 + sway, dt, 75, 9); spring(st.lz, clamp(wrap(a.yaw - yaw) * 0.2, -0.3, 0.3) + sway, dt, 75, 9);
    S.on('arm_L', turn(Q, 0.1 * sq + 0.2 * fo, 0, 0)); S.on('fore_L', turn(Q, 0.2 * fo, 0.25 * fo, 0));
    S.put('leaf', turn(Q, mix(st.lx.x, -0.3 + st.lx.x * 0.5, fo), 0, mix(st.lz.x, -0.42 + st.lz.x * 0.5, fo))); // (folded: held off to its side)
    const open = clamp(1 + st.vy * -0.035, 0.75, 1.3); for (let i = 0; i < RIBS; i++) { const g = (i * 2 * Math.PI) / RIBS, down = mix((open - 1) * -0.6 + Math.sin(st.clock * 2 + i) * 0.012, 1.02, fo); v.set(Math.cos(g), 0, -Math.sin(g)); S.on('rib' + i, Q.setFromAxisAngle(v, down)); }
    S.on('eye_L'); S.on('eye_R'); S.on('lid_L'); S.on('lid_R'); lids(S, Math.max(blink(dt), a.doze || 0));
  }
  return { S, st, pos, get yaw() { return yaw; }, get down() { return st.mode === 'sit'; }, update, reset() { st.set = false; } };
}
