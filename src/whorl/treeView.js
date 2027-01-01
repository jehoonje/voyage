// The one tree of the whorled meadow (휘감긴 초원의 나무): the very tree that stands in the basin at home (../leaTree.js, ../vegetation.js LONE), in wood
// and leaves of its own that roll with this land. It shines as that one does: glow(k).
import * as THREE from 'three';
import { LONE, foliage, vegShader } from '../vegetation.js';
import { natureTextures } from '../textures.js';
import { bends } from './bend.js';
import { WU } from './groundView.js';
import { drawn, near, TREE } from './land.js';


export const SIZE = 1.5, SOLID = 1; // how large it is made; m: how thick its trunk is to walk into
export function createTree(scene) {
  const T = natureTextures(), leaf = foliage(T.broad), U = { uLone: { value: 0 }, uLoneC: { value: WU.uGlow.value }, uDim: WU.uDim }, was = leaf.onBeforeCompile;
  leaf.onBeforeCompile = (sh, r) => {
    was(sh, r); Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLone; uniform vec3 uLoneC;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (diffuseColor.rgb * 2.6 + .1) * uLoneC * uLone;');
  };
  leaf.customProgramCacheKey = () => 'whorl-leaf'; bends(leaf); bends(leaf.userData.depth);
  const bark = bends(vegShader(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: T.barkBrown, bumpMap: T.barkBrown, bumpScale: 3 }), { bark: 1 })), depth = bends(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
  const meshes = LONE.map(([g], k) => {
    const w = new THREE.BufferGeometry(); w.setIndex(g.index); for (const n in g.attributes) w.setAttribute(n, g.attributes[n]); w.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array([1]), 1));
    const m = new THREE.InstancedMesh(w, k ? leaf : bark, 1); m.setColorAt(0, k ? new THREE.Color(0.5, 0.66, 0.46) : new THREE.Color(0.8, 0.76, 0.72)); m.customDepthMaterial = k ? leaf.userData.depth : depth; m.frustumCulled = false; m.receiveShadow = true; m.name = 'whorl-tree'; scene.add(m); return m;
  });
  const o = new THREE.Object3D(), at = { x: NaN, y: 0, z: TREE.z }; o.scale.setScalar(SIZE);
  return {
    meshes, at,
    glow(k) { U.uLone.value = k; WU.uTree.value.w = k; }, get glowing() { return U.uLone.value; },
    /** yaw: how it is turned (as the one one came by stands to one) */
    turn(a) { o.rotation.y = a; at.x = NaN; },
    update(x, z) {
      const u = x + near(TREE.u - x); if (u !== at.x) { at.x = u; at.y = drawn(u, TREE.z); o.position.set(u, at.y - 0.12, TREE.z); o.updateMatrix(); for (const m of meshes) { m.setMatrixAt(0, o.matrix); m.instanceMatrix.needsUpdate = true; } WU.uTree.value.set(u, at.y + 6, TREE.z, U.uLone.value); }
      const close = Math.hypot(u - x, TREE.z - z) < 70; for (const m of meshes) m.castShadow = close;
    },
  };
}
