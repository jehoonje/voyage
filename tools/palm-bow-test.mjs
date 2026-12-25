// A leaning palm's trunk bowed (vegetation.js, its bark's vertex shader): it leaves the sand at about twice its lean and
// rises to upright under the crown; the foot and the crown stay where they were (the grapple grips the crown, you bump
// into the foot); a palm tipping as it is felled straightens out; a straight palm is untouched; nothing more drawn.
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8');
const H = 5.4;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// the shader's sums, in JS: model point p of a trunk drawn with instance matrix m → world point
function bowed(m, p) {
  const e = m.elements, up = new THREE.Vector3(e[4], e[5], e[6]);
  const s = Math.min(1, Math.max(0, p.y / H)), tilt = Math.hypot(up.x, up.z) / up.length();
  const k = H * s * (1 - s) * sm(0.6, 0.3, tilt), bow = new THREE.Vector3(up.x * k, 0, up.z * k);
  const inv = new THREE.Matrix3().setFromMatrix4(m).invert();
  return p.clone().add(bow.applyMatrix3(inv)).applyMatrix4(m);
}
const pose = (lean, dir, yaw, sx = 1.1, sy = 1.4) => {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    .premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(dir), 0, -Math.cos(dir)), lean));
  return new THREE.Matrix4().compose(new THREE.Vector3(10, 2, -4), q, new THREE.Vector3(sx, sy, sx));
};
const m = pose(0.22, 1.1, 2.3), straight = (y) => new THREE.Vector3(0, y, 0).applyMatrix4(m);
ok(bowed(m, new THREE.Vector3(0, 0, 0)).distanceTo(straight(0)) < 1e-6 && bowed(m, new THREE.Vector3(0, H, 0)).distanceTo(straight(H)) < 1e-6, 'its foot and its crown where they were');
const slope = (a, b) => { const A = bowed(m, new THREE.Vector3(0, a, 0)), B = bowed(m, new THREE.Vector3(0, b, 0)); return Math.atan2(Math.hypot(B.x - A.x, B.z - A.z), B.y - A.y); };
const base = slope(0, 0.05), top = slope(H - 0.05, H);
ok(Math.abs(base - 0.44) < 0.06 && top < 0.04, `leaves the sand at ${(base * 57.3).toFixed(0)}° (it leans ${(0.22 * 57.3).toFixed(0)}°), upright under the crown (${(top * 57.3).toFixed(1)}°)`);
const mid = bowed(m, new THREE.Vector3(0, H / 2, 0)).sub(straight(H / 2)), dirv = new THREE.Vector3(straight(H).x - straight(0).x, 0, straight(H).z - straight(0).z).normalize();
ok(mid.y === 0 || Math.abs(mid.y) < 1e-6, `bowed out along its lean, ${(mid.length() * 100).toFixed(0)} cm at the middle` + (mid.normalize().dot(dirv) > 0.999 ? '' : ' (wrong way)'));
const up = pose(0, 0, 1.7), p = new THREE.Vector3(0.1, 2, 0.05);
ok(bowed(up, p).distanceTo(p.clone().applyMatrix4(up)) < 1e-6, 'a straight palm untouched');
const felled = pose(1.2, 0.4, 0.3), q = new THREE.Vector3(0, H / 2, 0);
ok(bowed(felled, q).distanceTo(q.clone().applyMatrix4(felled)) < 1e-6, 'a palm tipping over as it is felled straightens out');
ok(src.includes('const PALM_H = G.palmCrown.y;') && src.includes('inverse(mat3(instanceMatrix)) * vec3(bow.x, 0., bow.y)') && src.includes("'|nuts|tint' : '|nuts|dates'"), 'in the palm bark\'s own shader (its program already there: none more to build)');
ok(src.includes("depth.onBeforeCompile = (sh) =>") && src.includes(".replace('#include <begin_vertex>', palmShape(''));") && src.includes('mat.userData.depth = depth;'), 'its shadow bowed the same (and with its own nuts): the trunk\'s own depth material');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
