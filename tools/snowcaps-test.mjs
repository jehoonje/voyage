// Snowy peaks (src/world.js peakSnow): a place counts as a snowy peak — its name on arrival, icy footing, igloos, the
// cold and its weather, the peak crystals — exactly where the ground shows snow, and nowhere it doesn't. A peak in
// desert country stays bare rock, and is a mountain, with the desert's rocks and scrub (no snowy firs).
//   node tools/snowcaps-test.mjs
// a stand-in canvas: vegetation.js paints its leaf textures as it loads (as tools/chunk-stream-test.mjs)
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop }) : k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop, setAttribute: noop, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { createElement: el, getElementById: el, body: el(), documentElement: el(), addEventListener: noop, querySelector: () => null };
const { sample, biome, splat, groundColor, weights, winterAt, peakSnow } = await import('../src/world.js');
const { pickVegetation } = await import('../src/vegetation.js');

let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const o = new Float32Array(4), col = [0, 0, 0];
let peaks = 0, bare = 0, unnamed = 0, dryPeaks = 0, notWhite = 0;
const ex = [];
const R = 9000, step = 30;
for (let x = -R; x <= R; x += step) for (let z = -R; z <= R; z += step) {
  const s = sample(x, z);
  if (s.h < 40 || winterAt(x, z) > 0.05) continue; // (December's snowy plazas are their own thing)
  const b = biome(s);
  splat(s, o, 0);
  if (b === 'snow') {
    peaks++;
    if (o[3] < 0.5) { bare++; if (ex.length < 4) ex.push(`${x},${z} h${s.h.toFixed(0)} snow ${o[3].toFixed(2)}`); }
    groundColor(s, x, z, col);
    const dist = (c) => Math.hypot(col[0] - c[0], col[1] - c[1], col[2] - c[2]);
    if (dist([0.95, 0.96, 0.98]) > dist([0.5, 0.46, 0.42])) notWhite++; // nearer bare rock than snow
  } else if (o[3] > 0.7) unnamed++;
  if (s.h > 56 && weights(s)[0] > 0.5) { dryPeaks++; if (b === 'snow') bare++; }
}
ok('every snowy peak shows its snow (no bare "snowy peak")', peaks > 1000 && bare === 0, `${peaks} snowy points, bare ${bare} ${ex.join(' · ')}`);
ok('…and looks it on the map too (nearer snow than bare rock)', notWhite === 0, `${notWhite}`);
ok('no ground plainly under snow is called anything but a snowy peak', unnamed === 0, `${unnamed}`);
ok('high ground in desert country is there, and is a mountain (bare rock), not a snowy peak', dryPeaks > 0, `${dryPeaks} points`);
ok('peakSnow: none below the snowline, full snow high up, none at all in desert country',
  peakSnow({ h: 50 }, 0) === 0 && peakSnow({ h: 70 }, 0) === 1 && peakSnow({ h: 90 }, 1) === 0);

/* what grows there */
let snowyOnDry = 0, snowyOnWet = 0;
for (let i = 0; i < 2000; i++) {
  const r = i / 2000;
  if (['snowpine', 'snowrock'].includes(pickVegetation('mountain', r, 60, 0, 0.9))) snowyOnDry++;
  if (['snowpine', 'snowrock'].includes(pickVegetation('mountain', r, 60, 0, 0))) snowyOnWet++;
}
ok("a desert's high ground grows its own rocks and scrub, never snowy firs or snowy rocks", snowyOnDry === 0 && ['redrock', 'dryshrub'].some((t) => [...Array(200)].some((_, i) => pickVegetation('mountain', i / 200, 60, 0, 0.9) === t)));
ok('…while a green mountain\'s high ground keeps its snowy firs', snowyOnWet > 0);

console.log(`\n${n - bad}/${n} passed`);
if (bad) process.exit(1);
