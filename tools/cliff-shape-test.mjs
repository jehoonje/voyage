// The land's cliffs broken up and their rock in its place (stage 1 and 2 of the cliff work):
//   · the face of steep ground pushed out and drawn in sideways (cliffShape.js, chunks.js): ragged knobs, ledges,
//     upright clefts; never up or down, so the ground's height (walking, building, the 1.1.1 apps, the homes) is
//     the same as ever; nothing on gentle ground, the shore, round the great falls or by the pit mines' ramps
//   · the rock: hollows darker and dusty, edges worn paler (from the shape: aC), beds of rock by height, wet streaks,
//     moss on what faces up, and the texture's repeats broken
//   node tools/cliff-shape-test.mjs
import { readSrc } from './read-src.mjs';
import { readFileSync } from 'fs';
const noop = () => {};
// (a stand-in page: the vegetation, which chunks.js brings in, paints its leaf textures on canvases)
const ctx = new Proxy({}, {
  get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h })
    : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop })
    : k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : noop),
  set: (t, k, v) => { t[k] = v; return true; },
});
const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop, setAttribute: noop, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { createElement: el, getElementById: el, body: el(), documentElement: el(), addEventListener: noop, querySelector: () => null };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.Request = class { constructor(u) { this.url = u; } };
globalThis.fetch = () => new Promise(() => {});
const { sample } = await import('../src/world.js');
const { cliffPush, steepness, PUSH_MAX } = await import('../src/cliffShape.js');
const { wonderClear, FALLS } = await import('../src/wonders.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const slopeAt = (x, z) => Math.hypot(sample(x + 1.5, z).h - sample(x - 1.5, z).h, sample(x, z + 1.5).h - sample(x, z - 1.5).h) / 3;

ok('flat ground: not steep', steepness(0.3) === 0 && steepness(0.69) === 0);
ok('a cliff: fully steep', steepness(1.4) === 1);
ok('nothing on gentle ground, on the shore or in the water', cliffPush(10, 20, 10, 0) === 0 && cliffPush(10, 1.2, 10, 1) === 0 && cliffPush(10, -5, 10, 1) === 0);
ok('nothing round the great falls (their own shaped cliffs)', cliffPush(FALLS.x, 40, FALLS.z, 1) === 0 && wonderClear(FALLS.x, FALLS.z) > 0);

// over the land's steep ground: bounded, varied both ways, continuous (no tears in the mesh)
const pushes = [];
let jump = 0, found = 0;
for (let x = -2500; x <= 2500 && found < 400; x += 7) for (let z = -2500; z <= 2500 && found < 400; z += 113) {
  const s = sample(x, z); if (s.h < 3) continue;
  const st = steepness(slopeAt(x, z)); if (st < 0.5) continue;
  found++;
  const d = cliffPush(x, s.h, z, st); pushes.push(d);
  const d2 = cliffPush(x + 0.1, s.h + 0.1, z + 0.1, st);
  jump = Math.max(jump, Math.abs(d2 - d));
}
const mean = pushes.reduce((a, b) => a + b, 0) / pushes.length, sd = Math.sqrt(pushes.reduce((a, b) => a + (b - mean) ** 2, 0) / pushes.length);
ok('found steep land to test on', found >= 200, `${found}`);
ok('never more than PUSH_MAX', pushes.every((d) => Math.abs(d) <= PUSH_MAX + 1e-9), `max ${Math.max(...pushes.map(Math.abs)).toFixed(2)} m`);
ok('ragged: pushed out and drawn in, a metre or more either way', sd > 0.45 && pushes.some((d) => d > 1) && pushes.some((d) => d < -1), `sd ${sd.toFixed(2)} m`);
ok('no sudden spikes (10 cm apart, under 1.2 m different: only the clefts are sharp)', jump < 1.2, `${jump.toFixed(3)} m`);
{ // faded out, not cut, by the pit mines' ramps: walk out across the edge of the 120–160 m band
  const { pitFade } = await import('../src/world.js');
  let step = 0; for (let d = 100; d < 180; d += 0.5) step = Math.max(step, Math.abs(pitFade(-394 + d, 941) - pitFade(-394 + d + 0.5, 941)));
  ok('faded out by the pit mines\' ramps, not cut off', step < 0.05 && pitFade(-394, 941) === 1 && pitFade(-394 + 170, 941) === 0, `largest step ${step.toFixed(3)}`);
}
ok('the same for everyone', cliffPush(-474, 11, 393, 1) === cliffPush(-474, 11, 393, 1));

const ch = readSrc('chunks.js');
ok('the mesh is pushed sideways only: x and z, the height left as sampled', /pos\[k \* 3\] = x0 \+ i \* STEP \+ dg\[a \* 2\]; pos\[k \* 3 \+ 1\] = s\.h; pos\[k \* 3 \+ 2\] = z0 \+ j \* STEP \+ dg\[a \* 2 \+ 1\];/.test(ch));
ok('...along the slope\'s fall, out into the open air', /dg\[a \* 2\] = d \? \(-gx \/ sl\) \* d : 0/.test(ch));
ok('...the ring pushed too, so normals match across chunk seams', /for \(let j = -1; j <= SEG \+ 1; j\+\+\) for \(let i = -1; i <= SEG \+ 1; i\+\+\)/.test(ch) && /hAt\(i \+ 1, j\)/.test(ch));
ok('...the ground\'s height (world.js sample) not touched', !/cliffPush/.test(src('world.js')) && !/from '\.\/cliffShape/.test(src('world.js')));
ok('hollows and edges handed to the ground\'s shader (aC)', /geo\.setAttribute\('aC'/.test(ch));
const tm = src('terrainMaterial.js');
ok('hollows darker and dusty, edges worn paler', /max\(cv, 0\.\) \* \.8 \* onLand/.test(tm) && /max\(-cv, 0\.\) \* \.6 \* onLand/.test(tm));
ok('beds of rock by height, the same round every face', /vn\(vec2\(vWP\.y \* \.9/.test(tm));
ok('wet streaks down the faces', /float wst = /.test(tm));
ok('moss on what faces up, not under snow, not in the desert', /float upF = .*land \* \(1\. - w\.w\)/.test(tm));
ok('the texture\'s repeats broken, without mipmap seams', /textureGrad\(uCliff, uv \+ o1, dx, dy\)/.test(tm) && /tx \+= cliffAlb\(uvX\)/.test(tm));
// one stands on the rock one sees: where the face is pushed, the ground under you is the drawn one (chunks.js groundAt)
{
  const { ChunkManager, CHUNK } = await import('../src/chunks.js');
  const SEG = 32, STEP = CHUNK / SEG, nn = SEG + 1;
  // a chunk whose ground is a slope y = 0.8 z (local), every point pushed 2 m along +z (out of the cliff)
  const pos = new Float32Array(nn * nn * 3);
  for (let j = 0; j < nn; j++) for (let i = 0; i < nn; i++) { const k = (j * nn + i) * 3; pos[k] = i * STEP; pos[k + 1] = 0.8 * j * STEP; pos[k + 2] = j * STEP + 2; }
  const fake = { chunks: new Map([['0,0', { pushed: true, geo: { attributes: { position: { array: pos } } } }]]) };
  const at = (x, z) => ChunkManager.prototype.groundAt.call(fake, x, z);
  ok('on a pushed face, the ground under you is the drawn one', Math.abs(at(20, 20) - 0.8 * 18) < 1e-4 && Math.abs(at(7.3, 31.1) - 0.8 * 29.1) < 1e-4, `${at(20, 20)?.toFixed(3)} (drawn) vs ${(0.8 * 20).toFixed(1)} (sampled)`);
  fake.chunks.get('0,0').pushed = false;
  ok('...elsewhere none: the ground just as world.js samples it', at(20, 20) === null);
  ok('...past a chunk that isn\'t built, none', ChunkManager.prototype.groundAt.call({ chunks: new Map() }, 5, 5) === null);
  ok('the body stands on it (physics reads the drawn ground first)', /world\.groundAt \? world\.groundAt\(x, z\) : null; return g \?\? sample\(x, z\)\.h;/.test(src('physics.js')));
}


// nothing grows or lies on a cliff's face (its face is pushed out and drawn in there): no rock, no cactus hanging off it
{
  const { onCliff, CLIFF_FLORA } = await import('../src/cliffShape.js');
  const { hash2 } = await import('../src/noise.js');
  ok('the filmed mesa face (a cactus stood on it) counts as cliff', onCliff(-1007, 539));
  ok('...and the faces start being pushed a little past where things stop growing', CLIFF_FLORA < 0.7 && steepness(CLIFF_FLORA) === 0);
  let flat = 0, all = 0, shore = 0, nShore = 0;
  for (let i = 0; i < 4000; i++) {
    const x = (hash2(i, 3) - 0.5) * 6000, z = (hash2(i, 7) - 0.5) * 6000, s = sample(x, z);
    const e = 1.5, sl = Math.hypot((sample(x + e, z).h - sample(x - e, z).h) / (2 * e), (sample(x, z + e).h - sample(x, z - e).h) / (2 * e));
    if (s.h >= 1.5 && sl < 0.3) { all++; if (!onCliff(x, z)) flat++; }
    if (s.h < 1.5) { nShore++; if (!onCliff(x, z)) shore++; }
  }
  ok(`gentle ground keeps all its plants and rocks (${flat}/${all})`, all > 100 && flat === all);
  ok(`the shore and the water never count (${shore}/${nShore})`, shore === nShore);
  const ch = readSrc('chunks.js');
  ok('chunks.js puts no vegetation on a cliff face', /if \((t !== 'spire' && )?onCliff\(x, z, s\.h\)\) continue;/.test(ch) && ch.indexOf('onCliff(x, z, s.h)') < ch.indexOf("(lists[t] || (lists[t] = [])).push("));
}

console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
