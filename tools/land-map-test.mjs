// The land's map (src/landMap.js): it tells the land's own height, water only where there is water, its tiles go round and round and only the new
// ones are worked out; and the near and the far water are one: one sum, cut at one point.
//   node tools/land-map-test.mjs
import { readFileSync } from 'node:fs';
const { sample } = await import('../src/world.js'), T = await import('../src/landMapTile.js'), M = await import('../src/landMap.js'), { FIRE_FROM, FIRE_TO } = await import('../src/volcano.js');
let bad = 0; const ok = (m, c, i = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m} ${i}`); if (!c) bad++; };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const un = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : 0; };

/* half floats */
let worst = 0; for (let v = -60; v <= 12; v += 0.0137) worst = Math.max(worst, Math.abs(un(T.half(v)) - v) / Math.max(1, Math.abs(v)));
ok('a height comes back out of the map as it went in', worst < 0.001, worst.toExponential(1));

/* a tile against the land, on a coast */
const run = (i, j) => { const it = T.tileRows(i, j); let r, n = 0; while (!(r = it.next()).done) n++; return [r.value, n]; };
const ti = Math.floor(4060 / T.TSIZE), tj = Math.floor(2520 / T.TSIZE), [px, turns] = run(ti, tj); let off = 0, wet = 0, dry = 0;
for (let j = 0; j < T.TILE; j++) for (let i = 0; i < T.TILE; i++) {
  const s = sample((ti * T.TILE + i + 0.5) * T.STEP, (tj * T.TILE + j + 0.5) * T.STEP), h = un(px[(j * T.TILE + i) * 2]); off = Math.max(off, Math.abs(h - Math.min(T.TOP, Math.max(T.LOW, s.h)))); if (h < 0) wet++; else dry++;
  if (un(px[(j * T.TILE + i) * 2 + 1]) !== 1) off = 99;
}
ok('a tile on the coast is the land there', off < 0.04 && wet > 200 && dry > 200, `${off.toFixed(3)} m, ${wet} wet, ${dry} dry`);
ok('it can be stopped between rows', turns >= 8, turns);
let pools = 0, n = 0; for (let r = FIRE_FROM - 900; r < FIRE_TO; r += 150) for (let a = 0; a < 6.28; a += 0.01) { const x = Math.cos(a) * r, z = Math.sin(a) * r, s = sample(x, z); if (s.fire > 0.5 && s.h < 0) { n++; if (T.heightOf(x, z) < 0) pools++; } }
ok('no water in the burning ring, low as its pools lie', n > 200 && pools === 0, `${n} places`);

/* the tiles round you: no worker here, so a little a frame */
let puts = 0; const props = new Map(), gl = new Proxy({}, { get: (t, k) => (k === 'texSubImage2D' ? () => { puts++; } : typeof k === 'string' && /^[A-Z_0-9]+$/.test(k) ? 1 : () => {}) });
const R = { properties: { get: (t) => { if (!props.has(t)) props.set(t, {}); return props.get(t); } }, getContext: () => gl, state: { bindTexture() {}, unbindTexture() {} } };
globalThis.Worker = undefined; const map = M.createLandMap(R), tex = M.LAND_MAP.tLandMap.value, u = M.LAND_MAP.uLandMap.value;
props.set(tex, { __webglTexture: {}, __version: tex.version });
const settle = (x, z) => { let f = 0; do map.update(x, z, true, true); while (!map.idle && ++f < 20000); return f; };
settle(4140, 2700); const all = T.TILES ** 2; ok('every tile round you is laid', map.state.there === all && puts === all, `${map.state.there}/${all}`);
ok('it counts from the first frame, and not where the far land is not drawn', u.w === 1 && (map.update(4140, 2700, false), u.w === 0));
const at = (x, z) => { const i = ((Math.floor(x / T.STEP) % T.N) + T.N) % T.N, j = ((Math.floor(z / T.STEP) % T.N) + T.N) % T.N; return un(tex.image.data[(j * T.N + i) * 2]); };
const truth = (X, Z) => { let w = 0; for (let k = 0; k < 400; k++) { const a = k * 2.4, r = 2.7 * k, x = (Math.floor((X + Math.cos(a) * r) / T.STEP) + 0.5) * T.STEP, z = (Math.floor((Z + Math.sin(a) * r) / T.STEP) + 0.5) * T.STEP; if (Math.max(Math.abs(x - u.x), Math.abs(z - u.y)) > u.z) continue; w = Math.max(w, Math.abs(at(x, z) - T.heightOf(x, z))); } return w; };
ok('each in its own place in the texture', truth(4140, 2700) < 0.04, truth(4140, 2700).toFixed(3) + ' m'); puts = 0;
map.update(4150, 2700, true); ok('a few steps on, nothing is asked for', map.idle);
settle(4140 + T.TSIZE, 2700); ok('a tile further on, one column is', puts === T.TILES * 2, `${puts} writes (the old taken out, the new put in)`); ok('and all is right again', truth(4140 + T.TSIZE, 2700) < 0.04);
settle(-5835, -3251); ok('and after being carried far off', truth(-5835, -3251) < 0.04);

/* what is not drawn of the sea floor */
u.w = 1; const [lo, hi] = M.SEA_SHUT;
ok('the deep floor is hidden only once the water over it is shut', !M.shutDeep(-10, 20, 5) && !M.shutDeep(-10, 20, hi) && M.shutDeep(-10, 20, hi + 2) && M.shutDeep(-10, 100, 5));
ok('never the shallows, nor to a diver', !M.shutDeep(-1, 200, 100) && !M.shutDeep(-10, 100, -3)); u.w = 0; ok('nor where there is no map', !M.shutDeep(-10, 200, 100)); ok('slowly, not at once', hi - lo >= 8);

/* near and far water */
const far = src('farland.js'), sea = src('ocean.js'), main = src('main.js');
ok('near and far water are one sum', far.includes('${SEA_GLSL}') && sea.includes('SEA_GLSL') && /farSea\(at, v, d/.test(far) && /farSea\(p, /.test(sea));
ok('cut by the same squares, by where the look meets the water', /cameraPosition\.y \/ \(cameraPosition\.y - vW\.y\)/.test(far) && /up \/ \(up - vWorld\.y\)/.test(sea));
ok('but not in the burning ring, which lies lower than the sea', /outW < \$\{f0\(FIRE_FROM - \d+\)\} \|\| outW > \$\{f0\(FIRE_TO/.test(far));
ok('the corals go by the same height', /camera\.position\.y < SEA_SHUT\[1\]/.test(main));
/* every kind of ground, and the far land: nothing declared twice, or a phone draws none of it (the great meadows' ground and this map's noise once did) */
{
  const THREE = await import('three'), noop = () => {}, ctx = new Proxy({}, { get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h }) : /^create/.test(String(k)) ? () => ({ addColorStop: noop }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
  const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop }); globalThis.document = { createElement: el, createElementNS: el, getElementById: el, body: el(), addEventListener: noop, querySelector: () => null }; globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
  const open = (t) => t.replace(/#include <(\w+)>/g, (m, k) => open(THREE.ShaderChunk[k] || '')), twice = (t) => { const s = new Set(), d = []; for (const m of open(t).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').matchAll(/^\s*(?:#ifdef.*|)uniform\s+(?:highp |mediump |lowp )?\w+\s+([^;]+);|;\s*uniform\s+\w+\s+([^;]+);/gm)) for (const n of (m[1] || m[2]).split(',')) { const k = n.trim().replace(/\[.*/, ''); if (s.has(k)) d.push(k); s.add(k); } return d; };
  const { createTerrainMaterial } = await import('../src/terrainMaterial.js');
  for (const [n, o] of [['the common', undefined], ['the burning ring', { fire: true }], ['the great meadows', { lea: true }]]) {
    const L = THREE.ShaderLib.lambert, sh = { uniforms: { ...L.uniforms }, vertexShader: L.vertexShader, fragmentShader: L.fragmentShader }; createTerrainMaterial(o).onBeforeCompile(sh);
    const mine = ['uAirNoise', 'uLeaB', 'uTime', 'uRain', 'uGlow'], d = twice(sh.fragmentShader).filter((k) => mine.includes(k) || /Noise/.test(k));
    ok(`${n} ground declares nothing twice`, !d.length && sh.fragmentShader.split('sampler2D uAirNoise').length === 2 && !!sh.uniforms.uAirNoise?.value, d.join(' '));
  }
}
console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
