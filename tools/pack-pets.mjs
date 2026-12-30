// Packs the pets' bodies for the web (tools/pets.blend.py makes them): as pack-models.mjs does, the bones and their weights kept.
//
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
//   node tools/pack-pets.mjs DIR          (DIR/pet-*.glb → public/assets/models/)
import fs from 'fs';
import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const dir = process.argv[2], out = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../public/assets/models');
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const f of fs.readdirSync(dir).filter((n) => /^pet-\w+\.glb$/.test(n))) {
  const doc = await io.read(path.join(dir, f));
  await doc.transform(dedup(), prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|COLOR_0|WEIGHTS_0)$/, patternTargets: /^$/ }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(path.join(out, f), doc);
  console.log(f, Math.round(fs.statSync(path.join(dir, f)).size / 1024) + ' KB →', Math.round(fs.statSync(path.join(out, f)).size / 1024) + ' KB');
}
