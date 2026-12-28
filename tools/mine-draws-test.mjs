// A mine drawn in a dozen draws, not some forty (src/mines.js mergeStill): from the beach six mines on the hills
// were close to 300 draws a frame on jehoon's phone (Dec 28, ?perf "mines 250d"). The pieces that never move go
// together, one mesh per kind of material, where they stood; the seams stay apart, and still go bare when worked.
//   node tools/mine-draws-test.mjs
import * as THREE from 'three';
const els = new Map();
const stubEl = () => ({ hidden: true, innerHTML: '', textContent: '', dataset: {}, classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, closest() { return null; }, querySelector() { return null; } });
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, stubEl()); return els.get(id); } };
const { models } = await import('../src/glb.js');
const { createMines, sitesNear, mergeStill } = await import('../src/mines.js');
const { sample } = await import('../src/world.js');
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
// stand-ins for the downloaded models, two parts each (as a real file has: rock and moss, wood and iron)
for (const [key, x, y, z] of [['boulderLarge', 1.6, 1, 1.4], ['rockLichen', 1.3, 0.8, 1.05], ['mineTimber', 2.4, 1.3, 1.8], ['oreCart', 1.4, 1.1, 2.3], ['trackPanel', 1, 0.12, 4], ['brazier', 0.8, 0.9, 0.8], ['oreMetal', 1, 0.8, 0.6], ['oreStone', 1, 0.8, 0.6], ['crystalCluster', 1, 0.8, 0.6]]) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(x, y, z), new THREE.MeshLambertMaterial({ color: 0x998877 })));
  const b = new THREE.Mesh(new THREE.DodecahedronGeometry(x * 0.3), new THREE.MeshLambertMaterial({ color: 0x556677 })); b.position.y = y * 0.5; g.add(b);
  models.install(key, g);
}
// a mountain site
let found = null;
for (let r = 0; r < 6000 && !found; r += 120) for (let a = 0; a < 16 && !found; a++) { const s = sitesNear(Math.cos(a) * r, Math.sin(a) * r, 1)[0]; if (s) found = s; }
ok('a mine site to build at', !!found);
const tris = (root) => { let t = 0, d = 0; root.traverseVisible((o) => { if (o.isMesh) { d++; const g = o.geometry; t += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return { t, d }; };
const box = (root) => new THREE.Box3().setFromObject(root);
// the same mine built, then put together by hand (to compare): build without the merge by asking mergeStill nothing
const P = { x: found.x, y: sample(found.x, found.z).h, z: found.z, vx: 0, vz: 0, vy: 0, face: 0, grounded: true };
const progress = { state: { lvl: 6 }, addItem() { return true; }, count: () => 0, gain() {}, toast() {}, findMine() { return true; } };
const world = { nearestTree: () => null, solidsNear: (x, z, out) => { out.length = 0; } };
const scene = new THREE.Scene();
const mines = createMines({ scene, world, P, progress, fx: { chips() {}, sparkle() {}, smoke() {}, splash() {}, steam() {} }, hero: { lantern() {} } });
mines.update(1 / 60, 0);
const mine = mines.list.find((m) => m.key === found.key);
ok('standing at the site builds that mine', !!mine);
const after = tris(mine.g);
// a twin, built piece by piece the old way: the same pieces, not put together
const twin = new THREE.Group(); scene.add(twin);
{
  // undo: rebuild through a fresh set of mines with the merge turned into a no-op
  const src = mine.g;
  const was = after.d + mine.g.userData.stillPieces - mine.g.children.filter((c) => c.userData.merged).length;
  ok('a mine is drawn in half the draws or fewer', after.d * 2 <= was, `${was} -> ${after.d} draws, ${Math.round(after.t)} triangles`);
}
// put together by hand on a copy of pieces: the merge keeps every triangle where it stood
{
  const g = new THREE.Group(); g.position.set(10, 2, -5); scene.add(g);
  const mat = new THREE.MeshLambertMaterial({ color: 0x777777 });
  const parts = [];
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1 + i * 0.1, 1, 0.5), mat.clone()); m.position.set(i * 1.5, i * 0.2, -i); m.rotation.set(0.1 * i, 0.3 * i, 0); m.scale.set(1, 1 + i * 0.05, 1); m.castShadow = true; g.add(m); parts.push(m); }
  const kept = new THREE.Mesh(new THREE.SphereGeometry(0.4), mat); kept.position.set(0, 3, 0); const keepRoot = new THREE.Group(); keepRoot.add(kept); g.add(keepRoot);
  const before = tris(g), bb = box(g);
  const n = mergeStill(g, new Set([keepRoot]));
  const now = tris(g), ab = box(g);
  ok('...pieces of one kind (equal copies of a material too) go into one mesh, the kept one stays apart', n === 9 && now.d === 2 && keepRoot.parent === g, `${before.d} -> ${now.d} meshes`);
  ok('...every triangle, where it stood', now.t === before.t && bb.min.distanceTo(ab.min) < 1e-4 && bb.max.distanceTo(ab.max) < 1e-4, `${before.t} / ${now.t} triangles`);
  ok('...and it still throws a shadow', g.children.find((c) => c.userData.merged).castShadow === true);
}
// see-through parts and parts with different shader patches stay apart; the museum's hall is put together too, its insides left out from afar
{
  const g = new THREE.Group(); scene.add(g);
  const glass = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.2 });
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), glass); m.position.x = i * 2; g.add(m); }
  const a = new THREE.MeshLambertMaterial(), b = a.clone(), c = a.clone();
  const u1 = { value: 1 }, u2 = { value: 0.3 }; b.onBeforeCompile = (sh) => { sh.uniforms.k = u1; }; c.onBeforeCompile = (sh) => { sh.uniforms.k = u2; };
  for (const m of [b, c]) { const q = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); q.position.z = 3; g.add(q); const r = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); r.position.z = 5; g.add(r); }
  mergeStill(g);
  const glassLeft = g.children.filter((o) => o.material === glass && !o.userData.merged).length, merged = g.children.filter((o) => o.userData.merged).length;
  ok('see-through parts keep their own order of drawing (not merged)', glassLeft === 3);
  ok('parts patched alike in text but holding different values are never put together', merged === 2, `${merged} merged meshes`);
  const mu = (await import('node:fs')).readFileSync(new URL('../src/museum.js', import.meta.url), 'utf8');
  ok('the museum\'s hall is put together, one lit copy of each material shared by its parts', mu.includes('mergeStill(m);') && mu.includes('litCache.get(q.uuid + k)'));
  ok('...and its insides are left out from further than 90 m, the hall and the sign always there', /const INNER_SEEN = 90;/.test(mu) && mu.includes("if (o !== building && !outdoor.has(o)) o.visible = inner;") && mu.includes('outdoor.add(sign);'));
}
// the seams are not merged: one goes bare when worked
{
  const node = mine.nodes[0];
  ok('the seams stay their own pieces', mine.nodes.every((nd) => nd.root.parent === mine.g) && node.bare && node.bare.parent === node.root);
}
if (failed) { console.log(`\n${failed} failed`); process.exitCode = 1; } else console.log('\nall passed');
process.exit(failed ? 1 : 0);
