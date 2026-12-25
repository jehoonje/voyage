// Finding the land (sample) looks only at the pit ramps near a point (sorted into 512 m squares), not at all 31 of
// them four times over: the same land, found quicker.
import { readFileSync } from 'node:fs';
import { PIT_RAMPS, pitFade, nearPit, sample } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// the old full scans, for comparison
const fadeAll = (x, z) => { let f = 0; for (const r of PIT_RAMPS) { const d = Math.max(Math.abs(x - r[0]), Math.abs(z - r[1])); if (d < 160) f = Math.max(f, 1 - sst(120, 160, d)); } return f; };
const nearAll = (x, z) => PIT_RAMPS.some((r) => Math.abs(x - r[0]) < 160 && Math.abs(z - r[1]) < 160);
let bad = 0, n = 0;
for (const r of PIT_RAMPS) for (let dx = -420; dx <= 420; dx += 13) for (let dz = -420; dz <= 420; dz += 29) {
  const x = r[0] + dx, z = r[1] + dz; n++;
  if (Math.abs(pitFade(x, z) - fadeAll(x, z)) > 1e-12 || nearPit(x, z) !== nearAll(x, z)) bad++;
}
ok(n > 10000 && bad === 0, `round every ramp the same answers as looking at all of them (${n} points, ${bad} differ)`);
ok(Number.isFinite(sample(1e6, -1e6).h), 'far out, with no ramp near, the land is still found');
ok(readFileSync(new URL('../src/world.js', import.meta.url), 'utf8').includes('const rampsNear = (x, z) =>'), 'the ramps are looked up by square');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
