// A river's banks are no sea beach (colour only): grey-brown gravel bars, sandy in patches, dark wet silt right at the
// water. The sea's own beaches stay pale sand; deserts, swamps and the blossom hills keep their ground.
import { readFileSync } from 'node:fs';
import { sample, groundColor, biome } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
let n = 0, now = [0, 0], was = [0, 0], wet = [0, 0], dry = [0, 0], sea = 0, seaChanged = 0;
for (let x = -5000; x < 5000; x += 7) for (let z = -5000; z < 5000; z += 131) {
  const s = sample(x, z); if (s.h < 0 || s.h > 1.4) continue;
  if (s.rw > 0.15 && s.rw < 0.5 && biome(s) !== 'desert') {
    groundColor(s, x, z, o); const L = o[0] + o[1] + o[2], wm = o[0] - o[2]; now[0] += L; now[1] += wm; n++;
    (s.h < 0.3 ? wet : dry)[0] += L; (s.h < 0.3 ? wet : dry)[1]++;
    const t = { ...s, rw: 0 }; groundColor(t, x, z, o); was[0] += o[0] + o[1] + o[2]; was[1] += o[0] - o[2];
  } else if (!s.rw && biome(s) === 'beach') {
    groundColor(s, x, z, o); const a = o.slice(); groundColor({ ...s, rw: 0 }, x, z, o); sea++; if (Math.abs(a[0] - o[0]) > 1e-9) seaChanged++;
  }
}
ok(n > 60 && sea > 500, `${n} samples on river banks, ${sea} on sea beaches`);
ok(now[1] / n < was[1] / n - 0.08, `the banks lose the beach's yellow for grey-brown gravel (warmth ${(now[1] / n).toFixed(3)}, was ${(was[1] / n).toFixed(3)})`);
ok(wet[0] / wet[1] < dry[0] / dry[1] - 0.15, `dark wet silt right at the water (${(wet[0] / wet[1]).toFixed(2)} vs ${(dry[0] / dry[1]).toFixed(2)} higher up)`);
ok(seaChanged === 0, 'the sea\'s beaches are exactly as they were');
ok(/gravel: \[/.test(readFileSync(new URL('../src/world.js', import.meta.url), 'utf8')), 'gravel and silt sit in the colour table');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
