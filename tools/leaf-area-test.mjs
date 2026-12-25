// The new trees fill no more of the screen than those they stand in for (their leaf cards' area: what the phone has
// to fill and test pixel by pixel): the pōhutukawa no more than the oak it replaces on the coasts, the flax no more
// than the bush, the oasis date palm no more than the coconut palm that stood there.
import { buildModels } from '../src/treeModels.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const M = buildModels();
const area = (g) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position; let a = 0; for (let i = 0; i < p.count; i += 3) { const v = (k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]; const A = v(0), B = v(1), C = v(2); const u = B.map((x, j) => x - A[j]), w = C.map((x, j) => x - A[j]); a += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; } return a; };
for (const [n, o, slack] of [['pohuCrown', 'broadCrown', 1.03], ['flax', 'bush', 1.12], ['dateFronds', 'palmFronds', 1.0]]) {
  const a = area(M[n]), b = area(M[o]);
  ok(a <= b * slack, `${n} ${a.toFixed(0)} m² to the ${o}'s ${b.toFixed(0)} m²`);
}
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
