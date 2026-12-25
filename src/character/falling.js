// The legs in the air (공중에서 다리): the falling clip (Mixamo's, grappleClips.js) treads the air with its thighs wide
// apart (25 to 65° out) and its knees bent up to 90°, which on this short figure in wide trousers reads as bow legs.
// Here the legs of a clip are laid out long behind the body, near together, the knees all but straight, the toes down;
// what is left of their own movement is a small flutter in the same beat. The trunk, the arms and the head are not
// touched. Pure maths on the clip's frames, done once, when the clips are loaded: it costs nothing while playing.
import * as THREE from 'three';

const X = new THREE.Vector3(1, 0, 0), DOWN = new THREE.Vector3(0, -1, 0);
/** how a thigh points: { out: away from the other leg, fwd: before the body } (rad), and how far the knee is bent */
export function legAngles(thigh, shin, side) {
  const d = DOWN.clone().applyQuaternion(thigh), s = DOWN.clone().applyQuaternion(shin);
  return { out: Math.asin(Math.max(-1, Math.min(1, side * d.x))), fwd: Math.atan2(d.z, -d.y), knee: DOWN.angleTo(s) };
}

/**
 * clip: { n, q, p }; bones: rig.js bonesFor.
 * to: where each angle rests; keep: how much of the clip's own swing about its middle stays (0 none … 1 all of it)
 */
export function longLegs(clip, bones, { out = 0.11, fwd = 0.02, knee = 0.13, toe = 0.6, keep = 0.22 } = {}) {
  if (!clip || clip.longLegs) return clip;
  const nb = bones.length, at = (name) => bones.findIndex((b) => b.name === name), qT = new THREE.Quaternion(), qS = new THREE.Quaternion(), e = new THREE.Euler();
  for (const side of [-1, 1]) {
    const c = side < 0 ? 'L' : 'R', iT = at('thigh' + c), iS = at('shin' + c), iF = at('foot' + c), A = [], mid = { out: 0, fwd: 0, knee: 0 };
    for (let f = 0; f < clip.n; f++) { const a = legAngles(qT.fromArray(clip.q, (f * nb + iT) * 4), qS.fromArray(clip.q, (f * nb + iS) * 4), side); A.push(a); for (const k in mid) mid[k] += a[k] / clip.n; }
    for (let f = 0; f < clip.n; f++) {
      const a = A[f], o = Math.max(0.03, out + (a.out - mid.out) * keep), w = fwd + (a.fwd - mid.fwd) * keep, n = Math.max(0.04, knee + (a.knee - mid.knee) * keep);
      // (the thigh turned as a pose turns it: out to its side, then before or behind; no twist about its own length)
      qT.setFromEuler(e.set(-w, 0, side * o)).toArray(clip.q, (f * nb + iT) * 4);
      qS.setFromAxisAngle(X, n).toArray(clip.q, (f * nb + iS) * 4);
      qS.setFromAxisAngle(X, toe).toArray(clip.q, (f * nb + iF) * 4);
    }
  }
  clip.longLegs = true;
  return clip;
}

/** a clip that ends in the air (letting go of the rope): its own legs at the start, eased long by its end, and so held */
export function trailLegs(clip, bones, { from = 0, to = 1, left = { fwd: 0.1, knee: 0.17 }, right = { fwd: -0.08, knee: 0.1 }, toe = 0.35 } = {}) {
  if (!clip || clip.longLegs) return clip;
  const nb = bones.length, at = (name) => bones.findIndex((b) => b.name === name), q = new THREE.Quaternion(), g = new THREE.Quaternion(), e = new THREE.Euler();
  for (let f = 0; f < clip.n; f++) {
    const u = clip.n > 1 ? f / (clip.n - 1) : 1, k = from + (to - from) * u * u * (3 - 2 * u);
    for (const [c, side, L] of [['L', -1, left], ['R', 1, right]]) {
      const ease = (name, x, z = 0) => { const o = (f * nb + at(name + c)) * 4; q.fromArray(clip.q, o).slerp(g.setFromEuler(e.set(x, 0, z)), k).toArray(clip.q, o); };
      ease('thigh', -L.fwd, side * 0.03); ease('shin', L.knee); ease('foot', toe);
    }
  }
  clip.longLegs = true;
  return clip;
}
