// Builds the sea's two model files from the scanned animals and corals of forbiddenlink/ocean-simulator
// (public/models there; credits in public/assets/LICENSES.md): public/assets/models/sea-life.glb (every animal,
// one named node each) and sea-reef.glb (the corals and sponges). Each scan is thinned to a light mesh, its
// textures shrunk (and the normal / roughness maps the game's matte shading never reads dropped), then the lot is
// quantized and meshopt-packed like the rest of the game's models (glb.js unpacks it).
//
// The scans come prepared by the simulator: an animal's nose at -X, its back up +Y; a coral up +Y, its base at
// y = 0. seaLife.js / seaFlora.js size them.
//
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp
//   node tools/sea-models.mjs ../ocean-simulator/public/models
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, weld, textureCompress, mergeDocuments, flatten, join, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const SRC = path.resolve(process.argv[2] || '../ocean-simulator/public/models');
const OUT = process.env.OUT || path.resolve(path.dirname(new URL(import.meta.url).pathname), '../public/assets/models');

/** key → [file, vertex budget, texture px] */
const LIFE = {
  shark: ['shark.glb', 5000, 512], dolphin: ['dolphin.glb', 4000, 512], ray: ['ray.glb', 4000, 512],
  turtle: ['turtle.glb', 4500, 512], whale: ['whale.glb', 3500, 512],
  octopus: ['critters/octopus.glb', 3500, 256], squid: ['critters/squid.glb', 3000, 256], seahorse: ['critters/seahorse.glb', 2000, 256],
  moray: ['critters/moray.glb', 3000, 256], lobster: ['critters/lobster.glb', 3500, 256], hermitcrab: ['critters/hermitcrab.glb', 3000, 256],
  cuttlefish: ['critters/cuttlefish.glb', 2500, 256], pufferfish: ['critters/balloonfish.glb', 2500, 256], cowfish: ['critters/cowfish.glb', 1800, 256],
  nudibranch: ['critters/nudibranch.glb', 1800, 256], seacucumber: ['critters/seacucumber.glb', 1800, 256], nautilus: ['critters/nautilus.glb', 2000, 256],
  parrotfish: ['fish/parrotfish.glb', 1200, 256], wrasse: ['fish/wrasse.glb', 1200, 256], angelfish: ['fish/angelfish.glb', 1200, 256], grouper: ['fish/grouper.glb', 1400, 256],
};
const REEF = {
  brainRose: ['reef/brain_rose.glb', 5000, 512], brainPlatygyra: ['reef/brain_platygyra.glb', 6000, 512], staghorn: ['reef/staghorn.glb', 6000, 512],
  elkhorn: ['reef/elkhorn.glb', 6000, 512], organPipe: ['reef/organpipe.glb', 5000, 512], barrelSponge: ['reef/barrel_sponge.glb', 6000, 512],
  tubeSponge: ['reef/tube_sponge.glb', 5000, 512], tridacna: ['reef/tridacna.glb', 4000, 512], pocillopora: ['reef/pocillopora.glb', 6000, 512],
};

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const verts = (doc) => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + p.getAttribute('POSITION').getCount(), 0), 0);

/** fewer triangles, across the scans' texture seams too (meshopt's Permissive: a little stretch in the texture
 *  where a seam folds, unseen at the size these swim) */
function thin(doc, ratio) {
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const idx = p.getIndices(), pos = p.getAttribute('POSITION');
    if (!idx || !pos) continue;
    const ia = Uint32Array.from(idx.getArray()), pa = Float32Array.from(pos.getArray());
    const target = Math.min(ia.length, Math.max(300, Math.floor(ia.length * ratio / 3) * 3));
    if (target >= ia.length) continue;
    const [out] = MeshoptSimplifier.simplify(ia, pa, 3, target, 0.05, ['Permissive', 'Prune']);
    idx.setArray(new Uint32Array(out));
    compactPrimitive(p);
  }
}

async function one(key, [file, budget, px]) {
  const doc = await io.read(path.join(SRC, file));
  for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); m.setEmissiveTexture(null); }
  await doc.transform(prune(), dedup(), flatten(), join(), weld());
  const v0 = verts(doc);
  if (v0 > budget) thin(doc, budget / v0);
  await doc.transform(textureCompress({ encoder: sharp, resize: [px, px], quality: 78 }), prune());
  // one node per animal, named for it (the scene's own nodes underneath)
  const root = doc.getRoot(), scene = root.listScenes()[0];
  const holder = doc.createNode(key);
  for (const n of scene.listChildren()) { scene.removeChild(n); holder.addChild(n); }
  scene.addChild(holder);
  console.log(key.padEnd(15), v0, '→', verts(doc), 'verts');
  return doc;
}

async function pack(table, name) {
  const out = new Document();
  out.createBuffer();
  const scene = out.createScene('sea');
  out.getRoot().setDefaultScene(scene);
  for (const [key, spec] of Object.entries(table)) {
    const doc = await one(key, spec);
    const map = mergeDocuments(out, doc);
    for (const s of doc.getRoot().listScenes()) {
      const ms = map.get(s);
      for (const n of ms.listChildren()) { ms.removeChild(n); scene.addChild(n); }
      ms.dispose();
    }
  }
  // the merge brings a buffer per file: one is enough
  const [buf, ...rest] = out.getRoot().listBuffers();
  for (const b of rest) { for (const a of out.getRoot().listAccessors()) if (a.getBuffer() === b) a.setBuffer(buf); b.dispose(); }
  await out.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(?!POSITION$)/, patternTargets: /^(?!POSITION$)/ }));
  out.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const file = path.join(OUT, name);
  await io.write(file, out);
  console.log(name, Math.round(fs.statSync(file).size / 1024), 'KB');
}

await pack(LIFE, 'sea-life.glb');
await pack(REEF, 'sea-reef.glb');
