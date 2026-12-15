// The hunting grounds' woods are thinned (src/vegetation.js HUNT_THIN, chunks.js): in a ground the jungle keeps about
// 2 of its 5 tall trees and a forest about 3 of 4, easing in over the ground's last 40 m; nothing changes outside.
//   node tools/hunt-trees-test.mjs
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

const { zonesNear, huntDepth } = await import('../src/zones.js');
const { sample, biome } = await import('../src/world.js');
const { HUNT_THIN } = await import('../src/vegetation.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

// chunks inside hunting grounds and out, over a stretch of the world: the tall trees per hectare of each kind of ground
const cm = new ChunkManager(new THREE.Scene());
const tally = {}; // biome → { in: { trees, ha }, out: { trees, ha }, edge }
const add = (b, where, trees, ha) => { const t = tally[b] || (tally[b] = { in: { trees: 0, ha: 0 }, out: { trees: 0, ha: 0 } }); t[where].trees += trees; t[where].ha += ha; };
const zones = zonesNear(0, 0, 9000).filter((z) => {
  let j = 0; for (let k = 0; k < 16; k++) { const a = k * 0.39, f = (k % 2 ? 0.4 : 0.75) * z.r; if (biome(sample(z.x + Math.sin(a) * f, z.z + Math.cos(a) * f)) === 'jungle') j++; } return j >= 3;
});
let built = 0;
for (const z of [...zones.slice(0, 4), ...zonesNear(0, 0, 9000).filter((q) => !zones.includes(q)).slice(0, 4)]) {
  // the chunks across the ground and a ring just outside it
  const c0x = Math.floor((z.x - z.r - 120) / CHUNK), c1x = Math.floor((z.x + z.r + 120) / CHUNK);
  const c0z = Math.floor((z.z - z.r - 120) / CHUNK), c1z = Math.floor((z.z + z.r + 120) / CHUNK);
  for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) {
    cm.build(cx, cz); built++;
    const ch = cm.chunks.get(cx + ',' + cz);
    // the ground, a cell at a time (4 m): its kind and whether it lies deep in the ground or out of it
    const cells = {};
    for (let gz = 2; gz < CHUNK; gz += 4) for (let gx = 2; gx < CHUNK; gx += 4) {
      const x = cx * CHUNK + gx, zz = cz * CHUNK + gz, s = sample(x, zz);
      if (s.h < 1) continue;
      const d = huntDepth(x, zz), where = d >= 1 ? 'in' : d <= 0 ? 'out' : null;
      if (where) { const k = biome(s) + '|' + where; cells[k] = (cells[k] || 0) + 16 / 1e4; }
    }
    for (const k in cells) { const [b, w] = k.split('|'); add(b, w, 0, cells[k]); }
    for (const t of ch.trees.values()) {
      const d = huntDepth(t.x, t.z), where = d >= 1 ? 'in' : d <= 0 ? 'out' : null;
      if (where) add(biome(sample(t.x, t.z)), where, 1, 0);
    }
    cm.drop(cx + ',' + cz);
  }
}
const per = (t) => t.ha > 0 ? t.trees / t.ha : NaN;
const line = (b) => { const t = tally[b]; return t ? `${b}: ${per(t.in).toFixed(0)}/ha in the grounds, ${per(t.out).toFixed(0)}/ha outside (${t.in.ha.toFixed(0)} / ${t.out.ha.toFixed(0)} ha)` : `${b}: none`; };
const ratio = (b) => per(tally[b].in) / per(tally[b].out);
ok('there are jungle hunting grounds to look at', zones.length >= 3 && tally.jungle && tally.jungle.in.ha > 20 && tally.jungle.out.ha > 20, `${zones.length} grounds, ${built} chunks`);
ok('jungle in a hunting ground: about 2 of its 5 tall trees left', Math.abs(ratio('jungle') - (1 - HUNT_THIN.jungle)) < 0.08, line('jungle') + ` → ${(ratio('jungle') * 100).toFixed(0)} %`);
if (tally.forest && tally.forest.in.ha > 10 && tally.forest.out.ha > 10) ok('forest in a hunting ground: about 3 of 4 left', Math.abs(ratio('forest') - (1 - HUNT_THIN.forest)) < 0.12, line('forest') + ` → ${(ratio('forest') * 100).toFixed(0)} %`);
if (tally.meadow && tally.meadow.in.ha > 10 && tally.meadow.out.ha > 10) ok('other ground (meadow) as it was', ratio('meadow') > 0.8 && ratio('meadow') < 1.25, line('meadow') + ` → ${(ratio('meadow') * 100).toFixed(0)} %`);
ok('outside the hunting grounds nothing is thinned (the thinning reaches no further than a ground\'s edge)', (() => {
  for (let i = 0; i < 4000; i++) { const x = (i * 7919 % 18000) - 9000, z = (i * 104729 % 18000) - 9000; if (huntDepth(x, z) > 0 && !zonesNear(x, z, 0).length) return false; } return true; })());
ok('the jungle in a ground still a wood, not cleared', per(tally.jungle.in) > 0.25 * per(tally.jungle.out));
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
