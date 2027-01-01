// Deadwood on the woods' floor (a round of jehoon's "graphics better all over"): fallen trunks and stumps, mossy on
// top, pale wood at their broken ends, light (a hundred or so triangles), and something to step onto.
import { readSrc } from './read-src.mjs';
import { readFileSync } from 'fs';
import { buildModels } from '../src/treeModels.js';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const M = buildModels(), tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const box = (g) => { const p = g.attributes.position, a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.count; i++) [p.getX(i), p.getY(i), p.getZ(i)].forEach((v, j) => { a[j] = Math.min(a[j], v); b[j] = Math.max(b[j], v); }); return [a, b]; };
const [la, lb] = box(M.log), [sa, sb] = box(M.stump);
ok(`a fallen trunk lying along the ground: ${(lb[0] - la[0]).toFixed(1)} m long, ${lb[1].toFixed(2)} m high, ${tris(M.log)} triangles`, lb[0] - la[0] > 4.5 && lb[1] < 1 && tris(M.log) < 300);
ok(`a stump: ${sb[1].toFixed(2)} m high, ${tris(M.stump)} triangles`, sb[1] < 1 && tris(M.stump) < 200);
const c = M.log.attributes.color, n = M.log.attributes.normal; let moss = 0, top = 0;
for (let i = 0; i < c.count; i++) if (n.getY(i) > 0.8) { top++; if (c.getY(i) > c.getX(i) * 1.15) moss++; }
ok(`moss along its top (${moss} of ${top} upward points)`, moss > top * 0.4);
ok('drawn with the bark as one shape with its stump (one draw for both), found in the broadleaf and fir woods', readSrc('vegetation.js').includes('log: [[G.windfall, M.bark]]') && tris(M.windfall) === tris(M.log) + tris(M.stump) && readSrc('vegetation.js').includes("r < 0.535 ? 'log'") && readSrc('vegetation.js').includes("r < 0.434 ? 'log'"));
ok('something to step up onto along its length, not walk through', readSrc('chunks.js').includes("for (const u of [-1.8, -0.6, 0.6, 1.8]) solids.push(") && readSrc('chunks.js').includes("if (t === 'stump' || t === 'snowstump') { solids.push("));
// driftwood along the beaches: bleached, no moss, no bark texture
{
  const g = M.driftwood, c = g.attributes.color; let pale = 0;
  for (let i = 0; i < c.count; i++) if (c.getX(i) > 0.5 && Math.abs(c.getX(i) - c.getY(i)) < 0.08) pale++;
  ok(`driftwood: bleached silver-grey (${(pale / c.count * 100).toFixed(0)}%), ${tris(g)} triangles`, pale / c.count > 0.9 && tris(g) < 300);
  ok('along the top of the beach, painted (the bone material), stepped onto', readSrc('vegetation.js').includes('driftwood: [[G.driftwood, M.bone]]') && readSrc('vegetation.js').includes("r < 0.082 ? 'driftwood'") && readSrc('chunks.js').includes("if (t === 'driftwood' || t === 'charlog') {"));
}
ok('under snow in winter (no green moss in the snow), in the jungle too', readSrc('chunks.js').includes("log: 'snowlog', stump: 'snowstump'") && readSrc('vegetation.js').includes('snowlog: [[G.windfall, M.snowBark]]') && readSrc('vegetation.js').includes("r < 0.866 ? 'log'") && readSrc('chunks.js').includes("t === 'snowlog' || t === 'snowstump'"));
{
  const [a, b] = box(M.snag);
  ok(`a snag (a tree dead on its feet): ${b[1].toFixed(1)} m tall, bare grey wood, ${tris(M.snag)} triangles`, b[1] > 6.5 && tris(M.snag) < 600 && readSrc('vegetation.js').includes('snag: [[G.snag, M.bone]]'));
  ok('a few in the fir woods, on the mountainsides and in the snow, bumped into', readSrc('vegetation.js').includes("r < 0.4375 ? 'snag'") && readSrc('vegetation.js').includes("r < 0.2435 ? 'snag'") && readSrc('vegetation.js').includes("r < 0.102 ? 'snag'") && readSrc('chunks.js').includes('snag: [0.3, 0.8, 0.5]'));
}
{
  const red = (g) => { const c = g.attributes.color; let n = 0; for (let i = 0; i < c.count; i++) if (c.getX(i) > 0.6 && c.getY(i) < 0.3) n++; return n / c.count; };
  ok(`mushroom clumps: ceps (${tris(M.mushrooms)} triangles) and fly agarics, red-capped (${(red(M.agarics) * 100).toFixed(0)}% red)`, tris(M.mushrooms) < 500 && red(M.agarics) > 0.15 && red(M.mushrooms) < 0.02);
  ok('on the woods\' floor (no shadows, asleep in winter)', readSrc('vegetation.js').includes("r < 0.548 ? 'mushrooms'") && readSrc('vegetation.js').includes("r < 0.447 ? 'agarics'") && readSrc('vegetation.js').includes("'mushrooms', 'agarics', 'lilies']);") && readSrc('chunks.js').includes("'palm', 'cabbage', 'datepalm', 'mushrooms', 'agarics', 'lilies']);"));
}
{
  const g = M.lilies, c = g.attributes.color, P = g.attributes.position; let green = 0, white = 0, y1 = 0;
  for (let i = 0; i < c.count; i++) { if (c.getY(i) > c.getX(i) * 1.5) green++; if (c.getX(i) > 0.9 && c.getZ(i) > 0.85) white++; y1 = Math.max(y1, P.getY(i)); }
  ok(`water lilies: green pads (${green}) with white flowers (${white}), flat on the water (${y1.toFixed(2)} m high), ${tris(g)} triangles`, green > white && white > 20 && y1 < 0.3 && tris(g) < 600);
  ok('on still shallow water of lakes and slow rivers, not the sea\'s coasts, floating at the surface', readSrc('chunks.js').includes("lilyHere(x, z, s.h, wi, wj) ? 'lilies'") && readSrc('chunks.js').includes("t === 'lilies' ? 0.015") && readSrc('vegetation.js').includes('lilies: [[G.lilies, M.bone]]'));
}
{ // water lilies: each pad its own green (one yellowing, one still red-bronze), wine-red rims, petals blushed at the base
  const C = buildModels().lilies.attributes.color; let red = 0;
  for (let i = 0; i < C.count; i++) if (C.getX(i) > C.getY(i) * 1.2) red++;
  ok(`lily pads in several greens with reddish rims and a red young pad (${red} of ${C.count} points reddish), colour only`, red > 20 && red < C.count * 0.4);
}
console.log(fail ? `\n${fail} FAILED` : '\nall deadwood tests passed');
process.exit(fail ? 1 : 0);
