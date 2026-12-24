// Under a seagrass meadow the shallow floor is its dark olive mat (colour only), as one sees it from a boat: the
// meadows read as one dark patch, not blades standing on bright sand. The reefs' rock, rivers and the deep keep theirs.
import { readFileSync } from 'node:fs';
import { sample, groundColor } from '../src/world.js';
import { meadowField } from '../src/seaFields.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
let inM = 0, Lm = 0, outM = 0, Lo = 0, deepSame = 0, deepN = 0;
for (let x = -4000; x < 4000; x += 7) for (let z = -4000; z < 4000; z += 61) {
  const s = sample(x, z); if (s.riv) continue;
  if (s.h < -16) { if (deepN < 300 && meadowField(x, z) > 0.62) { deepN++; groundColor(s, x, z, o); const a = o[0]; groundColor(s, x, z, o); if (a === o[0]) deepSame++; } continue; }
  if (s.h > -2 || s.h < -8 || s.seaRock > 0.3) continue;
  groundColor(s, x, z, o); const l = o[0] + o[1] + o[2], f = meadowField(x, z);
  if (f > 0.66) { inM++; Lm += l; } else if (f < 0.5) { outM++; Lo += l; }
}
ok(inM > 500 && outM > 500, `${inM} shallow samples under meadows, ${outM} on open sand`);
ok(Lm / inM < Lo / outM - 0.5, `the meadows' floor is a dark mat (${(Lm / inM).toFixed(2)} vs ${(Lo / outM).toFixed(2)} on open sand)`);
ok(deepN > 50 && deepSame === deepN, 'deep water keeps its floor');
const w = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
ok(/seagrassBed: \[/.test(w) && w.includes('sstep(0.52, 0.66, meadowField(x, z))'), 'it follows the same meadows the seagrass grows in (seaFields.js)');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
