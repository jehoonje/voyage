// What the pets' bodies share (walker.js, hopper.js, swimmer.js): a skeleton posed by the turn each bone has in the animal's
// own space (metres, y up, facing +z, +x its left), legs bent to reach a spot, springs. Every bone rests unturned
// (tools/pets.blend.py), so a turn is always about the body's own axes: x tips the front down, y turns it to its left.
import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const frac = (x) => x - Math.floor(x);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** how much of the way is gone in dt at so many a second, whatever the frame rate */
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const eu = new THREE.Euler(0, 0, 0, 'YXZ');
/** q: tipped front down by x, turned to its left by y, rolled by z */
export const turn = (q, x, y = 0, z = 0) => q.setFromEuler(eu.set(x, y, z));
/** a spring { x, v } drawn to `to`, kept steady at any frame rate */
export function spring(s, to, dt, k, damp) { const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * k - s.v * damp) * h; s.x += s.v * h; } return s.x; }
export const springs = (names) => Object.fromEntries(names.map((n) => [n, { x: 0, v: 0 }]));

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
/** the turn that takes (d, n) to (D, N): a bone's way and the hinge's */
function between(d, n, D, N, out) { v4.crossVectors(n, d); m1.makeBasis(d, n, v4); v5.crossVectors(N, D); m2.makeBasis(D, N, v5); return out.setFromRotationMatrix(m2.multiply(m1.transpose())); }

/** bones: { name: Bone }, standing as they rest */
export function createSkeleton(bones) {
  const rest = {}, par = {}, at = {}, now = {}; const names = Object.keys(bones); for (const n of names) bones[n].position.copy(bones[n].userData.rest || (bones[n].userData.rest = bones[n].position.clone())); // (however it was left standing)
 
  for (const n of names) { const p = new THREE.Vector3(); for (let b = bones[n]; b && b.isBone; b = b.parent) p.add(b.position); at[n] = p; rest[n] = bones[n].position.clone(); par[n] = names.find((m) => bones[m] === bones[n].parent) || null; now[n] = { q: new THREE.Quaternion(), p: p.clone() }; }
  const S = {
    names, at, now, has: (n) => !!bones[n],
    /** bone n turned by q in the animal's own space; pos: put there (the root), else where its parent leaves it */
    put(n, q, pos = null) {
      const b = bones[n], m = now[n], P = par[n] && now[par[n]]; if (!b) return m;
      if (P) { q1.copy(P.q).invert(); b.quaternion.multiplyQuaternions(q1, q); m.p.copy(rest[n]).applyQuaternion(P.q).add(P.p); if (pos) { m.p.copy(pos); b.position.copy(v1.copy(pos).sub(P.p).applyQuaternion(q1)); } } else { if (pos) b.position.copy(pos); b.quaternion.copy(q); m.p.copy(b.position); }
      m.q.copy(q); return m;
    },
    /** as its parent is, turned by q besides */
    on(n, q = null) { const P = now[par[n]]; if (!bones[n]) return null; q2.copy(P.q); if (q) q2.multiply(q); return S.put(n, q2); },
    scale(n, x, y = x, z = x) { if (bones[n]) bones[n].scale.set(x, y, z); },
    /** two bones (a, then b, which ends where bone c begins) bent so that c comes to T. base: the turn the hinge goes with (the body's). Returns how far short it fell (m) */
    reach(a, b, c, T, base) {
      const A = (() => { const P = now[par[a]]; return v1.copy(rest[a]).applyQuaternion(P.q).add(P.p).clone(); })();
      const d1 = v2.copy(at[b]).sub(at[a]), d2 = v3.copy(at[c]).sub(at[b]), l1 = d1.length(), l2 = d2.length(); d1.divideScalar(l1); d2.divideScalar(l2);
      const n0 = new THREE.Vector3().crossVectors(d1, d2).normalize(), N = n0.clone().applyQuaternion(base), e = new THREE.Vector3().subVectors(T, A), full = e.length() || 1e-6, L = clamp(full, Math.abs(l1 - l2) + 0.004, (l1 + l2) * 0.998); e.divideScalar(full);
      N.addScaledVector(e, -N.dot(e)).normalize(); const side = new THREE.Vector3().crossVectors(e, N); // (the way the joint goes out: against the hinge's own sense)
      const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
      const D1 = new THREE.Vector3().copy(e).multiplyScalar(x).addScaledVector(side, h), D2 = new THREE.Vector3().copy(e).multiplyScalar(L).sub(D1); D1.normalize(); D2.normalize();
      const r1 = d1.clone(), r2 = d2.clone(); S.put(a, between(r1, n0, D1, N, new THREE.Quaternion())); S.put(b, between(r2, n0, D2, N, new THREE.Quaternion())); return Math.max(0, full - L);
    },
  };
  for (const n of names) if (/^lid/.test(n)) S.scale(n, 1e-3);
  return S;
}
/** the lids, down by k (0 open … 1 shut) */
export function lids(S, k) { for (const s of ['L', 'R']) { S.scale('eye_' + s, 1, k > 0.75 ? 1e-3 : 1 - k * 0.9, k > 0.75 ? 1e-3 : 1); S.scale('lid_' + s, k > 0.75 ? 1 : 1e-3); } }
/** a blink now and then: returns how far shut */
export function blinker() { let t = 1 + Math.random() * 3; return (dt) => { t -= dt; if (t < -0.16) t = 1.6 + Math.random() * 4; return t < 0 ? 1 - Math.abs(t + 0.08) / 0.08 * 0.6 : 0; }; }
