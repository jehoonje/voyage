// pack.mjs for the plants kept at their own quality (jehoon, Dec 31: "화질 질감 그대로"): the pictures whole, as WebP (three
// reads it; q 92, the relief q 90), nothing palette-reduced; the shapes meshopt, their colours left as floats.
import fs from 'fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(process.argv[2]), mats = doc.getRoot().listMaterials();
for (const t of doc.getRoot().listTextures()) {
  const relief = mats.some((m) => m.getNormalTexture() === t);
  // the game's leaf shader (vegetation.js foliage) takes a leaf's picture as darkened by its own alpha and divides it out
  // again: with plain colours round the edges every leaf had a pale rim. Leaves only (`leaf`, `crown`), if asked for
  let pic = sharp(Buffer.from(t.getImage()));
  if (process.argv[4] === 'rims' && mats.some((m) => m.getBaseColorTexture() === t && m.getAlphaMode() !== 'OPAQUE')) {
    const { data, info } = await pic.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) for (let j = 0; j < 3; j++) data[i + j] = Math.round(data[i + j] * data[i + 3] / 255);
    pic = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }); console.log('rims', t.getName(), info.width);
  }
  t.setImage(new Uint8Array(await pic.webp({ quality: relief ? 90 : 92, alphaQuality: 100, exact: true, effort: 6 }).toBuffer())).setMimeType('image/webp');
}
doc.createExtension(EXTTextureWebP).setRequired(true);
await doc.transform(dedup(), prune({ keepAttributes: true }), weld(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^NORMAL$/ }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(process.argv[3], doc);
console.log(process.argv[3].split('/').pop(), fs.statSync(process.argv[3]).size);
