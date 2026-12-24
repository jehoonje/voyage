// Each palm's crown its own green (chunks.js palmShade): deeper or fresher, about one in six gone a sun-tired yellow-green,
// and no paler on the whole (pale-toned plants are not wanted). Colour only: the palms' instance colour was already there.
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const i = src.indexOf('export function palmShade'), body = src.slice(i, src.indexOf('\n}\n', i) + 2);
const palmShade = new Function(body.replace('export function palmShade', 'return function'))();
const N = 6000; let lum = 0, yellow = 0, deep = 0, fresh = 0;
for (let q = 0; q < N; q++) {
  const [r, g, b] = palmShade((q + 0.5) / N), l = 0.3 * r + 0.59 * g + 0.11 * b;
  lum += l; if (b < 0.7) yellow++; else if (b > r + 0.05) deep++; else if (r > b + 0.05) fresh++;
}
lum /= N;
ok(lum < 1.03, `no paler on the whole  ${lum.toFixed(3)}`);
ok(lum > 0.95, `nor darker  ${lum.toFixed(3)}`);
ok(yellow > N * 0.12 && yellow < N * 0.2, `about one palm in six yellowing  ${(yellow / N * 100).toFixed(0)}%`);
ok(deep > N * 0.15 && fresh > N * 0.15, `the rest deeper or fresher greens  deep ${(deep / N * 100).toFixed(0)}% · fresh ${(fresh / N * 100).toFixed(0)}%`);
ok(src.includes("if (tint === 'palm') {") && src.includes("hue = LEAF_HUE.has(tint)"), 'drawn through the instance colour the palms already had');
ok(!/LEAF_HUE = new Set\([^)]*'(palm|dry)'/.test(src), 'the dry scrub keeps its colour');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
