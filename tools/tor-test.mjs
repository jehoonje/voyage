// Granite tors on the hills (a round of jehoon's "graphics better all over"): the crag model, never placed before,
// sculpted as rounded grey slabs piled on a knoll and set on the mountains' lower shoulders, a few to a stretch.
import { readFileSync } from 'fs';
import { buildModels } from '../src/treeModels.js';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const g = buildModels().crag, P = g.attributes.position, C = g.attributes.color;
let y1 = 0, green = 0; for (let i = 0; i < P.count; i++) { y1 = Math.max(y1, P.getY(i)); if (C.getY(i) > C.getX(i) * 1.15) green++; }
ok(`the tor: sculpted slabs, ${y1.toFixed(1)} m high, ${P.count / 3} triangles`, src('treeModels.js').includes('const tor = (x, y, z) =>') && y1 > 4.5 && P.count / 3 < 4000);
ok(`mostly grey stone, moss only in places (${(green / P.count * 100).toFixed(0)}% green)`, green / P.count < 0.35);
ok('its own shape (no longer the sea stack\'s), placed on the hills, bumped into at its size', src('vegetation.js').includes('crag: [[G.crag, M.stone]]') && src('vegetation.js').includes("stand < -0.2 && r < 0.2418 ? 'crag'") && src('chunks.js').includes('crag: [2.0, 0.8, 0.6]'));
// sea stacks: the old drum-stack pillar sculpted anew and set in the shallows off some coasts
{
  const g = buildModels().seastack, P = g.attributes.position;
  let y1 = 0; for (let i = 0; i < P.count; i++) y1 = Math.max(y1, P.getY(i));
  ok(`the sea stack: a sculpted pillar of bedded rock, ${y1.toFixed(1)} m high, ${P.count / 3} triangles`, src('treeModels.js').includes('const pillar = (x, y, z) =>') && y1 > 11 && P.count / 3 < 4000);
  ok('standing in the shallows close off a coast, boats and swimmers bump into it', src('chunks.js').includes("b === 'sea' ? (seaStackHere(x, z, s.h, wi, wj) ? 'seastack'") && src('chunks.js').includes('seastack: [2.0, 0.8, 0.8]') && src('vehicles.js').includes('solidsNear'));
}
ok('boulders half out of the shallows along rocky shores and lake and river banks, not on sandy beaches', src('chunks.js').includes("shoreRockHere(x, z, s.h, wi, wj) ? 'rock'") && src('chunks.js').includes("return biome(q) !== 'beach';"));
{
  const M = buildModels(), n = (g) => g.attributes.position.count / 3;
  const ratios = ['seastack', 'crag', 'hoodoo'].map((k) => n(M[k + 'Lite']) / n(M[k]));
  ok(`the sculpted rocks have a coarser self for far chunks (${ratios.map((r) => Math.round(r * 100) + '%').join(', ')} of the triangles)`, ratios.every((r) => r < 0.45) && src('vegetation.js').includes("const LITE_ROCK = { seastack: 'seastackLite', crag: 'cragLite', hoodoo: 'hoodooLite' }"));
}
ok('each stone a shade of its own (a colour per instance: no extra cost)', src('chunks.js').includes("const STONE_VARY = new Set(['rock', 'redrock', 'snowrock', 'hoodoo', 'crag', 'seastack', 'stonehead', 'log', 'snowlog', 'driftwood', 'snag', 'bones'])") && src('chunks.js').includes('else if (STONE_VARY.has(t)) {'));
{ // granite weathering: grain, pale and orange lichen crusts, rain streaks (colour only)
  const C3 = buildModels().crag.attributes.color; let warm = 0;
  for (let i = 0; i < C3.count; i++) if (C3.getX(i) - C3.getZ(i) > 0.15) warm++;
  ok(`the tor carries a few orange lichen crusts (${(warm / C3.count * 100).toFixed(1)}%), colour only`, src('treeModels.js').includes('const torPaint = (t, ny, x, y, z) =>') && warm / C3.count > 0.005 && warm / C3.count < 0.1);
}
{ // sea stacks as real ones look: the tide's dark weed band at the foot, barnacles in it, seabirds' white streaks up high
  const G2 = buildModels();
  for (const k of ['seastack', 'seastackLite']) {
    const g2 = G2[k], P2 = g2.attributes.position, C2 = g2.attributes.color; let lo = 1e9, hi = -1e9, weed = 0, white = 0;
    for (let i = 0; i < P2.count; i++) { lo = Math.min(lo, P2.getY(i)); hi = Math.max(hi, P2.getY(i)); }
    for (let i = 0; i < P2.count; i++) { const t = (P2.getY(i) - lo) / (hi - lo), L = 0.3 * C2.getX(i) + 0.59 * C2.getY(i) + 0.11 * C2.getZ(i); if (t < 0.1 && L < 0.3) weed++; if (t > 0.5 && L > 0.7) white++; }
    ok(`${k}: a dark tide band at the foot (${(weed / P2.count * 100).toFixed(0)}%) and white streaks up high (${(white / P2.count * 100).toFixed(1)}%), colour only`, weed / P2.count > 0.08 && white / P2.count > 0.01 && white / P2.count < 0.1);
  }
}
console.log(fail ? `\n${fail} FAILED` : '\nall tor tests passed');
process.exit(fail ? 1 : 0);
