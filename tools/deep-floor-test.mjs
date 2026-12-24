// The deep floor as a diver finds it (colour only): pale sand plains and dark silt in the hollows, not one green-grey.
// The reefs' rock, rivers and the shallows keep theirs.
import { readFileSync } from 'node:fs';
import { sample, groundColor } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
let n = 0, L = 0, L2 = 0;
for (let x = -6000; x < 6000; x += 13) for (let z = -6000; z < 6000; z += 97) {
  const s = sample(x, z); if (s.h > -20 || s.riv || s.seaRock > 0.3) continue;
  groundColor(s, x, z, o); const l = o[0] + o[1] + o[2]; L += l; L2 += l * l; n++;
}
const m = L / n, sd = Math.sqrt(L2 / n - m * m);
ok(n > 1000, `${n} samples on the deep floor`);
ok(sd > 0.1, `sand plains and silt hollows (spread ${sd.toFixed(3)}, was 0.028)`);
ok(m > 0.85 && m < 1.2, `and still a dim floor (${m.toFixed(3)}, was 0.940)`);
const w = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
ok(/deepSand: \[/.test(w) && /deepSilt: \[/.test(w) && w.includes("const dpf = sh < -12 && !s.riv"), 'only past 12 m down, off the reefs and rivers');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
