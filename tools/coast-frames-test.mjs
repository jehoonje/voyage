// Coming up to a coast without the frames piling up (jehoon, Dec 28: "불러올풍경이많을때 ... 화면바뀔때"): the sea floor's
// cells are still laid out one a frame, but everything is gathered into the meshes, and sent to the graphics card,
// again only once eight more are ready (or the last one), not on every one of those frames; and in the end the
// very same plants stand there.
//   node tools/coast-frames-test.mjs
const noop = () => {};
globalThis.document = { createElement: () => ({ getContext: () => null, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
const THREE = await import('three');
const { sample } = await import('../src/world.js');
const { reefField, REEF_AT } = await import('../src/seaFields.js');
const SF = await import('../src/seaFlora.js');
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const box = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
const models = () => ({ want: noop, ready: true, has: () => true, get: () => ({ parts: [{ geometry: new THREE.BoxGeometry(1, 1, 1), material: new THREE.MeshLambertMaterial() }], box }) });
// a reef in shallow water
let reef = null;
for (let r = 60; r < 3000 && !reef; r += 9) for (let a = 0; a < 6.28 && !reef; a += 0.21) {
  const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r), d = -sample(x, z).h;
  if (d > 3 && d < 12 && reefField(x, z) > REEF_AT + 0.08) reef = { x, z };
}
ok('a reef to swim over', !!reef, reef ? `${reef.x}, ${reef.z}` : '');
const cam = new THREE.PerspectiveCamera(); cam.position.set(reef.x, 2, reef.z); cam.lookAt(reef.x + 10, 0, reef.z); cam.updateMatrixWorld();
const a = SF.createSeaFlora(new THREE.Scene(), models());
const probe = () => { let v = 0; a.group.traverse((o) => { if (o.isInstancedMesh) v += o.instanceMatrix.version; }); return v; };
let frames = 0, sends = 0, last = probe();
for (; frames < 600; frames++) {
  a.update(reef.x, reef.z, true, 0, true, cam);
  const v = probe(); if (v !== last) { sends++; last = v; }
  if (frames > 2 && a.pending === 0) break;
}
ok('the cells round you all laid out', a.pending === 0, `${frames} frames`);
ok('...and gathered into the meshes about once for each eight of those frames (it was every frame)', sends <= Math.ceil(frames / 8) + 3, `${sends} sends in ${frames} frames`);
// the very same plants as all at once
const b = SF.createSeaFlora(new THREE.Scene(), models());
const R = Math.ceil(74 / SF.FLORA_CELL) + 1, ci = Math.floor(reef.x / SF.FLORA_CELL), cj = Math.floor(reef.z / SF.FLORA_CELL);
b.update(reef.x, reef.z, true, 0, true, cam); // (its corals made: the cells are laid out with them)
for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) b.cellItems(i, j); // (every cell laid out first)
for (let k = 0; k < 40 && b.pending > 0; k++) b.update(reef.x, reef.z, true, 0, true, cam);
const A = JSON.stringify(a.counts), B = JSON.stringify(b.counts);
ok('...and the very same plants stand there as when all were laid out at once', A === B && Object.values(a.counts).reduce((s, n) => s + n, 0) > 100, Object.values(a.counts).reduce((s, n) => s + n, 0) + ' plants');
if (failed) { console.log(`\n${failed} failed`); process.exitCode = 1; } else console.log('\nall passed');
