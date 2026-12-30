// A pet with no legs to speak of, that goes in small bounces (the pearl in its nightcap, the droplet, the bell on its two feet): hops.js says where it is;
// it draws out as it goes up, flattens as it lands, and what hangs on it comes after. On water (a.wet) the light ones ride the swell instead.
// Each has its own way with it, standing by: the pearl yawns; the droplet hides its face when your eyes meet, and gets rounder; the bell has the hiccups, till something gives it a fright.
import * as THREE from 'three';
import { clamp, ss, mix, wrap, ease, turn, spring, springs, createSkeleton, lids, blinker } from './rig.js';
import { createHops } from './hops.js';

const OWN = { pearl: { high: 0.75, soft: 1.15 }, droplet: { high: 0.9, soft: 1.35 }, bell: { high: 0.55, soft: 0.3 } }; // (soft: how much it gives)
export const CALM = 26; // s without a hiccup after a fright

export function createBouncer(kind, bones) {
  const own = OWN[kind], hop = createHops(own), pos = hop.pos, S = createSkeleton(bones), at = S.at, blink = blinker(), Q = new THREE.Quaternion(), B = new THREE.Quaternion(), o = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), H = new THREE.Quaternion();
  const st = { clock: 0, wy: null, vy: 0, wet: 0, yaw: 0, act: 0, actT: 2.5, calm: 0, bub: 1, hics: 0, ...springs(['sq', 'tip', 'lean', 'nx', 'ny', 'shy', 'c0', 'c1', 'z0', 'z1', 'k0', 'k1']) };
  const API = { S, st, pos, get yaw() { return st.yaw; }, get down() { return hop.st.mode === 'sit'; }, /** what it did just now that can be heard ('hic'), or null */ event: null, update, reset() { hop.reset(); st.wy = null; } };
  function update(a, dt, ground) {
    dt = Math.max(dt, 1e-4); st.clock += dt; API.event = null; st.wet += ((a.wet || 0) - st.wet) * ease(8, dt); const wet = (a.wet || 0) > 0.5 && !a.flying;
    if (wet) { hop.reset(); pos.x = a.x; pos.z = a.z; pos.y = a.y + Math.sin(st.clock * 1.7) * 0.02; } else hop.step(a, dt, ground);
    const lift = wet ? 0 : hop.lift, sp = wet ? a.speed : hop.sp; st.yaw = wet ? a.yaw : hop.yaw; if (!wet && hop.hit) st.sq.v = hop.hit * own.soft;
    const jump = st.wy === null ? 0 : (pos.y - st.wy) / dt; st.wy = pos.y; st.vy += (clamp(jump, -6, 6) - st.vy) * ease(20, dt); const still = !lift && sp < 0.2;
    // its own ways
    let sq = 0, up = 0, mouth = kind === 'pearl' ? 0.42 : 0.8, doze = 0; if (still) st.actT -= dt; else { st.actT = Math.max(st.actT, 1.4); if (sp > 0.5) st.hics = 0; }
    if (kind === 'pearl') { // a yawn, all of it
      if (st.act > 0) { st.act = Math.max(0, st.act - dt); const k = 1 - st.act / 2.6, open = ss(0.05, 0.38, k) * ss(0.95, 0.7, k); mouth = mix(0.42, 1.5, open); doze = ss(0.08, 0.3, k) * ss(1, 0.86, k); up = 0.1 * open - 0.05 * ss(0.8, 0.92, k) * ss(1, 0.94, k); st.nod = -0.28 * open; } else { st.nod = 0; if (still && st.actT < 0) { st.act = 2.6; st.actT = 5.5 + Math.random() * 5; } }
    } else if (kind === 'bell') {
      if (a.jolt) { st.sq.v = 5; st.calm = CALM; st.act = 0.6; st.k0.v += 9; } st.calm = Math.max(0, st.calm - dt); st.act = Math.max(0, st.act - dt); if (st.act > 0) mouth = 1.5;
      if (still && !wet && st.calm <= 0 && st.actT < 0) { st.actT = Math.random() < 0.3 ? 0.9 : 3.2 + Math.random() * 3; if (hop.joy(0.05, 0.2)) { st.bub = 0; st.k0.v += 6 * (Math.random() < 0.5 ? -1 : 1); if (st.hics++ < 3) API.event = 'hic'; } }
      st.bub = Math.min(1, st.bub + dt / 1.1); mouth = Math.max(mouth, 1 + 0.9 * ss(0.22, 0, st.bub));
    } else { const shy = still && a.you ? 1 : 0; spring(st.shy, shy, dt, 70, 13); sq += 0.16 * st.shy.x; }
    // the body
    const ready = !wet && !lift && sp > 0.5 ? 0.3 : 0; spring(st.sq, lift ? -0.35 * hop.stretch : ready, dt, 330, 13); sq += clamp(st.sq.x, -0.6, 0.9) * own.soft * 0.42 + Math.sin(st.clock * (sp > 1 ? 7 : 2.4)) * 0.012 * own.soft - up;
    spring(st.tip, hop.tip * (kind === 'bell' ? 0.7 : 1) * (wet ? 0 : 1) + (wet ? clamp(sp * 0.04, 0, 0.3) + Math.sin(st.clock * 1.3) * 0.06 : 0) + (st.nod || 0) * (still ? 1 : 0), dt, 260, 26); spring(st.lean, wet ? Math.sin(st.clock * 1.05) * 0.09 : 0, dt, 60, 10);
    const slope = lift || wet ? 0 : clamp(Math.atan((ground(pos.x + Math.sin(st.yaw) * 0.12, pos.z + Math.cos(st.yaw) * 0.12) - ground(pos.x - Math.sin(st.yaw) * 0.12, pos.z - Math.cos(st.yaw) * 0.12)) / 0.24), -0.5, 0.5) * 0.6;
    spring(st.nx, clamp(a.look[1] * 0.55, -0.5, 0.3), dt, 90, 15); spring(st.ny, clamp(a.look[0], -0.9, 0.9) * (still ? 0.8 : 0.2), dt, 70, 14);
    turn(B, st.tip.x - slope + st.nx.x, st.ny.x, st.lean.x + (a.tilt || 0) * 0.7); const y = clamp(1 - sq, 0.6, 1.3), x = 1 / Math.sqrt(y);
    { const r = kind === 'pearl' ? 0.187 : 0.1; o.set(0, r, 0); v.set(0, -r * y, 0).applyQuaternion(B).add(o); v.y += (y - 1) * 0 + (kind === 'pearl' ? r * (y - 1) : 0); } // (tipped about its middle, or its foot)
    S.put('body', B, v); S.scale('body', x, y, x);
    // what hangs on it
    const c0 = clamp(-st.vy * 0.16 - sp * 0.02, -0.7, 0.8), side = clamp(wrap(a.yaw - st.yaw) * 0.3, -0.4, 0.4);
    if (kind === 'pearl') { S.on('cap'); spring(st.c0, c0, dt, 120, 9); spring(st.c1, c0 * 1.4, dt, 80, 7); spring(st.z0, clamp(-sp * 0.05, -0.4, 0) + side, dt, 90, 9); S.on('tip0', turn(Q, st.z0.x, 0, st.c0.x * 0.55)); S.on('tip1', turn(Q, st.z0.x * 1.2, 0, st.c1.x * 0.8)); S.on('tip2', turn(Q, st.z0.x * 1.2, 0, st.c1.x * 0.9)); }
    if (kind === 'droplet') {
      const h = clamp(st.shy.x, 0, 1.1); spring(st.c0, clamp(st.vy * 0.05 + sp * -0.03, -0.45, 0.35) - 0.12 * h, dt, 120, 7); spring(st.z0, side + Math.sin(st.clock * 1.5) * 0.05, dt, 90, 7); S.on('tip0', turn(Q, st.c0.x, 0, st.z0.x)); S.on('tip1', turn(Q, st.c0.x * 1.2, 0, st.z0.x * 1.3 - 0.4 * h)); S.scale('tip0', 1, 1 - 0.28 * h, 1);
      const peek = still && a.you ? ss(0.6, 1, Math.sin(st.clock * 1.15)) * 0.035 : 0;
      for (const [n, k] of [['L', 1], ['R', -1]]) {
        const p = at['hand_' + n], e = at['eye_' + n], swing = lift ? -0.75 * hop.stretch - 0.2 : Math.sin(st.clock * 2 + k) * 0.05; H.setFromEuler(new THREE.Euler(swing * 0.4, 0, k * -swing)); // (at its side, out as it goes up)
        v.set(k * 0.72, -0.62, 0.3).normalize(); w.set(-k * 0.42, 0.86, 0.12).normalize(); Q.setFromUnitVectors(v, w); H.slerp(Q, clamp(h, 0, 1)); Q.copy(S.now.body.q).multiply(H);
        o.set(mix(p.x, e.x + k * 0.052, h), mix(p.y, e.y - 0.082 - peek, h), mix(p.z, e.z + 0.018, h)); o.z += 0.05 * Math.sin(clamp(h, 0, 1) * Math.PI); S.put('hand_' + n, Q, o.applyQuaternion(S.now.body.q).add(S.now.body.p)); S.on('foot_' + n, turn(Q, lift ? 0.5 * hop.stretch : 0, k * 0.1, 0));
      }
      doze = h > 0.6 ? 0.9 * (peek > 0.02 ? 0 : 1) : 0;
    }
    if (kind === 'bell') {
      spring(st.k0, clamp(st.tip.x * -0.8 - st.vy * 0.05, -0.5, 0.5), dt, 70, 2.6); spring(st.k1, 0, dt, 70, 2.6); if (hop.hit) st.k1.v += (Math.random() - 0.5) * 5; S.on('clap', turn(Q, clamp(st.k0.x, -0.5, 0.5), 0, clamp(st.k1.x, -0.5, 0.5)));
      for (const [n, k] of [['L', 1], ['R', -1]]) S.on('foot_' + n, turn(Q, lift ? mix(-0.35, 0.55, hop.stretch) + 0.12 * k * Math.sin(st.clock * 9) : 0, 0, 0));
      for (let i = 0; i < 3; i++) { const u = clamp(st.bub * 1.25 - i * 0.12, 0, 1), g = u <= 0 || u >= 1 ? 1e-3 : ss(0, 0.2, u) * ss(1, 0.88, u); v.set(0.02 + Math.sin(u * 6 + i * 2) * 0.025 + (i - 1) * 0.05 * u, at.mouth.y + 0.02 + u * (0.2 + i * 0.05), at.mouth.z + 0.03 + 0.05 * u); S.put('bub' + i, S.now.body.q, v.applyQuaternion(S.now.body.q).add(S.now.body.p)); S.scale('bub' + i, g); }
    }
    S.on('mouth'); S.scale('mouth', mouth, mouth * (kind === 'pearl' ? 1.08 : 1), 1); S.on('eye_L'); S.on('eye_R'); S.on('lid_L'); S.on('lid_R'); lids(S, Math.max(blink(dt), doze));
  }
  return API;
}
