// The sea's packed animals and fish, read in node (their pictures left out): for the tests.
import { readFileSync } from 'fs';
globalThis.self ??= globalThis;
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
export const fileOf = (name) => readFileSync(new URL(`../../public/assets/models/${name}.glb`, import.meta.url));
export async function readGlb(name) {
  const b = fileOf(name), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  for (const m of J.materials) { delete m.extensions; delete m.normalTexture; delete m.emissiveTexture; delete m.occlusionTexture; if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; } }
  delete J.images; delete J.textures; delete J.samplers;
  let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
  const h = Buffer.alloc(20), k = Buffer.alloc(8); h.writeUInt32LE(0x46546C67); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + bin.length, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4E4F534A, 16); k.writeUInt32LE(bin.length); k.writeUInt32LE(0x004E4942, 4);
  const o = Buffer.concat([h, js, k, bin]);
  return new Promise((r, j) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(o.buffer.slice(o.byteOffset, o.byteOffset + o.byteLength), '', r, j));
}
/** as createSeaModels() hands them out, all there at once; and the fish taken in (seaFish.js) */
export async function seaModels() {
  const M = await import('../../src/seaModels.js'), F = await import('../../src/seaFish.js'), got = new Map();
  for (const [file, keys, scan] of [['sea-animals', M.ANIMAL_KEYS, false], ['sea-life', M.LIFE_KEYS, true]]) { const g = await readGlb(file); for (const k of keys) { const n = g.scene.getObjectByName(k), b = n && (scan ? M.bake(n, 'animal') : M.sculpted(n)); if (b) got.set(k, b); } }
  F.takeFish((await readGlb('sea-fish')).scene);
  return { want() {}, ready: true, has: (k) => got.has(k), get: (k) => got.get(k) || null, whenReady: (f) => f() };
}
