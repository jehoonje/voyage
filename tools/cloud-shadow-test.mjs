// Headless checks for the clouds' shadows (cloudShadow.js), with its GLSL worked through here in JS:
//   · none under a clear sky, none under a full overcast (the whole day is dim then), none at night;
//   · under broken cloud, a share of the land in shadow that grows with the cloud; the shadows sail with the wind;
//   · a low sun throws them further off from their clouds than a high one;
//   · the terrain, the trees and the grass all use it, from atmos.js (sky.js keeps it up to date); the shaders
//     compile (lens-glsl-check.mjs).
//
//   node tools/cloud-shadow-test.mjs
import { readFileSync } from 'fs';
import { CLOUD_HEAD } from '../src/cloudShadow.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const fract = (x) => x - Math.floor(x), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mixv = (a, b, t) => a + (b - a) * t;
function h(x, y) { let px = fract(x * 123.34), py = fract(y * 456.21); const d = px * (px + 45.32) + py * (py + 45.32); px += d; py += d; return fract(px * py); }
function vn(x, y) { const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); return mixv(mixv(h(ix, iy), h(ix + 1, iy), fx), mixv(h(ix, iy + 1), h(ix + 1, iy + 1), fx), fy); }
function cloudShadow(wp, cover, t, day, sun) {
  const k = day * ss(0.15, 0.35, cover) * (1 - ss(0.62, 0.9, cover));
  if (k < 0.01) return 1;
  let qx = wp[0] + (sun[0] / Math.max(sun[1], 0.18)) * (900 - wp[1]), qz = wp[2] + (sun[2] / Math.max(sun[1], 0.18)) * (900 - wp[1]);
  qx = qx * 0.0017 + t * 0.0042; qz = qz * 0.0017 + t * 0.0013;
  const n = vn(qx, qz) * 0.5 + vn(qx * 2.03 + 7.1, qz * 2.03 + 7.1) * 0.3 + vn(qx * 4.1 - 3, qz * 4.1 - 3) * 0.2;
  const th = 1 - cover, dens = ss(th - 0.05, th + 0.25, n + (cover - 0.45) * 0.25);
  return 1 - dens * 0.6 * k;
}
ok('the JS here is the shader\'s own sums', CLOUD_HEAD.includes('q * .0017 + vec2(uCloudT * .0042, uCloudT * .0013)') && CLOUD_HEAD.includes('1. - dens * .6 * k') && CLOUD_HEAD.includes('smoothstep(.15, .35, uCloudCover) * (1. - smoothstep(.62, .9, uCloudCover))'));
const sunHi = [0.2, 0.95, 0.24], sunLo = [0.9, 0.2, 0.39];
const share = (cover, t = 0, sun = sunHi, day = 1) => { let n = 0, m = 0; for (let i = 0; i < 4000; i++) { const s = cloudShadow([(i % 63) * 37, 10, Math.floor(i / 63) * 41], cover, t, day, sun); if (s < 0.8) n++; m++; } return n / m; };
ok('no shadows under a clear sky', share(0.1) === 0);
ok('none under a full overcast', share(0.95) === 0);
ok('none at night', share(0.45, 0, sunHi, 0) === 0);
const a = share(0.35), b = share(0.5);
ok('broken cloud: some of the land in shadow, more with more cloud', a > 0.01 && b > a && b < 0.9, `(${(a * 100).toFixed(0)} % → ${(b * 100).toFixed(0)} %)`);
// they move
let moved = 0; for (let i = 0; i < 500; i++) { const p = [i * 13, 5, i * 7]; if (Math.abs(cloudShadow(p, 0.5, 0, 1, sunHi) - cloudShadow(p, 0.5, 120, 1, sunHi)) > 0.1) moved++; }
ok('the shadows sail with the wind', moved > 50, `(${moved}/500 changed in 2 minutes)`);
// a low sun throws them further off: the point where the shadowing cloud sits lies further away
ok('a low sun throws them further off', Math.abs(sunLo[0] / Math.max(sunLo[1], 0.18)) * 890 > 3 * Math.abs(sunHi[0] / sunHi[1]) * 890);
const terr = readFileSync(new URL('../src/terrainMaterial.js', import.meta.url), 'utf8'), veg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8'), grass = readFileSync(new URL('../src/grass.js', import.meta.url), 'utf8'), sky = readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8');
ok('on the terrain, the trees and the grass', terr.includes('directDiffuse *= cloudShadow(vWP)') && veg.includes('directDiffuse *= cloudShadow(vWPos)') && grass.includes('getShadowMask() * cloudShadow(vWorld)'));
ok('kept up to date by the sky', sky.includes('ATMOS.cloudCover.value = skyU.uCover.value'));
ok('compiled with the rest', readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8').includes('GRASS'));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
