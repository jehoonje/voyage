// The same bake as bake.html, without a browser: TreeGen Studio (github.com/SamG-Coder/ProcThreeTree, MIT) run in
// node with node-canvas standing in for the page's canvas, each plant reduced (createMeshLOD), its maps shrunk, and
// written straight to a .glb (a small writer here: positions, normals, uvs, vertex colours, a bark and a leaf
// material, the maps as PNG). Used for desert-flora.glb:
//
//   git clone https://github.com/SamG-Coder/ProcThreeTree ptt        # its only dependency is three: link the game's
//   mkdir -p ptt/node_modules && ln -s "$PWD/node_modules/three" ptt/node_modules/three
//   CANVAS=/path/to/node_modules/canvas PTT=ptt node tools/flora-bake/bake-node.mjs tools/flora-bake/desert.json public/assets/models/desert-flora.glb
//
// Parts are named <kind>_bark / <kind>_leaf, as wonderFlora.js reads them.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const { createCanvas, Image, ImageData } = require(process.env.CANVAS || 'canvas');
globalThis.document = { createElement: (t) => (t === 'canvas' ? createCanvas(1, 1) : {}), createElementNS: () => createCanvas(1, 1) };
Object.assign(globalThis, { ImageData, Image, HTMLCanvasElement: createCanvas(1, 1).constructor, self: globalThis, window: globalThis });
const PTT = path.resolve(process.env.PTT || 'ptt');
const T = await import(path.join(PTT, 'node_modules/three/build/three.module.js'));
const { createTree, createMeshLOD } = await import(path.join(PTT, 'src/index.js'));

/** a map (DataTexture or canvas) drawn small: PNG (a leaf's cut-out is its alpha) or JPEG */
function shrink(map, size, png, invert = false) {
  const img = map.image;
  let c = img;
  if (!(img && img.getContext)) {
    c = createCanvas(img.width, img.height);
    const d = img.data, out = c.getContext('2d').createImageData(img.width, img.height);
    if (d.length === img.width * img.height * 4) for (let i = 0; i < d.length; i++) out.data[i] = d[i] <= 1 && !(d instanceof Uint8Array || d instanceof Uint8ClampedArray) ? d[i] * 255 : d[i];
    else for (let i = 0; i < img.width * img.height; i++) { out.data[i * 4] = d[i * 3]; out.data[i * 4 + 1] = d[i * 3 + 1]; out.data[i * 4 + 2] = d[i * 3 + 2]; out.data[i * 4 + 3] = 255; }
    c.getContext('2d').putImageData(out, 0, 0);
  }
  const o = createCanvas(size, size), g = o.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, size, size);
  if (invert) { const im = g.getImageData(0, 0, size, size); for (let i = 1; i < im.data.length; i += 4) im.data[i] = 255 - im.data[i]; g.putImageData(im, 0, 0); }
  return png ? o.toBuffer('image/png') : o.toBuffer('image/jpeg', { quality: 0.94 });
}

const list = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const gl = { asset: { version: '2.0', generator: 'voyage flora-bake (node)' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], textures: [], images: [], samplers: [{ wrapS: 10497, wrapT: 10497 }], accessors: [], bufferViews: [], buffers: [] };
const chunks = []; let off = 0;
const view = (buf, target) => { const pad = (4 - (buf.length % 4)) % 4; chunks.push(buf, Buffer.alloc(pad)); gl.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target ? { target } : {}) }); off += buf.length + pad; return gl.bufferViews.length - 1; };
const acc = (arr, type, comp, minmax) => { const bv = view(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), comp === 5125 || comp === 5123 ? 34963 : 34962); const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type]; const a = { bufferView: bv, componentType: comp, count: arr.length / n, type }; if (minmax) { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < arr.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], arr[i + k]); mx[k] = Math.max(mx[k], arr[i + k]); } a.min = mn; a.max = mx; } gl.accessors.push(a); return gl.accessors.length - 1; };

/** a VEC3 of bytes, normalized, laid four bytes to a vertex */
const packed = (arr, comp, count) => { const bv = view(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), 34962); gl.bufferViews[bv].byteStride = 4; gl.accessors.push({ bufferView: bv, componentType: comp, normalized: true, count, type: 'VEC3' }); return gl.accessors.length - 1; };
gl.extensionsUsed = ['KHR_mesh_quantization']; gl.extensionsRequired = ['KHR_mesh_quantization'];

for (const it of list) {
  const t = createTree({ species: it.species, seed: it.seed ?? 7, ...(it.opts || {}) });
  const m = it.factor && it.factor < 1 ? createMeshLOD(t, it.factor) : t;
  const box = new T.Box3().setFromObject(m), y0 = box.min.y;
  let tris = 0; const S = it.h ? it.h / (box.max.y - y0) : 1; // (h: how tall it is made, m)
  for (const [i, mesh] of m.children.entries()) {
    const src = mesh.geometry;
    if (!mesh.isMesh || !src.index || !src.index.count) continue;
    const leaf = i === 1, name = it.name + (leaf ? '_leaf' : '_bark');
    const P = src.attributes.position, pos = new Float32Array(P.count * 3);
    for (let k = 0; k < P.count; k++) { pos[k * 3] = P.getX(k) * S; pos[k * 3 + 1] = (P.getY(k) - y0) * S; pos[k * 3 + 2] = P.getZ(k) * S; }
    // normals in a byte each (KHR_mesh_quantization), four to a vertex as a vertex attribute must start on four bytes
    const N = src.attributes.normal, nor = new Int8Array(N.count * 4);
    for (let k = 0; k < N.count; k++) { const v = new T.Vector3(N.getX(k), N.getY(k), N.getZ(k)).normalize(); nor[k * 4] = Math.round(v.x * 127); nor[k * 4 + 1] = Math.round(v.y * 127); nor[k * 4 + 2] = Math.round(v.z * 127); }
    const attrs = { POSITION: acc(pos, 'VEC3', 5126, true), NORMAL: packed(nor, 5120, N.count) };
    const flipV = !!(mesh.material.map && mesh.material.map.flipY); // (a map drawn bottom row first: glTF's start at the top)
    if (src.attributes.uv) { const U = src.attributes.uv, uv = new Float32Array(U.count * 2); for (let k = 0; k < U.count; k++) { uv[k * 2] = U.getX(k); uv[k * 2 + 1] = flipV ? 1 - U.getY(k) : U.getY(k); } attrs.TEXCOORD_0 = acc(uv, 'VEC2', 5126); }
    if (src.attributes.color) { const C = src.attributes.color, c = new Uint8Array(C.count * 4); for (let k = 0; k < C.count; k++) { c[k * 4] = Math.round(Math.min(1, Math.max(0, C.getX(k))) * 255); c[k * 4 + 1] = Math.round(Math.min(1, Math.max(0, C.getY(k))) * 255); c[k * 4 + 2] = Math.round(Math.min(1, Math.max(0, C.getZ(k))) * 255); } attrs.COLOR_0 = packed(c, 5121, C.count); } // (a byte a channel)
    const I = src.index; let idx = P.count > 65535 ? new Uint32Array(I.count) : new Uint16Array(I.count);
    for (let k = 0; k < I.count; k++) idx[k] = I.getX(k);
    if (it.spines < 1) { // a cactus's spines (its smallest loose pieces) thinned to this share, the stems whole
      const up = Array.from({ length: P.count }, (_, k) => k), root = (k) => { while (up[k] !== k) k = up[k] = up[up[k]]; return k; }, at = new Map(), n = new Map();
      for (let k = 0; k < P.count; k++) { const q = [P.getX(k), P.getY(k), P.getZ(k)].map((v) => Math.round(v * 5000)).join(); if (at.has(q)) up[root(k)] = root(at.get(q)); else at.set(q, k); }
      for (let k = 0; k < idx.length; k += 3) { up[root(idx[k])] = root(idx[k + 1]); up[root(idx[k + 1])] = root(idx[k + 2]); }
      for (let k = 0; k < idx.length; k += 3) { const q = root(idx[k]); n.set(q, (n.get(q) || 0) + 1); }
      let c = 0; const keep = new Map([...n].map(([q, m]) => [q, m > 12 || ((c++ * 0.618034) % 1) < it.spines]));
      idx = idx.filter((_, k) => keep.get(root(idx[k - (k % 3)])));
    }
    tris += idx.length / 3;
    const sm = mesh.material, mat = { name, pbrMetallicRoughness: { baseColorFactor: [...(sm.color ? sm.color.toArray() : [1, 1, 1]), 1], metallicFactor: 0, roughnessFactor: 1 }, doubleSided: leaf };
    if (leaf) { mat.alphaMode = 'MASK'; mat.alphaCutoff = 0.5; }
    if (sm.map && sm.map.image && sm.map.image.width > 1) {
      const img = shrink(sm.map, leaf ? (it.leafTex || 256) : (it.barkTex || 128), leaf); // (bark: JPEG, no cut-out to keep)
      gl.images.push({ bufferView: view(img), mimeType: leaf ? 'image/png' : 'image/jpeg' });
      gl.textures.push({ source: gl.images.length - 1, sampler: 0 });
      mat.pbrMetallicRoughness.baseColorTexture = { index: gl.textures.length - 1 };
      if (it.normal && sm.normalMap && sm.normalMap.image.width > 1) { // (its own relief: the furrows of the bark, a cactus's ribs and spine beds)
        gl.images.push({ bufferView: view(shrink(sm.normalMap, it.normal, true, flipV)), mimeType: 'image/png' });
        gl.textures.push({ source: gl.images.length - 1, sampler: 0 }); mat.normalTexture = { index: gl.textures.length - 1, scale: sm.normalScale ? Math.abs(sm.normalScale.x) : 1 };
      }
    }
    gl.materials.push(mat);
    gl.meshes.push({ name, primitives: [{ attributes: attrs, indices: acc(idx, 'SCALAR', P.count > 65535 ? 5125 : 5123), material: gl.materials.length - 1 }] });
    gl.nodes.push({ name, mesh: gl.meshes.length - 1 });
    gl.scenes[0].nodes.push(gl.nodes.length - 1);
  }
  const sz = box.getSize(new T.Vector3()).multiplyScalar(S);
  console.log(JSON.stringify({ name: it.name, tris, size: sz.toArray().map((v) => +v.toFixed(2)) }));
}
const bin = Buffer.concat(chunks); gl.buffers.push({ byteLength: bin.length });
let json = Buffer.from(JSON.stringify(gl)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(process.argv[3], Buffer.concat([head, jh, json, bh, bin]));
console.log('bytes', fs.statSync(process.argv[3]).size);
