// The hard landing on our figures (character/landing.js): no side-to-side head shake at all, and the face goes down
// to the ground while crouched, lifting back smoothly as the body rises; the falling pose is left as it is.
//   node tools/land-head-test.mjs
import * as THREE from 'three';
import { readFileSync } from 'fs';
const clips = JSON.parse(JSON.stringify((await import('../src/character/grappleClips.js')).default));
const { BONES } = await import('../src/character/rig.js');
const { steadyLanding, LOOK_DOWN } = await import('../src/character/landing.js');
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const nb = BONES.length, iH = BONES.findIndex((b) => b.name === 'head'), iN = BONES.findIndex((b) => b.name === 'neck');
function look(c) { // per frame: the face's angle below the level, and how far it turns aside (world, degrees)
  const out = [], q = new THREE.Quaternion(), w = new THREE.Quaternion(), f3 = new THREE.Vector3();
  for (let f = 0; f < c.n; f++) {
    w.identity(); const chain = []; for (let b = iH; b >= 0; b = BONES[b].parent) chain.unshift(b);
    for (const b of chain) w.multiply(q.fromArray(c.q, (f * nb + b) * 4));
    f3.set(0, 0, 1).applyQuaternion(w);
    out.push({ down: Math.asin(-f3.y) * 57.3, aside: Math.atan2(f3.x, f3.z) * 57.3 });
  }
  return out;
}
const before = look(clips.grLand);
const fallQ = clips.grFall.q.slice();
steadyLanding(clips.grLand, BONES);
const after = look(clips.grLand);
const e = new THREE.Euler(), q = new THREE.Quaternion();
let maxYaw = 0;
for (let f = 0; f < clips.grLand.n; f++) for (const b of [iN, iH]) { e.setFromQuaternion(q.fromArray(clips.grLand.q, (f * nb + b) * 4), 'YXZ'); maxYaw = Math.max(maxYaw, Math.abs(e.y)); }
ok('the neck and head turn no more from side to side', maxYaw < 1e-3, `${(maxYaw * 57.3).toFixed(2)}°`);
const low = clips.grLand.p.reduce((m, v, i) => (i % 3 === 1 && v < m.v ? { v, f: (i - 1) / 3 } : m), { v: Infinity, f: 0 }).f;
ok('at the deepest of the crouch the face is down at the ground', after[low].down > LOOK_DOWN * 57.3 - 3, `${before[low].down.toFixed(0)}° → ${after[low].down.toFixed(0)}° below the level`);
const steps = (a) => { let j = 0; for (let f = 1; f < a.length; f++) j = Math.max(j, Math.abs(a[f].down - a[f - 1].down)); return j; };
ok('it moves no more abruptly than the clip did, and lifts back without a jump', steps(after) <= Math.max(steps(before), 8) + 1, `largest step ${steps(before).toFixed(1)}° → ${steps(after).toFixed(1)}°`);
ok('standing again at the end it looks ahead as before', Math.abs(after[after.length - 1].down - before[before.length - 1].down) < 3);
ok('the falling pose is left as it is', clips.grFall.q.every((v, i) => v === fallQ[i]));
const ch = readFileSync(new URL('../src/character/character.js', import.meta.url), 'utf8');
ok('character.js steadies the landing once, at load', ch.includes('steadyLanding(MOCAP.grLand, BONES);'));
console.log('  face below the level, every 3rd frame:', after.filter((_, i) => i % 3 === 0).map((a) => a.down.toFixed(0)).join(' '));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
