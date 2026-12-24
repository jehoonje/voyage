// A hand brought to something it holds (손으로 쥐기): the arm bent, by the lengths it has, so that the fist closes just
// there. For a pose that has hold of a thing outside the body (a paraglider's brake handles), on whichever body.
//
// Everything is in the figure's own space (model metres, before the root is moved): S the shoulder, E the elbow, W the wrist.
import * as THREE from 'three';

/** the fingers' curl: they begin to bend at y (below the wrist), round a bar r inward of them */
const CURL = { y: -0.056, r: 0.017, most: 2.75 };
const fists = new WeakMap();
/** the same hands (or gloves), their fingers closed round a bar. wrists: [left, right] where they are in the geometry,
 *  size: how big this body's hands are */
export function closedHands(geo, wrists, size = 1) {
  let g = fists.get(geo); if (g) return g;
  g = geo.clone(); const p = geo.attributes.position, q = geo.attributes.normal, P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), nx = q.getX(i), ny = q.getY(i); const s = x < 0 ? -1 : 1, w = wrists[s < 0 ? 0 : 1], lx = ((x - w[0]) * s) / size, ly = (y - w[1]) / size;
    if (ly < CURL.y) { // bent along a circle, by how far down the finger it lies
      const k = Math.min(CURL.most, (CURL.y - ly) / CURL.r), c = Math.cos(k), n = Math.sin(k), rho = Math.max(0.004, CURL.r + lx), over = Math.max(0, CURL.y - ly - CURL.most * CURL.r);
      x = w[0] + s * size * (-CURL.r + rho * c - over * n); y = w[1] + size * (CURL.y - rho * n - over * c);
      const a = nx * s; nx = s * (a * c + ny * n); ny = ny * c - a * n;
    }
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = p.getZ(i); N[i * 3] = nx; N[i * 3 + 1] = ny; N[i * 3 + 2] = q.getZ(i);
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  fists.set(geo, g); return g;
}

const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion();
const S = V(), E = V(), W = V(), dir = V(), pole = V(), t = V(), u = V(), qp = Qn(), q1 = Qn(), q2 = Qn(), qa = Qn(), H = Qn(), inv = Qn(), m = new THREE.Matrix4();
/** the point of a hand's own space a bar in its fist runs through (side −1 left, +1 right) */
export const FIST = (side) => [-CURL.r * side, CURL.y, 0.004];

/** J: the bones by name; side −1 | 1; at: { x, y, z } what is held, the bar lying across (x), the fist over it, its
 *  fingers up and closing forward, the thumb toward the head; w 0..1 how far the arm is given over to it */
export function holdBar(J, side, at, w = 1) {
  const n = side < 0 ? 'L' : 'R', up = J['upperArm' + n], fore = J['foreArm' + n], hand = J['hand' + n];
  // the shoulder, where the pose has put it
  qp.copy(J.hips.quaternion).multiply(J.spine.quaternion);
  S.copy(up.position).applyQuaternion(qp).add(t.copy(J.spine.position).applyQuaternion(J.hips.quaternion)).add(J.hips.position);
  // the hand: palm forward (its own −x·side → +z), fingers up (−y → +y), leaning a little in over the bar
  m.makeBasis(t.set(0, 0, -side), u.set(0, -1, 0), pole.set(-side, 0, 0)); H.setFromRotationMatrix(m);
  H.premultiply(qa.setFromAxisAngle(t.set(1, 0, 0), 0.22)).premultiply(qa.setFromAxisAngle(t.set(0, 0, 1), side * 0.12));
  const f = FIST(side); W.set(at.x, at.y, at.z).sub(t.set(f[0], f[1], f[2]).applyQuaternion(H));
  // the elbow: out to the side and hanging
  const a = fore.position.length(), b = hand.position.length(); dir.copy(W).sub(S); const far = dir.length() || 1e-4; dir.multiplyScalar(1 / far);
  const L = Math.min(Math.max(far, Math.abs(a - b) + 0.01), (a + b) * 0.995), along = (a * a - b * b + L * L) / (2 * L), out = Math.sqrt(Math.max(0, a * a - along * along));
  pole.set(side * 0.75, -1, -0.25); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
  E.copy(S).addScaledVector(dir, along).addScaledVector(pole, out); W.copy(S).addScaledVector(dir, L);
  // the bones turned to lie along it: the forearm takes half the hand's turn, as a forearm does
  q1.setFromUnitVectors(t.copy(fore.position).applyQuaternion(qp).normalize(), u.copy(E).sub(S).normalize()).multiply(qp);
  u.copy(W).sub(E).normalize();
  q2.setFromUnitVectors(t.copy(hand.position).applyQuaternion(q1).normalize(), u).multiply(q1);
  qa.setFromUnitVectors(t.copy(hand.position).applyQuaternion(H).normalize(), u).multiply(H); q2.slerp(qa, 0.5);
  up.quaternion.slerp(qa.copy(inv.copy(qp).invert()).multiply(q1), w);
  fore.quaternion.slerp(qa.copy(inv.copy(q1).invert()).multiply(q2), w);
  hand.quaternion.slerp(qa.copy(inv.copy(q2).invert()).multiply(H), w);
}
