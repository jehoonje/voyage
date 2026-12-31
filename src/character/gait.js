// How a person goes at each speed: how often they step, how long a foot is on the ground, how far the legs and the
// arms swing.
//
//   · The quicker one goes the longer the stride, and only a little the quicker the step. Legs this short reach no
//     further than they do, so what makes a stride longer is the time in the air between two steps: a foot is on the
//     ground just as long as the ground takes to pass under its reach (so it does not slide), and the rest is flight.
//   · Past a run (sprint 0 → 1) the whole body opens up: knees driven high, the back leg stretched out behind, arms
//     swung wide, the trunk leaning in and turning against the hips.
//   · The trunk and the arms swing evenly all the while (only the legs hurry over the ground).
//   · What hangs loose follows a little late: the forearms and hands after the upper arms, the head after the chest.
//
// One round of the two feet is s = 0 … 1: the left foot comes down at 0, the right at 0.5. Speeds here are the figure's
// own (model metres a second).
import * as THREE from 'three';

const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

/** a smooth line through [t, value] keys that repeats every 1 (Catmull-Rom) */
export function track(keys) {
  const n = keys.length, at = (k) => { const m = ((k % n) + n) % n; return [keys[m][0] + Math.floor(k / n), keys[m][1]]; };
  return (u) => {
    u -= Math.floor(u);
    let i = -1; while (i + 1 < n && keys[i + 1][0] <= u) i++;
    const [t0, p0] = at(i - 1), [t1, p1] = at(i), [t2, p2] = at(i + 1), [t3, p3] = at(i + 2), span = t2 - t1, x = (u - t1) / span, x2 = x * x, x3 = x2 * x;
    return (2 * x3 - 3 * x2 + 1) * p1 + (x3 - 2 * x2 + x) * ((p2 - p0) / (t2 - t0)) * span + (-2 * x3 + 3 * x2) * p2 + (x3 - x2) * ((p3 - p1) / (t3 - t1)) * span;
  };
}

/* where in each clip the feet are down: [left down, left up, right down, right up] (tools/mocap-convert.mjs's clips) */
const DOWN = { walk: [0.02, 0.6, 0.53, 1.08], run: [0.05, 0.38, 0.565, 0.88], sprint: [0, 0.34, 0.5, 0.84] };
const REACH = { walk: 0.47, run: 0.38, sprint: 0.47 }; // how far the ground passes under a foot that is down (m)
const LIGHT = 7.3; // gravity, in these metres

/** v: speed. run: 0 walk … 1 run. → { cad: rounds a second, sprint, walk, down: the share of a round a foot is down, air: s off the ground between steps } */
export function gaitOf(v, run, out = {}) {
  const sprint = ss(2.7, 6.6, v), soft = 1.62 * Math.tanh((v * 1.18) / 1.62);
  const quick = 2.5 * (1 - Math.exp(-(v + 1.6) / 4));
  out.sprint = sprint; out.cad = Math.max(0.35, soft + (quick - soft) * run);
  const c = out.cad / Math.max(v, 0.2);
  out.walk = Math.min(0.58, Math.max(0.47, REACH.walk * c));
  out.down = Math.min(0.36, Math.max(0.14, (REACH.run + (REACH.sprint - REACH.run) * sprint) * c));
  out.air = Math.max(0, 0.5 - out.down) / out.cad * run;
  return out;
}

/** the clip's own moment for the round's s, a foot being down for d of it (the time on the ground drawn together, the time in the air drawn out) */
export function warp(name, s, d) {
  const [l0, l1, r0, r1] = DOWN[name]; s -= Math.floor(s);
  if (name === 'walk') { // one foot is always down: only how long both are together changes
    const e = (0.58 - d) * 0.5, half = s < 0.5 ? s : s - 0.5, x = half * 2, k = x + Math.sin(x * TAU) * e * 0.35;
    return s < 0.5 ? l0 + (r0 - l0) * k : r0 + (l0 + 1 - r0) * k;
  }
  // [s, clip] knots and a smooth, always rising line through them
  const S = [0, d, 0.5, 0.5 + d, 1], U = [l0, l1, r0, r1, l0 + 1];
  let i = 0; while (i < 3 && s >= S[i + 1]) i++;
  const sl = (k) => { const m = ((k % 4) + 4) % 4; return (U[m + 1] - U[m]) / (S[m + 1] - S[m]); }, at = (k) => { const a = sl(k - 1), b = sl(k); return (2 * a * b) / (a + b); };
  const w = S[i + 1] - S[i], x = (s - S[i]) / w, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * U[i] + (x3 - 2 * x2 + x) * w * at(i) + (-2 * x3 + 3 * x2) * U[i + 1] + (x3 - x2) * w * at(i + 1);
}
/** 1 while a foot is down, easing to 0 between the steps */
export function onFoot(s, d) { const h = (s - Math.floor(s)) % 0.5, e = Math.min(0.07, d * 0.45); return h < d ? 1 - ss(d - e, d, h) : ss(0.5 - e, 0.5, h); }
/** how high the body is carried between the steps (m) */
export function hop(s, d, air) { const h = (s - Math.floor(s)) % 0.5; if (h < d) return 0; const x = (h - d) / (0.5 - d); return 4 * x * (1 - x) * Math.min(0.075, (LIGHT * air * air) / 8 * 1.7); }

/* ---------- the sprint, key by key (u: 0 this foot comes down · .34 its toes leave · .5 the other comes down) ----------
   thigh: + back · knee: + bent · foot: against the ground, + toes down */
const LEG = {
  thigh: track([[0, -0.62], [0.12, -0.2], [0.24, 0.26], [0.34, 0.6], [0.44, 0.7], [0.58, 0.3], [0.71, -0.62], [0.83, -1.3], [0.92, -1.1]]),
  knee: track([[0, 0.3], [0.12, 0.52], [0.24, 0.3], [0.34, 0.16], [0.44, 0.72], [0.58, 1.78], [0.71, 2.05], [0.83, 1.4], [0.92, 0.52]]),
  foot: track([[0, -0.08], [0.12, 0.02], [0.24, 0.3], [0.34, 0.8], [0.44, 1.05], [0.58, 0.95], [0.71, 0.45], [0.86, -0.1]]),
};
const ARM = { // the left one: back as the left foot comes down, up in front as the right one does
  x: track([[0, 0.98], [0.08, 1.02], [0.27, 0.1], [0.48, -1.12], [0.58, -1.16], [0.78, -0.12]]),
  elbow: track([[0, -1.0], [0.12, -1.05], [0.33, -1.35], [0.55, -1.5], [0.7, -1.6], [0.88, -1.25]]),
};
const LAG = 0.045;
const hipsW = new THREE.Quaternion(), chestW = new THREE.Quaternion(), headW = new THREE.Quaternion(), legW = new THREE.Quaternion(), half = new THREE.Quaternion(), inv = new THREE.Quaternion();
const e = new THREE.Euler(), set = (q, x, y = 0, z = 0) => q.setFromEuler(e.set(x, y, z));
/** the sprint's pose at s into Q (bones in rig.js's order; B: their numbers by name) */
export function sprintPose(s, d, B, Q, p) {
  const u = s - Math.floor(s), legs = warp('sprint', s, d), c = Math.cos(u * TAU), n = Math.sin(u * TAU), c2 = Math.cos(u * TAU * 2 - 0.6), late = Math.cos((u - LAG) * TAU);
  // every part is set as it stands to the way one runs, not to the part below it: leaning on top of a twist would tip
  // the body to the side at each step, and from behind that is a waddle. The hips and the shoulders turn against each
  // other about an upright middle, the head looks straight on, the legs go fore and aft and nowhere else
  const lean = 0.3, yaw = 0.15 * c;
  set(hipsW, lean * 0.45 + 0.03 * c2, yaw, 0.02 * n); set(chestW, lean * 1.2 + 0.08 * c2, -0.27 * late, 0); set(headW, lean * 0.1 + 0.03 * Math.cos(u * TAU * 2 - 1.3), 0, 0);
  Q[B.hips].copy(hipsW); Q[B.spine].copy(inv.copy(hipsW).invert()).multiply(chestW);
  half.copy(chestW).slerp(headW, 0.4); Q[B.neck].copy(inv.copy(chestW).invert()).multiply(half); Q[B.head].copy(inv.copy(half).invert()).multiply(headW);
  inv.copy(hipsW).invert();
  for (const [k, side, off] of [['L', -1, 0], ['R', 1, 0.5]]) {
    const v = u + off, w = legs + off, th = LEG.thigh(w), kn = LEG.knee(w), ax = ARM.x(v), front = sat(-ax);
    Q[B['thigh' + k]].copy(inv).multiply(set(legW, th, 0, -side * 0.03)); set(Q[B['shin' + k]], kn); set(Q[B['foot' + k]], LEG.foot(w) - th - kn); // (a runner's feet come down near the middle line)
    set(Q[B['upperArm' + k]], ax - 0.12, side * (-0.36 * front + 0.04), side * (0.17 - 0.05 * front));
    set(Q[B['foreArm' + k]], ARM.elbow(v - LAG)); set(Q[B['hand' + k]], 0.22 * Math.sin((v - LAG * 2) * TAU));
  }
  p.set(0, 0, 0.02);
}

/* ---------- clips swung wider ---------- */
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
/** the middle of each bone's swing over a clip (rig.js order) */
export function meanOf(clip, nb) {
  return Array.from({ length: nb }, (_, b) => {
    const m = [0, 0, 0, 0], a = clip.q, o = b * 4;
    for (let f = 0; f < clip.n; f++) { const i = (f * nb + b) * 4, g = a[i] * a[o] + a[i + 1] * a[o + 1] + a[i + 2] * a[o + 2] + a[i + 3] * a[o + 3] < 0 ? -1 : 1; for (let k = 0; k < 4; k++) m[k] += g * a[i + k]; }
    return new THREE.Quaternion(...m).normalize();
  });
}
/** q swung k times as far from the middle m */
export function wider(q, m, k) {
  q0.copy(m).invert().multiply(q); if (q0.w < 0) q0.set(-q0.x, -q0.y, -q0.z, -q0.w);
  const h = Math.acos(Math.min(1, q0.w)); if (h < 1e-4) return q;
  const f = Math.sin(h * k) / Math.sin(h); q1.set(q0.x * f, q0.y * f, q0.z * f, Math.cos(h * k));
  return q.copy(m).multiply(q1);
}
/** by bone: how much wider the walk swings, and how late it follows (shares of a round) */
export const LOOSE = {
  wide: { hips: 1.55, spine: 1.15, thighL: 1.16, thighR: 1.16, shinL: 1.12, shinR: 1.12, upperArmL: 1.45, upperArmR: 1.3, foreArmL: 1.5, foreArmR: 1.7, handL: 1.6, handR: 1.6 },
  late: { spine: 0.015, neck: 0.03, head: 0.045, upperArmL: 0.02, upperArmR: 0.02, foreArmL: 0.07, foreArmR: 0.07, handL: 0.1, handR: 0.1 },
};

/* ---------- upright from behind ---------- */
const W = new THREE.Quaternion(), was = new THREE.Quaternion(), fix = new THREE.Quaternion(), chest = new THREE.Quaternion(), neck = new THREE.Quaternion(), head = new THREE.Quaternion(), up = new THREE.Vector3(), to = new THREE.Vector3();
const level = (q, k) => { up.set(0, 1, 0).applyQuaternion(q); to.set(up.x * (1 - k), up.y, up.z).normalize(); return q.premultiply(fix.setFromUnitVectors(up, to)); };
/** takes k (0 … 1) of the tip to the side out of the hips, the chest and the head of a pose (the legs stay where they were): at a run it shows as a waddle */
export function upright(Q, B, k) {
  if (k < 0.01) return;
  was.copy(Q[B.hips]); chest.copy(was).multiply(Q[B.spine]); neck.copy(chest).multiply(Q[B.neck]); head.copy(neck).multiply(Q[B.head]);
  level(Q[B.hips], k); inv.copy(Q[B.hips]).invert(); W.copy(inv).multiply(was); Q[B.thighL].premultiply(W); Q[B.thighR].premultiply(W);
  level(chest, k); Q[B.spine].copy(inv).multiply(chest);
  level(neck, k); Q[B.neck].copy(inv.copy(chest).invert()).multiply(neck);
  level(head, k); Q[B.head].copy(inv.copy(neck).invert()).multiply(head);
}
