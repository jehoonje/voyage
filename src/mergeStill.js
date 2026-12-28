// Pieces that never move drawn together (mines.js, museum.js). A building or a knoll put together from many parts
// was drawn part by part, one draw each, all of them whenever it was in sight: from the beach six mines on the hills
// were close to 300 draws a frame, the museum 187 (jehoon's phone, Dec 28). Once it is whole, the parts that never
// move are put together, one mesh for each kind of material: the same surfaces where they stood, in a few draws.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* Copies of a model that were each given their own (equal) material, weathered to the same tone, count as one kind.
   What is in keep (and under it) stays apart, and so does anything hidden, skinned, instanced or mirrored. Returns how
   many parts went into the merged meshes. */
// (a shader patch by the very function, not its text: two patches alike in text can hold different values)
const FN = new WeakMap(); let fnN = 0;
const fnId = (f) => (typeof f === 'function' ? (FN.get(f) || (FN.set(f, ++fnN), fnN)) : 0);
const matKey = (m) => [m.type, m.name, m.color && m.color.getHexString(), m.emissive && m.emissive.getHexString(), m.map && m.map.uuid,
  m.normalMap && m.normalMap.uuid, m.roughnessMap && m.roughnessMap.uuid, m.transparent, m.opacity, m.side, m.vertexColors, m.alphaTest, m.depthWrite,
  m.depthTest, m.blending, m.roughness, m.metalness, m.flatShading, m.fog, fnId(m.onBeforeCompile), m.customProgramCacheKey()].join('|');
export function mergeStill(g, keep = new Set()) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), m4 = new THREE.Matrix4(), kinds = new Map();
  g.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.isPoints || Array.isArray(o.material) || o.material.transparent) return; // (see-through parts keep their own order of drawing)
    for (let p = o; p && p !== g; p = p.parent) if (keep.has(p) || !p.visible) return;
    const geo = o.geometry;
    if (geo.morphAttributes && Object.keys(geo.morphAttributes).length) return;
    if (o.matrixWorld.determinant() <= 0) return; // (a mirrored piece: its faces would turn inside out)
    const attrs = Object.keys(geo.attributes).sort().map((n) => n + geo.attributes[n].itemSize + geo.attributes[n].array.constructor.name + geo.attributes[n].normalized).join(',');
    const k = matKey(o.material) + '#' + attrs + '#' + !!geo.index + '#' + o.castShadow + o.receiveShadow + o.renderOrder + o.layers.mask + (o.customDepthMaterial ? o.customDepthMaterial.uuid : '');
    (kinds.get(k) || kinds.set(k, []).get(k)).push(o);
  });
  let merged = 0;
  for (const list of kinds.values()) {
    if (list.length < 2) continue;
    const geos = list.map((o) => { const c = new THREE.BufferGeometry(); for (const n in o.geometry.attributes) c.setAttribute(n, o.geometry.attributes[n].clone()); if (o.geometry.index) c.setIndex(o.geometry.index.clone()); return c.applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld)); });
    let one = null;
    try { one = mergeGeometries(geos, false); } catch { one = null; }
    for (const c of geos) c.dispose();
    if (!one) continue; // (pieces that can't be put together stay as they were)
    const a = list[0], mesh = new THREE.Mesh(one, a.material);
    mesh.castShadow = a.castShadow; mesh.receiveShadow = a.receiveShadow; mesh.renderOrder = a.renderOrder; mesh.layers.mask = a.layers.mask;
    if (a.customDepthMaterial) mesh.customDepthMaterial = a.customDepthMaterial;
    mesh.userData.merged = true; mesh.name = 'still parts';
    for (const o of list) o.removeFromParent();
    g.add(mesh); merged += list.length;
  }
  return merged;
}
