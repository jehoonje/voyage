// A pet that hops on its hind legs (the frog under its leaf, the bunny in its mittens): hops.js says where it is, here is how it holds itself. The
// frog's leaf is up over it on a day without rain and trails behind every leap; when it rains the leaf is folded down on its shoulder, and it hops on
// the spot for joy. The bunny's ears come after it, and standing still it pats its mittens together.
import * as THREE from 'three';
import { clamp, ss, mix, wrap, ease, turn, spring, springs, createSkeleton, lids, blinker } from './rig.js';
import { createHops } from './hops.js';

const RIBS = 8;
/** where its ankles are, sitting (m: out, up, forward; none: as sculpted); how its knees go out, down and in the air */
const OWN = { frog: { sit: (at) => [0.15, at.y * 0.55, -0.055], splay: [0.32, 0.35, -0.5], toe: 0.28, back: 0.2 }, bunny: { sit: (at) => [at.x, at.y, at.z], splay: [0, 0, -0.05], toe: 0, back: 0.17, high: 1.15 } };

export function createHopper(kind, bones) {
  const own = OWN[kind], hop = createHops(own), pos = hop.pos, S = createSkeleton(bones), at = S.at, blink = blinker(), Q = new THREE.Quaternion(), B = new THREE.Quaternion(), W = new THREE.Quaternion(), T = new THREE.Vector3(), v = new THREE.Vector3(), hip = new THREE.Vector3();
  const st = { vy: 0, clock: 0, breath: 0, fold: 0, wait: 0, pat: 0, patT: 2, ...springs(['sq', 'lx', 'lz', 'nx', 'ny', 'tip', 'eL', 'eR', 'tl']) };
  const FEET = ['L', 'R'].map((s) => { const k = s === 'L' ? 1 : -1, q = own.sit(at['foot_' + s]); return { s, k, sit: new THREE.Vector3(k * Math.abs(q[0]), q[1], q[2]) }; });
  const HIP = at.hips.y;
  /** as walker.js; a.speed: how quickly it is to go. rain (0…1), glad. It stands at `pos`, turned `yaw`: not just where `a` is */
  function update(a, dt, ground) {
    dt = Math.max(dt, 1e-4); st.clock += dt; const rain = a.rain || 0; hop.step(a, dt, ground); const { sp, lift, stretch, tuck, tip, yaw } = hop; if (hop.hit) st.sq.v = hop.hit;
    if (kind === 'frog' && rain > 0.6 && sp < 0.2 && hop.st.mode === 'sit' && hop.st.t > 0.35 && (st.wait -= dt) < 0) { hop.joy(0.13 + Math.random() * 0.06); st.wait = Math.random() < 0.6 ? 0.1 : 1.2 + Math.random() * 2; }
    // about to go: bent low
    const ready = hop.st.mode === 'sit' && sp > 0.5 ? 0.5 : 0; spring(st.sq, lift ? -0.35 * stretch : ready, dt, 520, 24); const sq = clamp(st.sq.x, -0.5, 1);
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
      if (lift) { v.set(f.k * 0.1, HIP - own.back, at.hips.z - 0.2).lerp(T, 1 - stretch); T.copy(v); T.y = mix(T.y, f.sit.y + 0.045, tuck * (1 - stretch)); T.z += 0.05 * tuck; T.applyQuaternion(turn(Q, st.tip.x * 0.8)); }
      S.reach('thigh_' + f.s, 'shin_' + f.s, 'foot_' + f.s, T, W.copy(B).multiply(turn(Q, 0, f.k * mix(own.splay[0], own.splay[2], stretch), f.k * mix(own.splay[1], 0, stretch))));
      S.put('foot_' + f.s, turn(Q, lift ? mix(0.25 * tuck * -1, 1.75, stretch) + st.tip.x * 0.5 : -slope * 1.3, f.k * mix(own.toe, 0.0, stretch), 0));
    }
    const vy = clamp((pos.y - (st.wy ?? pos.y)) / dt, -6, 6); st.wy = pos.y; st.vy += (vy - st.vy) * ease(20, dt); if (kind === 'frog') leaf(a, dt, sp, lift, stretch, tuck, sq, rain); else ears(a, dt, sp, lift, stretch, tuck, sq);
    S.on('eye_L'); S.on('eye_R'); S.on('lid_L'); S.on('lid_R'); lids(S, Math.max(blink(dt), a.doze || 0));
  }
  function leaf(a, dt, sp, lift, stretch, tuck, sq, rain) {
    // the free hand: on the ground before it, back along its side in the air
    S.on('arm_R', turn(Q, lift ? mix(0.1, 0.95, stretch) - 0.5 * tuck : 0.02 + sq * 0.25, lift ? 0.2 : 0, lift ? 0.1 : -0.1)); S.on('fore_R', turn(Q, lift ? 0.4 * stretch : 0.12 + sq * 0.1, 0, 0));
    // the leaf
    st.fold += (rain - st.fold) * ease(2.6, dt); const fo = st.fold * st.fold * (3 - 2 * st.fold);
    const ax = clamp(sp * (lift ? 1 : 0.45), 0, 9), sway = Math.sin(st.clock * 1.3) * 0.025;
    spring(st.lx, clamp(-0.045 * ax, -0.42, 0.1) + st.vy * 0.012 + sway, dt, 75, 9); spring(st.lz, clamp(wrap(a.yaw - hop.yaw) * 0.2, -0.3, 0.3) + sway, dt, 75, 9);
    S.on('arm_L', turn(Q, 0.1 * sq + 0.2 * fo, 0, 0)); S.on('fore_L', turn(Q, 0.2 * fo, 0.25 * fo, 0));
    S.put('leaf', turn(Q, mix(st.lx.x, -0.3 + st.lx.x * 0.5, fo), 0, mix(st.lz.x, -0.42 + st.lz.x * 0.5, fo))); // (folded: held off to its side)
    const open = clamp(1 + st.vy * -0.035, 0.75, 1.3); for (let i = 0; i < RIBS; i++) { const g = (i * 2 * Math.PI) / RIBS, down = mix((open - 1) * -0.6 + Math.sin(st.clock * 2 + i) * 0.012, 1.02, fo); v.set(Math.cos(g), 0, -Math.sin(g)); S.on('rib' + i, Q.setFromAxisAngle(v, down)); }
  }
  /** the bunny's: ears that come after it, a paw in each mitten */
  function ears(a, dt, sp, lift, stretch, tuck, sq) {
    const still = !lift && sp < 0.2; if (still && (st.patT -= dt) < 0) { st.patT = 3 + Math.random() * 4; st.pat = 1.1; } if (!still) st.patT = Math.max(st.patT, 1.2); st.pat = Math.max(0, st.pat - dt); const pat = still && st.pat > 0 ? Math.sin(Math.min(1, (1.1 - st.pat) * 5) * Math.PI / 2) * ss(0, 0.2, st.pat) : 0, clap = pat * (0.5 + 0.5 * Math.cos(st.pat * 17));
    for (const [n, k] of [['L', 1], ['R', -1]]) {
      S.on('arm_' + n, turn(Q, lift ? mix(0.1, 0.55, stretch) - 0.35 * tuck : 0.05 + sq * 0.15 - pat * 0.35, k * (-0.12 * pat), k * (0.05 * lift))); S.on('fore_' + n, turn(Q, lift ? 0.25 * stretch : 0.05 - pat * 0.25, k * (-0.18 - 0.42 * clap), 0));
      const e = st['e' + n]; spring(e, clamp(-0.05 * sp - st.vy * 0.17, -1.0, 0.45) + (still ? Math.sin(st.clock * 1.1 + k) * 0.05 : 0) + (a.alert || 0) * 0.12, dt, 130, 10); S.on('ear_' + n, turn(Q, e.x, 0, k * (0.02 + 0.12 * Math.max(0, -e.x)))); S.on('eartip_' + n, turn(Q, clamp(e.x * 0.7 - e.v * 0.03, -0.9, 0.7), 0, k * -0.1 * clamp(-e.x, 0, 1)));
    }
    spring(st.tl, st.vy * 0.1 + (a.glad ? Math.sin(st.clock * 13) * 0.2 * a.glad : 0), dt, 150, 9); S.on('tail0', turn(Q, clamp(st.tl.x, -0.6, 0.6), 0, 0));
  }
  return { S, st, pos, get yaw() { return hop.yaw; }, get down() { return hop.st.mode === 'sit'; }, update, reset() { hop.reset(); } };
}
