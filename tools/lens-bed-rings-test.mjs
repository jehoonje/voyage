// The clay a lake left when it fell into the sky (colour only): rings round its bowl where the water stood a while as
// it fell, ~6 m apart, and a white crust at its old shore. Nothing drawn but the colours of the ground.
import { readFileSync } from 'node:fs';
import { sample, groundColor } from '../src/world.js';
import { LENSES } from '../src/lens.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
const L = LENSES.slice().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
let n = 0, S = 0, S2 = 0, rimW = 0, rn = 0;
for (let dx = -90; dx <= 90; dx += 3) for (let dz = -90; dz <= 90; dz += 3) {
  const x = L.x + dx, z = L.z + dz, s = sample(x, z); if (!(s.bed > 0)) continue;
  groundColor(s, x, z, o); const l = o[0] + o[1] + o[2];
  if (s.bed > 0.95) { S += l; S2 += l * l; n++; }
  if (s.bed > 0.25 && s.bed < 0.45) { rimW += Math.min(o[0], o[1], o[2]); rn++; }
}
const m = S / n, sd = Math.sqrt(S2 / n - m * m);
ok(n > 500, `${n} samples on the bed of the lens at ${L.x},${L.z}`);
ok(sd > 0.1, `rings round its bowl (spread ${sd.toFixed(3)}, was 0.057)`);
ok(m > 1.6, `the clay stays pale (${m.toFixed(2)}, was 1.84)`);
ok(rn > 10, `the old shore found (${rn} samples)`);
const w = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
ok(/bedRing: \[/.test(w) && /bedCrust: \[/.test(w) && w.includes('let bedRingK = 0;'), 'ring and crust colours, the rings worked out once a point');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
