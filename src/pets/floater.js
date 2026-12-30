// A pet that hangs in the air (the baby star, asleep in its blanket): it comes after on a slack line, a little late in all it does, rising and sinking as it breathes; the
// blanket's hem trails. When the light is out it shines, and talks in its sleep.
import * as THREE from 'three';
import { clamp, ss, mix, wrap, ease, turn, spring, springs, createSkeleton, lids } from './rig.js';

export const HANG = 0.46; // m between its hem and the ground
export function createFloater(kind, bones) {
  const S = createSkeleton(bones), at = S.at, Q = new THREE.Quaternion(), B = new THREE.Quaternion(), v = new THREE.Vector3(), pos = { x: 0, y: 0, z: 0 }, RIBS = 6;
  const st = { set: false, clock: 0, vx: 0, vz: 0, vy: 0, yaw: 0, talk: 0, talkT: 2, say: 0, wake: 0, ...springs(['y', 'tx', 'tz', 'hem', 'hemZ', 'nod']) };
  const API = { S, st, pos, get yaw() { return st.yaw; }, glow: 0, event: null, update, reset() { st.set = false; } };
  function update(a, dt, ground) {
    dt = Math.max(dt, 1e-4); st.clock += dt; API.event = null; const night = a.night || 0; let want = ground(a.x, a.z) + HANG; if (a.flying) want = a.y + a.air + mix(0.1, HANG, ss(0.2, 1, a.flying));
    if (!st.set || Math.hypot(a.x - pos.x, a.z - pos.z) > 4 + a.speed) { st.set = true; pos.x = a.x; pos.z = a.z; pos.y = want; st.yaw = a.yaw; st.y.x = pos.y; st.y.v = 0; }
    const x0 = pos.x, z0 = pos.z, k = a.flying || a.size < 1 ? 1 : ease(5 + a.speed * 0.5, dt); pos.x += (a.x - pos.x) * k; pos.z += (a.z - pos.z) * k; const r = ease(9, dt); st.vx += ((pos.x - x0) / dt - st.vx) * r; st.vz += ((pos.z - z0) / dt - st.vz) * r;
    if (a.flying) { st.y.x = want; st.y.v = 0; } else spring(st.y, Math.max(want, ground(pos.x, pos.z) + HANG * 0.8), dt, 46, 10); pos.y = Math.max(st.y.x, ground(pos.x, pos.z) + 0.12) + Math.sin(st.clock * 1.25) * 0.045;
    st.yaw = wrap(st.yaw + wrap(a.yaw + clamp(a.look[0], -1, 1) * 0.7 - st.yaw) * ease(3.5, dt)); const c = Math.cos(st.yaw), s = Math.sin(st.yaw), fwd = st.vx * s + st.vz * c, lat = st.vx * c - st.vz * s;
    // asleep: it nods, and starts a little; when the light is out it talks
    if (a.jolt) st.wake = 1.1; st.wake = Math.max(0, st.wake - dt); if ((st.talkT -= dt) < 0) { st.talkT = 3.5 + Math.random() * 5; if (night > 0.5) { st.talk = 1.2 + Math.random() * 1.2; API.event = 'talk'; } } st.talk = Math.max(0, st.talk - dt);
    const voice = st.talk > 0 ? Math.max(0, Math.sin(st.clock * 15) * 0.6 + Math.sin(st.clock * 23.7) * 0.5) * ss(0, 0.25, st.talk) : 0; st.say += (voice - st.say) * ease(24, dt); API.glow = night * (0.55 + 0.1 * Math.sin(st.clock * 1.25) + 0.45 * st.say);
    spring(st.nod, (st.wake ? -0.12 : 0.1 + 0.07 * Math.sin(st.clock * 0.9)), dt, 40, 8); spring(st.tx, clamp(fwd * 0.07, -0.35, 0.5), dt, 60, 10); spring(st.tz, clamp(-lat * 0.07, -0.4, 0.4) + Math.sin(st.clock * 0.8) * 0.07 + (a.tilt || 0) * 0.5, dt, 50, 9);
    turn(B, st.tx.x + st.nod.x, 0, st.tz.x); S.put('body', B, at.body); { const b = 1 + 0.012 * Math.sin(st.clock * 1.25); S.scale('body', b, b, b); } S.on('lamp'); S.on('wrap', turn(Q, -st.tx.x * 0.25, 0, -st.tz.x * 0.3));
    spring(st.hem, clamp(-fwd * 0.13, -0.75, 0.6), dt, 55, 7); spring(st.hemZ, clamp(lat * 0.13, -0.7, 0.7), dt, 55, 7); const lift = clamp(-st.y.v * 0.25, -0.3, 0.5);
    for (let i = 0; i < RIBS; i++) { const g = (i * 2 * Math.PI) / RIBS, sg = Math.sin(g), cg = Math.cos(g), out = lift + 0.05 * Math.sin(st.clock * 2.1 + i * 1.9), tx = -st.hem.x * (cg < 0 ? 1.15 : 0.7) - out * cg, tz = -st.hemZ.x * -1 + out * sg; S.on('hem' + i, turn(Q, tx, 0, tz)); }
    const m = 0.75 + st.say * 1.5; S.on('mouth'); S.scale('mouth', m, m, 1); S.on('eye_L'); S.on('eye_R'); S.on('lid_L'); S.on('lid_R'); lids(S, st.wake > 0.15 ? 0 : 1);
  }
  return API;
}
