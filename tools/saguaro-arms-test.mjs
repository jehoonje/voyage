// A saguaro grows its arms only as it gets tall (treeModels.js aArm, vegetation.js SAGUARO_ARMS): the short ones a
// single stem, the middling one arm, most of the tall ones two; folded away into the stem, in the picture and in its
// shadow; the stem untouched (what you bump into the same).
import { readFileSync } from 'node:fs';
import { buildModels } from '../src/treeModels.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const M = buildModels(), g = M.cactus, A = g.attributes.aArm, P = g.attributes.position;
let n1 = 0, n2 = 0, stemOut = 0;
for (let i = 0; i < P.count; i++) { const a = A.getX(i), x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (a === 1) n1++; else if (a === 2) n2++; else if (Math.hypot(x, z) > 0.45) stemOut++; }
ok(n1 > 50 && n2 > 50 && stemOut === 0, `each arm told apart (${n1} and ${n2} corners), nothing left standing out of the stem (${stemOut})`);
const veg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8'), ch = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const size = new Function(`const CACTUS_UP = 1.3; return ${ch.match(/export const cactusSize = (\(rr\) => [^;]*);/)[1]}`)();
let none = 0, one = 0, two = 0; const N = 2000;
for (let q = 0; q < N; q++) { const s = size((q + 0.5) / N); if (s < 1.05) none++; else if (s < 1.45) one++; else two++; }
ok(none / N > 0.3 && one / N > 0.15 && two / N > 0.1, `the short ones bare ${(none / N * 100).toFixed(0)}%, one arm ${(one / N * 100).toFixed(0)}%, tall enough for two ${(two / N * 100).toFixed(0)}% (of those, about three in four grow it)`);
ok(veg.includes("M.cact.customProgramCacheKey = () => key() + '|arms';") && veg.includes('M.cact.userData.depth = depth;') && veg.includes('SAGUARO_ARMS); };'), 'in its own shader and its shadow\'s');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
