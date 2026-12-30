// A pet on four legs (the fennec, the hedgehog in its mushroom's cap, the lamb that grazed on cloud: SHAPE says what is each one's own).
//
// A foot is put down at a spot in the world and stays there until it is lifted, whatever the body does over it, so
// nothing slides; the leg is bent to reach it. The order the feet fall in goes by the speed (walk, trot, gallop), as with the wild
// animals (animalRig.js), whose legs are longer by half and whose way of standing about is not a pet's. Over that: the breath, a head that looks at
// things, ears and a tail on springs; and lying down curled up, nose to tail, only the ears awake.
import * as THREE from 'three';
import { clamp, ss, mix, frac, wrap, ease, turn, spring, springs, createSkeleton, lids, blinker } from './rig.js';

const G = (v, stride, down, rh, lf, rf, lift, bob, pitch, flex) => ({ v, stride, down, rh, lf, rf, lift, bob, pitch, flex });
/** what is its own: k: how long its legs are for a fennec's; gaits by speed (m/s; stride m, share of a round a foot is down, when each foot comes down after the left hind; lift, the body's rise m; rocking and bending rad); lie: how low its middle lies (m); tail: how steeply each piece of it stands up as it rests; curl: it lies down round, nose to tail (else flat on its belly);
 *  float: m it rises off the ground instead of lying down; turn: how much of a look the head takes; hat: it has one to take off to you */
export const SHAPE = {
  fennec: { gaits: [G(0.2, 0.14, 0.7, 0.5, 0.25, 0.75, 0.022, 0.002, 0, 0), G(0.9, 0.36, 0.6, 0.5, 0.25, 0.75, 0.04, 0.006, 0, 0), G(2.2, 0.62, 0.4, 0.5, 0.5, 1, 0.06, 0.016, 0, 0), G(4.6, 1.25, 0.2, 0.12, 0.5, 0.62, 0.085, 0.04, 0.12, 0.2), G(9, 2.2, 0.12, 0.09, 0.48, 0.58, 0.1, 0.085, 0.16, 0.3), G(24, 5, 0.052, 0.08, 0.48, 0.56, 0.11, 0.2, 0.17, 0.32)], k: 1, curl: 1, turn: 1, lie: 0.082, tail: [0.0, 0.38, 0.83, 1.37] },
};
const like = (f, k, bob = 1) => SHAPE.fennec.gaits.map((g) => G(g.v * Math.sqrt(k) * f, g.stride * k, g.down, g.rh, g.lf, g.rf, g.lift * k, g.bob * k * bob, g.pitch * 0.8, g.flex * 0.35)); // (the same steps on shorter legs, and a stiffer back)
SHAPE.hedgehog = { gaits: like(0.8, 0.62, 0.7), k: 0.55, curl: 0, turn: 0.6, lie: 0.125, tail: [], hat: true };
SHAPE.lamb = { gaits: like(0.95, 0.95, 1.25), k: 0.95, curl: 0, turn: 1, lie: 0, tail: [], float: 0.3 };
const KEYS = Object.keys(SHAPE.fennec.gaits[0]);
export function gaitAt(gaits, v, out = {}) { let i = 0; while (i < gaits.length - 2 && v > gaits[i + 1].v) i++; const a = gaits[i], b = gaits[i + 1], t = clamp((v - a.v) / (b.v - a.v), 0, 1); for (const k of KEYS) out[k] = a[k] + (b[k] - a[k]) * t; if (v < a.v) out.stride = a.stride * Math.max(0.35, v / a.v); if (v > b.v) out.stride = b.stride * v / b.v; return out; }
const LEGS = [['L', true], ['R', true], ['L', false], ['R', false]]; // left hind, right hind, left fore, right fore

export function createWalker(kind, bones) {
  const S = createSkeleton(bones), own = SHAPE[kind], g = {}, blink = blinker(), at = S.at;
  const legs = LEGS.map(([s, hind]) => { const n = hind ? ['thigh_', 'shin_', 'foot_'] : ['arm_', 'fore_', 'hand_']; const root = at[n[0] + s], joint = at[n[2] + s]; return { s, hind, names: n.map((k) => k + s), root, joint, x: joint.x, z: joint.z + (hind ? 0.035 : 0.014), up: joint.y, back: hind ? -0.035 : -0.014 }; }); // (x, z: where it stands: the ball of the foot; up, back: the ankle from there)
  const feet = legs.map(() => ({ down: true, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, lx: 0, ly: 0, lz: 0, u: 0, roll: 0, step: 0 }));
  const st = { set: false, phase: 0, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, yr: 0, v: 0, pitch: 0, roll: 0, breath: 0, lie: 0, busy: 0, t: 0, ear: [0, 0], earT: 1, tilt: 0, hi: 0, hiT: 0.4, wy: null, vy: 0, chew: 0, ...springs(['hatY', 'hatX', 'hatZ', 'hy', 'hp', 'nod', 'bend', 't0', 't1', 't2', 'u0', 'u1', 'u2', 'eL', 'eR', 'el', 'er', 'drop']) };
  const HIP = at.hips.y, BASE = Math.abs(legs[2].z - legs[0].z), MID = at.spine.z, N = { x: 0, z: 0 }, T = new THREE.Vector3(), Q = new THREE.Quaternion(), B = new THREE.Quaternion(), C = new THREE.Quaternion(), pos = new THREE.Vector3(), v = new THREE.Vector3();
  const place = (L, x, z, yaw, shift = 0) => { const c = Math.cos(yaw), s = Math.sin(yaw), lz = L.z + shift; N.x = x + L.x * c + lz * s; N.z = z + lz * c - L.x * s; return N; };
  const plant = (f, x, y, z) => { f.down = true; f.x = f.fx = x; f.y = f.fy = y; f.z = f.fz = z; f.step = 0; f.roll = 0; };

  /** a bone lying down: turned so in the animal's own space, by k */
  const laid = (n, x, y, z, k) => { if (k > 0 && own.curl && S.has(n)) { C.copy(S.now[n].q).slerp(turn(Q, x, y, z), k); S.put(n, C); } };
  /** a: { x, y, z (the ground under its middle), yaw, air (m off the ground), flying (0…1: in a leap), look: [turn, tip] rad from straight ahead, lie (0…1), glad (0…1), speed }; ground(x, z): the ground's height */
  function update(a, dt, ground) {
    dt = Math.max(dt, 1e-4); st.t += dt;
    if (!st.set || Math.hypot(a.x - st.x, a.z - st.z) > 1.5 + a.speed * dt * 2) { st.set = true; st.x = a.x; st.z = a.z; st.yaw = a.yaw; st.vx = st.vz = st.yr = 0; legs.forEach((L, i) => { place(L, a.x, a.z, a.yaw); plant(feet[i], N.x, ground(N.x, N.z), N.z); }); }
    const r = ease(14, dt); st.vx += ((a.x - st.x) / dt - st.vx) * r; st.vz += ((a.z - st.z) / dt - st.vz) * r; st.yr += (clamp(wrap(a.yaw - st.yaw) / dt, -9, 9) - st.yr) * ease(9, dt); st.x = a.x; st.z = a.z; st.yaw = a.yaw;
    const sp = Math.hypot(st.vx, st.vz); st.v = sp; gaitAt(own.gaits, sp, g); const going = sp > 0.14, Tr = g.stride / Math.max(sp, 0.05), fly = a.flying || 0, run = ss(3, 7, sp), lie = a.lie * a.lie * (3 - 2 * a.lie);
    if (going) st.phase = frac(st.phase + dt / Tr); const off = [0, g.rh, g.lf, g.rf], c = Math.cos(a.yaw), s = Math.sin(a.yaw), REACH = 0.21 * own.k;
    let busy = feet.some((f) => !f.down && f.step);
    legs.forEach((L, i) => {
      const f = feet[i], ph = frac(st.phase - off[i]); place(L, a.x, a.z, a.yaw); const far = Math.hypot(f.x - N.x, f.z - N.z);
      if (fly > 0.02) { f.down = false; f.step = 0; const k = fly, aim = a.air > 0 ? a.y + a.air : a.y; place(L, a.x, a.z, a.yaw, (L.hind ? -1 : 1) * Math.cos(k * Math.PI) * -0.11 * own.k); f.fx += (N.x - f.fx) * ease(22, dt) + st.vx * dt * 0; f.fz += (N.z - f.fz) * ease(22, dt); f.fx = N.x; f.fz = N.z; f.fy = aim + 0.05 * own.k * Math.sin(k * Math.PI); f.roll = 0.5 * Math.sin(k * Math.PI); f.lx = f.fx; f.ly = f.fy; f.lz = f.fz; f.u = ph; f.air = true; return; }
      if (f.air) { f.air = false; const y = ground(N.x, N.z); plant(f, N.x, y, N.z); return; }
      if (going) {
        if (f.step) { f.step = 0; f.u = Math.min(ph, 0.98); f.lx = f.fx; f.ly = f.fy; f.lz = f.fz; }
        const lost = f.down && far > Math.max(REACH * 0.85, g.stride * g.down * 0.75); // (carried off it by a turn: lifted before its time)
        if (f.down && (ph > g.down || (lost && ph > g.down * 0.35))) { f.down = false; f.early = ph <= g.down; f.lx = f.x; f.ly = f.y; f.lz = f.z; f.u = ph; }
        if (!f.down) {
          const landed = ph < g.down && !(f.early && ph >= f.u), left = landed ? 0 : (1 - ph) * Tr, k = landed ? 1 : clamp((ph - f.u) / Math.max(1 - f.u, 0.02), 0, 1), yaw = a.yaw + clamp(st.yr, -4, 4) * Math.min(left + g.down * Tr * 0.3, 0.25);
          place(L, a.x + st.vx * left, a.z + st.vz * left, yaw, L.hind ? 0.01 : -0.012); const half = sp * g.down * Tr * 0.5, tx = N.x + Math.sin(yaw) * half, tz = N.z + Math.cos(yaw) * half, e = k * k * (3 - 2 * k), ty = ground(tx, tz);
          if (k >= 1) { plant(f, tx, ty, tz); return; }
          f.fx = mix(f.lx, tx, e); f.fz = mix(f.lz, tz, e); f.fy = Math.max(mix(f.ly, ty, e) + g.lift * Math.sin(Math.PI * Math.pow(k, 0.8)), ground(f.fx, f.fz)); f.roll = (1 - k) * 0.9 * Math.min(1, k * 6) - 0.35 * k * (1 - k) * 2;
        } else { f.fx = f.x; f.fy = f.y; f.fz = f.z; f.roll = ss(0.55, 1, ph / g.down) * 0.55; }
      } else {
        if (!f.down && !f.step) { f.step = 0.4; f.lx = f.fx; f.ly = f.fy; f.lz = f.fz; }
        if (f.down && far > (lie > 0.05 && !own.float ? 9 : 0.045 * own.k + (own.float && lie > 0.05 ? 9 : 0)) && !busy) { f.down = false; f.step = 0.001; f.lx = f.x; f.ly = f.y; f.lz = f.z; busy = true; }
        if (!f.down) { f.step += dt / 0.17; const k = clamp(f.step, 0, 1), e = k * k * (3 - 2 * k), ty = ground(N.x, N.z); if (k >= 1) { plant(f, N.x, ty, N.z); return; } f.fx = mix(f.lx, N.x, e); f.fz = mix(f.lz, N.z, e); f.fy = mix(f.ly, ty, e) + 0.03 * own.k * Math.sin(Math.PI * k); f.roll = 0.3 * Math.sin(Math.PI * k); } else { f.fx = f.x; f.fy = f.y; f.fz = f.z; f.roll = 0; }
      }
    });
    // hello: its hat off to you, as it comes to stand by you and now and then after
    if (own.hat) { if ((a.idle || 0) > 0.7 && a.you && !lie && st.hiT <= 0) { st.hi = 1.9; st.hiT = 9 + Math.random() * 6; } st.hiT = sp > 0.5 ? Math.min(st.hiT, 0.4) : st.hiT - dt; st.hi = Math.max(0, st.hi - dt); }
    const hello = own.hat ? ss(0, 0.35, st.hi) * ss(1.9, 1.6, st.hi) : 0;
    /* the body: over its feet */
    const slope = (d) => { const e = 0.16; return (ground(a.x + s * e * d, a.z + c * e * d) - ground(a.x - s * e * d, a.z - c * e * d)) / (2 * e * d); }, pit = clamp(Math.atan(slope(1)), -0.75, 0.75) * (1 - fly), rol = clamp(Math.atan((ground(a.x + c * 0.09, a.z - s * 0.09) - ground(a.x - c * 0.09, a.z + s * 0.09)) / 0.18), -0.5, 0.5) * 0.6 * (1 - fly);
    st.pitch += (pit - st.pitch) * ease(12, dt); st.roll += (rol - st.roll) * ease(10, dt);
    const gal = ss(2.6, 4.6, sp), two = Math.cos((st.phase * 2 - 0.1) * Math.PI * 2), one = Math.cos((st.phase - 0.86) * Math.PI * 2), breath = Math.sin((st.breath += dt * mix(2.2, 9, run)) ) * mix(0.0022, 0.004, run);
    const bob = mix(-two * g.bob, one * g.bob, gal), rock = Math.sin((st.phase - 0.86) * Math.PI * 2) * g.pitch, flex = one * -g.flex;
    spring(st.nod, a.look[1], dt, 90, 17); spring(st.bend, a.look[0], dt, 60, 14); spring(st.drop, a.crouch || 0, dt, 260, 22);
    const curl = own.curl ? lie : 0, rise = own.float ? lie * (own.float + 0.035 * Math.sin(st.t * 1.6)) : 0, low = own.float ? 0 : lie, h = mix(HIP, own.lie, low) + rise + bob + breath * 0.5 - st.drop.x * 0.07 * own.k - 0.012 * gal, lean = clamp(st.yr * 0.05 * Math.min(1, sp / 3), -0.28, 0.28);
    const flyTip = fly > 0 ? Math.cos(fly * Math.PI) * -0.42 * (a.steep ?? 1) : 0, px = -st.pitch + rock + flyTip;
    turn(B, px + flex * 0.5 - 0.16 * hello, -0.1 * curl, -st.roll - lean + 0.05 * curl);
    pos.set(0, a.air + h, at.hips.z); { const e = at.hips.z - MID; pos.y += -Math.sin(px) * e * 0 + Math.tan(st.pitch) * e; pos.z = MID + e; }
    // (turned about its middle)
    v.set(0, 0, at.hips.z - MID).applyQuaternion(turn(Q, rock + flyTip, 0, 0)); pos.y += v.y; pos.z = MID + v.z; pos.y += (a.y0 || 0);
    S.put('hips', B, pos); const wob = Math.sin(st.phase * Math.PI * 2) * 0.05 * (1 - gal) * Math.min(1, sp);
    S.on('spine', turn(Q, -flex * 0.55, wob + st.yr * 0.03 + 0.42 * curl, 0)); S.on('chest', turn(Q, -flex * 0.5 + 0.12 * curl, wob + st.yr * 0.03 + 0.5 * curl, 0));
    // the head: level, whatever the body does, and turned to what it looks at
    const chestX = px - flex * 0.55, lookY = clamp(st.bend.x, -1.35, 1.35) * own.turn, lookX = st.nod.x * (own.turn < 1 ? 0.75 : 1), breathe = Math.sin(st.breath) * 0.012;
    S.on('neck', turn(Q, mix(-chestX * 0.55 + run * 0.32 + lookX * 0.35 + breathe, 0, curl), mix(lookY * 0.45 + st.yr * 0.05, 0, curl), 0)); laid('neck', 1.62, 1.35, 0, curl);
    S.on('head', turn(Q, mix(-chestX * 0.45 - run * 0.26 + lookX * 0.65, 0, curl), mix(lookY * 0.55 + st.yr * 0.04, 0, curl), mix(st.tilt, 0, curl))); laid('head', 0.1 + breathe * 2, 1.95, 0.1, curl);
    /* the legs */
    legs.forEach((L, i) => {
      const f = feet[i], dx = f.fx - a.x, dz = f.fz - a.z; let lx = dx * c - dz * s, lz = dx * s + dz * c, ly = f.fy - a.y + (a.y0 || 0), roll = f.roll;
      if (curl > 0) { // (folded away under it)
        const q = L.hind ? [L.x * 1.25, L.x > 0 ? 0.045 : 0.03] : [L.x > 0 ? 0.15 : 0.105, L.x > 0 ? 0.085 : 0.15]; lx = mix(lx, q[0], curl); lz = mix(lz, q[1], curl); ly = mix(ly, 0, curl) + Math.sin(curl * Math.PI) * 0.012;
      }
      if (rise > 0) { const u = Math.min(1, lie * 1.5), sw = Math.sin(st.t * 2 + i * 1.7) * 0.02; lx = mix(lx, L.x * 0.95, u); lz = mix(lz, L.z * 0.85 + sw, u); ly = mix(ly, rise + 0.035 + sw * 0.4, u); roll = mix(roll, 0.55, u); } // (hanging under it)
      if (low && !own.curl) { lx = mix(lx, L.x * 1.12, low); lz = mix(lz, L.z + (L.hind ? 0.02 : 0.035), low); }
      if (hello > 0 && !L.hind && L.x < 0) { lx = mix(lx, L.x * 1.25, hello); lz = mix(lz, L.z + 0.075, hello); ly = mix(ly, 0.12 + 0.018 * Math.sin(st.t * 14), hello); roll = -0.7 * hello; } // (a paw up)
      const cr = Math.cos(roll), sr = Math.sin(roll), bk = L.back, up = L.up; T.set(lx, ly + up * cr - bk * sr * 1.0, lz + bk * cr + up * sr); // (the heel up, turning over the ball of the foot)
      const side = Math.sign(L.x), short = S.reach(L.names[0], L.names[1], L.names[2], T, curl > 0 ? C.copy(L.hind ? B : S.now.chest.q).multiply(turn(Q, 0, 0, -side * (L.hind ? 0.42 : 1.0) * curl)) : B); S.put(L.names[2], turn(Q, roll + (short > 0.01 ? short * 4 : 0) - st.pitch * (f.down ? 1 : 0.5) * (1 - curl), mix(0, L.hind ? 0.35 * side : 1.0, curl), 0));
    });
    /* tail, ears, eyes */
    const wag = a.glad > 0 ? Math.sin(st.t * 15) * 0.42 * a.glad : 0;
    spring(st.t0, mix(0.02 + run * -0.55, 0, curl) - bob * 5, dt, 120, 11); spring(st.t1, mix(run * -0.35, 0, curl) - bob * 5, dt, 90, 9); spring(st.t2, mix(run * -0.3, 0, curl) - bob * 4, dt, 70, 8);
    spring(st.u0, mix(-st.yr * 0.09 + wag, 0, curl), dt, 110, 12); spring(st.u1, mix(-st.yr * 0.08 + wag * 0.8, 0, curl), dt, 85, 10); spring(st.u2, mix(-st.yr * 0.07 + wag * 0.7, 0, curl), dt, 65, 9);
    S.on('tail0', turn(Q, st.t0.x, st.u0.x, 0)); laid('tail0', -own.tail[0] - 0.75, -0.75, 0, curl); S.on('tail1', turn(Q, st.t1.x, st.u1.x, 0)); laid('tail1', -own.tail[1] - 0.08, -1.55, 0, curl); S.on('tail2', turn(Q, st.t2.x, st.u2.x, 0)); laid('tail2', -own.tail[2], -2.25, 0, curl); S.on('tail3', turn(Q, st.t2.x * 0.8, st.u2.x * 0.8, 0)); laid('tail3', -own.tail[3], -2.8, 0, curl);
    if ((st.earT -= dt) < 0) { st.earT = lie > 0.5 ? 0.9 + Math.random() * 2.2 : 0.7 + Math.random() * 2.5; const w = Math.random() < 0.5 ? 0 : 1; st.ear[w] = (Math.random() - 0.35) * 0.9; if (Math.random() < 0.4) { st['e' + 'LR'[w]].v += 9; } }
    const back = run * 0.85 + (a.crouch || 0) * 0.3 - (a.alert || 0) * 0.12;
    for (const [w, n, sg] of [[0, 'L', 1], [1, 'R', -1]]) { const e = st['e' + n], y = st['e' + n.toLowerCase()]; spring(e, -back + bob * -6, dt, 210, 15); spring(y, (st.ear[w] * (a.alert ? 0.2 : 1)) * 0.6 * sg * -1, dt, 90, 13); S.on('ear_' + n, turn(Q, e.x, y.x, sg * (-0.12 * run + 0.1 * curl * 1.4))); S.on('eartip_' + n, turn(Q, clamp(e.x * 0.35 - e.v * 0.02, -0.5, 0.5), 0, 0)); }
    if (own.hat) { // (it rides on its back; comes up off it when it drops; and at rest is let down over its eyes: a mushroom, no more)
      const y = pos.y, jump = st.wy === null ? 0 : (a.y + y - st.wy) / dt; st.wy = a.y + y; st.vy += (clamp(jump, -6, 6) - st.vy) * ease(20, dt); spring(st.hatY, 0.105 * hello - 0.045 * lie + clamp(-st.vy * 0.014, 0, 0.07), dt, 230, 15); spring(st.hatX, -0.75 * hello + 0.16 * lie + run * -0.1 + bob * 2, dt, 150, 13); spring(st.hatZ, 0.45 * hello, dt, 150, 13);
      v.copy(at.hat).sub(at.chest); v.y += st.hatY.x; v.x -= 0.05 * hello; v.z += 0.05 * lie - 0.015 * hello; S.put('hat', C.copy(S.now.chest.q).multiply(turn(Q, st.hatX.x, 0, st.hatZ.x)), v.applyQuaternion(S.now.chest.q).add(S.now.chest.p));
    }
    if (S.has('bite')) { if ((st.chew -= dt) < -2.4) st.chew = 1.5 + Math.random() * 2; const m = st.chew < 0 && sp < 0.5 ? 1 : 0; S.on('bite', turn(Q, m * 0.16 * Math.sin(st.t * 11), m * 0.14 * Math.sin(st.t * 5.5), 0)); }
    st.tilt += ((a.tilt || 0) - st.tilt) * ease(6, dt);
    S.on('eye_L'); S.on('eye_R'); S.on('lid_L'); S.on('lid_R'); lids(S, lie > (own.float ? 0.25 : 0.55) ? 1 : Math.max(blink(dt), lie * 1.2));
  }
  return { S, feet, legs, st, update, reset() { st.set = false; } };
}
