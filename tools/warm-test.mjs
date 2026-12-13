// Headless checks for the light-count warmer (src/warm.js): it builds, a batch at a time, the shaders of every lit
// thing in the scene (hidden ones too) for one point light more, and leaves the scene as it was.
//
//   node tools/warm-test.mjs
import * as THREE from 'three';
import { createLightWarmer } from '../src/warm.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const scene = new THREE.Scene();
scene.add(new THREE.PointLight(0xffffff, 0, 5));
const geo = new THREE.BoxGeometry();
const mats = [];
for (let i = 0; i < 60; i++) {
  const m = new THREE.MeshStandardMaterial(); mats.push(m);
  const mesh = i % 3 === 0 ? new THREE.InstancedMesh(geo, m, 4) : new THREE.Mesh(geo, m);
  if (i % 7 === 0) mesh.visible = false; // the lantern in the bag
  scene.add(mesh);
}
scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial())); // unlit: no shader of its own per light count
const calls = [];
const renderer = {
  getRenderTarget: () => null, setRenderTarget() {},
  compileAsync(obj, camera, target) {
    let lights = 0; obj.traverse((o) => { if (o.isPointLight) lights++; });
    const ms = []; obj.traverse((o) => { if (o.material) ms.push(o.material); });
    calls.push({ obj, target, lights, ms });
    return Promise.resolve();
  },
};
const camera = new THREE.PerspectiveCamera();
const before = scene.children.length;
const w = createLightWarmer({ renderer, scene, camera, target: () => null, every: 1, perBatch: 24 });
for (let i = 0; i < 20; i++) w.tick(1);
const warmed = new Set(calls.flatMap((c) => c.ms));
ok('every lit material is built for one light more', mats.every((m) => warmed.has(m)), `${warmed.size} of ${mats.length}`);
ok('in batches, not all at once', calls.length >= 3 && calls.every((c) => c.ms.length <= 24), `${calls.length} batches`);
ok('each batch carries one extra point light, against the real scene', calls.every((c) => c.lights === 1 && c.target === scene));
ok('the unlit one is left alone', [...warmed].every((m) => !m.isMeshBasicMaterial));
ok('the scene is left as it was', scene.children.length === before);
const n = calls.length;
for (let i = 0; i < 10; i++) w.tick(1);
ok('nothing is built twice', calls.length === n);
scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial())); // a new kind comes into the world
for (let i = 0; i < 10; i++) w.tick(1);
ok('a new kind is picked up later', calls.length === n + 1);

console.log(failed ? `\n${failed} failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
