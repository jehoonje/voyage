// Each weeping willow lets its curtain hang its own length (vegetation.js, treeModels.js CURTAIN_TAG): some sweeping
// nearly to the ground, some short; only the strands' lower corners move (told apart by a trace off their blue too small
// to see), never through the ground; the dome above and the jungle's vines (the same material) as they were.
import { readFileSync } from 'node:fs';
import { buildModels, CURTAIN_TAG } from '../src/treeModels.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const M = buildModels(), veg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8');
const tagged = (g) => { const c = g.attributes.color, p = g.attributes.position; let low = 0, high = 0, n = 0; for (let i = 0; i < c.count; i++) { if (c.getX(i) - c.getZ(i) > CURTAIN_TAG / 2) { n++; if (p.getY(i) < 3) low++; else high++; } } return { n, low, high }; };
const cur = tagged(M.willowCurtain), dome = tagged(M.willowDome), vines = tagged(M.jungVines);
ok(cur.n > 0 && cur.high === 0, `the curtain's lower corners alone told apart  ${cur.n} corners, all low`);
ok(dome.n === 0 && vines.n === 0, 'the dome and the jungle\'s vines untouched');
ok(CURTAIN_TAG * 255 < 0.25, `the trace unseen: ${(CURTAIN_TAG * 255).toFixed(2)} of 255 off the blue`);
const p = M.willowCurtain.attributes.position, c = M.willowCurtain.attributes.color;
let lo = Infinity, hi = -Infinity;
for (const f of [0.8, 1.25]) for (let i = 0; i < p.count; i++) if (c.getX(i) - c.getZ(i) > CURTAIN_TAG / 2) { const y = Math.max(4.4 - (4.4 - p.getY(i)) * f, 0.15); if (f === 1.25) lo = Math.min(lo, y); else hi = Math.max(hi, y); }
ok(lo >= 0.15 && hi > 1.5, `the longest reach ${lo.toFixed(2)} m off the ground, the shortest end ${hi.toFixed(1)} m up`);
ok(veg.includes('mix(.8, 1.25, palmHash(instanceMatrix[3].xz, 31.))') && veg.includes("key() + '|curtain'"), 'each willow its own length, in its own program key');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
