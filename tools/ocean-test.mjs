// The sea's waves and spray (src/ocean.js): the inverse FFT is a true one (against a plain sum), the swell is the
// same for everyone (seeded), as high as meant and moving; the waves stand only on open sea (not on land, rivers or
// the shallows), swimmers read the same heights, the boat you are on rides a calm patch, and the spray flies and
// falls. The water shader's lines ocean.js builds on are still in sky.js (if they change, the waves would be left off).
//   node tools/ocean-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
globalThis.document = { createElement: () => ({ getContext: () => null, width: 0, height: 0, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });

const THREE = await import('three');
const { makeFFT, createSwell, openSea, createOcean, foamOf, FFT_N, PATCH } = await import('../src/ocean.js');
const { sample, biome } = await import('../src/world.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

// 1. the inverse FFT against the plain sum, on an 8 × 8 grid
{
  const N = 8, a = new Float64Array(N * N * 2), ref = new Float64Array(N * N * 2);
  for (let i = 0; i < a.length; i++) a[i] = Math.sin(i * 12.9898) * 43758.5453 % 1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let re = 0, im = 0;
    for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
      const ph = 2 * Math.PI * (u * x + v * y) / N, c = Math.cos(ph), s = Math.sin(ph), k = (v * N + u) * 2;
      re += a[k] * c - a[k + 1] * s; im += a[k] * s + a[k + 1] * c;
    }
    ref[(y * N + x) * 2] = re; ref[(y * N + x) * 2 + 1] = im;
  }
  makeFFT(N).inverse2D(a);
  let err = 0; for (let i = 0; i < a.length; i++) err = Math.max(err, Math.abs(a[i] - ref[i]));
  ok('inverse FFT matches the plain sum', err < 1e-9, `max error ${err.toExponential(1)}`);
}

// 2. the swell
const sw = createSwell(), sw2 = createSwell();
{
  const N2 = FFT_N * FFT_N;
  let ss = 0, mean = 0; for (let q = 0; q < N2; q++) { ss += sw.h[q] ** 2; mean += sw.h[q]; }
  const rms = Math.sqrt(ss / N2);
  ok('the calm swell stands about 0.12 m RMS', Math.abs(rms - 0.12) < 0.002, `${rms.toFixed(4)} m`);
  ok('...about the still level', Math.abs(mean / N2) < 0.01, `${(mean / N2).toFixed(4)} m`);
  let same = true; for (let q = 0; q < N2; q++) if (sw.h[q] !== sw2.h[q]) same = false;
  ok('every player has the same sea (seeded)', same);
  const h0 = Float32Array.from(sw.h);
  sw.step(1.7);
  let moved = 0; for (let q = 0; q < N2; q++) moved = Math.max(moved, Math.abs(sw.h[q] - h0[q]));
  ok('the waves move on with time', moved > 0.05, `${moved.toFixed(3)} m`);
  const share = (k) => { let w = 0; for (let q = 0; q < N2; q++) if (foamOf(sw.foam[q], k) > 0.3) w++; return w / N2; };
  ok('a calm sea is barely flecked with white', share(1) < 0.02, `${(share(1) * 100).toFixed(1)}% of it`);
  ok('a storm (the swell twice as high) breaks white all over', share(2.2) > 0.03 && share(2.2) > share(1) * 4, `${(share(2.2) * 100).toFixed(1)}%`);
  ok('whitecaps read 0..1', foamOf(-1) === 0 && foamOf(5) === 1);
  let hmax = 0; for (let q = 0; q < N2; q++) hmax = Math.max(hmax, Math.abs(sw.h[q]));
  ok('crests stay modest (a swimmer still bobs at the top)', hmax < 0.6, `${hmax.toFixed(2)} m`);
  // the patch tiles: the bilinear read wraps at the edges
  ok('the patch wraps round', Math.abs(sw.at(sw.h, 0.0001, 0.3) - sw.at(sw.h, 1.0001, 0.3)) < 1e-6);
  ok('the patch is 64 m', PATCH === 64);
}

// 3. where the swell stands: open sea, not land, rivers or the very shallows
let deep = null, land = null, river = null, shallow = null;
for (let r = 100; r < 4000 && !(deep && land && river && shallow); r += 37) for (let k = 0; k < 40; k++) {
  const x = Math.cos(k * 0.157) * r, z = Math.sin(k * 0.157) * r, s = sample(x, z), b = biome(s);
  if (!deep && b === 'sea' && s.h < -12) deep = [x, z];
  if (!land && s.h > 5) land = [x, z];
  if (!river && b === 'river') river = [x, z];
  if (!shallow && b === 'sea' && s.h > -0.5 && s.h < -0.35) shallow = [x, z];
}
ok('open deep sea carries the full swell', deep && openSea(...deep) > 0.99, deep ? openSea(...deep).toFixed(2) : 'none found');
ok('dry land carries none', land && openSea(...land) === 0);
ok('rivers carry none', river && openSea(...river) === 0);
ok('the very shallows carry none', shallow && openSea(...shallow) === 0);

// 4. the ocean on a stand-in sky: it takes the water's plane, swimmers read its heights, a boat rides a calm patch
const skySrc = readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8');
for (const line of ['varying vec3 vWorld;', 'vec3 n = normalize(vec3(g.x * .07, 1., g.y * .07));', 'gl_FragColor = vec4(c, mix(.4, .95, fres));'])
  ok(`sky.js's water shader still has: ${line.slice(0, 40)}…`, skySrc.includes(line));
ok('sky.js hands its water plane over', /\n\s+water,\n/.test(skySrc));
{
  const frag = skySrc.match(/const WATER_FRAG = \/\* glsl \*\/ `([\s\S]*?)`;/)[1];
  const water = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.ShaderMaterial({ uniforms: {}, vertexShader: 'void main(){}', fragmentShader: frag, transparent: true }));
  const scene = new THREE.Scene();
  const ocean = createOcean({ water }, scene);
  ok('the water plane is the dense wave grid now', water.geometry.getAttribute('position').count > 40000, `${water.geometry.getAttribute('position').count} vertices`);
  ok('it is seen from below too (its underside: Snell\'s window)', water.material.side === THREE.DoubleSide && water.material.fragmentShader.includes('!gl_FrontFacing'));
  ok('the waves lift it in the vertex shader', water.material.vertexShader.includes('texture2D(tWave'));
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(deep[0], 2, deep[1]);
  for (let f = 0; f < 20; f++) ocean.update(1 / 30, f * 33, cam, null);
  ok('the open-sea mask is built round the eye within a second (a few rows a frame)', ocean.seaNear > 0.9, ocean.seaNear.toFixed(2));
  let hmax = 0, any = 0;
  for (let k = 0; k < 60; k++) { const h = ocean.heightAt(deep[0] + Math.sin(k) * 20, deep[1] + Math.cos(k * 1.3) * 20); hmax = Math.max(hmax, Math.abs(h)); if (h !== 0) any++; }
  ok('swimmers out there bob on the waves', any > 50 && hmax > 0.05 && hmax < 0.7, `max ${hmax.toFixed(2)} m`);
  ok('far past the waves\' reach the water lies flat', ocean.heightAt(deep[0] + 400, deep[1]) === 0);
  // the boat you are on: a calm patch
  for (let k = 0; k < 30; k++) ocean.calm(deep[0], deep[1]);
  let calm = 0; for (let k = 0; k < 20; k++) calm = Math.max(calm, Math.abs(ocean.heightAt(deep[0] + Math.sin(k) * 2, deep[1] + Math.cos(k) * 2)));
  ok('no swell through the deck of the boat you are on', calm < 0.01, calm.toFixed(3));
  for (let k = 0; k < 30; k++) ocean.calm(null);
  // the spray: up, then down
  ocean.spray(deep[0], 0.1, deep[1], 10, 4);
  const pts = scene.children.find((c) => c.isPoints), pos = pts.geometry.getAttribute('position');
  const top = () => { let y = -1e9; for (let i = 0; i < pos.count; i++) if (pos.getY(i) > -1000) y = Math.max(y, pos.getY(i)); return y; };
  ocean.tick(0.1); const y1 = top();
  for (let k = 0; k < 6; k++) ocean.tick(0.1);
  const y2 = top();
  ok('spray is thrown up', y1 > 0.2, y1.toFixed(2));
  ok('...and falls back and fades', (() => { for (let k = 0; k < 30; k++) ocean.tick(0.1); return top() < -1000 || top() < y2; })());
}

console.log(`\n${n - bad}/${n} passed`);
if (bad) process.exit(1);
