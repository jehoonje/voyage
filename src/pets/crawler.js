// A pet on many legs (the octopus on its eight arms, the crab on its six): each is set down at a spot in the world and stays there till it is lifted, every other
// one at a time; over them the body bobs. The crab goes sideways, its cup on its back; left standing it lets the cup down and draws back into it.
// The octopus, left standing, rows a little with four of its arms; and on water (a.wet) it rows in earnest.
import * as THREE from 'three';
import { clamp, ss, mix, frac, wrap, ease, turn, spring, springs, createSkeleton, lids, blinker } from './rig.js';

const OWN = { octopus: { leg: 'arm', n: 8, stride: 0.3, lift: 0.07, bob: 0.014, rate: 6.5 }, crab: { leg: 'leg', n: 6, stride: 0.2, lift: 0.05, bob: 0.008, rate: 8.5, sideways: true } };

export function createCrawler(kind, bones) {
  const own = OWN[kind], S = createSkeleton(bones), at = S.at, blink = blinker(), Q = new THREE.Quaternion(), B = new THREE.Quaternion(), H = new THREE.Quaternion(), T = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), root = kind === 'crab' ? 'base' : 'body';
  const legs = [...Array(own.n)].map((_, i) => { const e = at[own.leg + i + '_2']; return { i, names: [0, 1, 2].map((k) => own.leg + i + '_' + k), x: e.x, z: e.z, y: e.y, a: Math.atan2(e.x, e.z), half: kind === 'crab' ? ((i >> 1) + (i & 1)) & 1 : i & 1 }; });
  const feet = legs.map(() => ({ down: true, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, lx: 0, ly: 0, lz: 0, u: 0, step: 0 }));
  const st = { set: false, x: 0, z: 0, vx: 0, vz: 0, phase: 0, clock: 0, yaw: 0, side: 0, way: 1, wet: 0, row: 0, rowT: 4, beat: 0, wy: null, vy: 0, ...springs(['h', 'tx', 'tz', 'nx', 'ny', 'hat', 'hatY', 'eL', 'eR', 'in', 'cx']) };
  const N = { x: 0, z: 0 }, place = (L, x, z, r = 1) => { const c = Math.cos(st.yaw), s = Math.sin(st.yaw); N.x = x + (L.x * c + L.z * s) * r; N.z = z + (L.z * c - L.x * s) * r; return N; };
  const plant = (f, x, y, z) => { f.down = true; f.step = 0; f.x = f.fx = x; f.y = f.fy = y; f.z = f.fz = z; };
  function update(a, dt, ground) {
    dt = Math.max(dt, 1e-4); st.clock += dt; const wet = (a.wet || 0) > 0.5 && !a.flying;
    if (!st.set || Math.hypot(a.x - st.x, a.z - st.z) > 1.5 + a.speed * dt * 2) { st.set = true; st.x = a.x; st.z = a.z; st.yaw = a.yaw; st.vx = st.vz = 0; st.wy = null; for (const L of legs) { place(L, a.x, a.z); plant(feet[L.i], N.x, ground(N.x, N.z), N.z); } }
    const r = ease(14, dt); st.vx += ((a.x - st.x) / dt - st.vx) * r; st.vz += ((a.z - st.z) / dt - st.vz) * r; st.x = a.x; st.z = a.z; const sp = Math.hypot(st.vx, st.vz), going = sp > 0.12, fly = a.flying || 0;
    // which way round it goes
    if (own.sideways) { const want = sp > 0.6 && !fly ? 1 : sp < 0.25 ? 0 : Math.round(st.side); if (want && st.side < 0.05) st.way = Math.sign(Math.sin(st.clock * 7)) || 1; st.side += clamp(want - st.side, -dt * 3.5, dt * 3.5); }
    const to = a.yaw + st.way * st.side * Math.PI / 2; st.yaw = wrap(st.yaw + wrap(to - st.yaw) * ease(own.sideways ? 14 : 18, dt)); const c = Math.cos(st.yaw), s = Math.sin(st.yaw);
    st.wet += ((wet ? 1 : 0) - st.wet) * ease(6, dt); const hide = own.sideways ? a.lie * a.lie * (3 - 2 * a.lie) : 0;
    // the legs' round
    const hz = clamp(sp / own.stride, 1.4, own.rate), round = 1 / hz; if (going) st.phase = frac(st.phase + dt * hz); let busy = feet.some((f) => !f.down && f.step);
    for (const L of legs) {
      const f = feet[L.i], ph = frac(st.phase + L.half * 0.5 + (L.i % 4) * 0.04); place(L, a.x, a.z); const far = Math.hypot(f.x - N.x, f.z - N.z);
      if (fly > 0.02 || wet) { f.down = false; f.step = 0; f.fx = N.x; f.fz = N.z; f.fy = a.y + a.air; f.off = true; continue; }
      if (f.off) { f.off = false; plant(f, N.x, ground(N.x, N.z), N.z); continue; }
      if (going) {
        if (f.step) { f.step = 0; f.u = Math.min(ph, 0.98); f.lx = f.fx; f.ly = f.fy; f.lz = f.fz; }
        if (f.down && (ph > 0.5 || far > 0.2)) { f.down = false; f.lx = f.x; f.ly = f.y; f.lz = f.z; f.u = ph > 0.5 ? ph : 0.5; }
        if (!f.down) {
          const k = ph < 0.5 && f.u > 0.5 ? 1 : clamp((Math.max(ph, 0.5) - f.u) / Math.max(1 - f.u, 0.05), 0, 1), left = (1 - k) * round * 0.5, half = Math.min(0.13, sp * round * 0.25), tx = N.x + st.vx * left + st.vx / sp * half, tz = N.z + st.vz * left + st.vz / sp * half, e = k * k * (3 - 2 * k), ty = ground(tx, tz);
          if (k >= 1) { plant(f, tx, ty, tz); continue; } f.fx = mix(f.lx, tx, e); f.fz = mix(f.lz, tz, e); f.fy = Math.max(mix(f.ly, ty, e) + own.lift * Math.sin(Math.PI * k), ground(f.fx, f.fz));
        } else { f.fx = f.x; f.fy = f.y; f.fz = f.z; }
      } else {
        if (!f.down && !f.step) { f.step = 0.4; f.lx = f.fx; f.ly = f.fy; f.lz = f.fz; } if (f.down && far > (hide > 0.05 ? 9 : 0.04) && !busy) { f.down = false; f.step = 0.001; f.lx = f.x; f.ly = f.y; f.lz = f.z; busy = true; }
        if (!f.down) { f.step += dt / 0.13; const k = clamp(f.step, 0, 1), ty = ground(N.x, N.z); if (k >= 1) { plant(f, N.x, ty, N.z); continue; } f.fx = mix(f.lx, N.x, k); f.fz = mix(f.lz, N.z, k); f.fy = mix(f.ly, ty, k) + 0.03 * Math.sin(Math.PI * k); } else { f.fx = f.x; f.fy = f.y; f.fz = f.z; }
      }
    }
    // the body over them
    const y0 = a.y + a.air, jump = st.wy === null ? 0 : (y0 - st.wy) / dt; st.wy = y0; st.vy += (clamp(jump, -6, 6) - st.vy) * ease(20, dt);
    const e = 0.18, g = (x, z) => ground(a.x + x * c + z * s, a.z + z * c - x * s), pit = fly || wet ? 0 : clamp(Math.atan((g(0, e) - g(0, -e)) / (2 * e)), -0.6, 0.6) * 0.8, rol = fly || wet ? 0 : clamp(Math.atan((g(e, 0) - g(-e, 0)) / (2 * e)), -0.6, 0.6) * 0.8;
    const fwd = st.vx * s + st.vz * c, lat = st.vx * c - st.vz * s; spring(st.tx, -pit + clamp(fwd * 0.035, -0.2, 0.25) + (fly ? -Math.cos(fly * Math.PI) * 0.35 : 0) + (wet ? 0.12 + clamp(sp * 0.05, 0, 0.35) + Math.sin(st.beat) * 0.05 : 0), dt, 160, 20); spring(st.tz, rol - clamp(lat * 0.03, -0.22, 0.22) + (wet ? Math.sin(st.clock * 1.1) * 0.07 : 0), dt, 160, 20);
    const bob = going ? Math.sin(st.phase * Math.PI * 4) * own.bob : Math.sin(st.clock * 2.2) * own.bob * 0.35, R = at[root]; spring(st.h, clamp(st.vy * -0.012, -0.05, 0.05), dt, 200, 14);
    turn(B, st.tx.x, 0, st.tz.x); v.set(R.x, R.y + a.air + bob + st.h.x - 0.075 * hide + (wet ? Math.sin(st.clock * 1.8) * 0.02 - 0.05 : 0), R.z); S.put(root, B, v);
    if (kind === 'crab') crab(a, dt, hide, sp, going); else octopus(a, dt, wet, sp, going);
    // and the legs to where they stand
    const rowing = st.row;
    for (const L of legs) {
      const f = feet[L.i], dx = f.fx - a.x, dz = f.fz - a.z; T.set(dx * c - dz * s, f.fy - a.y + L.y, dx * s + dz * c); let tipX = 0;
      if (fly > 0.02) { const k = Math.sin(fly * Math.PI); T.set(L.x * (1 - 0.35 * k), L.y + a.air - 0.06 * k + 0.04, L.z * (1 - 0.35 * k) - 0.08 * k); }
      if (kind === 'octopus') {
        const side = Math.sign(L.x), oar = L.i === 1 || L.i === 2 || L.i === 5 || L.i === 6; tipX = Math.sin(st.clock * 1.7 + L.i * 1.3) * 0.12;
        if (wet) { const w = st.wet; if (oar) { const u = st.beat + (L.z > 0 ? 0 : 0.7); v.set(side * (0.3 + 0.03 * Math.cos(u)), 0.09 - 0.05 * Math.sin(u), (L.z > 0 ? 0.05 : -0.05) + 0.13 * Math.cos(u)); } else v.set(L.x * 0.55, -0.02 + 0.03 * Math.sin(st.beat - 1 + L.i), L.z * 0.6 - 0.14 * clamp(sp, 0, 1)); T.lerp(v, w); } else if (rowing > 0 && oar) { const u = st.beat + (L.z > 0 ? 0 : 0.7); v.set(side * 0.31, 0.16 + 0.045 * Math.sin(u), (L.z > 0 ? 0.08 : -0.08) + 0.1 * Math.cos(u)); T.lerp(v, rowing); }
      } else if (hide > 0) { v.set(L.x * 0.5, Math.max(0.012, L.y * 0.8), L.z * 0.5 + 0.02); T.lerp(v, hide); }
      S.reach(L.names[0], L.names[1], L.names[2], T, B); if (kind === 'octopus') { v.set(Math.cos(L.a), 0, -Math.sin(L.a)); const flat = f.down ? 1 : 0.2; H.copy(S.now[L.names[1]].q).slerp(Q.identity(), flat); S.put(L.names[2], H.multiply(Q.setFromAxisAngle(v, tipX - (f.down ? 0.1 : 0.5)))); } else S.on(L.names[2]);
    }
    S.on('eye_L'); S.on('eye_R'); S.on('lid_L'); S.on('lid_R'); lids(S, Math.max(blink(dt), 0));
  }
  function octopus(a, dt, wet, sp, going) {
    if (!going && !wet && (st.rowT -= dt) < 0) { st.rowT = 6 + Math.random() * 5; st.pull = 2.8; } if (going) { st.pull = 0; st.rowT = Math.max(st.rowT, 2.5); } st.pull = Math.max(0, (st.pull || 0) - dt); st.row += ((st.pull > 0.25 ? 1 : 0) - st.row) * ease(7, dt); st.beat += dt * (wet ? mix(2.6, 8, clamp(sp / 4, 0, 1)) : 5);
    spring(st.nx, clamp(a.look[1] * 0.7, -0.55, 0.3), dt, 90, 15); spring(st.ny, clamp(a.look[0], -1.1, 1.1), dt, 70, 14); S.on('head', turn(Q, st.nx.x + clamp(st.vy * -0.02, -0.2, 0.2), st.ny.x, (a.tilt || 0) * 0.8 + (going ? Math.sin(st.phase * Math.PI * 2) * 0.05 : 0)));
    spring(st.hat, clamp(-st.vy * 0.05 - sp * 0.02, -0.28, 0.2), dt, 150, 8); spring(st.hatY, clamp(-st.vy * 0.018, 0, 0.09), dt, 190, 12); v.copy(at.hat).sub(at.head); v.y += Math.max(0, st.hatY.x); S.put('hat', Q.copy(S.now.head.q).multiply(turn(H, st.hat.x, 0, 0)), v.applyQuaternion(S.now.head.q).add(S.now.head.p));
  }
  function crab(a, dt, hide, sp, going) {
    const h = hide; v.copy(at.body).sub(at.base); v.z -= 0.115 * h; v.y -= 0.012 * h; S.put('body', S.now.base.q, v.applyQuaternion(S.now.base.q).add(S.now.base.p)); // (back into the cup)
    spring(st.cx, clamp(-st.vy * 0.05, -0.2, 0.2) + (going ? Math.sin(st.phase * Math.PI * 4) * 0.03 : 0), dt, 150, 9); S.on('cup', turn(Q, st.cx.x - 0.1 * h, 0, going ? Math.sin(st.phase * Math.PI * 2) * 0.05 : 0));
    spring(st.nx, clamp(a.look[1] * 0.6, -0.5, 0.3), dt, 110, 14); spring(st.ny, clamp(a.look[0] - wrap(st.yaw - a.yaw), -1.0, 1.0), dt, 110, 13);
    for (const [n, k] of [['L', 1], ['R', -1]]) {
      const e = st['e' + n]; spring(e, clamp(-st.vy * 0.08, -0.4, 0.4) + Math.sin(st.clock * (1.3 + 0.4 * k)) * 0.06, dt, 140, 8); S.on('stalk_' + n, turn(Q, e.x + st.nx.x * 0.5 + 0.12 * h, st.ny.x, k * (-0.08 + 0.05 * Math.sin(st.clock * 1.9)) + st.ny.x * -0.15)); { const q = 1 - 0.2 * h; S.scale('stalk_' + n, q, q, q); }
      const snap = Math.max(0, Math.sin(st.clock * 1.1 + (k > 0 ? 0 : 2.2))) ** 12, open = 0.16 + 0.3 * snap + (a.glad || 0) * 0.18 * (1 + Math.sin(st.clock * 9 + k)); // (its pincers: open and shut)
      S.on('arm_' + n, turn(Q, -0.25 * (a.glad || 0) * (1 - h) + 0.1 * h, k * -0.55 * h, k * 0.15 * (a.glad || 0))); S.on('fore_' + n, turn(Q, going ? Math.sin(st.phase * Math.PI * 2 + k) * 0.1 : -0.05, k * -0.45 * h, 0)); S.on('claw_' + n, turn(Q, 0.06 * Math.sin(st.clock * 1.6 + k), 0, 0)); S.on('nip_' + n, turn(Q, -open, 0, 0));
    }
  }
  return { S, st, feet, legs, get yaw() { return st.yaw; }, update, reset() { st.set = false; } };
}
