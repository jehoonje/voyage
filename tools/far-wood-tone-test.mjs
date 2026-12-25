// A forest from afar takes the colour of the wood that grows there (farland.js woodTone): fir woods darker and bluer,
// birch groves lighter and yellower, broadleaf woods as before, the change soft across the woods' edges. The same stand
// field that picks the near trees (chunks.js → vegetation.js pickVegetation), so the far colour matches the trees you reach.
import { readFileSync } from 'node:fs';
import { vnoise } from '../src/noise.js';
import { woodTone } from '../src/farland.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const lum = (k) => 0.3 * k[0] * 0.25 + 0.59 * k[1] * 0.37 + 0.11 * k[2] * 0.16;
const base = lum([1, 1, 1]);
const kinds = { fir: [], birch: [], broad: [] };
const steps = [];
for (let i = 0; i < 400; i++) for (let j = 0; j < 400; j++) {
  const x = i * 23.7 - 4700, z = j * 23.7 - 4700, stand = vnoise(x * 0.0035 + 61, z * 0.0035 - 14), t = woodTone(x, z);
  const k = stand < -0.18 ? 'fir' : stand > 0.28 ? 'birch' : 'broad';
  if (k !== 'broad' || Math.abs(stand) < 0.08) kinds[k].push(t);
  if (i) { const t2 = woodTone(x - 23.7, z), d = Math.abs(lum(t) - lum(t2)) / base; if (d > 0.002) steps.push(d); }
}
const avg = (a, q) => a.reduce((s, t) => s + t[q], 0) / a.length, mean = (a) => [0, 1, 2].map((q) => avg(a, q));
const F = mean(kinds.fir), B = mean(kinds.birch), D = mean(kinds.broad);
ok(lum(F) / base < 0.85 && F[2] / F[0] > 1.25, `fir woods darker and bluer from afar  ${(lum(F) / base).toFixed(2)} · b/r ${(F[2] / F[0]).toFixed(2)}`);
ok(lum(B) / base > 1.08 && B[0] > B[2], `birch groves lighter and yellower  ${(lum(B) / base).toFixed(2)}`);
ok(D.every((v) => Math.abs(v - 1) < 0.01), `broadleaf woods as before  ${D.map((v) => v.toFixed(3)).join(' ')}`);
steps.sort((a, b) => a - b);
const med = steps[steps.length >> 1], p95 = steps[Math.floor(steps.length * 0.95)];
// (a wood's edge is where the stand crosses its line, and the near trees change there at once; afar the colour fades
// over a few corners: most steps a small part of the whole difference, only where the field is steepest more)
ok(med < 0.04 && p95 < 0.12, `soft across the woods' edges: steps between far corners  median ${(med * 100).toFixed(1)}% · 95th ${(p95 * 100).toFixed(1)}%`);
// the near trees: the same field and thresholds decide (fir wood below -0.18, birch grove above 0.28)
const veg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8'), chunks = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
ok(veg.includes("if (stand < -0.18) return r < 0.3 ? 'pine'") && veg.includes("if (stand > 0.28) return r < 0.34 ? 'birch'"), 'the near woods pick firs and birches by the same stand');
ok(chunks.includes('vnoise(x * 0.0035 + 61, z * 0.0035 - 14)'), 'from the same field');
const src = readFileSync(new URL('../src/farland.js', import.meta.url), 'utf8');
ok(src.includes("wd && b === 'forest' && wd !== CHERRY ? woodTone(x, z) : null"), 'only the forest biome (jungle, swamp and the blossom groves keep theirs)');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
