// The land beyond keeps its snow: a snowy range seen from afar stays white (only a little mottled), and bare rock
// shows through only on the sheerest faces, not on every steep slope as it did (then a snowy range read as bare).
import { readFileSync } from 'fs';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const src = readFileSync(new URL('../src/farland.js', import.meta.url), 'utf8');
ok('snow is read from the land\'s own colour (world.js peakSnow)', src.includes('float snowK = smoothstep(.8, .86, min(vL.r, min(vL.g, vL.b))) * (1. - sea) * (1. - wood);'));
ok('snow stays white from afar, a little mottled', src.includes('g = mix(g, vL.rgb * (.95 + .07 * m), snowK);'));
ok('bare rock through the snow only on the sheerest faces', src.includes('* (1. - snowK * smoothstep(.42, .55, n.y));'));
ok('snow outshines the haze: hazed as if half as far, lit blue-white in shade (a snowy peak known from afar)', src.includes('airOver(col, normalize(vv), d * .5, vW.y, far, fogNear, fogFar), snowK * .85 * (1. - rock)') && src.includes('col += g * uAmb * .55 * snowK;'));
ok('the shaders are there for the GLSL check', src.includes('export const FAR_SHADERS'));
// the same rule as the shader, on the real high ground (64 m apart, as the far sheet is laid): how much of the snowy
// ground comes out white, before and after
const { sample, groundColor } = await import('../src/world.js');
const { hash2 } = await import('../src/noise.js');
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const step = 64, c = [0, 0, 0]; let n = 0, oldW = 0, newW = 0;
for (let x = -4000; x <= 4000; x += step) for (let z = -4000; z <= 4000; z += step) {
  const s = sample(x, z); if (s.h < 50) continue;
  groundColor(s, x, z, c); const vL = c.map((v) => v * 0.92); if (Math.min(...vL) < 0.8) continue;
  const hx = sample(x - step, z).h - sample(x + step, z).h, hz = sample(x, z - step).h - sample(x, z + step).h, ny = 2 * step / Math.hypot(hx, 2 * step, hz);
  const m = hash2(x * 0.3, z * 0.7), t2 = hash2(x * 1.3, z * 0.2);
  const g = vL.map((v) => v * (0.88 + 0.24 * m) * (1 - (1 - t2) * 0.14));
  const shade = (g, rock) => g.map((v, k) => v + ([0.45, 0.43, 0.39][k] * 0.65 + v * 0.35 - v) * rock);
  const o = shade(g, ss(0.92, 0.74, ny) * (1 - ss(0.72, 0.86, Math.min(...g))));
  const k = ss(0.8, 0.86, Math.min(...vL)), g2 = g.map((v, i) => v + (vL[i] * (0.95 + 0.07 * m) - v) * k);
  const nw = shade(g2, ss(0.92, 0.74, ny) * (1 - ss(0.72, 0.86, Math.min(...g2))) * (1 - k * ss(0.42, 0.55, ny)));
  n++; if (Math.min(...o) > 0.75) oldW++; if (Math.min(...nw) > 0.75) newW++;
}
ok(`snowy ground seen from afar comes out white: ${(newW / n * 100).toFixed(0)}% (was ${(oldW / n * 100).toFixed(0)}%) of ${n} points`, n > 100 && newW / n > 0.9 && newW > oldW);
console.log(fail ? `\n${fail} FAILED` : '\nall far-snow tests passed');
process.exit(fail ? 1 : 0);
