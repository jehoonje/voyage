// Round the salt flat's edge, as on a real playa (colour only): a brown clay crust, then a dirty grey-white rind, then
// the pure white salt. The flat's heart stays as white as it was.
import { readFileSync } from 'node:fs';
import { sample, groundColor } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0], B = {};
for (let x = -9000; x < 9000; x += 23) for (let z = -9000; z < 9000; z += 23) {
  const s = sample(x, z); if (!(s.salt > 0.01)) continue;
  groundColor(s, x, z, o); const k = s.salt > 0.97 ? 'heart' : s.salt > 0.7 ? 'rind' : s.salt > 0.15 ? 'clay' : null; if (!k) continue;
  const b = B[k] = B[k] || [0, 0, 0]; b[0] += o[0] + o[1] + o[2]; b[1] += o[0] - o[2]; b[2]++;
}
const L = (k) => B[k][0] / B[k][2], W = (k) => B[k][1] / B[k][2];
ok(B.heart && B.rind && B.clay && B.clay[2] > 5, `samples: heart ${B.heart?.[2]}, rind ${B.rind?.[2]}, clay ${B.clay?.[2]}`);
ok(L('clay') < L('rind') && L('rind') < L('heart'), `brighter toward the heart (${L('clay').toFixed(2)} → ${L('rind').toFixed(2)} → ${L('heart').toFixed(2)})`);
ok(W('clay') > W('heart') + 0.1, `the edge is a brown clay crust (warmth ${W('clay').toFixed(3)} vs ${W('heart').toFixed(3)})`);
ok(L('heart') > 2.65, `the heart stays white salt (${L('heart').toFixed(2)})`);
ok(/saltClay: \[/.test(readFileSync(new URL('../src/world.js', import.meta.url), 'utf8')), 'clay and rind sit in the colour table');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
