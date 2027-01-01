// The one broad tree in the basin on its hill, in each of the great meadows (분지의 나무 한 그루; greatMeadows.js basinTree). It stands by
// itself, seen from far off, so it is no part of the chunks' planting: two meshes, moved to the nearest field's place. And it can be
// made to glow (빛나는 나무): glow(k) lights its leaves from within, for the echo that is called under it.
import * as THREE from 'three';
import { basinTree, LEA_FIELDS } from './greatMeadows.js';
import { LONE } from './vegetation.js';

export const SIZE = 2.2, LONE_R = 1.4; // how large it is made; m: how thick its trunk is to walk into (chunks.js)
/** which field's tree is nearest to (x, z) */
export function nearestTree(x, z) { let n = 0, b = 1e18; LEA_FIELDS.forEach((f, i) => { const d = (f.x - x) ** 2 + (f.z - z) ** 2; if (d < b) { b = d; n = i; } }); return n; }

export function createLeaTree(scene) {
  const [[, bark], [, leaf]] = LONE, U = { uLone: { value: 0 }, uLoneC: { value: new THREE.Color(0.62, 1, 0.55) } };
  if (!leaf.userData.lone) { // (its own leaves' material: nothing else wears it)
    leaf.userData.lone = U; const was = leaf.onBeforeCompile;
    leaf.onBeforeCompile = (sh, r) => {
      was(sh, r); Object.assign(sh.uniforms, U);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLone; uniform vec3 uLoneC;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (diffuseColor.rgb * 2.6 + .1) * uLoneC * uLone;');
    };
    leaf.customProgramCacheKey = () => 'lea-lone';
  }
  const G = leaf.userData.lone, meshes = LONE.map(([g, m]) => {
    const w = new THREE.BufferGeometry(); w.setIndex(g.index); for (const n in g.attributes) w.setAttribute(n, g.attributes[n]); // (the shared buffers, plus a fade of 1: forestry.js addFade)
    w.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array([1]), 1));
    const i = new THREE.InstancedMesh(w, m, 1); i.setColorAt(0, m === bark ? new THREE.Color(0.8, 0.76, 0.72) : new THREE.Color(0.5, 0.66, 0.46)); i.frustumCulled = false; i.receiveShadow = true; i.name = 'lea-tree'; i.visible = false; if (m.userData.depth) i.customDepthMaterial = m.userData.depth; scene.add(i); return i;
  });
  // from afar single leaves are finer than a pixel and drop out; so past some 60 m a dark heart fills the crown
  const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshLambertMaterial({ color: new THREE.Color(0.035, 0.085, 0.03), flatShading: false })), P = heart.geometry.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const b = 1 + 0.1 * Math.sin(v.x * 7 + 1) * Math.sin(v.y * 8) + 0.08 * Math.sin(v.z * 9 + v.x * 4); v.multiplyScalar(b); if (v.y < -0.45) v.y = -0.45 + (v.y + 0.45) * 0.3; P.setXYZ(i, v.x * 6.1, v.y * 3.5, v.z * 5.8); }
  heart.geometry.computeVertexNormals(); heart.name = 'lea-tree-heart'; heart.visible = false; scene.add(heart);
  const at = { n: -1, x: 0, y: 0, z: 0 }, o = new THREE.Object3D();
  return {
    meshes,
    /** where the one now standing is: { n (which field), x, y (its foot), z } */ at,
    /** 0 (a tree like any other) .. 1 (all its leaves alight); color: of its light, if not its own green-white */
    glow(k, color) { G.uLone.value = k; if (color) G.uLoneC.value.set(color); heart.material.emissive.copy(G.uLoneC.value).multiplyScalar(k * 0.3); },
    get glowing() { return G.uLone.value; },
    update(x, z, near) {
      const on = near > 0; for (const m of meshes) m.visible = on; if (!on) { heart.visible = false; return; }
      const n = nearestTree(x, z);
      if (n !== at.n) { const T = basinTree(n); Object.assign(at, { n, x: T.x, y: T.y, z: T.z }); o.position.set(T.x, T.y - 0.12, T.z); o.rotation.set(0, n * 1.7, 0); o.scale.setScalar(SIZE); o.updateMatrix(); for (const m of meshes) { m.setMatrixAt(0, o.matrix); m.instanceMatrix.needsUpdate = true; } }
      const far = Math.hypot(at.x - x, at.z - z), close = far < 70; heart.visible = far > 60;
      if (heart.visible) { heart.position.set(at.x, at.y + 7.1 * SIZE, at.z); heart.scale.setScalar(SIZE * (0.78 + 0.17 * Math.min(1, (far - 60) / 160))); }
      for (const m of meshes) m.castShadow = close; // (the sun's shadow box reaches no further)
    },
  };
}
