// Up a mountain the firs grow a darker, bluer green (chunks.js pineHeightShade): unchanged in the lowland woods, a
// gradual change with height (no line), never darker than a deep green, and only the plain firs (the snowy ones keep theirs).
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const i = src.indexOf('export function pineHeightShade'), body = src.slice(i, src.indexOf('\n}\n', i) + 2);
const f = new Function(body.replace('export function pineHeightShade', 'return function'))();
const lum = (k) => 0.3 * k[0] + 0.59 * k[1] + 0.11 * k[2];
ok([0, 5, 12, 18].every((y) => f(y).every((c) => c === 1)), 'the lowland woods as they were (up to 18 m)');
const top = f(60);
ok(lum(top) > 0.85 && lum(top) < 0.92, `high firs about a tenth darker  ${lum(top).toFixed(3)}`);
ok(top[2] / top[0] > 1.12, `and bluer  b/r ${(top[2] / top[0]).toFixed(3)}`);
let jump = 0; for (let y = 0; y < 80; y += 0.5) jump = Math.max(jump, Math.abs(lum(f(y + 0.5)) - lum(f(y))));
ok(jump < 0.006, `gradual, no line on the slope  largest step per half metre ${jump.toFixed(4)}`);
ok(src.includes("if (t === 'pine') { const k = pineHeightShade(L[q * 6 + 1])"), 'only the plain firs, on the instance colour they already had');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
