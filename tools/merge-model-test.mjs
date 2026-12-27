// mergeModel.js: a many-piece model drawn as one mesh per material, same shape and place.
//   node tools/merge-model-test.mjs
import * as THREE from 'three';
import { readFileSync } from 'fs';
const { mergeByMaterial } = await import('../src/mergeModel.js');
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const mats = [new THREE.MeshLambertMaterial(), new THREE.MeshLambertMaterial(), new THREE.MeshLambertMaterial()];
const root = new THREE.Group(); root.position.set(5, 1, -3); root.rotation.y = 0.7; root.scale.setScalar(1.3);
let tris = 0;
for (let i = 0; i < 730; i++) {
  const g = i % 2 ? new THREE.BoxGeometry(0.2, 0.1, 0.4) : new THREE.CylinderGeometry(0.05, 0.05, 1, 6).toNonIndexed();
  tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  const m = new THREE.Mesh(g, mats[i % 3]); m.castShadow = true;
  const holder = new THREE.Group(); holder.position.set(Math.sin(i) * 3, i * 0.01, Math.cos(i * 1.3) * 2); holder.rotation.set(i * 0.1, i * 0.2, 0);
  holder.add(m); root.add(holder);
}
const out = mergeByMaterial(root);
let n = 0, t2 = 0; out.traverse((o) => { if (o.isMesh) { n++; t2 += o.geometry.index.count / 3; } });
ok('730 pieces become one mesh per material', n === 3, `${n} meshes`);
ok('every triangle is kept', t2 === tris, `${t2} of ${tris}`);
const b1 = new THREE.Box3().setFromObject(root, true), b2 = new THREE.Box3().setFromObject(out, true);
ok('same place and size', b1.min.distanceTo(b2.min) < 1e-3 && b1.max.distanceTo(b2.max) < 1e-3);
ok('shadows kept', out.children.every((m) => m.castShadow));
{ // a tree among the pieces: its trunk and leaves are drawn by a fade of their own (world.js), which without it is nought: a treehouse with a hole where the trunk was
  const g = new THREE.BoxGeometry(1, 1, 1), n0 = g.attributes.position.count; g.setAttribute('aFade', new THREE.BufferAttribute(new Float32Array(n0).fill(1), 1)); const r = new THREE.Group(); r.add(new THREE.Mesh(g, mats[0]));
  const a = mergeByMaterial(r).children[0].geometry.attributes.aFade; ok('a tree’s fade is kept', !!a && a.count === n0 && a.array.every((v) => v === 1));
}
const lk = readFileSync(new URL('../src/lookouts.js', import.meta.url), 'utf8');
ok('the treehouse is merged once and copied for each lookout', lk.includes('houseTpl = mergeByMaterial(raw)') && lk.includes('houseTpl.clone()'));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
