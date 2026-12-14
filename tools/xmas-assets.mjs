// The plazas' Christmas pieces (xmasParty.js), packed for the web the way tools/pack-models.mjs packs the rest —
// duplicate data merged, vertex data quantized, meshopt-compressed (glb.js unpacks it). Two steps:
//
//   python3 tools/xmas.blend.py <downloads> <out>      1. each model made light in Blender (colour maps only, ≤512 px)
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
//   node tools/xmas-assets.mjs <out>                    2. packed into public/assets/models/xmas/<name>.glb
//
// Where they come from (all credited in public/assets/LICENSES.md):
//   gifts, canes, balls   "Game Ready | Free Christmas Gifts / Candy Canes / Tree Balls" by Saritasa (Sketchfab, CC BY 4.0)
//   sleigh                "Santa Claus's Sleigh" by unleasharun (Sketchfab, CC BY 4.0)
//   bench                 "Curved Red Bench" by tkkjee (Sketchfab, CC BY 4.0)
//   light                 "Stylized Street Light" by WillowBoxArt (Sketchfab, CC BY 4.0)
//   ginger                "Gingerbread Man" by Junagara (Fab, free)
import fs from 'fs';
import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

export const XMAS_PIECES = ['gifts', 'canes', 'balls', 'sleigh', 'bench', 'light', 'ginger'];
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const FROM = process.argv[2];
if (!FROM) { console.log('usage: node tools/xmas-assets.mjs <the folder tools/xmas.blend.py wrote>'); process.exit(1); }
const OUT = path.join(ROOT, 'public/assets/models/xmas');
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.glb') && !XMAS_PIECES.includes(f.replace('.glb', ''))) fs.rmSync(path.join(OUT, f)); // (the old set)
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
