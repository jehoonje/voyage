// The animal masks (src/folk/beasts.js): you go about as the animal, its feet on the ground you walk on; what each one
// does; that you are yourself again whenever only a person will do; and what goes over the net.
//   node tools/beasts-test.mjs
import { readFileSync } from 'fs';
import * as THREE from 'three';
import { sample } from '../src/world.js';
import { zoneOf } from '../src/zones.js';
import { createAnimals } from '../src/animals.js';
import { createMask, createBeast, BEASTS, BEAST_KINDS } from '../src/folk/beasts.js';
import { REWARDS, MASKS, createRewards } from '../src/folk/rewards.js';
let n = 0, bad = 0; const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + info : ''}`); };
globalThis.self ??= globalThis;
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const file = readFileSync(new URL('../public/assets/models/animals.glb', import.meta.url));
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '', res, rej));
const scene = new THREE.Scene(), animals = createAnimals(scene, { protos: Object.fromEntries(BEAST_KINDS.map((k) => [k, gltf.scene.getObjectByName(k)])) });
ok('five masks, one for each animal', MASKS.length === 5 && MASKS.every((k, i) => REWARDS[k].beast === BEAST_KINDS[i] && REWARDS[k].at === 'face'), BEAST_KINDS.join(' '));

const P = { x: 848, y: 0, z: -3940, face: 0, vx: 0, vy: 0, vz: 0, grounded: true }, camera = new THREE.PerspectiveCamera(), hero = { root: { visible: true } };
let worn = '', free = true, posed = false, puffs = 0, now = 0; const DT = 1 / 60;
const M = createMask({ scene, animals, P, camera, hero, worn: () => worn, free: () => free, puff: () => { puffs++; } });
P.y = sample(P.x, P.z).h;
const run = (s, v = 0, f = () => {}) => { for (let t = 0; t < s; t += DT) { P.vx = Math.sin(P.face) * v; P.vz = Math.cos(P.face) * v; P.x += P.vx * DT; P.z += P.vz * DT; if (P.grounded) P.y = sample(P.x, P.z).h; f(t); now += DT * 1000; camera.position.set(P.x - 4, P.y + 2.5, P.z); M.update(DT, now, posed); if (M.kind) for (const g of ['x', 'y', 'z']) if (!Number.isFinite(M.me.body.holder.position[g])) throw new Error('astray'); } };
run(1); ok('no mask: you are yourself', !M.kind && hero.root.visible && !M.id && M.power.pace === 1);
/** each foot and the ground under it, in the world */
const feet = () => { const b = M.me.body, a = M.me.state; b.holder.updateMatrixWorld(true); return b.rig.feet.map((f) => ({ down: f.down, off: f.y - sample(f.x, f.z).h, d: Math.hypot(f.x - a.x, f.z - a.z) })); };
for (const k of BEAST_KINDS) {
  worn = k; P.face = 0.6; run(0.6); const is = M.kind === k && !hero.root.visible && M.id === BEAST_KINDS.indexOf(k) + 1; run(1.5, 2); let off = 0, gap = 0, planted = 0;
  run(3, 6, () => { P.face += 0.4 * DT; }); run(1, 6, () => { for (const f of feet()) if (f.down) { planted++; off = Math.max(off, Math.abs(f.off)); } gap = Math.max(gap, Math.abs(M.me.body.holder.position.y - P.y)); });
  ok(`${k}: on its own feet, on the ground, where you are`, is && planted > 30 && off < 0.05 && gap < 0.45, `feet within ${off.toFixed(3)} m, body ${gap.toFixed(2)} m`);
  const y0 = P.y; let top = 0; P.grounded = false; run(0.8, 5, (t) => { P.vy = 5.5 - 14 * t; P.y = y0 + Math.max(0, 5.5 * t - 7 * t * t); top = Math.max(top, M.me.body.holder.position.y - sample(P.x, P.z).h); }); P.grounded = true; run(0.5); ok('  and it leaps when you do', top > 0.8 && Math.abs(M.me.body.holder.position.y - P.y) < 0.45, top.toFixed(2));
  run(12); const box = new THREE.Box3(), v = new THREE.Vector3(); M.me.body.holder.updateMatrixWorld(true); for (const nm in M.me.body.bones) box.expandByPoint(v.setFromMatrixPosition(M.me.body.bones[nm].matrixWorld).applyMatrix4(M.me.body.holder.matrixWorld)); const tall = box.max.y - P.y; ok('  big enough to be seen, small enough to be itself', tall > 0.4 && tall < 3.2, tall.toFixed(2) + ' m');
}
const was = puffs; posed = true; run(0.1); ok('sat down, or with something in hand: yourself, at once', !M.kind && hero.root.visible && puffs === was + 1); posed = false; run(0.6); ok('  and the animal again after', M.kind === 'bear');
free = false; run(0.1); ok('in the water, on a ride, indoors: yourself', !M.kind && hero.root.visible); free = true; run(0.6); P.grounded = true;
{ const deck = 12; const o = createBeast(scene, animals); o.be('wolf'); const q = { x: P.x, y: P.y + deck, z: P.z, face: 1, grounded: true, vy: 0 }; for (let i = 0; i < 200; i++) { q.x += Math.sin(1) * 3 * DT; q.z += Math.cos(1) * 3 * DT; o.update(DT, i * 16, q, 3, camera); } ok('on a bridge it stands on the planks', Math.abs(o.body.holder.position.y - q.y) < 0.12, (o.body.holder.position.y - q.y).toFixed(2)); o.off(); }
worn = ''; run(0.2); ok('taken off, you are yourself', !M.kind && hero.root.visible && M.eye < 0.6); worn = 'wolf'; const left = scene.children.length; for (let i = 0; i < 30; i++) { worn = BEAST_KINDS[i % 5]; run(0.4); } ok('changed thirty times, nothing is left lying about', scene.children.length <= left + 1, scene.children.length); worn = ''; run(0.2);

/* ---------- what the wild ones make of you ---------- */
{ let G = null; for (let j = -4; j <= 4 && !G; j++) for (let i = -4; i <= 4 && !G; i++) { const z = zoneOf(i, j); if (z && !z.kind && [-30, 0, 30].every((d) => sample(z.x + d, z.z).h > 2 && sample(z.x, z.z + d).h > 2)) G = z; }
  const tryIt = (kind, kin) => { const life = createAnimals(new THREE.Scene(), { protos: Object.fromEntries(BEAST_KINDS.map((k) => [k, gltf.scene.getObjectByName(k)])) }), [a] = life.spawnHere(kind, G.x + 6, G.z); a.zone = a.zone || G; let bites = 0, seen = new Set(); for (let i = 0; i < 60 * 12; i++) { life.update(DT, i * 16.7, G.x, G.z, { kin, onBite: () => { bites++; } }); seen.add(a.state); } return { bites, seen: [...seen], a, life }; };
  ok('a wolf comes for you, and lets a wolf or a bear be', tryIt('wolf', '').bites > 0 && !tryIt('wolf', 'wolf').bites && !tryIt('wolf', 'bear').bites && tryIt('wolf', 'rabbit').bites > 0);
  ok('a bear comes for a wolf, not for a bear', tryIt('bear', 'wolf').bites > 0 && !tryIt('bear', 'bear').bites);
  ok('a hare runs from you, and not from a deer', tryIt('rabbit', '').seen.includes('flee') && !tryIt('rabbit', 'deer').seen.includes('flee')); }

/* ---------- worn, and sent ---------- */
{ const R = createRewards({ state: {}, touch() {}, toast() {} }); for (const k of MASKS) R.keep(k); ok('they wait in the bag', MASKS.every((k) => R.own(k) && !R.on(k)) && !R.value('beast', '')); R.tap('folk:deermask'); R.tap('folk:bearmask'); ok('one on your face at a time', R.value('beast', '') === 'bear' && !R.on('deermask')); R.tap('folk:bearmask'); ok('and off again', !R.value('beast', '')); }
{ const net = readFileSync(new URL('../src/net.js', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'); ok('those near you are told which', /bt: s\.bt/.test(net) && /bt: Number\.isInteger\(m\.bt\)/.test(net) && /bt: mask\.id/.test(main) && ['mask.power.pace', 'mask.power.jump', 'mask.power.hurt', 'kin: mask.kind', 'mask.eye'].every((k) => main.includes(k))); }
console.log(`\n${n - bad}/${n} passed`); if (bad) process.exitCode = 1;
