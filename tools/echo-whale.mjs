// The memory sea's whale (whales.js): the humpback out of sea-life.glb, its shape alone (no skin, no picture), made
// one unit long nose to tail, centred, nose at -X, back up +Y, quantized and meshopt-packed.
//
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
//   node tools/echo-whale.mjs public/assets/models/sea-life.glb public/assets/models/echo-whale.glb
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { quantize, reorder, prune, weld, dedup } from '@gltf-transform/functions';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const src = await io.read(process.argv[2]);
const w = src.getRoot().listNodes().find((n) => n.getName() === 'whale');
let mesh, node; w.traverse((n) => { if (n.getMesh()) { mesh = n.getMesh(); node = n; } });
const p = mesh.listPrimitives()[0], m = node.getWorldMatrix(), P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), I = p.getIndices();
const n = P.getCount(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), v = [];
let lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
for (let i = 0; i < n; i++) {
  P.getElement(i, v); const q = [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]);
  q.forEach((c, r) => { pos[i * 3 + r] = c; lo[r] = Math.min(lo[r], c); hi[r] = Math.max(hi[r], c); });
  N.getElement(i, v); const o = [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2]), l = Math.hypot(...o) || 1; o.forEach((c, r) => { nor[i * 3 + r] = c / l; });
}
const L = hi[0] - lo[0], c = lo.map((a, r) => (a + hi[r]) / 2); // nose at -X, back up +Y: centred, one unit long
for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) pos[i * 3 + r] = (pos[i * 3 + r] - c[r]) / L;
const d = new Document(), b = d.createBuffer();
const idx = new Uint16Array(I.getCount()); for (let i = 0; i < idx.length; i++) idx[i] = I.getScalar(i);
const prim = d.createPrimitive().setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(pos).setBuffer(b)).setAttribute('NORMAL', d.createAccessor().setType('VEC3').setArray(nor).setBuffer(b)).setIndices(d.createAccessor().setType('SCALAR').setArray(idx).setBuffer(b));
const nd = d.createNode('echo_whale').setMesh(d.createMesh('echo_whale').addPrimitive(prim)); d.createScene().addChild(nd);
await d.transform(weld(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 13, quantizeNormal: 8 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(process.argv[3], d);
console.log('size', L, lo, hi, 'verts', n);
