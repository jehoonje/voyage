// A sea beach (colour only): each its own sand, warm gold on one, near-white shell sand on another, and along the top
// of the wet sand the line of dark weed and drift the high tide left, in clumps with gaps. River banks keep theirs.
import { readFileSync } from 'node:fs';
import { sample, groundColor, biome } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
let n = 0, w = 0, w2 = 0, wr = 0, wn = 0, below = 0, belowDark = 0;
for (let x = -5000; x < 5000; x += 5) for (let z = -5000; z < 5000; z += 113) {
  const s = sample(x, z); if (s.riv || s.rw || biome(s) !== 'beach' || s.h < 0) continue;
  groundColor(s, x, z, o); const l = o[0] + o[1] + o[2]; n++; w += o[0] - o[2]; w2 += (o[0] - o[2]) ** 2;
  if (Math.abs(s.h - 1.15) < 0.08) { wn++; if (l < 1.9) wr++; }
  if (s.h < 0.7 && s.h > 0.1) { below++; if (l < 1.9) belowDark++; }
}
const m = w / n;
ok(n > 3000, `${n} samples on sea beaches`);
ok(Math.sqrt(w2 / n - m * m) > 0.05, `each beach its own sand, gold to shell-white (spread of warmth ${Math.sqrt(w2 / n - m * m).toFixed(3)}, was 0.033)`);
ok(wr / wn > 0.15 && wr / wn < 0.6, `a dark line of weed along the high-tide mark, in clumps (${wr} of ${wn})`);
ok(belowDark / below < 0.05, `and only there: the sand below it stays sand (${belowDark} of ${below})`);
const src = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
ok(/wrack: \[/.test(src) && /beachShell: \[/.test(src), 'the beach colours sit in the colour table');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
