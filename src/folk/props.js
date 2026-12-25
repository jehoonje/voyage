// The few things the people of the land have about them: a folding chair, a basket of beans, an unfolded map, a wooden
// megaphone, field glasses, a stack of logs, a picnic. A handful of plain shapes each, merged into one mesh with its
// colours in the vertices, all drawn with one material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let MAT = null;
const mat = () => (MAT || (MAT = new THREE.MeshLambertMaterial({ vertexColors: true })));
const col = new THREE.Color();
/** a shape in a colour, moved and turned: [geometry, colour, x, y, z, rx, ry, rz] */
function put([g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); col.setHex(c);
  const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), rod = (r, l, n = 6) => new THREE.CylinderGeometry(r, r, l, n), ball = (r) => new THREE.SphereGeometry(r, 8, 6);
const WOOD = 0x8a5a32, DARK = 0x5c3f24;

/** a folding chair: crossed legs, a cloth seat and back (its seat 0.4 m up, its front toward +z) */
const chair = (x = 0, z = 0, ry = 0, cloth = 0xc4622c) => {
  const c = Math.cos(ry), s = Math.sin(ry), at = (g, k, X, Y, Z, rx = 0, rz = 0) => { const p = put([g, k, 0, 0, 0, rx, 0, rz]); p.translate(X, Y, Z); p.rotateY(ry); p.translate(x, 0, z); return p; };
  void c; void s;
  const out = [];
  for (const sx of [-0.2, 0.2]) out.push(at(rod(0.013, 0.98), WOOD, sx, 0.42, -0.06, -0.42), at(rod(0.013, 0.56), WOOD, sx * 0.9, 0.21, 0.02, 0.72));
  out.push(at(box(0.4, 0.022, 0.38), cloth, 0, 0.395, 0.01), at(box(0.4, 0.24, 0.018), cloth, 0, 0.7, -0.19, -0.3), at(rod(0.011, 0.4), DARK, 0, 0.06, 0.2, 0, Math.PI / 2), at(rod(0.011, 0.4), DARK, 0, 0.05, -0.2, 0, Math.PI / 2));
  return out;
};
const MAKE = {
  chair: () => chair(),
  chairBy: () => chair(0.72, 0.05, 0),
  chairs3: () => [...chair(-0.52, 0), ...chair(0.52, 0), ...chair(1.62, 0.12, -0.22, 0x5a7a46)],
  basket: () => [put([new THREE.CylinderGeometry(0.15, 0.11, 0.085, 12, 1), 0xb58a4e]), put([new THREE.TorusGeometry(0.15, 0.012, 5, 14), 0x8a6432, 0, 0.042, 0, Math.PI / 2]), ...Array.from({ length: 9 }, (_, i) => put([ball(0.024), i % 3 ? 0x7f9a44 : 0xd8c48a, Math.sin(i * 2.4) * 0.085 * Math.sqrt(i / 9), 0.048, Math.cos(i * 2.4) * 0.085 * Math.sqrt(i / 9)]))],
  lamp: () => [put([rod(0.045, 0.03, 10), 0x6a5a3a, 0, 0]), put([ball(0.04), 0xc98f35, 0, 0.035]), put([rod(0.028, 0.07, 10), 0xffe0a0, 0, 0.09]), put([new THREE.ConeGeometry(0.012, 0.035, 6), 0xff9a3a, 0, 0.1])],
  megaphone: () => [put([new THREE.CylinderGeometry(0.03, 0.105, 0.3, 12, 1, true), 0xb07a42, 0, 0, 0.15, -Math.PI / 2]), put([new THREE.CylinderGeometry(0.0285, 0.1, 0.299, 12, 1, true).scale(-1, 1, 1), 0x6a4426, 0, 0, 0.15, -Math.PI / 2]), put([new THREE.TorusGeometry(0.105, 0.008, 5, 14), DARK, 0, 0, 0.3])],
  glass: () => [-1, 1].flatMap((s) => [put([rod(0.028, 0.11, 10), 0x23282c, s * 0.034, 0, 0, Math.PI / 2]), put([rod(0.031, 0.02, 10), 0x3c4348, s * 0.034, 0, 0.055, Math.PI / 2])]).concat(put([box(0.03, 0.02, 0.05), 0x3c4348])),
  map: () => [put([box(0.42, 0.004, 0.3), 0xeadfc0]), put([box(0.012, 0.002, 0.3), 0xc9b98f, -0.07, 0.003]), put([box(0.012, 0.002, 0.3), 0xc9b98f, 0.07, 0.003]), put([box(0.02, 0.002, 0.18), 0x4a86a8, -0.02, 0.0035, 0.06, 0, 0.5]), put([box(0.02, 0.002, 0.13), 0x4a86a8, -0.09, 0.0035, -0.06, 0, -0.4]), put([ball(0.012), 0xc84a4a, 0.12, 0.003, -0.07])],
  logs: () => { const out = []; for (const [i, [x, y]] of [[0, 0.11], [0.23, 0.11], [0.46, 0.11], [0.115, 0.31], [0.345, 0.31], [0.23, 0.51]].entries()) out.push(put([rod(0.112, 0.9, 9), i % 2 ? 0x6f4a2a : 0x7d5633, -1.45 + x, y, 0.1, Math.PI / 2]), put([rod(0.092, 0.905, 9), 0xd9b27e, -1.45 + x, y, 0.1, Math.PI / 2]));
    out.push(put([rod(0.2, 0.4, 10), 0x6a4426, 0.05, 0.2, 0.75]), put([rod(0.17, 0.405, 10), 0xd0a870, 0.05, 0.2, 0.75]), put([rod(0.075, 0.3, 8), 0x7d5633, 0.05, 0.55, 0.75]), put([box(0.05, 0.3, 0.12), 0xd9b27e, 0.42, 0.03, 0.95, 0, 0.4, Math.PI / 2])); return out; },
  picnic: () => [put([box(1.5, 0.012, 1.5), 0xd8d2c0, 0, 0.012]), ...[-0.5, 0, 0.5].map((x) => put([box(0.13, 0.004, 1.5), 0xb8483e, x, 0.02])), ...[-0.5, 0, 0.5].map((z) => put([box(1.5, 0.004, 0.13), 0xc4675c, 0, 0.0215, z])),
    put([box(0.42, 0.006, 0.6), 0xeadfc0, -0.21, 0.028, 0, 0, 0.02]), put([box(0.42, 0.006, 0.6), 0xe6d9b4, 0.215, 0.028, 0.01, 0, -0.02]), put([box(0.8, 0.003, 0.035), 0x4a86a8, 0, 0.034, 0.03, 0, 0.12]),
    put([new THREE.CylinderGeometry(0.13, 0.1, 0.12, 12), 0xb58a4e, 0.5, 0.08, -0.45]), put([ball(0.05), 0xc84a4a, 0.47, 0.16, -0.45]), put([ball(0.05), 0xd8a040, 0.55, 0.155, -0.42]), put([rod(0.035, 0.18, 8), 0x6fa8a0, -0.52, 0.11, 0.48])],
  flag: () => [put([rod(0.028, 2.6, 7), 0xe8e4da, 0, 1.3]), put([box(0.75, 0.42, 0.02), 0xc8f040, 0.39, 2.34]), put([box(0.25, 0.14, 0.024), 0x1c1e20, 0.14, 2.48]), put([box(0.25, 0.14, 0.024), 0x1c1e20, 0.64, 2.48]), put([box(0.25, 0.14, 0.024), 0x1c1e20, 0.39, 2.34])],
};
const GEO = {};
/** one of them, as a mesh (its geometry shared) */
export function makeProp(kind) {
  const g = GEO[kind] || (GEO[kind] = mergeGeometries(MAKE[kind]()));
  if (!GEO[kind].attributes.normal) GEO[kind].computeVertexNormals();
  const m = new THREE.Mesh(g, mat()); m.castShadow = true; m.receiveShadow = true; m.name = 'folk:' + kind; return m;
}
/** how a thing is held: where from the hand bone's own space, or between the two hands */
export const HELD = {
  basket: { hand: 'L', at: [0.02, 0.02, 0.1] }, lamp: { hand: 'L', at: [0, 0.05, 0.02] }, megaphone: { hand: 'R', at: [-0.075, 0.03, -0.01], pitch: -0.12 }, glass: { both: true, one: true, eyes: [0, 0.145, 0.19], at: [0, 0.02, 0.06] }, map: { both: true, at: [0, 0.02, 0.13], pitch: 0.7, flip: true },
};
export const KINDS = Object.keys(MAKE);
