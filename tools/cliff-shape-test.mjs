// The land's cliffs broken up and their rock in its place (stage 1 and 2 of the cliff work):
//   · the face of steep ground pushed out and drawn in sideways (cliffShape.js, chunks.js): ragged knobs, ledges,
//     upright clefts; never up or down, so the ground's height (walking, building, the 1.1.1 apps, the homes) is
//     the same as ever; nothing on gentle ground, the shore, round the great falls or by the pit mines' ramps
//   · the rock: hollows darker and dusty, edges worn paler (from the shape: aC), beds of rock by height, wet streaks,
//     moss on what faces up, and the texture's repeats broken
//   node tools/cliff-shape-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
globalThis.document = { createElement: () => ({ getContext: () => null, style: {} }), getElementById: () => null, addEventListener: noop };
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

const ch = src('chunks.js');
ok('the mesh is pushed sideways only: x and z, the height left as sampled', /pos\[k \* 3\] = x \+ dg\[a \* 2\]; pos\[k \* 3 \+ 1\] = s\.h; pos\[k \* 3 \+ 2\] = z \+ dg\[a \* 2 \+ 1\];/.test(ch));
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
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
