// The aurora worked out only in the layers a pixel's ray can cross a curtain in (sky.js aurora()): the same light as
// trying all thirty, from far fewer tries (jehoon, Dec 28: stops at sea by night, and paragliding: the sky is most of
// the screen there, and the aurora stands over a newcomer every clear night for a day: tonight.js).
//   node tools/aurora-skip-test.mjs
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const src = readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8');
ok('the aurora tries only its layers that can meet a curtain', src.includes('if (i < i0 || i > i1) continue;') && src.includes('float D1 = sqrt(max(log(n1 / .002), 0.) / k1)') && src.includes('if (abs(p.y - bend - .9) > D1 + .46 && abs(p.y - bend + 1.6) > D2 + .46) continue;'));

// the loop as sky.js has it, in JS: with (skip) and without the range worked out first
const fract = (x) => x - Math.floor(x), mix = (a, b, t) => a + (b - a) * t, sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const h21 = (x, y) => { let px = fract(x * 123.34), py = fract(y * 456.21); const dd = px * (px + 45.32) + py * (py + 45.32); px += dd; py += dd; return fract(px * py); };
const vn = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); return mix(mix(h21(ix, iy), h21(ix + 1, iy), fx), mix(h21(ix, iy + 1), h21(ix + 1, iy + 1), fx), fy); };
function aurora(d, t, jit, skip, count) {
  let acc = 0; const hd = Math.max(d[1], 0.025);
  const gap = Math.hypot(d[0], d[2]) / hd * 0.5 * (2.2 / 30), g2 = gap * gap * 1.35;
  const k1 = 1 / (1 / 34 + g2), k2 = 1 / (1 / 26 + g2), n1 = Math.sqrt(k1 / 34), n2 = Math.sqrt(k2 / 26);
  let i0 = 0, i1 = 29;
  const D1 = Math.sqrt(Math.max(Math.log(n1 / 0.002), 0) / k1), D2 = Math.sqrt(Math.max(Math.log(0.7 * n2 / 0.002), 0) / k2) / 1.15;
  if (skip) {
    const lo = Math.min(0.9 - D1, -1.6 - D2) - 2.16, hi = Math.max(0.9 + D1, -1.6 + D2) + 2.16, q = d[2] / hd * 0.5;
    if (Math.abs(q) > 1e-4) { const u = (lo / q - 1) / 2.2, w = (hi / q - 1) / 2.2, cl = (v) => Math.min(2, Math.max(-1, v)); i0 = Math.floor(cl(Math.min(u, w)) * 30 - jit); i1 = Math.ceil(cl(Math.max(u, w)) * 30 - jit); }
  }
  for (let i = 0; i < 30; i++) {
    if (i < i0 || i > i1) continue;
    const fi = (i + jit) / 30, alt = 1 + fi * 2.2, px = d[0] / hd * alt * 0.5, py = d[2] / hd * alt * 0.5;
    const bend = Math.sin(px * 0.32 + t * 0.021) * 1.25 + Math.sin(px * 0.71 - t * 0.034) * 0.45;
    if (skip && Math.abs(py - bend - 0.9) > D1 + 0.46 && Math.abs(py - bend + 1.6) > D2 + 0.46) continue;
    count.n++;
    const fold = (vn(px * 1.1 + t * 0.05, t * 0.03) - 0.5) * 0.9, off = py - bend - fold;
    const d1 = Math.abs(off - 0.9), d2 = Math.abs(off + 1.6) * 1.15;
    const sheet = Math.exp(-d1 * d1 * k1) * n1 + Math.exp(-d2 * d2 * k2) * 0.7 * n2;
    if (sheet < 0.004) continue;
    const x = px + fold * 2; let rays = vn(x * 22, t * 0.45) * 0.65 + vn(x * 7 + 3, t * 0.25) * 0.55;
    count.n += 2;
    rays = Math.pow(Math.min(1.4, Math.max(0, rays)), 2.6) * 1.4 + 0.12;
    acc += sheet * rays * (Math.exp(-fi * 2.4) * 1.1 + 0.1 * (1 - fi));
  }
  return acc * sst(0, 0.1, d[1]);
}
let worst = 0, all = { n: 0 }, few = { n: 0 }, px = 0;
for (const t of [0, 137.5, 2211.3]) for (let a = 0; a < 72; a++) for (let e = 0; e < 40; e++) {
  const el = 0.004 + (e / 40) ** 1.6 * 1.5, az = a / 72 * 6.2832, d = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
  const jit = fract(52.9829189 * fract(a * 0.06711056 + e * 0.00583715 + t * 0.013));
  const A = aurora(d, t, jit, false, all), B = aurora(d, t, jit, true, few); px++;
  worst = Math.max(worst, Math.abs(A - B));
}
ok('...the very same light, everywhere in the sky', worst === 0, `largest difference ${worst}, over ${px} directions`);
ok('...from far fewer looks into the noise', few.n < all.n * 0.7, `${(100 * few.n / all.n).toFixed(0)}% of them`);

// and the sky's shader still compiles
const { SKY_SHADERS } = await import('../src/sky.js');
const THREE = await import('three');
const inc = (s) => s.replace(/#include <(\w+)>/g, (_, k) => inc(THREE.ShaderChunk[k]));
const dir = mkdtempSync(join(tmpdir(), 'aur-')), file = join(dir, 'sky.frag');
writeFileSync(file, '#version 300 es\nprecision highp float; precision highp int;\n#define varying in\n#define texture2D texture\nout highp vec4 pc_fragColor;\n#define gl_FragColor pc_fragColor\nuniform mat4 viewMatrix; uniform vec3 cameraPosition;\n' + inc(SKY_SHADERS.frag()).replace(/^\s*precision[^\n]*\n/gm, ''));
let compiled = true, msg = '';
try { execSync(`glslangValidator ${file}`, { stdio: 'pipe' }); } catch (e) { compiled = false; msg = String(e.stdout || e.message).split('\n').slice(0, 8).join('\n'); }
rmSync(dir, { recursive: true, force: true });
ok('the sky\'s shader compiles', compiled, msg);
if (failed) { console.log(`\n${failed} failed`); process.exitCode = 1; } else console.log('\nall passed');
