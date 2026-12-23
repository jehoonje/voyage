// Headless checks for how the land streams in (src/chunks.js), so moving fast (a glider, a buggy through the jungle)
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
const { ChunkManager, CHUNK, CHUNK_RADIUS: R } = await import('../src/chunks.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

/* ---------- sliced = whole ---------- */
{
  const whole = new ChunkManager(new THREE.Scene()), sliced = new ChunkManager(new THREE.Scene());
  sliced.budget = 0; // one slice a call: the finest the work is ever cut
  let allSame = true, slices = 0, spots = 0;
  for (const [cx, cz] of [[0, 0], [-3, -3], [3, -2], [13, 16], [40, -20], [-30, 12]]) {
    whole.build(cx, cz);
    sliced.queue = [[cx, cz, 0]];
    let n = 0;
    while (!sliced.chunks.has(cx + ',' + cz) && n < 1000) { sliced.pump(1); n++; }
    slices += n; spots++;
    const A = whole.chunks.get(cx + ',' + cz), B = sliced.chunks.get(cx + ',' + cz);
    if (!B) { allSame = false; continue; }
    for (const k of ['position', 'normal', 'color', 'aW', 'aD']) if (!same(A.geo.attributes[k].array, B.geo.attributes[k].array)) allSame = false;
    if (!same(A.geo.index.array, B.geo.index.array) || A.meshes.length !== B.meshes.length) allSame = false;
    A.meshes.forEach((m, i) => {
      const q = B.meshes[i];
      if (!q || m.material !== q.material || m.count !== q.count || !same(m.instanceMatrix.array, q.instanceMatrix.array)) allSame = false;
      if (!!m.instanceColor !== !!q.instanceColor || (m.instanceColor && !same(m.instanceColor.array, q.instanceColor.array))) allSame = false;
    });
    if (JSON.stringify(A.solids.map((s) => [s.x, s.z, s.r, s.top])) !== JSON.stringify(B.solids.map((s) => [s.x, s.z, s.r, s.top])) || A.trees.size !== B.trees.size) allSame = false;
  }
  ok('a chunk made a slice at a time is the very chunk made whole', allSame);
  ok('and the work comes in many small slices', slices / spots > 15, `${(slices / spots).toFixed(0)} slices a chunk`);
}

/* ---------- on the move: the ring is whole at each crossing; made-ahead chunks wait out of sight ---------- */
{
  const cm = new ChunkManager(new THREE.Scene());
  cm.budget = Infinity; // (timing aside: one chunk a frame at most, below)
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);
  let x = 160, z = -110;
  cm.update(x, z, true);
  const speed = 30, hx = Math.cos(0.6), hz = Math.sin(0.6); // 30 m/s, at a slant (crossings on both axes)
  let crossings = 0, holes = 0, aheadSeen = 0, aheadShown = 0, maxShownAFrame = 0, last = cm.center;
  for (let f = 0; f < 60 * 40; f++) {
    x += (hx * speed) / 60; z += (hz * speed) / 60;
    cm.update(x, z);
    if (cm.center !== last) {
      last = cm.center; crossings++;
      holes += cm.queue.length; // ring chunks not made yet at the moment you cross
    }
    cm.pump(1);
    camera.position.set(x, 60, z); camera.lookAt(x + hx * 100, 20, z + hz * 100); camera.updateMatrixWorld();
    const before = [...cm.chunks.values()].filter((c) => c.ahead).length;
    cm.cull(camera, x, z);
    let hiddenOut = true;
    for (const c of cm.chunks.values()) if (c.ahead) { aheadSeen++; if (c.group.visible) hiddenOut = false; }
    if (!hiddenOut) aheadShown++;
    maxShownAFrame = Math.max(maxShownAFrame, before - [...cm.chunks.values()].filter((c) => c.ahead).length);
  }
  ok('crossing into new chunks at 30 m/s', crossings > 15, `${crossings} crossings`);
  ok('the ring round you is already whole at every crossing (made ahead)', holes === 0, `${holes} missing`);
  ok('chunks made ahead are there to be found', aheadSeen > 0);
  ok('a chunk made ahead stays out of sight until you reach it', aheadShown === 0);
  ok('reached ones come into view one a frame', maxShownAFrame <= 1, `at most ${maxShownAFrame}`);
  const ccx = Math.floor(x / CHUNK), ccz = Math.floor(z / CHUNK);
  let far = 0;
  for (const c of cm.chunks.values()) if (Math.abs(c.cx - ccx) > R + 1 || Math.abs(c.cz - ccz) > R + 1) far++;
  ok('nothing is kept beyond the reach it always had', far === 0);
}

/* ---------- dropping a chunk keeps the shared tree models ---------- */
{
  const cm = new ChunkManager(new THREE.Scene());
  cm.build(0, 0);
  const c = cm.chunks.get('0,0'), seen = [];
  for (const m of c.meshes) m.geometry.addEventListener('dispose', (e) => seen.push([Object.keys(e.target.attributes), e.target.index]));
  cm.drop('0,0');
  ok('a dropped chunk disposes its own dressing', seen.length === c.meshes.length && seen.length > 0);
  ok('...holding only its own fade buffer as it goes (the shared models stay on the graphics card)', seen.every(([k, idx]) => k.length === 1 && k[0] === 'aFade' && idx === null));
}

/* ---------- which plants go into the shadow maps ---------- */
{
  const { LOW_GROWTH, TALL } = await import('../src/vegetation.js');
  const cm = new ChunkManager(new THREE.Scene());
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);
  const kindOf = new Map(); // mesh -> what grows there
  let ground = 0, tallNear = 0, tallFar = 0, other = 0, wrong = 0;
  for (const [x, z] of [[20, 20], [3000, -1800], [-2400, 900], [700, 4100]]) {
    cm.update(x, z, true);
    camera.position.set(x, 200, z); camera.lookAt(x, 0, z + 1); camera.updateMatrixWorld();
    const all = { focus: new THREE.Vector3(x, 0, z), lx: new THREE.Vector3(1, 0, 0), ly: new THREE.Vector3(0, 0, 1), ext: 1e6 };
    cm.cull(camera, x, z, all);
    const ccx = Math.floor(x / CHUNK), ccz = Math.floor(z / CHUNK);
    for (const c of cm.chunks.values()) {
      if (!c.group.visible) continue; // (a hidden chunk draws nothing, shadows included)
      const near = Math.abs(c.cx - ccx) <= 1 && Math.abs(c.cz - ccz) <= 1;
      for (const m of c.meshes) {
        const s = m.userData.shadow;
        if (s === 'never') { ground++; if (m.castShadow) wrong++; }
        else if (s === 'near') { if (near) tallNear++; else tallFar++; const caster = m.userData.shadowBy || m; if (caster.castShadow !== near || (m.userData.shadowBy && m.castShadow)) wrong++; } // (a trunk casts through its lighter copy: chunks.js)
        else { other++; if (!m.castShadow) wrong++; }
      }
    }
    // outside the sun's box nothing throws, as before
    const none = { focus: new THREE.Vector3(x + 1e5, 0, z), lx: new THREE.Vector3(1, 0, 0), ly: new THREE.Vector3(0, 0, 1), ext: 10 };
    cm.cull(camera, x, z, none);
    for (const c of cm.chunks.values()) if (c.group.visible) for (const m of c.meshes) if (m.castShadow) wrong++; // (a hidden chunk draws nothing)
    cm.dropAll();
  }
  ok('ground cover, tall wood near and far, and rocks all turn up', ground > 0 && tallNear > 0 && tallFar > 0 && other > 0, `${ground} ground cover, ${tallNear}+${tallFar} tall, ${other} other`);
  ok('ground cover never throws a shadow; tall wood only from the chunks next to yours; the rest as before', wrong === 0, `${wrong} wrong`);
  ok('the sets cover what they mean to', LOW_GROWTH.has('fern') && LOW_GROWTH.has('bush') && TALL.has('jungle') && !TALL.has('rock'));
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
