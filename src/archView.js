// The desert's rock arches, drawn (arches.js says where they stand and which kind each is; treeModels.js buildArch
// sculpts the shapes): an instanced mesh of painted stone for each kind, the arches within sight of you placed in it,
// each turned and stretched its own way. They are big enough to mark the skyline, so they are drawn far (1.6 km) and
// thin out by dithering at the edge of that instead of popping. The shapes are sculpted once, off the main thread, the
// first time a desert arch is near.
import * as THREE from 'three';
import { archesNear, ARCH_KINDS, halfT, halfL, archFade, ARCH_NEAR, farCell } from './arches.js';
import { STONE_MAT } from './vegetation.js';

const FAR = 1600, MAX = 24;

export function createArches(scene) {
  let meshes = null, asked = false, t = 0;
  const fades = ARCH_KINDS.flatMap(() => [new Float32Array(MAX), new Float32Array(MAX)]), // (each kind near and far: meshes[kind * 2 + far])
    m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();

  function make(list) {
    meshes = list.map((arr, k) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(arr.normal, 3));
      g.setAttribute('color', new THREE.BufferAttribute(arr.color, 3));
      g.setAttribute('aFade', new THREE.InstancedBufferAttribute(fades[k], 1));
      g.computeBoundingSphere();
      const mesh = new THREE.InstancedMesh(g, STONE_MAT, MAX);
      mesh.name = 'arches';
      mesh.count = 0;
      mesh.castShadow = k % 2 === 0; // (the far ones, past ARCH_NEAR, cannot throw a shadow into the sun's shadow box round you even with the sun at its lowest: none drawn into it)
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // (spread far apart: each instance is checked below instead)
      scene.add(mesh);
      return mesh;
    });
    t = 0;
  }

  function build() {
    asked = true;
    try {
      const w = new Worker(new URL('./archWorker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => { make(e.data); w.terminate(); };
      w.onerror = () => { w.terminate(); buildHere(); };
      w.postMessage(0); // (it sculpts only once asked)
    } catch { buildHere(); }
  }
  async function buildHere() { // (no workers here: sculpt them in place, once)
    const { buildArch } = await import('./treeModels.js');
    make(ARCH_KINDS.flatMap((A) => [A, { ...A, cell: farCell(A) }].map((B) => { const a = buildArch(B, (y) => halfT(y, A), A.win, halfL).attributes; return { position: a.position.array, normal: a.normal.array, color: a.color.array }; })));
  }

  return {
    get count() { return meshes ? meshes.reduce((n, m) => n + m.count, 0) : 0; },
    get ready() { return !!meshes; },
    update(dt, px, pz) {
      if ((t -= dt) > 0) return;
      t = 0.5;
      const list = archesNear(px, pz, FAR).filter((a) => Math.hypot(a.x - px, a.z - pz) < FAR);
      if (!list.length) { if (meshes) for (const m of meshes) m.count = 0; return; }
      if (!meshes) { if (!asked) build(); return; }
      list.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
      const n = meshes.map(() => 0);
      for (const a of list) {
        const d = Math.hypot(a.x - px, a.z - pz), k = (a.kind || 0) * 2 + (d > ARCH_NEAR ? 1 : 0), mesh = meshes[k];
        if (n[k] >= MAX) continue;
        q.setFromAxisAngle(up, -a.ang);
        m4.compose(v.set(a.x, a.y, a.z), q, sc.set(a.sx, a.sy, a.sz));
        mesh.setMatrixAt(n[k], m4);
        fades[k][n[k]] = archFade(d, FAR);
        n[k]++;
      }
      meshes.forEach((mesh, k) => { mesh.count = n[k]; mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.aFade.needsUpdate = true; });
    },
  };
}
