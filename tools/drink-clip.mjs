// Coffee by the fire, drunk: the hiker sits with the mug held in both hands, looks into it, breathes in the
// smell, sips, closes their eyes to taste it, opens them, looks at the fire, and sets the mug down by their side.
// Keyframed here on the game's own skeleton and solved frame by frame, so the hands stay on the mug:
//
//     node tools/drink-clip.mjs
//
// writes src/character/drink.js — the clip in the same per-frame form as clips.js (one quaternion per bone in
// rig.js order, the hip offset), with its own curves (props):
//   hold   1 while the mug is in the hands, 0 once it is set down (character.js then leaves it on the ground)
//   level  the coffee left in it (0..1 of the inside's height)
//   eyes   how far the eyelids are down (0 open .. 1 shut)
//   grip   the mug's place in the right hand's own space (constant: [x, y, z, qx, qy, qz, qw])
//
// How: the body (hips, spine, head) is keyframed in the game's pose numbers (actions.js / character.js), and so is
// the mug's path (beside the chest, under the nose, at the lips with its tilt, on the ground). Each frame the mug's
// place is worked out on that frame's body (a sip follows the lips as the head tips back), both palms are put
// against its sides (fingers round its front, thumbs on top), and each arm is solved to reach there, starting from
// the last frame's answer so the elbows move smoothly. The wrists are then turned exactly, so the mug stays true.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { BONES, BONE } from '../src/character/rig.js';
import { MUG } from '../src/character/mug.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FPS = 24;
const NECK_TUCK = 0.07, DROP_K = 0.42 / 0.93; // as character.js

/* ---------------------------------------------------------------- the skeleton, posed as character.js does */
const root = new THREE.Object3D();
const bones = BONES.map(() => new THREE.Object3D());
BONES.forEach((b, i) => {
  const p = b.parent < 0 ? [0, 0, 0] : BONES[b.parent].pos;
  bones[i].position.set(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]);
  (b.parent < 0 ? root : bones[b.parent]).add(bones[i]);
});
bones[BONE.head].position.y -= NECK_TUCK;
const rest = bones.map((b) => b.position.clone());
const J = Object.fromEntries(Object.entries(BONE).map(([k, i]) => [k, bones[i]]));

function placeBody(k) {
  const g = (n) => k[n] || 0;
  J.hips.position.set(rest[0].x + g('shiftX'), rest[0].y + g('drop') * DROP_K, rest[0].z + g('back') * DROP_K);
  J.hips.rotation.set(0, g('hipYaw'), g('sway'));
  J.spine.rotation.set(g('lean'), g('twist') - g('hipYaw') * 1.8, g('chestRoll') - g('sway') * 1.2);
  J.neck.rotation.set(g('neckX'), 0, 0);
  J.head.rotation.set(-g('lean') * 0.6 + g('headX'), g('hipYaw') * 0.8 - g('twist') * 0.6 + g('headY'), -(g('chestRoll') - g('sway') * 0.2) * 0.8);
  J.thighL.rotation.set(g('legL'), 0, -g('sway')); J.thighR.rotation.set(g('legR'), 0, -g('sway'));
  J.shinL.rotation.set(g('kneeL'), 0, 0); J.shinR.rotation.set(g('kneeR'), 0, 0);
  J.footL.rotation.set(-(g('legL') + g('kneeL')) * 0.85 + g('toeL'), 0, 0); J.footR.rotation.set(-(g('legR') + g('kneeR')) * 0.85 + g('toeR'), 0, 0);
  root.updateMatrixWorld(true);
}
const setArm = (side, v) => {
  J['upperArm' + side].rotation.set(v[0], v[1], v[2]);
  J['foreArm' + side].rotation.set(v[3], 0, 0);
  J['upperArm' + side].updateMatrixWorld(true);
};

/* ---------------------------------------------------------------- poses (the game's pose numbers) */
// sitting by the fire (actions.js SIT): the legs and hips stay as they are throughout
const SIT = { drop: -0.76, back: -0.3, lean: -0.1, legL: -2.0, legR: -1.9, kneeL: 1.5, kneeR: 1.45 };
const SIT_ARMS = { L: [-0.9, 0, 0.1, -0.55], R: [-0.9, 0, -0.1, -0.55] };
const KNEE_L = [-0.62, 0, 0.2, -1.05]; // the left forearm let down to rest on the knee (as the roast's)
const B = (o) => ({ ...SIT, ...o });
const LEAD = 0.8, at = (t) => (t > 0 ? t + LEAD : 0); // (every time below after the first hold is moved on by LEAD)
// [seconds, body]
const BODY = [
  [0.0, B({ lean: 0.04, headX: 0.22, neckX: 0.06 })],                     // looking down into the mug
  [1.2, B({ lean: 0.07, headX: 0.27, neckX: 0.08 })],
  [1.95, B({ lean: 0.12, headX: 0.3, neckX: 0.1 })],                      // the nose over it: the smell
  [2.55, B({ lean: 0.03, headX: 0.2, neckX: 0.05 })],                     // and a breath in
  [2.95, B({ lean: 0.09, headX: 0.06, neckX: 0.02 })],
  [3.35, B({ lean: 0.1, headX: -0.02 })],                                 // lips to the rim
  [4.05, B({ lean: 0.06, headX: -0.13, neckX: -0.04 })],                  // a long sip, the head tipping back
  [4.45, B({ lean: 0.04, headX: 0.03, neckX: 0.02 })],
  [4.95, B({ lean: -0.06, headX: -0.15, neckX: -0.06 })],                 // eyes shut: tasting it
  [6.1, B({ lean: -0.08, headX: -0.12, neckX: -0.05 })],
  [6.6, B({ lean: -0.02, headX: 0.0 })],                                  // eyes open, a breath out
  [7.15, B({ lean: 0.0, headX: 0.06, headY: 0.1 })],                      // a look at the fire
  [7.75, B({ lean: 0.04, headX: 0.12, headY: 0.0 })],
  [8.5, B({ lean: 0.14, chestRoll: -0.2, twist: -0.06, headX: 0.22, headY: -0.3 })], // down by the right hip it goes
  [8.85, B({ lean: 0.13, chestRoll: -0.19, twist: -0.06, headX: 0.2, headY: -0.26 })],
  [9.7, B({})],
];
const DURATION = 9.8 + 0.8; // (with the lead-in, below)
// the mug: where it is ([seconds, place, tilt]); place is a point in model space or a function of the body
// (the lips, the nose) worked out each frame. tilt: its top tipped toward the face (rad)
const HEAD = (x, y, z) => () => J.head.localToWorld(new THREE.Vector3(x, y, z));
const lipsAt = HEAD(0.006, 0.042, 0.162);   // the lower lip (the face's mouth sits at y .048, z .152 on the head)
const noseAt = HEAD(0.0, 0.1, 0.17);
const tilted = (th) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -th); // top toward −z (the face)
/** the base's middle for a mug whose near rim is at p (the lips), tipped by th */
const rimTo = (p, th, dy = 0, dz = 0) => () => p().add(new THREE.Vector3(0, dy, dz)).sub(new THREE.Vector3(0, MUG.h, -MUG.r).applyQuaternion(tilted(th)));
const under = (p, dy, dz) => () => p().add(new THREE.Vector3(0, dy - MUG.h, dz));
const P = (x, y, z) => () => new THREE.Vector3(x, y, z);
const MUGK = [
  [0.0, P(0.0, 0.25, 0.075), 0],
  [1.2, P(0.0, 0.265, 0.075), 0],
  [1.95, under(noseAt, -0.035, 0.05), 0.04],
  [2.55, under(noseAt, -0.05, 0.055), 0.02],
  [2.95, rimTo(lipsAt, 0.18, -0.012, 0.012), 0.18],
  [3.35, rimTo(lipsAt, 0.48), 0.48],
  [4.05, rimTo(lipsAt, 0.74, 0.002), 0.74],
  [4.45, under(lipsAt, -0.055, 0.06), 0.1],
  [4.95, P(0.0, 0.29, 0.08), 0],
  [6.1, P(0.0, 0.285, 0.08), 0],
  [7.15, P(0.0, 0.275, 0.08), 0],
  [7.75, P(0.01, 0.24, 0.08), 0],
  [8.5, P(0.175, 0.002, -0.05), 0],
  [8.85, P(0.175, 0.0, -0.05), 0],
  [DURATION, P(0.175, 0.0, -0.05), 0],
];
const RELEASE = at(8.85);               // the right hand lets go (the mug stays on the ground)
const LEFT_OFF = [at(7.6), at(8.25)];       // the left hand comes away to the knee
const RIGHT_BACK = [at(8.95), at(9.65)];    // the right arm goes back to warming at the fire
// eyelids: down a little looking into it, half shut breathing it in, lowered as they sip, shut to taste it
const EYES = [[0, 0.22], [1.6, 0.25], [2.05, 0.6], [2.5, 0.6], [2.75, 0.15], [3.3, 0.18], [3.5, 0.42], [4.1, 0.45], [4.4, 0.12],
  [4.75, 0.15], [5.15, 1], [6.15, 1], [6.5, 0.05], [7.3, 0], [7.36, 1], [7.46, 0], [8.4, 0.3], [9.0, 0.25], [9.6, 0]];
const LEVEL = [[0, MUG.fill], [3.45, MUG.fill], [4.1, MUG.fill - 0.2]];
// the first hold is longer than written: the brewing board fades and the camera comes round to the face first
for (const list of [BODY, MUGK, EYES, LEVEL]) for (const k of list) k[0] = at(k[0]);

/* ---------------------------------------------------------------- smooth curves through keys */
/** monotone cubic (Fritsch–Carlson) through [t, v] keys: eases in and out, never overshoots */
function curve(keys) {
  const n = keys.length, t = keys.map((k) => k[0]), v = keys.map((k) => k[1]);
  const d = []; for (let i = 0; i < n - 1; i++) d.push((v[i + 1] - v[i]) / (t[i + 1] - t[i]));
  const m = v.map((_, i) => (i === 0 || i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return (x) => {
    if (x <= t[0]) return v[0];
    if (x >= t[n - 1]) return v[n - 1];
    let i = 0; while (x > t[i + 1]) i++;
    const h = t[i + 1] - t[i], u = (x - t[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * v[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const bodyCurves = {};
for (const k of new Set(BODY.flatMap(([, b]) => Object.keys(b)))) bodyCurves[k] = curve(BODY.map(([t, b]) => [t, b[k] || 0]));
const tiltCurve = curve(MUGK.map(([t, , th]) => [t, th]));
const eyesCurve = curve(EYES), levelCurve = curve(LEVEL);
/** the mug's base, this frame: each key's place worked out on this frame's body, then a smooth curve through them */
function mugAt(x) {
  const pts = MUGK.map(([t, f]) => [t, f()]);
  return new THREE.Vector3(...['x', 'y', 'z'].map((c) => curve(pts.map(([t, p]) => [t, p[c]]))(x)));
}

/* ---------------------------------------------------------------- the hands on the mug */
// The hand (parts.js): a relaxed open hand, fingers down its −y, the thumb on its +z side, the palm toward the
// body (the right hand's palm faces its −x, the left's its +x). Held to a mug: turned so the fingers run forward
// round its front and the thumbs lie on top, each palm flat against the mug's side, curving in a little.
const IN = 0.14; // how far the fingers curve in round the mug's front (rad)
const handTurn = (side) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side * -IN, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
const PALM = { R: new THREE.Vector3(-0.0095, -0.04, 0.004), L: new THREE.Vector3(0.0095, -0.04, 0.004) }; // the middle of the palm's face
/** where each palm touches the mug (mug-upright frame, from the base's middle): on its side, a little forward */
const touch = (side) => new THREE.Vector3(side * (MUG.r * Math.cos(IN) + 0.001), MUG.h * 0.36, MUG.r * Math.sin(IN) - 0.004);

/* ---------------------------------------------------------------- reaching: an arm to a wrist position */
const tmp = new THREE.Vector3();
function solveArm(side, want, start, ref) {
  let v = start.slice();
  const lim = [[-3.0, 1.2], [-1.4, 1.4], side === 'R' ? [-1.6, 0.9] : [-0.9, 1.6], [-2.6, -0.02]];
  const cost = (w) => {
    setArm(side, w);
    J['hand' + side].getWorldPosition(tmp);
    let c = tmp.distanceToSquared(want);
    for (let i = 0; i < 4; i++) c += 2e-5 * (w[i] - start[i]) ** 2 + 6e-6 * (w[i] - ref[i]) ** 2;
    return c;
  };
  let best = cost(v), step = 0.06;
  while (step > 2e-4) {
    let moved = false;
    for (let i = 0; i < 4; i++) for (const s of [1, -1]) {
      const w = v.slice(); w[i] = Math.min(lim[i][1], Math.max(lim[i][0], w[i] + s * step));
      const c = cost(w);
      if (c < best) { best = c; v = w; moved = true; }
    }
    if (!moved) step *= 0.5;
  }
  setArm(side, v);
  J['hand' + side].getWorldPosition(tmp);
  return { v, err: tmp.distanceTo(want) };
}
/** the wrist turned so the hand's world turn is q */
function turnHand(side, q) {
  const parent = new THREE.Quaternion(); J['foreArm' + side].getWorldQuaternion(parent);
  J['hand' + side].quaternion.copy(parent.invert().multiply(q));
  J['hand' + side].updateMatrixWorld(true);
}

/* ---------------------------------------------------------------- bake */
const n = Math.round(DURATION * FPS) + 1;
const q = [], p = [], props = { hold: [], level: [], eyes: [] };
const YAW = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), MUG.yaw);
let armR = [-1.0, 0.25, -0.2, -1.6], armL = [-1.0, -0.25, 0.2, -1.6];
let maxErr = { R: 0, L: 0 }, grip = null, heldR = null, held = null;
for (let f = 0; f < n; f++) {
  const x = Math.min(DURATION, f / FPS);
  const k = {}; for (const [name, c] of Object.entries(bodyCurves)) k[name] = c(x);
  placeBody(k);
  const th = tiltCurve(x), T = tilted(th), base = x >= RELEASE ? held.base : mugAt(x);
  const mugQ = T.clone().multiply(YAW);
  for (const side of ['R', 'L']) {
    const s = side === 'R' ? 1 : -1;
    const hq = T.clone().multiply(handTurn(s));
    const contact = base.clone().add(touch(s).applyQuaternion(T));
    const want = contact.sub(PALM[side].clone().applyQuaternion(hq));
    const away = side === 'R' ? smooth(RIGHT_BACK[0], RIGHT_BACK[1], x) : smooth(LEFT_OFF[0], LEFT_OFF[1], x);
    const rest2 = side === 'R' ? SIT_ARMS.R : (x < RIGHT_BACK[0] ? KNEE_L : SIT_ARMS.L);
    let sol;
    if (side === 'R' && x >= RELEASE) sol = { v: heldR, err: 0 }; // let go: the hand stays where it set it down…
    else sol = solveArm(side, want, side === 'R' ? armR : armL, side === 'R' ? [-1.0, 0.25, -0.2, -1.6] : [-1.0, -0.25, 0.2, -1.6]);
    if (side === 'R') armR = sol.v; else armL = sol.v;
    if (away < 1e-3) maxErr[side] = Math.max(maxErr[side], sol.err);
    // …and comes away to its resting pose (the hand eased back to straight)
    const v = sol.v.map((a, i) => a + (rest2[i] - a) * away);
    if (side === 'L' && x > LEFT_OFF[1]) { const back = smooth(RIGHT_BACK[0], RIGHT_BACK[1], x); for (let i = 0; i < 4; i++) v[i] = KNEE_L[i] + (SIT_ARMS.L[i] - KNEE_L[i]) * back; }
    setArm(side, v);
    turnHand(side, hq);
    if (away > 0) J['hand' + side].quaternion.slerp(new THREE.Quaternion(), away);
    if (side === 'R' && x < RELEASE) {
      heldR = sol.v; held = { base: base.clone() };
      if (!grip) { // the mug in the right hand's own space (the same every frame: the hand is turned with it)
        const hw = new THREE.Vector3(), hqw = new THREE.Quaternion();
        J.handR.getWorldPosition(hw); J.handR.getWorldQuaternion(hqw);
        const inv = hqw.clone().invert();
        const gp = base.clone().sub(hw).applyQuaternion(inv), gq = inv.multiply(mugQ);
        grip = [...gp.toArray(), ...gq.toArray()].map((v) => +v.toFixed(5));
      }
    }
  }
  root.updateMatrixWorld(true);
  for (const b of bones) { const w = b.quaternion.normalize(); q.push(+w.x.toFixed(4), +w.y.toFixed(4), +w.z.toFixed(4), +w.w.toFixed(4)); }
  const o = J.hips.position.clone().sub(rest[0]);
  p.push(+o.x.toFixed(4), +o.y.toFixed(4), +o.z.toFixed(4));
  props.hold.push(x < RELEASE ? 1 : 0);
  props.level.push(+levelCurve(x).toFixed(3));
  props.eyes.push(+Math.min(1, Math.max(0, eyesCurve(x))).toFixed(3));
}
props.grip = grip;
console.log(`drink: ${n} frames, ${(n / FPS).toFixed(2)} s · hands off the mug by at most R ${(maxErr.R * 1000).toFixed(1)} mm, L ${(maxErr.L * 1000).toFixed(1)} mm (model)`);
const clip = { drink: { n, duration: +(n / FPS).toFixed(3), speed: 0, pz: true, q, p, props } };
fs.writeFileSync(path.join(ROOT, 'src', 'character', 'drink.js'),
  '// Generated by tools/drink-clip.mjs: coffee by the fire, drunk from a mug held in both hands (keyframed and solved\n'
  + '// on the game\'s own skeleton). Same form as clips.js; props: hold, level, eyes per frame, grip (the mug in the right hand).\n'
  + 'export default ' + JSON.stringify(clip) + ';\n');
