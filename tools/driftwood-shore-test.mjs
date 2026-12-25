// Driftwood lies along the shore, as the sea leaves it (footing.js deadYaw): its length across the beach's slope, parallel
// to the waterline, give or take; set down at its own ends; and the same pieces as before (which are left out is still
// judged the old way: no more of them to draw). Logs in the woods keep their own turn.
import { readFileSync } from 'node:fs';
import { sample, biome } from '../src/world.js';
import { deadYaw, footY } from '../src/footing.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
let n = 0, along = 0;
for (let r = 60; r < 2500 && n < 300; r += 7) for (let a = 0; a < 60 && n < 300; a++) {
  const x = r * Math.cos(a * 0.1047), z = r * Math.sin(a * 0.1047), s = sample(x, z);
  if (biome(s) !== 'beach' || s.h < 0.9 || s.h > 3) continue;
  const gx = sample(x + 1.5, z).h - sample(x - 1.5, z).h, gz = sample(x, z + 1.5).h - sample(x, z - 1.5).h, g = Math.hypot(gx, gz);
  if (g < 0.08) continue;
  const rr = ((x * 12.9898 + z * 78.233) % 1 + 1) % 1, y = deadYaw('driftwood', x, z, rr), dx = Math.cos(y), dz = -Math.sin(y);
  n++; if (Math.abs((dx * gx + dz * gz) / g) < 0.45) along++; // (within ~27° of the waterline)
}
ok(n > 50 && along / n > 0.85, `driftwood lies along the waterline  ${(along / n * 100).toFixed(0)}% of ${n} pieces within ~27°`);
ok(deadYaw('log', 10, 20, 0.3) === 0.3 * 6.283, 'a log in the woods keeps its own turn');
const src = readFileSync(new URL('../src/footing.js', import.meta.url), 'utf8'), ch = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
ok(src.includes('if (Math.max(h1, h2, h) - Math.min(h1, h2, h) > 0.7) return null;') && src.indexOf('return null;') < src.indexOf("const b = deadYaw(t, x, z, rr)"), 'which pieces lie there judged as before (no more to draw)');
ok(ch.includes("t === 'driftwood' ? deadYaw(t, L[q * 6], L[q * 6 + 2], rr) : rr * 6.283") && ch.includes('const a = deadYaw(t, x, z, rr), dx = Math.cos(a), dz = -Math.sin(a);'), 'drawn and stepped onto along the same line');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
