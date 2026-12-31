// Each tree a green of its own, as a real wood is (colour only: the instance colour each tree already had): some a
// warmer yellow-green, some a cooler blue-green, on the whole the same; the dry scrub and the palms keep theirs.
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
ok(src.includes("const LEAF_HUE = new Set(['pine', 'spire', 'broad', 'jungle', 'birch', 'willow', 'bush', 'fern', 'bigleaf'])") && !/LEAF_HUE = new Set\([^)]*'dry'/.test(src) && !/LEAF_HUE = new Set\([^)]*'palm'/.test(src), 'the woods\' leaves vary; the dry scrub and the palms do not');
// the same sums as chunks.js, over many trees
const tint = (rr, hued) => { const v = 0.82 + rr * 0.36, hue = hued ? ((rr * 13.37) % 1) - 0.5 : 0; return [v * (1 + 0.16 * hue), 0.9 + rr * 0.2, v * (1 - 0.22 * hue)]; };
let warm = 0, cool = 0, mr = 0, mr0 = 0, sd = 0, sd0 = 0; const N = 5000;
for (let i = 0; i < N; i++) {
  const rr = (i + 0.5) / N, a = tint(rr, true), b = tint(rr, false), q = a[0] - a[2], q0 = b[0] - b[2];
  if (q > 0.1) warm++; if (q < -0.1) cool++; mr += a[0] + a[1] + a[2]; mr0 += b[0] + b[1] + b[2]; sd += q * q; sd0 += q0 * q0;
}
ok(warm > N * 0.15 && cool > N * 0.15, `some trees warmer, some cooler (${warm} warm, ${cool} cool of ${N})`);
ok(Math.abs(mr - mr0) / mr0 < 0.01, `on the whole as bright as before (${(mr / N).toFixed(3)} vs ${(mr0 / N).toFixed(3)})`);
ok(sd > sd0 * 3, 'the hue spreads tree to tree, not only the brightness');
ok(src.includes("LEAF_HUE.has(tint) && t !== 'snowpine'"), 'the snowy firs keep their colour, so their snow stays white');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
