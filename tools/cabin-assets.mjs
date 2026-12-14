// The house's furniture (cabin.js CATALOG) from Poly Haven's CC0 models, made light for the web. Three steps:
//
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
//   node tools/cabin-assets.mjs --fetch <dir>      1. each piece's 1k glTF (colour maps only) into <dir>/<id>/
//   python3 tools/cabin.blend.py <dir> <out>       2. restyled in Blender (pip install bpy): <out>/<key>.glb
//   node tools/cabin-assets.mjs --from <out>       3. packed into public/assets/models/cabin/<key>.glb the way
//                                                     tools/pack-models.mjs packs the rest (vertex data quantized,
//                                                     meshopt-compressed; any normal, roughness or AO map dropped:
//                                                     the game's Lambert shading reads only the colour map), and
//                                                     src/cabinFiles.js rewritten to list them
//
// --from also takes Poly Haven's own .glb files named by their id (barrel_stove_1k.glb, barrel_stove.glb). A piece
// not done here keeps the simple model cabin.js builds. Each is drawn scaled to its catalog width, its front toward +z.
import fs from 'fs';
import path from 'path';
import os from 'os';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { CATALOG } from '../src/cabin.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'public/assets/models/cabin');
const fromAt = process.argv.indexOf('--from'), fetchAt = process.argv.indexOf('--fetch');
const FROM = fromAt > 0 ? path.resolve(process.argv[fromAt + 1]) : null;
const FETCH = fetchAt > 0 ? path.resolve(process.argv[fetchAt + 1]) : null;

await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
fs.mkdirSync(OUT, { recursive: true });

async function get(url, as = 'json') {
  const r = await fetch(url, { headers: { 'User-Agent': 'voyage-asset-tool' } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return as === 'json' ? r.json() : Buffer.from(await r.arrayBuffer());
}
const NOT_COLOUR = /_(nor_gl|nor_dx|arm|rough|roughness|ao|metal|metallic|disp|displacement|spec|bump)_/i;
/** one piece's 1k glTF and the files it names, into a folder of its own: the .gltf's path */
async function download(id, into = null, colourOnly = false) {
  const files = await get(`https://api.polyhaven.com/files/${encodeURIComponent(id)}`);
  const g = files.gltf && (files.gltf['1k'] || files.gltf['2k']);
  if (!g || !g.gltf) throw new Error(`${id}: no glTF on Poly Haven`);
  const dir = into ? path.join(into, id) : fs.mkdtempSync(path.join(os.tmpdir(), `ph-${id}-`));
  fs.mkdirSync(dir, { recursive: true });
  const main = path.join(dir, path.basename(new URL(g.gltf.url).pathname));
  fs.writeFileSync(main, await get(g.gltf.url, 'buf'));
  for (const [rel, f] of Object.entries(g.gltf.include || {})) {
    if (colourOnly && NOT_COLOUR.test(rel)) continue;
    const to = path.join(dir, rel);
    if (!to.startsWith(dir + path.sep)) throw new Error(`${id}: odd path ${rel}`);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, await get(f.url, 'buf'));
  }
  return main;
}
function local(id, key) {
  for (const name of [`${key}.glb`, `${id}_1k.glb`, `${id}.glb`, `${id}_1k.gltf`, `${id}.gltf`]) {
    const f = path.join(FROM, name);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

if (FETCH) {
  for (const c of CATALOG.filter((c) => c.src)) {
    try { await download(c.src, FETCH, true); console.log('fetched', c.src); } catch (e) { console.log('failed', c.src, e.message); }
  }
  process.exit(0);
}
const done = {};
for (const c of CATALOG.filter((c) => c.src)) {
  try {
    const src = FROM ? local(c.src, c.key) : await download(c.src);
    if (!src) { console.log('skip', c.key, `(no ${c.src}.glb in ${FROM})`); continue; }
    const doc = await io.read(src);
    for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); }
    await doc.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(?!POSITION$)/, patternTargets: /^(?!POSITION$)/ }));
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    const file = path.join(OUT, `${c.key}.glb`);
    await io.write(file, doc);
    done[c.key] = `assets/models/cabin/${c.key}.glb`;
    console.log(c.key, '←', c.src, Math.round(fs.statSync(file).size / 1024) + ' KB');
  } catch (e) { console.log('failed', c.key, e.message); }
}
// keep what was packed before (a run that could do only some of them)
for (const c of CATALOG) if (!done[c.key] && fs.existsSync(path.join(OUT, `${c.key}.glb`))) done[c.key] = `assets/models/cabin/${c.key}.glb`;
const list = Object.entries(done).map(([k, v]) => `  ${k}: '${v}',`).join('\n');
const head = fs.readFileSync(path.join(ROOT, 'src/cabinFiles.js'), 'utf8').split('export const CABIN_FILES')[0];
fs.writeFileSync(path.join(ROOT, 'src/cabinFiles.js'), `${head}export const CABIN_FILES = {\n${list}${list ? '\n' : ''}};\n`);
console.log(`${Object.keys(done).length} of ${CATALOG.length} pieces from files · src/cabinFiles.js updated`);
