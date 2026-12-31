// Real plants for the land's own growth (jehoon, Dec 31): the weeping willow of the low ground and the jungle, the
// Tasmanian tree ferns of the forests, and the deserts' four columnar cacti (saguaro, organ pipe, mandacaru, blue column).
// They are TreeGen Studio plants (github.com/SamG-Coder/ProcThreeTree, MIT) baked by tools/flora-bake with their own
// pictures, bark, ribs and spines (jehoon: "화질 질감그대로"). The chunks set out
// and draw them like any other type (vegetation.js TYPES, chunks.js); till their files are here, or if one can't be
// fetched, the types wear the shapes the game makes itself.
import * as THREE from 'three';
import { gltfLoader } from './glb.js';
import { TYPES, foliage, cactusSkin, ownBark, ownCurtain, wear } from './vegetation.js';
import { CURTAIN_TAG } from './treeModels.js';

export const CACTI = ['cactus', 'organpipe', 'mandacaru', 'bluecolumn'];
export const PLANT_FILES = { willow: 'assets/models/weeping-willow.glb', treefern: 'assets/models/treefern.glb', cacti: 'assets/models/cacti.glb' };

/** a baked part as the chunks want it: plain floats, in place. painted: its corners' colours are light, as TreeGen has
 *  them; the game's pictures are read as they are painted (main.js: no colour management), so the colours are too */
export function dressed(mesh, painted = false) {
  const out = new THREE.BufferGeometry(), g = mesh.geometry, n = g.attributes.position.count;
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    const A = g.attributes[name], a = new Float32Array(n * size);
    for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) { const v = A ? A.getComponent(i, k) : name === 'color' ? 1 : 0; a[i * size + k] = painted && name === 'color' ? Math.max(0, v) ** (1 / 2.2) : v; }
    out.setAttribute(name, new THREE.BufferAttribute(a, size));
  }
  if (g.index) out.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(g.index.array) : new Uint16Array(g.index.array), 1));
  mesh.updateWorldMatrix(true, false); out.applyMatrix4(mesh.matrixWorld); out.normalizeNormals(); out.computeBoundingSphere();
  return out;
}
/** a picture read as it is painted, sharp at a slant */
export const asPainted = (map) => { map.colorSpace = THREE.NoColorSpace; map.anisotropy = 8; map.needsUpdate = true; return map; };
/** a file material's own picture and relief */
const own = (m) => ({ map: asPainted(m.map), ...(m.normalMap ? { normalMap: Object.assign(m.normalMap, { anisotropy: 4 }), normalScale: m.normalScale.clone() } : {}) });
export const barkOf = (m) => ownBark(own(m));

/** a file's meshes by name → what the types wear from then on: { type: [parts, lighter parts or null] } */
export const FIT = {
  willow(m) {
    const curtain = dressed(m.willow_curtain), C = curtain.attributes.color, U = curtain.attributes.uv;
    for (let i = 0; i < C.count; i++) if (U.getY(i) < 0.5) C.setZ(i, C.getZ(i) - CURTAIN_TAG); // (its hanging tips told apart: vegetation.js)
    const P = curtain.attributes.position; let top = 0; for (let i = 0; i < P.count; i++) top += P.getY(i) * (U.getY(i) >= 0.5 ? 1 : 0); top /= P.count / 2;
    const leaf = foliage(asPainted(m.willow_curtain.material.map), { hang: true }); ownCurtain(leaf, +top.toFixed(2));
    return { willow: [[[dressed(m.willow_trunk, true), barkOf(m.willow_trunk.material)], [dressed(m.willow_crown), leaf, 'willow'], [curtain, leaf, 'willow']], null] };
  },
  treefern(m) {
    const parts = [[dressed(m.treefern_bark, true), barkOf(m.treefern_bark.material)], [dressed(m.treefern_leaf, true), foliage(asPainted(m.treefern_leaf.material.map)), 'fern']];
    return { treefern: [parts, [dressed(m.treefernFar_bark, true), dressed(m.treefernFar_leaf, true)]] };
  },
  cacti(m) {
    const out = {}; for (const t of CACTI) out[t] = [[[dressed(m[t + '_leaf'], true), cactusSkin(own(m[t + '_leaf'].material))]], [dressed(m[t + 'Far_leaf'], true)]];
    return out;
  },
};

/** fetch them all; refit(types): the chunks already standing put the new shapes on (chunks.js) */
export function loadPlants(refit) {
  return Promise.all(Object.keys(PLANT_FILES).map(async (f) => {
    try {
      const gltf = await gltfLoader().loadAsync(PLANT_FILES[f]), m = {};
      gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isMesh) m[o.name] = o; });
      const fit = FIT[f](m);
      for (const t in fit) { if (fit[t][0].length !== TYPES[t].length) throw new Error(t); wear(t, ...fit[t]); }
      refit(Object.keys(fit));
    } catch (e) { console.warn('plants', f, e); }
  }));
}
