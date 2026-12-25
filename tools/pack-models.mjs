// Packs the models glb.js loads (MODEL_FILES) smaller for the web: duplicate data merged, unused bits dropped
// (normal and roughness maps the game's matte shading never reads), vertex data quantized and meshopt-compressed
// (glb.js unpacks it with MeshoptDecoder). Positions stay full floats, so every part keeps its own pivot and place
// (wheels, oars, seats); normals, UVs and colours are quantized. Shapes and colours stay as they were.
//
// Left as they are: treehouse.glb (it wears the forest's own wind shaders, which read raw vertex positions), and the
// files other modules load and reshape themselves (animals, autumn, winter, RobotExpressive).
//
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
//   node tools/pack-models.mjs            (rewrites public/assets/models/*.glb in place; already packed ones are skipped)
import fs from 'fs';
import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = fs.readFileSync(path.join(ROOT, 'src/glb.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'src/museum.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'src/houseKinds.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'src/cabinFiles.js'), 'utf8'); // (the museum fetches its own)
const files = [...src.matchAll(/'(assets\/models\/[\w/-]+\.glb)'/g)].map((m) => m[1]).filter((f) => !/treehouse/.test(f));

await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
let before = 0, after = 0;
for (const rel of [...new Set(files)]) {
  const file = path.join(ROOT, 'public', rel), was = fs.statSync(file).size;
  const doc = await io.read(file);
  if (doc.getRoot().listExtensionsUsed().some((e) => e instanceof EXTMeshoptCompression)) { console.log('packed already', rel); continue; }
  // the game's Lambert shading keeps only the colour (and glow) map: the rest are dead weight
  for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); }
  // (not functions' meshopt(): that quantizes positions too, which moves every part's pivot into its node)
  await doc.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(?!POSITION$)/, patternTargets: /^(?!POSITION$)/ }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(file, doc);
  const now = fs.statSync(file).size; before += was; after += now;
  console.log(rel, Math.round(was / 1024) + ' KB →', Math.round(now / 1024) + ' KB');
}
console.log('total', (before / 1048576).toFixed(2), 'MB →', (after / 1048576).toFixed(2), 'MB');
