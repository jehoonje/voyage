// The big riverside and swamp trees get a lighter make for far off (wonderFlora.js AUTO_LOD, lite.js): their leaf
// cards (found as the triangles sharing vertices) thinned to half and grown, their bark simplified, the same
// attributes; made a kind at a time after the file loads.
//   node tools/flora-lod-test.mjs
globalThis.self = globalThis;
import { readFileSync } from 'fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const { liteCards, liteTrunk } = await import('../src/lite.js');
let failed = 0;
const ok = (name, c, extra = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!c) failed++; };
const tri = (q) => (q.index ? q.index.count : q.attributes.position.count) / 3;
let full = 0, lite = 0, kinds = 0, attrs = true, grown = true;
for (const f of ['wonder-flora', 'swamp-flora', 'desert-flora']) {
  const buf = readFileSync(new URL(`../public/assets/models/${f}.glb`, import.meta.url));
  const gltf = await new Promise((res, rej) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '', res, rej));
  gltf.scene.traverse((o) => {
    if (!o.isMesh || !/^(alderA|alderB|birch|cypressA|cypressB|tupelo|joshua|joshuaB)_/.test(o.name)) return;
    const g = o.geometry, leaf = /_leaf$/.test(o.name), l = leaf ? liteCards(g) : liteTrunk(g);
    full += tri(g); lite += tri(l); kinds++;
    for (const n in g.attributes) if (!l.attributes[n]) attrs = false;
    if (leaf) { g.computeBoundingBox(); l.computeBoundingBox(); const a = g.boundingBox, b = l.boundingBox; if (b.max.y - b.min.y < (a.max.y - a.min.y) * 0.9) grown = false; }
  });
}
ok('eight trees (the Joshua trees too), bark and leaves each made lighter', kinds === 16, `${kinds}`);
ok('their far make draws under half the triangles', lite < full * 0.5, `${lite} of ${full}`);
ok('every attribute kept', attrs);
ok('the thinned crowns keep their size', grown);
const wf = readFileSync(new URL('../src/wonderFlora.js', import.meta.url), 'utf8');
ok('wonderFlora draws them past 80 m, made one kind at a time after loading', wf.includes("AUTO_LOD = new Set(['alderA', 'alderB', 'birch', 'cypressA', 'cypressB', 'tupelo', 'joshua', 'joshuaB']), AUTO_LOD_AT = 80") && wf.includes('setTimeout(() => {') && wf.includes('K.lod = far; K.lodAt = AUTO_LOD_AT;'));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
