// Each tree trunk a bark of its own (chunks.js barkShade): lighter or darker, warmer or greyer, the overall brightness
// about as before, snow on the bark never tinted, and no new drawing program (the brown bark's coloured one was the logs').
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('export function barkShade'), src.indexOf('\n}\n', src.indexOf('export function barkShade')) + 2);
const barkShade = new Function(body.replace('export function barkShade', 'return function') )();
const N = 4000; let sum = 0, warm = 0, cool = 0, minV = 9, maxV = 0, snowTint = 0, sMin = 9, sMax = 0;
for (let i = 0; i < N; i++) {
  const rr = (i + 0.5) / N, [r, g, b] = barkShade(rr, false), l = 0.3 * r + 0.59 * g + 0.11 * b;
  sum += l; minV = Math.min(minV, l); maxV = Math.max(maxV, l);
  if (r - b > 0.12) warm++; if (b - r > 0.12) cool++;
  const s = barkShade(rr, true); if (s[0] !== s[1] || s[1] !== s[2]) snowTint++; sMin = Math.min(sMin, s[0]); sMax = Math.max(sMax, s[0]);
}
const mean = sum / N;
ok(Math.abs(mean - 1) < 0.04, `the trunks as bright as before on average  ${mean.toFixed(3)}`);
ok(maxV - minV > 0.25, `some trunks darker, some lighter  ${minV.toFixed(2)}..${maxV.toFixed(2)}`);
ok(warm > N * 0.15 && cool > N * 0.15, `some warmer red-brown, some greyer  warm ${(warm / N * 100).toFixed(0)}% · grey ${(cool / N * 100).toFixed(0)}%`);
ok(snowTint === 0 && sMin > 0.9 && sMax < 1.05, `snow on the bark: lighter or darker only, never tinted  ${sMin.toFixed(2)}..${sMax.toFixed(2)}`);
ok(/BIRCH_BARK = TYPES\.birch\[0\]\[1\], PALM_BARK = TYPES\.palm\[0\]\[1\], DATE_BARK = TYPES\.datepalm\[0\]\[1\], BARK_VARY = new Set\(\[TREE_MAT\.bark, TYPES\.snowlog\[0\]\[1\], BIRCH_BARK, PALM_BARK, DATE_BARK, TYPES\.spire\[0\]\[1\]\]\)/.test(src), 'the brown bark and the snowy bark (they already had coloured programs, for the logs), the birches\', the coconut and the date palms\' (a program each more, warmed up at the start)');
ok(['log', 'snowlog'].every((t) => new RegExp(`STONE_VARY = new Set\\([^)]*'${t}'`).test(src)), 'the logs that made those coloured programs are still coloured');
ok(src.includes("(BARK_VARY.has(mat) && t !== 'pine' && t !== 'snowpine')"), 'the warm-up still builds the uncoloured bark program too (the models that wear the oaks bark)');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
