// Sitting on a plaza bench as its model is shaped (src/xmasParty.js BENCH): back against its back, hips on its seat —
// measured off bench.glb itself (its back's face, its seat's top), as the house's chairs are (cabin.js).
//   node tools/bench-seat-test.mjs
import fs from 'fs';
const { BENCH } = await import('../src/xmasParty.js'); // (before the stubs below: no models start loading)
globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.document = { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }), createElement: () => ({ getContext: () => null, style: {} }) };
globalThis.createImageBitmap = undefined;
const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
let buf = fs.readFileSync('public/assets/models/xmas/bench.glb');
{ // (no pictures: strip textures so the loader does not wait on images)
  const jl = buf.readUInt32LE(12), json = JSON.parse(buf.slice(20, 20 + jl).toString());
  delete json.images; delete json.textures; delete json.samplers;
  for (const m of json.materials || []) { const pb = m.pbrMetallicRoughness || {}; delete pb.baseColorTexture; delete pb.metallicRoughnessTexture; delete m.normalTexture; delete m.emissiveTexture; delete m.occlusionTexture; }
  if (json.extensionsUsed) json.extensionsUsed = json.extensionsUsed.filter((e) => !/texture/i.test(e));
  let js = Buffer.from(JSON.stringify(json)); const pad = (4 - (js.length % 4)) % 4; js = Buffer.concat([js, Buffer.alloc(pad, 0x20)]);
  const rest = buf.slice(20 + jl), head = Buffer.alloc(20); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + js.length + rest.length, 8); head.writeUInt32LE(js.length, 12); head.write('JSON', 16);
  buf = Buffer.concat([head, js, rest]);
}
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
await MeshoptDecoder.ready;
const gltf = await new Promise((res, rej) => loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej));
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const root = gltf.scene; root.updateMatrixWorld(true);
const box = new THREE.Box3().setFromObject(root), k = BENCH.size / (box.max.x - box.min.x);
const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
// the bench as placed (centred, its length fitted to BENCH.size, +z its front): each point's (x, z, y) in metres
const pts = [], v = new THREE.Vector3();
root.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pts.push([(v.x - cx) * k, (v.z - cz) * k, (v.y - box.min.y) * k]); } });
for (const [sx, sz] of BENCH.spots) {
  const near = pts.filter(([x]) => Math.abs(x - sx) < 0.25);
  // the back's face: the frontmost point standing over 0.8 m (the back's upright boards)
  const backFace = Math.max(...near.filter(([, , y]) => y > 0.8).map(([, z]) => z));
  // the seat's top where the hips go (0.12 m behind where you stand)
  const hz = sz - 0.12, seatTop = Math.max(...near.filter(([, z, y]) => Math.abs(z - hz) < 0.06 && y < 0.8).map(([, , y]) => y));
  ok(`seat at x ${sx}: you sit back against the back (0.25 m in front of its face, as on the house's chairs)`, Math.abs(sz - backFace - 0.25) < 0.05, `back's face ${backFace.toFixed(2)} m, you at ${sz.toFixed(2)} m`);
  ok(`…the hips on the seat, not in it or over it`, Math.abs(BENCH.seat - seatTop) < 0.05, `seat top ${seatTop.toFixed(2)} m, hips at ${BENCH.seat.toFixed(2)} m`);
  ok(`…and on the bench, not off its front`, hz > backFace && hz < Math.max(...near.filter(([, , y]) => y < 0.8 && y > 0.3).map(([, z]) => z)));
}
// and the bag off while you sit there, as on the house's chairs (it would stand through the bench's back)
const M = fs.readFileSync('src/main.js', 'utf8');
ok('on the bench the bag comes off (and on again after)', /const off = [^\n]*\|\| !!benchPose;\s*\n\s*if \(off !== bagOff\) \{ bagOff = off; hero\.hideParts\(BAG_PARTS, off\); \}/.test(M) && M.indexOf('const benchPose') < M.indexOf('|| !!benchPose'));
// the hips at the seat's real height for this body (it is smaller than the 0.93 m hips the poses were made for):
// drop = (seat + 0.06 − its hip height) / its pose unit, so they sit on it, not 0.2 m down in it
const X = fs.readFileSync('src/xmasParty.js', 'utf8'), C = fs.readFileSync('src/character/character.js', 'utf8');
ok('seated, the hips go on the bench\'s seat for the body that sits (not sunk into it)',
  /drop: \(seat \+ 0\.06 - fit\.hip\) \/ fit\.unit, back: -0\.12 \/ fit\.unit/.test(X) && /seatPose\(dt, P, \{ hip: hero\.hipHeight, unit: hero\.poseUnit \}\)/.test(M)
  && /get hipHeight\(\) \{ return rest\[0\]\.y \* SCALE; \}/.test(C) && /get poseUnit\(\) \{ return dropK \* SCALE; \}/.test(C));
{ // as worked out for the body here (hips 0.5640 m up, a pose unit 0.6097 m): hips 0.06 over the 0.50 m seat, 0.12 m back
  const hip = 0.4178 * 1.35, unit = 0.42 / 0.93 * 1.35, drop = (BENCH.seat + 0.06 - hip) / unit, back = -0.12 / unit;
  ok('…worked through: the hips 0.56 m up and 0.12 m back of where you stand', Math.abs(hip + drop * unit - 0.56) < 1e-9 && Math.abs(back * unit + 0.12) < 1e-9);
}
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
