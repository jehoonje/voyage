// Granite tors on the hills (a round of jehoon's "graphics better all over"): the crag model, never placed before,
// sculpted as rounded grey slabs piled on a knoll and set on the mountains' lower shoulders, a few to a stretch.
import { readSrc } from './read-src.mjs';
import { readFileSync } from 'fs';
import { buildModels } from '../src/treeModels.js';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const g = buildModels().crag, P = g.attributes.position, C = g.attributes.color;
let y1 = 0, green = 0; for (let i = 0; i < P.count; i++) { y1 = Math.max(y1, P.getY(i)); if (C.getY(i) > C.getX(i) * 1.15) green++; }
ok(`the tor: sculpted slabs, ${y1.toFixed(1)} m high, ${P.count / 3} triangles`, src('treeModels.js').includes('const tor = (x, y, z) =>') && y1 > 4.5 && P.count / 3 < 4000);
ok(`mostly grey stone, moss only in places (${(green / P.count * 100).toFixed(0)}% green)`, green / P.count < 0.35);
ok('its own shape (no longer the sea stack\'s), placed on the hills, bumped into at its size', readSrc('vegetation.js').includes('crag: [[G.crag, M.stone]]') && readSrc('vegetation.js').includes("stand < -0.2 && r < 0.2418 ? 'crag'") && readSrc('chunks.js').includes('crag: [2.0, 0.8, 0.6]'));
// no sea stacks (jehoon, Dec 24: "기둥은 지우자"): no model, no placing, no collision, no far version, nothing left in the water
ok('sea stacks gone: not built, not placed, nothing to bump into, no far version, no footing', !buildModels().seastack && !buildModels().seastackLite
  && !/seastack|seaStack/.test(readSrc('chunks.js') + readSrc('vegetation.js') + src('footing.js') + src('treeModels.js')));
ok('boulders half out of the shallows along rocky shores and lake and river banks, not on sandy beaches', readSrc('chunks.js').includes("shoreRockHere(x, z, s.h, wi, wj) ? 'rock'") && readSrc('chunks.js').includes("return biome(q) !== 'beach';"));
{
  const M = buildModels(), n = (g) => g.attributes.position.count / 3;
  const ratios = ['crag'].map((k) => n(M[k + 'Lite']) / n(M[k]));
  ok(`the sculpted rocks have a coarser self for far chunks (${ratios.map((r) => Math.round(r * 100) + '%').join(', ')} of the triangles)`, ratios.every((r) => r < 0.45) && readSrc('vegetation.js').includes("const LITE_ROCK = { crag: 'cragLite' }"));
}
ok('each stone a shade of its own (a colour per instance: no extra cost)', readSrc('chunks.js').includes("const STONE_VARY = new Set(['basalt', 'rock', 'redrock', 'snowrock', 'crag', 'stonehead', 'log', 'snowlog', 'driftwood', 'snag', 'bones', 'cactus', 'organpipe', 'mandacaru', 'bluecolumn'])") && readSrc('chunks.js').includes('else if (STONE_VARY.has(t)) {'));
{ // granite weathering: grain, pale and orange lichen crusts, rain streaks (colour only)
  const C3 = buildModels().crag.attributes.color; let warm = 0;
  for (let i = 0; i < C3.count; i++) if (C3.getX(i) - C3.getZ(i) > 0.15) warm++;
  ok(`the tor carries a few orange lichen crusts (${(warm / C3.count * 100).toFixed(1)}%), colour only`, src('treeModels.js').includes('const torPaint = (t, ny, x, y, z) =>') && warm / C3.count > 0.005 && warm / C3.count < 0.1);
}
console.log(fail ? `\n${fail} FAILED` : '\nall tor tests passed');
process.exit(fail ? 1 : 0);
