import fs from 'fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { dedup, prune, quantize, reorder, textureCompress } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
await MeshoptDecoder.ready; await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(process.argv[2])
// bark maps go JPEG (no alpha); leaf maps stay PNG (their cut-out is the alpha), palette-reduced
for (const t of doc.getRoot().listTextures()) {
  const used = doc.getRoot().listMaterials().find(m => m.getBaseColorTexture() === t)
  const leaf = used && /_leaf$/.test(used.getName())
  const img = sharp(Buffer.from(t.getImage()))
  if (leaf) { t.setImage(await img.png({ palette: true, quality: 90, compressionLevel: 9 }).toBuffer()); t.setMimeType('image/png') }
  else { t.setImage(await img.removeAlpha().jpeg({ quality: 82 }).toBuffer()); t.setMimeType('image/jpeg') }
}
await doc.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(?!POSITION$)/, patternTargets: /^(?!POSITION$)/ }))
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
await io.write(process.argv[3], doc)
console.log(fs.statSync(process.argv[3]).size)
