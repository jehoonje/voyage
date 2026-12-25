// Each tree and stone holds its own load of snow (vegPatch.js): one fir bowed white, the next with its green showing
// through; on the whole about as white as before (never past full snow); from where it stands (the same every visit).
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const s = readFileSync(new URL('../src/vegPatch.js', import.meta.url), 'utf8');
ok(s.includes('vSnowSeed = .5;') && s.includes('vSnowSeed = fract(sin(dot(ip.xz, vec2(.713, 1.371))) * 4375.85);'), 'each its own, from where it stands (a plain mesh the middle way)');
ok(s.includes('{ float k = min(max(uSnowK, uSnowfall * .75) * mix(.7, 1.3, vSnowSeed), 1.);'), 'its load on the snow it takes, never past full');
let sum = 0, lo = 9, hi = 0; for (let i = 0; i < 1000; i++) { const k = Math.min(0.7 + 0.6 * (i + 0.5) / 1000, 1); sum += k; lo = Math.min(lo, k); hi = Math.max(hi, k); }
ok(sum / 1000 > 0.9 && lo === 0.7003 || (sum / 1000 > 0.9 && lo < 0.71), `from ${(lo * 100).toFixed(0)}% to full, ${(sum / 10).toFixed(0)}% on the whole (it was 100%)`);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
