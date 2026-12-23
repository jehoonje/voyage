// The hard landing (Mixamo's clip, grappleClips.js) on our figures: its neck and head swing from side to side while
// crouched, which read as an odd shake. Here they keep no side-to-side turn at all, and the face goes down to the
// ground while the body is low: as much as the crouch is deep (by the hips' height), so it lifts back as the body
// rises, never with a jump. Pure maths on the clip's frames; done once, when the clips are loaded.
import * as THREE from 'three';

export const LOOK_DOWN = 0.62;
const RATE = 0.1; // rad a frame at most (the clip runs at 20 frames a second) // rad below the level: the face's angle at the deepest of the crouch (about 35°)

/** clip: { n, q, p } (q: per frame, per bone a quaternion; p: per frame the hips' offset); bones: rig.js bonesFor */
export function steadyLanding(clip, bones) {
  if (!clip || clip.steadied) return clip;
  const nb = bones.length, iN = bones.findIndex((b) => b.name === 'neck'), iH = bones.findIndex((b) => b.name === 'head');
  if (iN < 0 || iH < 0) return clip;
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  // 1. no side-to-side turn of the neck or the head (their nod and tilt as they were)
  for (let f = 0; f < clip.n; f++) for (const b of [iN, iH]) {
    const o = (f * nb + b) * 4;
    e.setFromQuaternion(q.fromArray(clip.q, o), 'YXZ'); e.y = 0;
    q.setFromEuler(e).toArray(clip.q, o);
  }
  // 2. how deep each frame's crouch is, from the hips: 0 standing (as at the end, back on your feet), 1 at the lowest
  const stand = clip.p[(clip.n - 1) * 3 + 1];
  let lo = Infinity;
  for (let f = 0; f < clip.n; f++) lo = Math.min(lo, clip.p[f * 3 + 1]);
  const span = Math.max(1e-4, stand - lo);
  // 3. how far the face must go down at each frame for LOOK_DOWN at the deepest, then eased so it never moves more
  //    than RATE a frame (the impact drops the body within a frame or two: the head follows a little after)
  const fwd = new THREE.Vector3(), world = new THREE.Quaternion();
  const chain = []; for (let b = iH; b >= 0; b = bones[b].parent) chain.unshift(b);
  const add = new Float32Array(clip.n);
  for (let f = 0; f < clip.n; f++) {
    const u = Math.max(0, Math.min(1, (stand - clip.p[f * 3 + 1]) / span)), w = u * u * (3 - 2 * u);
    if (w < 0.01) continue;
    world.identity();
    for (const b of chain) world.multiply(q.fromArray(clip.q, (f * nb + b) * 4));
    fwd.set(0, 0, 1).applyQuaternion(world);
    const now = Math.asin(Math.max(-1, Math.min(1, -fwd.y))); // the face's angle below the level now
    add[f] = Math.max(0, (LOOK_DOWN - now) * w);
  }
  for (let f = 1; f < clip.n; f++) add[f] = Math.min(add[f], add[f - 1] + RATE);
  for (let f = clip.n - 2; f >= 0; f--) add[f] = Math.min(add[f], add[f + 1] + RATE);
  // the nod goes on the head's own nod angle, so it gains no side-to-side turn
  for (let f = 0; f < clip.n; f++) {
    if (add[f] <= 0) continue;
    const o = (f * nb + iH) * 4;
    e.setFromQuaternion(q.fromArray(clip.q, o), 'YXZ'); e.x += add[f];
    q.setFromEuler(e).toArray(clip.q, o);
  }
  clip.steadied = true;
  return clip;
}
