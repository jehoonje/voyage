// (a stand-in page as tools/chunk-stream-test.mjs has)
// doesn't stall frames:
//  - a chunk made a slice at a time through pump() is exactly the chunk build() makes in one go (ground, every
//    tree's place, size and tint, colliders),
//  - on the move, the ring round you is already whole each time you cross into a new chunk (the chunks ahead were
//    made early), and those made ahead stay out of sight until you reach them, then come into view one a frame,
//  - dropping a chunk lets go of its own fade buffers only, never the tree models every chunk shares.
//
//   node tools/chunk-stream-test.mjs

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
const near = (x, z, want) => { // the chunk there, or one beside it, that grows `want`
  for (const [dx, dz] of [[0, 0], [CHUNK, 0], [-CHUNK, 0], [0, CHUNK], [0, -CHUNK], [CHUNK, CHUNK], [-CHUNK, -CHUNK], [CHUNK, -CHUNK], [-CHUNK, CHUNK]]) { const c = at(x + dx, z + dz); if (kinds(c).has(want)) return c; }
  return null;
};
const m4 = new THREE.Matrix4(), up = new THREE.Vector3(), sc = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3();
for (const [name, want, x, z, others] of [['coconut palms', 'palm', 337, 250, ['nikau', 'cabbage']], ['nikau', 'nikau', -167, 225, ['palm', 'cabbage']], ['cabbage trees', 'cabbage', -257, -41, ['palm', 'nikau']], ['coconut palms on the start beach', 'palm', -37, -15, ['nikau', 'cabbage']], ['date palms by an oasis', 'datepalm', -1873, -1807, ['palm']], ['pōhutukawa by the sea', 'pohutukawa', -112, -128, ['broad']]]) {
  const c = near(x, z, want);
  if (!c) { ok(`${name} grow by ${x},${z}`, false); continue; }
  const k = kinds(c), n = [...c.trees.values()].filter((t) => t.type === want).length;
  ok(`${name} grow by ${x},${z}`, n > 0, `${n} in chunk ${c.cx},${c.cz}`);
  ok(`${name}: one pair of meshes, nothing of the other kinds beside them`, k.get(want) === 2 && others.every((o) => !k.has(o)), JSON.stringify([...k].filter(([t]) => [want, ...others].includes(t))));
  const im = c.meshes.find((m) => m.name === want), trees = [...c.trees.values()].filter((t) => t.type === want);
  let leans = 0, gmin = 9, gmax = 0, match = 0;
  for (const t of trees) {
    im.getMatrixAt(t.idx, m4); m4.decompose(p, q, sc);
    up.set(0, 1, 0).applyQuaternion(q); const lean = Math.acos(Math.min(1, up.y));
    if (lean > 0.01) leans++;
    const g = sc.x / t.sc; gmin = Math.min(gmin, g); gmax = Math.max(gmax, g);
    if (Math.abs(lean - (t.lean || 0)) < 1e-4) match++;
  }
  ok(`${name}: each set down with its own lean and girth, the tree record agreeing`, match === trees.length && (trees.length < 4 || gmax - gmin > 0.05), `${leans}/${trees.length} leaning · girth ${gmin.toFixed(2)}–${gmax.toFixed(2)}`);
  const solid = c.solids.find((s) => s.tree && s.tree.type === want);
  ok(`${name}: a trunk to bump into, as thick as drawn`, solid && solid.r > 0.1, solid ? `r ${solid.r.toFixed(2)}` : '');
}
// the hook: where a leaning coconut palm's trunk is, high up
{
  const c = near(337, 250, 'palm'), t = [...c.trees.values()].filter((t) => t.type === 'palm').sort((a, b) => (b.lean || 0) - (a.lean || 0))[0];
  const list = cm.grappleTrees(t.x, t.z, 4).filter((g) => g.key === t.key)[0];
  ok('the hook is told how a leaning palm leans', list && Math.abs(Math.hypot(list.lx, list.lz) - Math.tan(t.lean)) < 1e-6, list ? `${(t.lean * 57.3).toFixed(1)}°` : 'not offered');
}
// a sweep of shore chunks: no chunk ever draws two kinds of palm, nor oaks beside its pōhutukawa (no more draws than before)
{
  let built = 0, mixed = 0, both = 0, bad = 0;
  for (const [x0, z0] of [[337, 250], [-167, 225], [-257, -41], [-37, -15], [-112, -128]]) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const c = at(x0 + i * CHUNK, z0 + j * CHUNK), k = kinds(c); built++;
    if (['palm', 'nikau', 'cabbage', 'datepalm'].filter((t) => k.has(t)).length > 1) mixed++;
    if (k.has('pohutukawa') && k.has('broad')) both++;
    for (const im of c.meshes) { const a = im.instanceMatrix.array; for (let q = 0; q < a.length; q++) if (!Number.isFinite(a[q])) { bad++; break; } }
  }
  ok('round the shores no chunk draws two kinds of palm, nor oaks beside its pōhutukawa', mixed === 0 && both === 0, `${built} chunks · ${mixed} mixed palms · ${both} mixed broadleaf`);
  ok('and every tree set down in them has a whole, finite place, turn and size', bad === 0, `${bad} meshes with a bad matrix`);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
