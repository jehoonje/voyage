// A loaded model made of many small pieces drawn as one mesh per material: the same picture for a fraction of the draw
// calls (a treehouse came in as some 730 meshes: 730 draws a frame where a handful do). Static models only: nothing
// in it may move on its own afterwards.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** a copy's attributes as plain floats, every piece with the same four (white where it has no colours, 0,0 where it
 *  has no UVs) so all of one material's pieces merge; placed by matrix */
function flat(src, matrix, fade) {
  const pos = src.attributes.position;
  if (!pos) return null;
  const g = new THREE.BufferGeometry(), n = pos.count;
  for (const [name, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    const a = src.attributes[name], out = new Float32Array(n * k);
    if (a) for (let i = 0; i < n; i++) { out[i * k] = a.getX(i); out[i * k + 1] = a.getY(i); if (k > 2) out[i * k + 2] = a.getZ(i); }
    else if (name === 'color') out.fill(1);
    g.setAttribute(name, new THREE.BufferAttribute(out, k));
  }
  // (bark and leaves in the forest's own materials are drawn by how whole they are, glb.js: without it a tree is not there at all)
  if (fade) { const a = src.attributes.aFade, out = new Float32Array(n); if (a) for (let i = 0; i < n; i++) out[i] = a.getX(i); else out.fill(1); g.setAttribute('aFade', new THREE.BufferAttribute(out, 1)); }
  if (src.index) g.setIndex(Array.from(src.index.array));
  else g.setIndex(Array.from({ length: n }, (_, i) => i));
  if (!src.attributes.normal) g.computeVertexNormals();
  g.applyMatrix4(matrix);
  return g;
}

/** root: a model (its pieces plain meshes). Returns a new group, placed as root was, holding one mesh per material
 *  (and per shadow setting); anything that is not a plain mesh is left out */
export function mergeByMaterial(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m4 = new THREE.Matrix4();
  const byKey = new Map();
  const fading = new Set(); // materials any piece of which carries aFade
  root.traverse((o) => { if (o.isMesh && o.geometry.attributes.aFade) fading.add(o.material); });
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.visible || Array.isArray(o.material)) return;
    const g = flat(o.geometry, m4.multiplyMatrices(inv, o.matrixWorld), fading.has(o.material));
    if (!g) return;
    const key = o.material.uuid + (o.castShadow ? 's' : '') + (o.receiveShadow ? 'r' : '');
    if (!byKey.has(key)) byKey.set(key, { mat: o.material, cast: o.castShadow, receive: o.receiveShadow, depth: o.customDepthMaterial, geos: [] });
    byKey.get(key).geos.push(g);
  });
  const out = new THREE.Group();
  out.position.copy(root.position); out.quaternion.copy(root.quaternion); out.scale.copy(root.scale);
  for (const { mat, cast, receive, depth, geos } of byKey.values()) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast; mesh.receiveShadow = receive; if (depth) mesh.customDepthMaterial = depth; // (leaf-shaped shadows)
    out.add(mesh);
  }
  out.userData.merged = true;
  return out;
}
