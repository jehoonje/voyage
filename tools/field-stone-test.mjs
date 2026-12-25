// The woods' and meadows' stones weathered (colour only): the grain of the stone, crusts of pale green-grey lichen on
// their open faces and the orange kind in fewer places, dark rain runs down their sides, a damp foot. Same shape, same
// triangles, as bright on the whole as before.
import { readFileSync } from 'node:fs';
import { buildModels } from '../src/treeModels.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const M = buildModels();
const before = { rock: [2.445, 0.366], boulder: [2.621, 0.44] };
for (const k of ['rock', 'boulder']) {
  const C = M[k].attributes.color, P = M[k].attributes.position; let s = 0, s2 = 0, foot = 0, fn = 0, top = 0, tn = 0, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < P.count; i++) { y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); }
  for (let i = 0; i < C.count; i++) {
    const l = C.getX(i) + C.getY(i) + C.getZ(i), t = (P.getY(i) - y0) / (y1 - y0); s += l; s2 += l * l;
    if (t < 0.08) { foot += l; fn++; } else if (t > 0.5) { top += l; tn++; }
  }
  const m = s / C.count, sd = Math.sqrt(s2 / C.count - m * m);
  ok(P.count === 972, `${k}: the same ${P.count} corners`);
  ok(sd > before[k][1] * 1.2, `${k}: lichen, grain and rain runs mottle it (spread ${sd.toFixed(3)}, was ${before[k][1]})`);
  ok(Math.abs(m - before[k][0]) < 0.08, `${k}: as bright as before on the whole (${m.toFixed(3)} vs ${before[k][0]})`);
  ok(foot / fn < top / tn, `${k}: a damp, darker foot (${(foot / fn).toFixed(2)} vs ${(top / tn).toFixed(2)} up top)`);
}
ok(readFileSync(new URL('../src/treeModels.js', import.meta.url), 'utf8').includes('M.rock = weathered(faceted('), 'painted once when the models are built: nothing more drawn');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
