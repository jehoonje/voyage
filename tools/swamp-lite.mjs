// The swamp's crocodile, heron and crane come with far more triangles than a phone's screen can show (a crocodile 132,000).
// This picks lighter sets of triangles out of the same corners — near, middle and far — which swampLife.js draws
// instead, each at the distance where it looks the same. The model files stay as they are.
//   node tools/swamp-lite.mjs        (needs python3 with numpy and meshoptimizer; writes public/assets/models/swamp-lite.bin)
import { readFileSync, writeFileSync, mkdtempSync } from 'fs';
import { execFileSync } from 'child_process';
import { tmpdir } from 'os';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
globalThis.self ??= globalThis;
const DIR = new URL('../public/assets/models/', import.meta.url).pathname;
/** triangles wanted: [near, middle, far] by mesh */
const WANT = {
  croc: { Object_0: [26000, 9000, 6700], Object_1: [2600, 800, 0], Object_2: [1400, 300, 0], Object_3: [560, 160, 0], Object_4: [560, 160, 0], Object_5: [600, 0, 0], Object_6: [600, 0, 0], Object_7: [1800, 300, 0] },
  heron: { heron_body_1: [12000, 4200, 1100], heron_body_2: [4400, 2200, 900] },
  crane: { crane_body: [13000, 6500, 4700] },
};
/** a model without its pictures (there is nothing here to decode them) */
export function openModel(file) {
  const b = readFileSync(file), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(20 + n + 8);
  for (const m of J.materials) { delete m.normalTexture; if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.baseColorTexture; }
  delete J.images; delete J.textures; delete J.samplers;
  let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
  const pad = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]), h = Buffer.alloc(20), h2 = Buffer.alloc(8);
  [0x46546C67, 2, 28 + js.length + pad.length, js.length, 0x4E4F534A].forEach((v, i) => h.writeUInt32LE(v, i * 4)); h2.writeUInt32LE(pad.length); h2.writeUInt32LE(0x004E4942, 4);
  const o = Buffer.concat([h, js, h2, pad]);
  return new Promise((res, rej) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(o.buffer.slice(o.byteOffset, o.byteOffset + o.byteLength), '', res, rej));
}
const PY = `
import sys, ctypes, numpy as np, meshoptimizer as mo
from meshoptimizer import simplifier as ms
z, p = ctypes.c_size_t, ctypes.c_void_p
ms.lib.meshopt_simplifyWithAttributes.argtypes = [p, p, z, p, z, z, p, z, p, z, p, z, ctypes.c_float, ctypes.c_uint, p]; ms.lib.meshopt_simplifyWithAttributes.restype = z
d = sys.argv[1]; P = np.fromfile(d + '/p', 'f4').reshape(-1, 3); A = np.fromfile(d + '/a', 'f4').reshape(-1, 5); I = np.fromfile(d + '/i', 'u4'); out = []; cur = I.copy()
P = (P - P.min(0)) / (P.max(0) - P.min(0)).max(); w = np.array([.35, .35, .35, 1., 1.], 'f4')
for t in map(int, sys.argv[2:]):
    if t:
        dst = np.zeros(I.size, 'u4'); n = mo.simplify_with_attributes(dst, I, P, A, w, vertex_attributes_stride=20, attribute_count=5, target_index_count=t * 3, target_error=1.0)
        o = np.zeros(n, 'u4'); mo.optimize_vertex_cache(o, dst[:n].copy(), n, len(P)); out.append(o)
    else: out.append(np.zeros(0, 'u4'))
print(' '.join(str(o.size) for o in out)); np.concatenate(out).tofile(d + '/o')
`;
if (process.argv[1].endsWith('swamp-lite.mjs')) {
  const head = {}, chunks = []; let at = 0;
  for (const kind in WANT) {
    const g = await openModel(`${DIR}swamp-${kind}.glb`); head[kind] = {};
    g.scene.traverse((m) => {
      if (!m.isMesh) return;
      const want = WANT[kind][m.name]; if (!want) throw new Error(`${kind}: ${m.name}?`);
      const G = m.geometry, n = G.attributes.position.count, P = new Float32Array(n * 3), A = new Float32Array(n * 5), d = mkdtempSync(tmpdir() + '/lite-');
      for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = G.attributes.position.getComponent(i, k); A[i * 5 + k] = G.attributes.normal.getComponent(i, k); } A[i * 5 + 3] = G.attributes.uv.getX(i); A[i * 5 + 4] = G.attributes.uv.getY(i); }
      writeFileSync(d + '/p', P); writeFileSync(d + '/a', A); writeFileSync(d + '/i', Uint32Array.from(G.index.array));
      const sizes = execFileSync('python3', ['-c', PY, d, ...want.map(String)], { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim().split(' ').map(Number);
      const o = readFileSync(d + '/o'), u = new Uint32Array(o.buffer.slice(o.byteOffset, o.byteOffset + o.length)), wide = u.some((x) => x > 65535) ? 4 : 2; // (bytes an index)
      let data = Buffer.from(wide === 4 ? u.buffer : Uint16Array.from(u).buffer); data = Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4)]);
      head[kind][m.name] = { at, wide, sizes }; at += data.length; chunks.push(data);
      console.log(kind, m.name, G.index.count / 3, '→', sizes.map((x) => x / 3).join(' / '));
    });
  }
  let js = Buffer.from(JSON.stringify(head)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]); const l = Buffer.alloc(4); l.writeUInt32LE(js.length);
  const out = Buffer.concat([l, js, ...chunks]); writeFileSync(DIR + 'swamp-lite.bin', out); console.log((out.length / 1024).toFixed(0) + ' KB');
}
