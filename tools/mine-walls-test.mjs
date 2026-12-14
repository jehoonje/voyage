// The mine's walls hold: from outside you can't walk into the rock (its outer half is solid too, and the heaps of
// stone), from inside you can't walk or jump out through it (a Lv.20 jump stops at the ceiling), and the mouth still
// lets you in.
//
//   node tools/mine-walls-test.mjs
import * as THREE from 'three';
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop() {} }) : k === 'getImageData' || k === 'createImageData' ? () => ({ data: new Uint8ClampedArray(4 * 256 * 256) }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }), getElementById: () => null };
const { createMines, sitesNear } = await import('../src/mines.js');
const { createPhysics, jumpFor } = await import('../src/physics.js');
const { sample } = await import('../src/world.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

let site = null;
for (let r = 0; r < 4000 && !site; r += 200) for (const s of sitesNear(r, 300, 3)) { site = s; break; }
ok('a mine to test', !!site);
const P = { x: site.x, z: site.z, y: sample(site.x, site.z).h, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, pace: 1 };
const mines = createMines({ scene: new THREE.Scene(), world: {}, P, progress: { toast() {}, gain() {}, state: {} }, fx: {}, hero: null, hasGear: () => true });
for (let i = 0; i < 400; i++) mines.update(0.05, Date.now());
const m = mines.list.find((q) => q.key === site.key) || mines.list[0];
ok('it is built', !!m && m.solids.length > 0, m ? `${m.solids.length} solids` : '');
ok('it has a ceiling', mines.ceilingAt(m.x, m.z) < Infinity && mines.ceilingAt(m.x + 400, m.z) === Infinity, `${mines.ceilingAt(m.x, m.z).toFixed(2)}`);
const phys = createPhysics({ solidsNear(x, z, out) { out.length = 0; } }, { colliders: () => [] });
phys.setStatics(() => mines.colliders());
phys.setCeilings((x, z) => mines.ceilingAt(x, z));
const offMouth = (a, w) => Math.abs(Math.atan2(Math.sin(a - m.face), Math.cos(a - m.face))) >= w;
const reset = (x, z, up = 0) => { P.x = x; P.z = z; P.y = sample(x, z).h + up; P.vx = P.vz = P.vy = 0; P.grounded = true; P.jumpH = 1; };

// inside, walking and running at every wall
const escapes = [];
for (let a = 0; a < 6.283; a += 0.13) {
  if (!offMouth(a, 0.5)) continue;
  for (const speed of [1, 2]) {
    reset(m.x, m.z, 0.1);
    for (let i = 0; i < 240; i++) phys.step(P, 1 / 60, Math.sin(a) * speed, Math.cos(a) * speed, speed > 1);
    const d = Math.hypot(P.x - m.x, P.z - m.z);
    if (d > 4.6) escapes.push(`${a.toFixed(2)}:${d.toFixed(2)}`);
  }
}
ok('from inside, no walking or running out through the walls', escapes.length === 0, escapes.slice(0, 5).join(' '));

// outside, walking at the hill from every side but the mouth
const outs = [];
for (let a = 0; a < 6.283; a += 0.2) {
  if (!offMouth(a, 0.6)) continue;
  reset(m.x + Math.sin(a) * 14, m.z + Math.cos(a) * 14);
  for (let i = 0; i < 360; i++) phys.step(P, 1 / 60, -Math.sin(a), -Math.cos(a), false);
  outs.push(Math.hypot(P.x - m.x, P.z - m.z));
}
ok('from outside, the rock stops you before the room', Math.min(...outs) > 5.4, `closest ${Math.min(...outs).toFixed(2)} m from the middle`);

// a Lv.20 jump at the wall from inside: the head stops at the ceiling, and you stay in
const jumped = [];
let peak = 0;
for (let a = 0; a < 6.283; a += 0.2) {
  if (!offMouth(a, 0.6)) continue;
  reset(m.x + Math.sin(a) * 2.5, m.z + Math.cos(a) * 2.5, 0.05);
  P.jumpH = jumpFor(20);
  for (let i = 0; i < 20; i++) phys.step(P, 1 / 60, 0, 0, false);
  const y0 = P.y;
  phys.jump(P);
  for (let i = 0; i < 180; i++) { phys.step(P, 1 / 60, Math.sin(a), Math.cos(a), true); peak = Math.max(peak, P.y - y0); }
  if (Math.hypot(P.x - m.x, P.z - m.z) > 4.6) jumped.push(a.toFixed(1));
}
ok('a Lv.20 jump does not go through the roof', peak + 1.72 < mines.ceilingAt(m.x, m.z) - sample(m.x, m.z).h + 0.4, `head ${(peak + 1.72).toFixed(2)} m over the floor`);
ok('nor out through the walls', jumped.length === 0, jumped.join(' '));

// in through the mouth, from out in front
reset(m.x + Math.sin(m.face) * 11, m.z + Math.cos(m.face) * 11);
for (let i = 0; i < 360; i++) phys.step(P, 1 / 60, -Math.sin(m.face), -Math.cos(m.face), false);
ok('the mouth still lets you in', Math.hypot(P.x - m.x, P.z - m.z) < 3.5, `${Math.hypot(P.x - m.x, P.z - m.z).toFixed(2)} m from the middle`);

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
