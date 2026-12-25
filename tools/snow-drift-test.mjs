// Snow is never one white (colour only): long wind drifts, their hollows taking the sky's blue, their crests a
// warmer white. Thin snow at its edge stays plain white, so a snowy peak still reads as snow on the map.
import { readFileSync } from 'node:fs';
import { sample, groundColor, biome } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
let n = 0, b = 0, b2 = 0, L = 0;
for (let x = -6000; x < 6000; x += 13) for (let z = -6000; z < 6000; z += 71) {
  const s = sample(x, z); if (biome(s) !== 'snow') continue;
  groundColor(s, x, z, o); const bl = o[2] - o[0]; b += bl; b2 += bl * bl; L += o[0] + o[1] + o[2]; n++;
}
const m = b / n, sd = Math.sqrt(b2 / n - m * m);
ok(n > 2000, `${n} samples on snowy peaks`);
ok(sd > 0.025, `the snow goes from blue hollows to warm crests (spread of blue ${sd.toFixed(3)}, was 0.012)`);
ok(L / n > 2.7, `and stays bright snow (${(L / n).toFixed(2)}, was 2.85)`);
const w = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
ok(/snowBlue: \[/.test(w) && /snowWarm: \[/.test(w), 'the two snow tints sit in the colour table');
ok(w.includes('const sfull = sstep(0.75, 1, Math.max(peakSnow(s, d), snowy));'), 'thin snow at its edge stays plain white');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
