// The far woods (src/farWood.js): every picture stands exactly where the real tree will, as tall, as wide, turned, leaning and coloured as it
// is, so that nothing changes when one gives way to the other; and the coarse far land steps back wherever the finer lies.
//   node tools/far-wood-test.mjs
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
/* ---------- a stand-in page: the vegetation paints its leaf textures on canvases ---------- */
const noop = () => {};
const ctx = new Proxy({}, {
  get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h })
    : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop })
    : k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : noop),
  set: (t, k, v) => { t[k] = v; return true; },
});
const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop, setAttribute: noop, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { createElement: el, getElementById: el, body: el(), documentElement: el(), addEventListener: noop, querySelector: () => null };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.Request = class { constructor(u) { this.url = u; } }; // (no models are fetched here)
globalThis.fetch = () => new Promise(() => {});


const { ChunkManager, CHUNK } = await import('../src/chunks.js'), { layBlock } = await import('../src/farWoodLay.js'), A = await import('../src/farWoodAt.js'), { TALL } = await import('../src/vegPick.js');
let bad = 0; const ok = (m, c, i = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m} ${i}`); if (!c) bad++; };

const world = new ChunkManager(new THREE.Scene()), all = new Map(); let trees = 0, off = 0, turn = 0, size = 0, tint = 0, lean = 0, missing = 0, ms = 0, squares = 0;
const M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), col = new THREE.Color();
for (const [i, j] of [[22, 15], [23, 16], [20, 14], [26, 18]]) {
  const t0 = performance.now(), it = layBlock(i, j); let r; while (!(r = it.next()).done); const b = r.value; ms += performance.now() - t0; squares += A.BLOCK ** 2;
  for (let n = 0; n < b.n; n++) all.set(A.KINDS[b.how[n * 3 + 1]] + b.at[n * 4].toFixed(2) + ',' + b.at[n * 4 + 2].toFixed(2), [b, n]);
  for (let v = 0; v < A.BLOCK; v++) for (let u = 0; u < A.BLOCK; u++) {
    const cx = i * A.BLOCK + u, cz = j * A.BLOCK + v; world.build(cx, cz); const seen = new Set();
    for (const m of world.chunks.get(cx + ',' + cz).meshes) {
      if (!TALL.has(m.name) || !m.instanceColor || seen.has(m.name + 'c')) continue; const leaves = m.material.alphaTest > 0; if (!leaves) continue; seen.add(m.name + 'c');
      for (let n = 0; n < m.count; n++) {
        m.getMatrixAt(n, M); M.decompose(p, q, s); if (!A.inTry(p.x, p.z)) continue; trees++;
        const f = all.get(m.name + p.x.toFixed(2) + ',' + p.z.toFixed(2)); if (!f) { missing++; continue; } const [o, k] = f;
        off = Math.max(off, Math.abs(o.at[k * 4 + 1] - p.y)); size = Math.max(size, Math.abs(o.at[k * 4 + 3] - s.y), Math.abs(o.how[k * 3 + 2] - s.x));
        up.set(0, 1, 0).applyQuaternion(q); lean = Math.max(lean, Math.hypot(up.x - o.lean[k * 2], up.z - o.lean[k * 2 + 1])); side.set(1, 0, 0).applyQuaternion(q); turn = Math.max(turn, Math.abs(side.x - Math.cos(o.how[k * 3])));
        m.getColorAt(n, col); tint = Math.max(tint, Math.abs(col.r - o.tint[k * 3] / 128), Math.abs(col.g - o.tint[k * 3 + 1] / 128), Math.abs(col.b - o.tint[k * 3 + 2] / 128));
      }
    }
  }
}
ok('every tall tree of the real ground has its picture, and there is no picture without a tree', trees > 1000 && !missing && all.size === trees, `${trees} trees`);
ok('  on the same spot, as high and as wide', off < 0.01 && size < 1e-4); ok('  turned and leaning the same', turn < 0.05 && lean < 1e-4, `${turn.toFixed(3)}`); ok('  its leaves the same green', tint < 0.006, tint.toFixed(4));
ok('a picture is all there before its tree begins to go, and that is well inside the real ground', A.IN1 <= A.OUT0 + 2 && A.IN0 < A.IN1 && A.OUT1 < 3 * CHUNK, `${A.IN0}…${A.IN1}, ${A.OUT0}…${A.OUT1} m`);
console.log(`     (${(ms / squares).toFixed(2)} ms a square of ground here, off the main thread)`);

// the coarse sheet and the fine one (farland.js): with every tile the finer sheet asks for laid, the coarse one steps back, wherever one stands
const land = readFileSync(new URL('../src/farland.js', import.meta.url), 'utf8');
ok('the coarse far land steps back in a circle, by what the finer one reaches', land.includes('distance(vW.xz, uInner.xy) < uInner.z) discard') && land.includes('sheets[0].reach - 95') && /!sh\.tiles\.has\(i \+ ',' \+ j\) && Math\.hypot\(/.test(land));
let holes = 0; for (const reach of [960, 640]) for (let a = 0; a < 24; a++) for (let b = 0; b < 24; b++) { const T = 384, x = a * 16, z = b * 16, d = (i, j, X, Z) => Math.hypot(Math.max(0, i * T - X, X - (i + 1) * T), Math.max(0, j * T - Z, Z - (j + 1) * T)); for (const [mx, mz] of [[0, 0], [63, 63], [-89, 0]]) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (d(i, j, x + mx, z + mz) < reach - 95 && !(d(i, j, x, z) < reach)) holes++; }
ok('  so it does wherever one stands', !holes);
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
