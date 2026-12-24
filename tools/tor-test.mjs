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
console.log(fail ? `\n${fail} FAILED` : '\nall tor tests passed');
process.exit(fail ? 1 : 0);
