// The hard landing's head shake is calmed (character.js LAND_HEAD_TURN): the neck and head keep a fifth of the clip's
// side-to-side turning, their nod and tilt unchanged; the falling pose is left as it is.
//   node tools/land-head-test.mjs
import * as THREE from 'three';
import { readFileSync } from 'fs';
const src = readFileSync(new URL('../src/character/character.js', import.meta.url), 'utf8');
const raw = JSON.parse(JSON.stringify((await import('../src/character/grappleClips.js')).default));
const { BONES } = await import('../src/character/rig.js');
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const K = Number(/LAND_HEAD_TURN = ([\d.]+)/.exec(src)[1]);
// the same change as character.js makes, on a copy, then measured
const c = raw.grLand, nb = BONES.length, iH = BONES.findIndex((b) => b.name === 'head'), iN = BONES.findIndex((b) => b.name === 'neck');
const yawRange = (cl) => { let lo = 1e9, hi = -1e9; const q = new THREE.Quaternion(), e = new THREE.Euler(); for (let f = 0; f < cl.n; f++) { e.setFromQuaternion(q.fromArray(cl.q, (f * nb + iH) * 4), 'YXZ'); lo = Math.min(lo, e.y); hi = Math.max(hi, e.y); } return (hi - lo) * 57.3; };
const before = yawRange(c), copy = JSON.parse(JSON.stringify(c)), q = new THREE.Quaternion(), e = new THREE.Euler();
let pitchSame = true;
for (let f = 0; f < copy.n; f++) for (const b of [iN, iH]) { const o = (f * nb + b) * 4; e.setFromQuaternion(q.fromArray(copy.q, o), 'YXZ'); const x0 = e.x; e.y *= K; q.setFromEuler(e).toArray(copy.q, o); e.setFromQuaternion(q.fromArray(copy.q, o), 'YXZ'); if (Math.abs(e.x - x0) > 1e-4) pitchSame = false; }
const after = yawRange(copy);
ok('the landing\'s head turns side to side far less', after < before * 0.3, `${before.toFixed(0)}° → ${after.toFixed(0)}°`);
ok('its nod stays as it was', pitchSame);
ok('character.js calms it once, on the landing only', src.includes('const c = MOCAP.grLand') && src.includes('e.y *= LAND_HEAD_TURN') && src.includes('c.steadied = true'));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
