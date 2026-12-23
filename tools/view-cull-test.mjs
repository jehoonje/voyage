// Chunks kept round you for their shadows (beside and behind you, out of the view) leave the picture's pass and stay
// in the sun's shadow maps only (chunks.js cull): the same picture, the same shadows, far less drawn in a jungle.
//   node tools/view-cull-test.mjs
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop }) : k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop, setAttribute: noop, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { createElement: el, getElementById: el, body: el(), documentElement: el(), addEventListener: noop, querySelector: () => null };
globalThis.matchMedia = (q) => ({ matches: /coarse/.test(q), addEventListener: noop });
globalThis.Request = class { constructor(u) { this.url = u; } }; globalThis.fetch = () => new Promise(() => {});
const THREE = await import('three');
const { ChunkManager } = await import('../src/chunks.js');
const { biome, sample } = await import('../src/world.js');
let at = null;
for (let r = 0; r < 4000 && !at; r += 40) for (let a = 0; a < 6.28 && !at; a += 0.3) { const x = Math.cos(a) * r, z = Math.sin(a) * r; const J = (a, b) => biome(sample(a, b)) === 'jungle'; if (J(x, z) && J(x + 30, z) && J(x - 30, z + 30) && J(x + 20, z - 30)) at = [x, z]; }

let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const { sample: smp } = await import('../src/world.js');
const scene = new THREE.Scene(), w = new ChunkManager(scene);
w.update(at[0], at[1], true);
const h = smp(at[0], at[1]).h;
const camera = new THREE.PerspectiveCamera(60, 390 / 844, 0.1, 2000);
camera.position.set(at[0] - 8, h + 4, at[1]); camera.lookAt(at[0] + 10, h + 2, at[1]); camera.updateMatrixWorld();
const shadowCam = new THREE.Camera(); shadowCam.layers.enable(7);
const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
function count() {
  let draws = 0, tris = 0, sh = 0, shTris = 0, jungle = 0; const casters = new Set();
  scene.traverse((o) => {
    if (!o.isMesh || !shown(o)) return;
    const g = o.geometry, t = ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
    if (o.layers.test(camera.layers)) { draws++; tris += t; if (o.name === 'jungle') jungle += t; }
    if (o.castShadow && o.layers.test(shadowCam.layers)) { sh++; shTris += t; casters.add(o); }
  });
  return { draws, tris, sh, shTris, jungle, casters };
}
// before: as it was (every near chunk in the picture's pass); after: out-of-view chunks in the shadows only
w.cull(camera, at[0], at[1]);
const after = count();
for (const c of w.chunks.values()) for (const m of c.meshes) if (!m.userData.shadowFor) { m.layers.enable(0); m.layers.disable(7); }
const before = count();
w.cull(camera, at[0], at[1]); // (nothing changed since: it leaves them as they are)
const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
for (const c of w.chunks.values()) { c.seen = undefined; } w.cull(camera, at[0], at[1]);
const again = count();
console.log(`  in a jungle (${at.map(Math.round)}), the picture's pass: ${before.draws} draws, ${Math.round(before.tris / 1000)}k triangles (jungle trees ${Math.round(before.jungle / 1000)}k) → ${after.draws} draws, ${Math.round(after.tris / 1000)}k (jungle trees ${Math.round(after.jungle / 1000)}k); shadows ${before.sh} draws, ${Math.round(before.shTris / 1000)}k triangles either way`);
ok('the picture draws well under two thirds of what it did there', after.draws < before.draws * 0.66 && after.tris < before.tris * 0.66);
ok('the same again when worked out afresh', again.draws === after.draws && again.tris === after.tris);
ok('the shadow maps draw exactly the same casters as before', before.sh === after.sh && [...before.casters].every((m) => after.casters.has(m)));
let seenOk = true, keptOk = true;
for (const c of w.chunks.values()) {
  if (!c.group.visible) continue;
  const inView = fr.intersectsSphere(c.sphere);
  for (const m of c.meshes) if (!m.userData.shadowFor) {
    if (inView && !m.layers.test(camera.layers)) seenOk = false;
    if (!inView && m.layers.test(camera.layers)) keptOk = false;
  }
}
ok('every chunk the view touches is still in the picture', seenOk);
ok('only chunks wholly out of the view leave it', keptOk);
// turning round: what was behind comes back into the picture
camera.lookAt(at[0] - 30, h + 2, at[1]); camera.updateMatrixWorld();
w.cull(camera, at[0], at[1]);
const fr2 = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
let backOk = true; for (const c of w.chunks.values()) if (c.group.visible && fr2.intersectsSphere(c.sphere)) for (const m of c.meshes) if (!m.userData.shadowFor && !m.layers.test(camera.layers)) backOk = false;
ok('turning round brings what was behind straight back into the picture', backOk);
const sky = (await import('fs')).readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8');
ok('the sun\'s shadow cameras see the shadow-only layer', sky.includes('l.shadow.camera.layers.enable(SHADOW_ONLY)'));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
