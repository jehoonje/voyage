// The forest floor's mushrooms and the water lilies each a shade of their own (chunks.js smallShade): caps lighter or darker,
// lily pads yellower or a deeper blue-green, about as bright as before, and on the program the bones' material already had.
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const veg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8');
const i = src.indexOf('export function smallShade'), body = src.slice(i, src.indexOf('\n}\n', i) + 2);
const smallShade = new Function(body.replace('export function smallShade', 'return function'))();
for (const lily of [false, true]) {
  const N = 4000; let l = 0, lo = 9, hi = 0, yel = 0, blu = 0;
  for (let q = 0; q < N; q++) {
    const [r, g, b] = smallShade((q + 0.5) / N, lily), v = 0.3 * r + 0.59 * g + 0.11 * b;
    l += v; lo = Math.min(lo, v); hi = Math.max(hi, v); if (r - b > 0.1) yel++; if (b - r > 0.1) blu++;
  }
  l /= N;
  const name = lily ? 'lily pads' : 'mushrooms';
  ok(Math.abs(l - 1) < 0.04, `${name}: as bright as before on average  ${l.toFixed(3)}`);
  ok(hi - lo > 0.15, `${name}: some lighter, some darker  ${lo.toFixed(2)}..${hi.toFixed(2)}`);
  if (lily) ok(yel > N * 0.2 && blu > N * 0.2, `lily pads: some yellower, some bluer  ${(yel / N * 100).toFixed(0)}% · ${(blu / N * 100).toFixed(0)}%`);
}
ok(['mushrooms', 'agarics', 'lilies'].every((t) => new RegExp(`\\b${t}: \\[\\[G\\.\\w+, M\\.bone\\]\\]`).test(veg)) && /\bbones: \[\[G\.bones, M\.bone\]\]/.test(veg), 'all wear the bones material');
ok(/STONE_VARY = new Set\([^)]*'bones'/.test(src), "and the bones' coloured program is still built (no new program)");
ok(src.includes('STONE_VARY.has(t) || SMALL_VARY.has(t) ||'), 'the warm-up knows they are coloured');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
