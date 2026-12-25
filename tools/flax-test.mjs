// Harakeke, New Zealand flax (treeModels.js M.flax): where a bush would grow in a chunk by the sea, a clump of strap
// leaves stands instead (chunks.js), the whole chunk the one way (one mesh, as the bushes were), in fewer cards than a
// bush, with the cabbage tree's own picture and material (no new program); inland the bushes stay bushes.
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

const THREE = await import('three');
const { ChunkManager, CHUNK } = await import('../src/chunks.js');
// The beaches' and coasts' new trees, built for real (src/chunks.js, as the game does): at each place the kind that should
// grow there is there, in one pair of meshes a chunk, each tree with its own lean and girth in its matrix, and its tree
// record (bumping, hooking, felling) carrying the same.
//   node tools/palm-chunks-test.mjs
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const cm = new ChunkManager(new THREE.Scene());
const at = (x, z) => { const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK); cm.build(cx, cz); return cm.chunks.get(cx + ',' + cz); };
const kinds = (c) => { const m = new Map(); for (const im of c.meshes) m.set(im.name, (m.get(im.name) || 0) + 1); return m; };
const { TYPES, LOW_GROWTH } = await import('../src/vegetation.js');
const { buildModels } = await import('../src/treeModels.js');
const G = buildModels(), cards = (g) => g.attributes.position.count / 6;
ok(`a clump of strap leaves in fewer cards than a bush  ${cards(G.flax)} to ${cards(G.bush)}`, cards(G.flax) <= cards(G.bush) && cards(G.flax) >= 12);
const box = new THREE.Box3().setFromBufferAttribute(G.flax.attributes.position);
ok(`over a metre tall, wider than high  ${box.max.y.toFixed(1)} m tall, ${(box.max.x - box.min.x).toFixed(1)} m across`, box.max.y > 1.0 && box.max.y < 2.2 && box.max.x - box.min.x > box.max.y);
const area = (g) => { const p = g.attributes.position; let a = 0; for (let i = 0; i < p.count; i += 3) { const A = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k)); a += A[1].sub(A[0]).cross(A[2].sub(A[0])).length() / 2; } return a; };
ok(`its cards about as much of the screen as a bush's (no more to fill)  ${area(G.flax).toFixed(0)} m² to ${area(G.bush).toFixed(0)} m²`, area(G.flax) < area(G.bush) * 1.12);
ok("the cabbage tree's material: no new program", TYPES.flax[0][1] === TYPES.cabbage[1][1] && LOW_GROWTH.has('flax'));
let coast = 0, flaxC = 0, mixed = 0, inland = 0, inlandBush = 0, inlandFlax = 0;
for (const [x0, z0] of [[-112, -128], [-257, -41], [337, 250], [-167, 225]]) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
  const c = at(x0 + i * CHUNK, z0 + j * CHUNK), k = kinds(c);
  if (k.has('pohutukawa') || k.has('flax')) { coast++; if (k.has('flax')) flaxC++; if (k.has('bush')) mixed++; }
}
const { nearCoast } = await import('../src/chunks.js');
for (const [x0, z0] of [[-400, 300], [-183, -122], [-68, -588], [600, -300]]) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
  const cx = Math.floor((x0 + i * CHUNK) / CHUNK), cz = Math.floor((z0 + j * CHUNK) / CHUNK), c = at(x0 + i * CHUNK, z0 + j * CHUNK), k = kinds(c);
  if (nearCoast((cx + 0.5) * CHUNK, (cz + 0.5) * CHUNK) !== null) continue;
  inland++; if (k.has('bush')) inlandBush++; if (k.has('flax')) inlandFlax++;
}
ok(`by the sea the bushes are flax  ${flaxC} of ${coast} coastal chunks grow it, ${mixed} still a bush beside it`, flaxC > 3 && mixed === 0);
ok(`inland the bushes stay bushes  ${inlandBush} of ${inland} inland chunks with bushes, ${inlandFlax} with flax`, inlandBush > 2 && inlandFlax === 0);
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
