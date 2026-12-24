// The desert's rock arches, drawn (arches.js says where they stand; treeModels.js buildArch sculpts the shape): one
// instanced mesh of painted stone, the arches within sight of you placed in it, each turned and stretched its own way.
// They are big enough to mark the skyline, so they are drawn far (1.6 km) and thin out by dithering at the edge of
// that instead of popping. The shape is sculpted once, off the main thread, the first time a desert arch is near.
import * as THREE from 'three';
import { archesNear, ARCH, halfT, halfL, archFade } from './arches.js';
import { STONE_MAT } from './vegetation.js';

const FAR = 1600, MAX = 24;

export function createArches(scene) {
  let mesh = null, asked = false, t = 0;
  const fade = new Float32Array(MAX), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();

  function make(arr) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(arr.normal, 3));
    g.setAttribute('color', new THREE.BufferAttribute(arr.color, 3));
    g.setAttribute('aFade', new THREE.InstancedBufferAttribute(fade, 1));
    g.computeBoundingSphere();
    mesh = new THREE.InstancedMesh(g, STONE_MAT, MAX);
    mesh.name = 'arches';
    mesh.count = 0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // (spread far apart: each instance is checked below instead)
    scene.add(mesh);
    t = 0;
  }

  function build() {
    asked = true;
    try {
      const w = new Worker(new URL('./archWorker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => { make(e.data); w.terminate(); };
      w.onerror = () => { w.terminate(); buildHere(); };
    } catch { buildHere(); }
  }
  async function buildHere() { // (no workers here: sculpt it in place, once)
    const { buildArch } = await import('./treeModels.js');
    const a = buildArch(ARCH, halfT, ARCH.win, halfL).attributes;
    make({ position: a.position.array, normal: a.normal.array, color: a.color.array });
  }

  return {
    get count() { return mesh ? mesh.count : 0; },
    get ready() { return !!mesh; },
    update(dt, px, pz) {
      if ((t -= dt) > 0) return;
      t = 0.5;
      const list = archesNear(px, pz, FAR).filter((a) => Math.hypot(a.x - px, a.z - pz) < FAR);
      if (!list.length) { if (mesh) mesh.count = 0; return; }
      if (!mesh) { if (!asked) build(); return; }
      list.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
      const n = Math.min(MAX, list.length);
      for (let i = 0; i < n; i++) {
        const a = list[i];
        q.setFromAxisAngle(up, -a.ang);
        m4.compose(v.set(a.x, a.y, a.z), q, sc.set(a.sx, a.sy, a.sz));
        mesh.setMatrixAt(i, m4);
        fade[i] = archFade(Math.hypot(a.x - px, a.z - pz), FAR);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.attributes.aFade.needsUpdate = true;
    },
  };
}
