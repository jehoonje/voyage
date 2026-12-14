// The plazas' Christmas party (seasons.js xmasParty): pieces from Kenney's Holiday Kit (CC0, kenney.nl; on
// opengameart.org as "Holiday Kit"), packed for the web the way tools/pack-models.mjs packs the rest — duplicate data
// merged, vertex data quantized, meshopt-compressed (glb.js unpacks it), the kit's one small colour map embedded.
//
//   curl -L https://opengameart.org/sites/default/files/kenney_holiday-kit.zip -o kit.zip && unzip kit.zip -d kit
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
//   node tools/xmas-assets.mjs "kit/Models/GLB format"      (writes public/assets/models/xmas/<name>.glb)
import fs from 'fs';
import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

export const XMAS_PIECES = ['reindeer', 'sled-long', 'present-a-cube', 'present-a-rectangle', 'present-a-round', 'present-b-cube', 'present-b-round',
  'candy-cane-red', 'candy-cane-green', 'lantern', 'nutcracker', 'gingerbread-man', 'gingerbread-woman', 'bench'];
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const FROM = process.argv[2];
if (!FROM) { console.log('usage: node tools/xmas-assets.mjs <the kit\'s "Models/GLB format" folder>'); process.exit(1); }
const OUT = path.join(ROOT, 'public/assets/models/xmas');
fs.mkdirSync(OUT, { recursive: true });
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
let total = 0;
for (const name of XMAS_PIECES) {
  const doc = await io.read(path.join(FROM, name + '.glb'));
  for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); }
  await doc.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(NORMAL|TEXCOORD|COLOR)/ }));
  doc.createExtension(EXTMeshopt()).setRequired(true).setEncoderOptions({ method: 'quantize' });
  const file = path.join(OUT, name + '.glb');
  await io.write(file, doc);
  total += fs.statSync(file).size;
  console.log(name, Math.round(fs.statSync(file).size / 1024) + ' KB');
}
console.log('all', Math.round(total / 1024) + ' KB');
function EXTMeshopt() { return ALL_EXTENSIONS.find((E) => E.EXTENSION_NAME === 'EXT_meshopt_compression'); }
