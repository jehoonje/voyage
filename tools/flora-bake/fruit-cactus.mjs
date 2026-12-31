// The organ pipe cactus one picks fruit from (biomeProps.js cactusfruit), out of bake-node.mjs's baked one: its own
// picture and relief, and red fruit set on its tips (coloured on the picture's plain white strip). pack-fine.mjs packs it.
//   node fruit-cactus.mjs raw.glb out.glb        (raw.glb: [{ "name": "pipe", "species": "Organ Pipe Cactus", "seed": 7, "factor": 0.07, "h": 1.15, "normal": 256, "spines": 0.3 }])
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const src = await io.read(process.argv[2]), prim = src.getRoot().listMeshes()[0].listPrimitives()[0];
const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0'), C = prim.getAttribute('COLOR_0'), n = P.getCount(), pos = [], nor = [], col = [], uv = [], idx = [...prim.getIndices().getArray()], v = [];
for (let i = 0; i < n; i++) {
  P.getElement(i, v); pos.push(...v.slice(0, 3)); N.getElement(i, v); nor.push(...v.slice(0, 3)); U.getElement(i, v);
  uv.push(v[0], v[1]); if (C) C.getElement(i, v); else v.fill(1);
  for (let k = 0; k < 3; k++) col.push(Math.max(0, v[k]) ** (1 / 2.2) * 1.15); // (the game's pictures are read as painted, so its corners too)
}
// the tips: the highest corner of each stem
const tips = []; const order = [...Array(n).keys()].sort((a, b) => pos[b * 3 + 1] - pos[a * 3 + 1]), H = pos[order[0] * 3 + 1];
for (const i of order) { const [x, y, z] = pos.slice(i * 3, i * 3 + 3); if (y < H * 0.4) break; if (tips.every((t) => Math.hypot(t[0] - x, t[2] - z) > H * 0.1)) tips.push([x, y, z]); }
const ball = (cx, cy, cz, r, c) => { const b = pos.length / 3, S = 7, R = 5; for (let j = 0; j <= R; j++) for (let i = 0; i <= S; i++) { const a = (i / S) * 2 * Math.PI, e = (j / R) * Math.PI, d = [Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)]; pos.push(cx + d[0] * r, cy + d[1] * r * 1.25, cz + d[2] * r); nor.push(...d); uv.push(0.5, 0.94); const l = 0.8 + 0.25 * d[1]; col.push(...c.map((q) => Math.min(1, q * l))); }
  for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const p = b + j * (S + 1) + i; idx.push(p, p + 1, p + S + 1, p + 1, p + S + 2, p + S + 1); } };
tips.forEach(([x, y, z], i) => { for (let k = 0; k < (i % 2 ? 1 : 2); k++) { const a = i * 2.4 + k * 2.9; ball(x + Math.cos(a) * 0.045, y - 0.012 - k * 0.05, z + Math.sin(a) * 0.045, 0.04 - k * 0.005, k ? [0.82, 0.2, 0.3] : [0.9, 0.24, 0.32]); } });
const doc = new Document(), buf = doc.createBuffer(), A = (a, t, T) => doc.createAccessor().setType(t).setArray(T.from(a)).setBuffer(buf);
const own = prim.getMaterial(), pic = (t) => doc.createTexture('pic').setImage(t.getImage()).setMimeType(t.getMimeType());
const skin = doc.createMaterial('cactus_vc').setMetallicFactor(0).setDoubleSided(true).setBaseColorTexture(pic(own.getBaseColorTexture())); if (own.getNormalTexture()) skin.setNormalTexture(pic(own.getNormalTexture())).setNormalScale(own.getNormalScale());
const p2 = doc.createPrimitive().setAttribute('POSITION', A(pos, 'VEC3', Float32Array)).setAttribute('NORMAL', A(nor, 'VEC3', Float32Array)).setAttribute('COLOR_0', A(col, 'VEC3', Float32Array)).setAttribute('TEXCOORD_0', A(uv, 'VEC2', Float32Array)).setIndices(A(idx, 'SCALAR', Uint16Array)).setMaterial(skin);
doc.createScene().addChild(doc.createNode('fruit-cactus').setMesh(doc.createMesh('fruit-cactus').addPrimitive(p2)));
await io.write(process.argv[3], doc); console.log('tips', tips.length, 'tris', idx.length / 3);
