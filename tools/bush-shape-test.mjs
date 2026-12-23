// The bush grows as a shrub's few clumps, not one ball: same 26 leaf cards (same load), sitting on the ground rather
// than half sunk into it, about as big as before, and shaded as before on the whole (the brightness kept).
import { buildModels } from '../src/treeModels.js';
import { readFileSync } from 'fs';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const g = buildModels().bush, P = g.attributes.position, C = g.attributes.color;
ok('26 leaf cards, as before', P.count === 26 * 6);
let s = 0, low = 9, high = -9, reach = 0;
for (let i = 0; i < P.count; i++) { s += C.getX(i); low = Math.min(low, P.getY(i)); high = Math.max(high, P.getY(i)); reach = Math.max(reach, Math.hypot(P.getX(i), P.getZ(i))); }
ok(`less of it sunk in the ground (lowest card corner ${low.toFixed(2)} m)`, low > -0.5);
ok(`about as big as before (height ${high.toFixed(2)}, reach ${reach.toFixed(2)})`, high > 1.3 && high < 1.85 && reach > 1.2 && reach < 1.7);
ok(`shaded as before on the whole (${(s / C.count).toFixed(3)} against 0.949)`, Math.abs(s / C.count - 0.949) < 0.02);
const src = readFileSync(new URL('../src/treeModels.js', import.meta.url), 'utf8');
ok('built from several clumps (four crowns)', (src.slice(src.indexOf('// bush: not one ball'), src.indexOf('M.bush = cards.geometry()')).match(/crown\(cards/g) || []).length === 4);
console.log(fail ? `\n${fail} FAILED` : '\nall bush-shape tests passed');
process.exit(fail ? 1 : 0);
