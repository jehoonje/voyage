// Headless checks for the paraglider pilot's hands (src/gliderLines.js, src/character/grip.js): the fists are on the
// brake handles, on both bodies, straight and in a turn, and no line runs through the head.
//   node tools/glide-grip-test.mjs
import * as THREE from 'three';
import { bonesFor, BONE } from '../src/character/rig.js';
import { holdBar, closedHands, FIST } from '../src/character/grip.js';
import { gripAt, spread, PULLEY } from '../src/gliderLines.js';
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  ' + x : ''}`); };
const SCALE = 1.35, SHOULDER = 1.02;
for (const body of ['m', 'f']) {
  const list = bonesFor(body), root = new THREE.Group(), b = list.map((d) => { const o = new THREE.Bone(); const p = d.parent < 0 ? [0, 0, 0] : list[d.parent].pos; o.position.set(d.pos[0] - p[0], d.pos[1] - p[1], d.pos[2] - p[2]); return o; });
  list.forEach((d, i) => (d.parent < 0 ? root : b[d.parent]).add(b[i])); const J = Object.fromEntries(Object.entries(BONE).map(([k, i]) => [k, b[i]]));
  let worst = 0, thumb = true, elbow = true, lo = 9;
  for (const bank of [-1, -0.5, 0, 0.5, 1]) { // (glider.js flyPose, as the bones have it)
    for (const o of b) o.quaternion.identity(); const k = (list[0].pos[1]) / 0.42; J.hips.position.set(bank * 0.022, list[0].pos[1] - 0.36 * k * 0.42, -0.02); J.spine.rotation.set(-0.12, -bank * 0.08, -bank * 0.12);
    for (const s of [-1, 1]) {
      const g = gripAt(s, 0.1 + 0.8 * Math.max(0, bank * s)), at = new THREE.Vector3(g.x, g.y + SHOULDER, g.z).multiplyScalar(1 / SCALE); holdBar(J, s, at); root.updateMatrixWorld(true);
      const hand = s < 0 ? J.handL : J.handR, p = hand.localToWorld(new THREE.Vector3(...FIST(s))); worst = Math.max(worst, p.distanceTo(at) * SCALE);
      const q = hand.getWorldQuaternion(new THREE.Quaternion()); if (new THREE.Vector3(0, 0, 1).applyQuaternion(q).x * s > -0.7 || new THREE.Vector3(0, -1, 0).applyQuaternion(q).y < 0.8) thumb = false;
      const e = (s < 0 ? J.foreArmL : J.foreArmR).getWorldPosition(new THREE.Vector3()), w = hand.getWorldPosition(new THREE.Vector3()); if (e.x * s < 0.12 || e.y > w.y) elbow = false; lo = Math.min(lo, Math.abs(w.x) * SCALE);
    }
  }
  ok(`${body}: both fists on their handles, straight and turning`, worst < 0.06, (worst * 100).toFixed(1) + ' cm at worst'); ok(`${body}: fingers up, thumbs toward the head`, thumb); ok(`${body}: elbows out and hanging below the hands`, elbow); ok(`${body}: hands clear of the head`, lo > 0.31, lo.toFixed(2) + ' m');
}
ok('the brake on the side one turns to comes down', gripAt(1, 0.9).y < gripAt(1, 0.1).y - 0.1);
ok('the risers stand clear of the head, and the lines meet the canopy where they did', 0.21 + spread(0.42) > 0.42 && spread(4.95) === 0 && PULLEY.x > 0.4);
{ const g = new THREE.BoxGeometry(0.02, 0.1, 0.05, 2, 12, 2).translate(0.2, 0.33, 0), c = closedHands(g, [[-0.2, 0.385, 0], [0.2, 0.385, 0]]); g.computeBoundingBox(); c.computeBoundingBox();
  ok('closed fingers curl in toward the palm; the geometry they came from is left as it was', c.boundingBox.min.y > g.boundingBox.min.y + 0.01 && c.boundingBox.min.x < g.boundingBox.min.x - 0.01 && closedHands(g, null) === c && ![...c.attributes.position.array].some(Number.isNaN)); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
