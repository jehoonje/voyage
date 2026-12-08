// The river pools sunk in steep ground (world.js PIT_RAMPS): from the water of each, walking straight up its path
// with the real physics gets you out without sliding back, and onto a wide stretch of ground you can walk on.
//
//   node tools/pits-test.mjs
import { sample, PIT_RAMPS } from '../src/world.js';
import { createPhysics, SWIM_Y } from '../src/physics.js';

const h = (x, z) => sample(x, z).h;
const walk = (x, z) => { if (h(x, z) < -1.15) return false; const gx = (h(x + 0.6, z) - h(x - 0.6, z)) / 1.2, gz = (h(x, z + 0.6) - h(x, z - 0.6)) / 1.2; return Math.hypot(gx, gz) <= 1.05; };
const phys = createPhysics({ solidsNear(x, z, out) { out.length = 0; } }, { colliders: () => [] });
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

for (const [x0, z0, dx, dz, L] of PIT_RAMPS) {
  ok(`(${x0}, ${z0}) starts at the water`, h(x0 - dx * 2.5, z0 - dz * 2.5) < -1.15);
  const P = { x: x0 - dx * 2.5, z: z0 - dz * 2.5, y: SWIM_Y, vx: 0, vz: 0, vy: 0, grounded: true, swim: true, pace: 1, runPace: 1 };
  let top = -9, slid = 0;
  for (let t = 0; t < 200 && top < L + 8; t += 1 / 30) {
    phys.step(P, 1 / 30, dx, dz, false);
    if (P.sliding) slid++;
    top = Math.max(top, (P.x - x0) * dx + (P.z - z0) * dz);
  }
  // and from the top, plenty of ground to walk on (not another shelf in the pit)
  const sx = Math.round(x0 + dx * (L + 6)), sz = Math.round(z0 + dz * (L + 6));
  const seen = new Set([sx + ',' + sz]), q = walk(sx, sz) ? [[sx, sz]] : [];
  while (q.length && seen.size < 20000) { const [x, z] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + a) + ',' + (z + b); if (!seen.has(k) && walk(x + a, z + b)) { seen.add(k); q.push([x + a, z + b]); } } }
  ok(`(${x0}, ${z0}) walks up and out`, top >= L + 8 && slid === 0 && seen.size >= 20000, `reached ${top.toFixed(0)}/${L} m · slid ${slid} · ${seen.size} m² above`);
}
console.log(failed ? `${failed} failed` : 'pit checks passed');
process.exit(failed ? 1 : 0);
