// The scene warmer (warm.js createSceneWarmer): whatever is put into the scene out of view (a treehouse lookout, a
// lone house, a ruin) has its shaders built a couple at a time before it comes into view, not all at once the frame
// it is first seen (1.7 s on a phone for a treehouse's seven).
import * as THREE from 'three';
import { createSceneWarmer } from '../src/warm.js';
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const batches = [];
const renderer = { getRenderTarget: () => null, setRenderTarget() {}, compileAsync: (obj) => { batches.push(obj.children.map((c) => ({ m: c.material, r: c.receiveShadow, inst: !!c.isInstancedMesh }))); return Promise.resolve(); } };
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
const geo = new THREE.BoxGeometry();
const mats = [0, 1, 2, 3, 4].map(() => new THREE.MeshLambertMaterial());
const house = new THREE.Group(); scene.add(house);
for (const m of mats) { const me = new THREE.Mesh(geo, m); me.receiveShadow = true; house.add(me); }
{ const twin = new THREE.Mesh(geo, mats[0]); twin.receiveShadow = true; house.add(twin); } // (a second piece in the same material: one shader)
const hidden = new THREE.Mesh(geo, new THREE.MeshLambertMaterial()); hidden.visible = false; scene.add(hidden);
const inst = new THREE.InstancedMesh(geo, mats[1], 4); scene.add(inst);
const w = createSceneWarmer({ renderer, scene, camera, target: () => null, start: 0, every: 0.25, perBatch: 2 });
for (let i = 0; i < 20; i++) w.tick(0.3);
const all = batches.flat();
ok('a couple of shaders a tick, not all at once', batches.length >= 3 && batches.every((b) => b.length <= 2), batches.map((b) => b.length).join(','));
ok('each material of the house once (and the instanced copy of one as its own shader)', all.filter((x) => !x.inst).length === 5 && all.filter((x) => x.inst).length === 1, `${all.length}`);
ok('built as the real thing is drawn: in its shadows', all.filter((x) => !x.inst).every((x) => x.r));
ok('a hidden thing is left until it is shown', !all.some((x) => x.m === hidden.material));
const before = batches.length;
for (let i = 0; i < 20; i++) w.tick(0.3);
ok('nothing built twice when nothing new comes', batches.length === before);
const late = new THREE.Mesh(geo, new THREE.MeshLambertMaterial()); house.add(late);
for (let i = 0; i < 20; i++) w.tick(0.3);
ok('something put in later is found and built', batches.flat().some((x) => x.m === late.material));
// and it runs every frame in the game, with the other warmers
const fs = await import('fs'); const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('the game ticks it every frame', main.includes('modelWarmer.tick(dt); sceneWarmer.tick(dt);') && main.includes('createSceneWarmer({ renderer, scene, camera, target: () => post.target })'));
if (failed) { console.log(`\n${failed} failed`); process.exitCode = 1; } else console.log('\nall passed');
