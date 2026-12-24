// Round the foot of the great falls, where the spray never stops (colour only): dark wet ground and thick bright moss
// in patches. Up on the tableland, and away from the falls, nothing changes. Colouring costs no more.
import { readFileSync } from 'node:fs';
import { sample, groundColor } from '../src/world.js';
import { fallsDist } from '../src/wonders.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
const [cx, cz] = [-3465, 2183];
let n = 0, L = 0, G = 0, fn = 0, fL = 0;
for (let dx = -300; dx <= 300; dx += 3) for (let dz = -300; dz <= 300; dz += 3) {
  const x = cx + dx, z = cz + dz, s = sample(x, z); if (s.lift || s.h < -0.3) continue;
  const d = fallsDist(x, z); groundColor(s, x, z, o);
  if (d < 40) { n++; L += o[0] + o[1] + o[2]; G += o[1] - o[0]; } else if (d > 150 && d < 250) { fn++; fL += o[0] + o[1] + o[2]; }
}
ok(n > 50 && fn > 200, `${n} samples at the falls' foot, ${fn} further off`);
ok(L / n < fL / fn - 0.2, `the spray keeps the ground dark and wet (${(L / n).toFixed(2)} vs ${(fL / fn).toFixed(2)} away from it)`);
ok(G / n > 0.08, `bright moss in patches (green ${(G / n).toFixed(3)})`);
const w = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
ok(/sprayMoss: \[/.test(w) && w.includes('if (!s.lift && sh > -0.3 && sh < 30 && nearFalls(x, z))'), 'only below the rim, near the falls');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
