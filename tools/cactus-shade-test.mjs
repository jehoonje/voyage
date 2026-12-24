// Each cactus its own green (chunks.js cactusShade): bluer or more olive, never paler than the cacti were (their old
// shade topped out at 1.12), on the instance colour they already had.
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const i = src.indexOf('export function cactusShade'), body = src.slice(i, src.indexOf('\n}\n', i) + 2);
const cactusShade = new Function(body.replace('export function cactusShade', 'return function'))();
const N = 5000; let l = 0, hi = 0, warm = 0, cool = 0;
for (let q = 0; q < N; q++) {
  const [r, g, b] = cactusShade((q + 0.5) / N), v = 0.3 * r + 0.59 * g + 0.11 * b;
  l += v; hi = Math.max(hi, v); if (r - b > 0.12) warm++; if (b - r > 0.12) cool++;
}
l /= N;
ok(l <= 0.99 && l > 0.9, `no paler on the whole (the old shade averaged 0.99)  ${l.toFixed(3)}`);
ok(hi < 1.1, `the lightest cactus no lighter than before  ${hi.toFixed(3)}`);
ok(warm > N * 0.2 && cool > N * 0.2, `some olive, some bluer  ${(warm / N * 100).toFixed(0)}% · ${(cool / N * 100).toFixed(0)}%`);
ok(/STONE_VARY = new Set\([^)]*'cactus'/.test(src) && src.includes("if (t === 'cactus') { const k = cactusShade(rr)"), 'drawn through the instance colour the cacti already had');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
