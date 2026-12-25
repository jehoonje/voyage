// The colossal stone head in the dunes, left to the desert for ages (colour only): dark varnish run down its cheeks,
// its foot scoured pale by blowing sand, sand drifted in what faces the sky. Same shape and corners.
import { readFileSync } from 'node:fs';
import { buildModels } from '../src/treeModels.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const g = buildModels().stonehead, C = g.attributes.color, N = g.attributes.normal, P = g.attributes.position;
let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < P.count; i++) { y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); }
let s = 0, s2 = 0, up = 0, un = 0, foot = 0, fn = 0, mid = 0, mn = 0, dark = 0;
for (let i = 0; i < C.count; i++) {
  const l = C.getX(i) + C.getY(i) + C.getZ(i), t = (P.getY(i) - y0) / (y1 - y0); s += l; s2 += l * l;
  if (N.getY(i) > 0.8) { up += C.getX(i) - C.getZ(i); un++; }
  if (t < 0.08) { foot += l; fn++; } else if (t > 0.3 && t < 0.7 && Math.abs(N.getY(i)) < 0.3) { mid += l; mn++; if (l < 0.9) dark++; }
}
const m = s / C.count;
ok(C.count === 30972, `the same ${C.count} corners`);
ok(Math.sqrt(s2 / C.count - m * m) > 0.36, `weathered: varnish runs and drifted sand mottle it (spread ${Math.sqrt(s2 / C.count - m * m).toFixed(3)}, was 0.356)`);
ok(foot / fn > mid / mn, `its foot scoured pale (${(foot / fn).toFixed(2)} vs ${(mid / mn).toFixed(2)} on its cheeks)`);
ok(dark > 0, `dark varnish runs down its cheeks (${dark} corners)`);
ok(up / un > 0.41, `sand lies in what faces the sky (warmth ${(up / un).toFixed(3)}, was 0.399)`);
ok(readFileSync(new URL('../src/treeModels.js', import.meta.url), 'utf8').includes("// a carved head left to the desert for ages (colour only)"), 'painted once when the models are built');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
