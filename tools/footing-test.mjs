// Big stones and lying wood on slopes (footing.js): set down to the ground's low side instead of hanging in the air on
// the downhill side, and left out where the ground falls away more than they could cover.
import { readFileSync } from 'fs';
import { sample, biome } from '../src/world.js';
import { hash2, vnoise } from '../src/noise.js';
import { FOOTED, footY } from '../src/footing.js';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const sink = { crag: 0.5, hoodoo: 0.4 }, res = { crag: [0, 0, 0], hoodoo: [0, 0, 0], log: [0, 0, 0] };
for (let wj = -500; wj < 500; wj++) for (let wi = -500; wi < 500; wi++) {
  const r = hash2(wi * 3 + 1, wj * 7 + 2); if (r > 0.82) continue;
  const x = (wi + hash2(wi, wj * 5 + 9)) * 4, z = (wj + hash2(wi * 11 + 3, wj)) * 4;
  const t = r >= 0.24 && r < 0.2418 ? 'crag' : r >= 0.113 && r < 0.1145 ? 'hoodoo' : r >= 0.53 && r < 0.534 ? 'log' : null; if (!t) continue;
  const s = sample(x, z), b = biome(s), st = vnoise(x * 0.0035 + 61, z * 0.0035 - 14);
  if (t === 'crag' && !(b === 'mountain' && s.h > 18 && s.h <= 48 && st < -0.2)) continue;
  if (t === 'hoodoo' && !(b === 'desert' && st > 0.3)) continue;
  if (t === 'log' && !(b === 'forest' && st >= -0.18 && st <= 0.28)) continue;
  const rr = hash2(wi + 77, wj - 31), y = footY(t, x, z, s.h, rr), R = res[t];
  R[0]++; if (y === null) { R[2]++; continue; }
  let gap;
  if (t === 'log') { const sc = 0.75 + rr * 0.6, a = rr * 6.283, dx = Math.cos(a) * 2.6 * sc, dz = -Math.sin(a) * 2.6 * sc; gap = y + 0.24 - Math.min(sample(x + dx, z + dz).h, sample(x - dx, z - dz).h); }
  else { const F = FOOTED[t], sc = F[1] + rr * F[2]; let lo = Infinity; for (let k = 0; k < 16; k++) { const a = k * 0.3927; lo = Math.min(lo, sample(x + Math.cos(a) * F[0] * sc, z + Math.sin(a) * F[0] * sc).h); } gap = y - sink[t] * sc - lo; }
  if (gap > 0.3) R[1]++;
}
for (const t in res) ok(`${t}: none hangs more than 30 cm off the ground (${res[t][1]} of ${res[t][0]}; ${res[t][2]} left off ground too steep)`, res[t][0] > 10 && res[t][1] <= res[t][0] * 0.03 && res[t][2] < res[t][0] * 0.4);
ok('chunks.js sets them down by it', readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8').includes('fy = footY(t, x, z, s.h, hash2(wi + 77, wj - 31))'));
console.log(fail ? `\n${fail} FAILED` : '\nall footing tests passed');
process.exit(fail ? 1 : 0);
