// A swamp's ground is no one moss colour (colour only): dark peat in broad patches, bright cushions of sphagnum,
// and rust-orange iron seeps where the water stands at the mud's edge. Overall as dark as it was.
import { readFileSync } from 'node:fs';
import { sample, groundColor, biome } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
const stat = (f) => {
  let n = 0, L = 0, L2 = 0, rust = 0;
  for (let x = -6000; x < 6000; x += 9) for (let z = -6000; z < 6000; z += 97) {
    const s = sample(x, z); if (biome(s) !== 'swamp' || s.h < 0) continue;
    f(s); groundColor(s, x, z, o); const l = o[0] + o[1] + o[2]; L += l; L2 += l * l; n++; if (o[0] > o[1] * 1.45) rust++;
  }
  const m = L / n; return { n, m, sd: Math.sqrt(L2 / n - m * m), rust };
};
const A = stat(() => {});
ok(A.n > 200, `${A.n} samples in swamps`);
ok(A.sd > 0.08, `the bog is patched: peat, moss cushions (spread ${A.sd.toFixed(3)}, was 0.045)`);
ok(Math.abs(A.m - 0.689) < 0.06, `and about as dark as it was (${A.m.toFixed(3)} vs 0.689)`);
ok(A.rust > 0, `rust-orange iron seeps at the water's edge here and there (${A.rust})`);
ok(/sphagnum: \[/.test(readFileSync(new URL('../src/world.js', import.meta.url), 'utf8')), 'peat, sphagnum and iron seep sit in the colour table');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
