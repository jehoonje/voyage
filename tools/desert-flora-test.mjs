// The deserts' plants (jehoon asked for them, in stands): Joshua trees in groves, creosote and brittlebush scrub,
// golden barrel cacti and blue agaves in clusters, the odd ocotillo — TreeGen Studio presets (MIT) baked to
// desert-flora.glb, laid out a 64 m cell at a time (wonderFloraPlan.js planDesertCell), drawn by wonderFlora.js.
import { readFileSync } from 'fs';
import { FLORA_KINDS, TREE_KINDS, planDesertCell, DESERT_CELL } from '../src/wonderFloraPlan.js';
import { sample, biome } from '../src/world.js';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const KINDS = ['joshua', 'joshuaB', 'barrel', 'agave', 'creosote', 'brittlebush', 'ocotillo'];
ok('seven desert kinds from desert-flora.glb', KINDS.every((k) => FLORA_KINDS[k] && FLORA_KINDS[k].file === 'desert'));
ok('the Joshua trees are trees: solid, a grapple holds, a lighter make far off', TREE_KINDS.has('joshua') && TREE_KINDS.has('joshuaB') && FLORA_KINDS.joshua.r > 0);
ok('the scrub, cacti and agaves drawn close by only, and never more than a phone\'s measure at once', ['creosote', 'brittlebush', 'barrel', 'agave'].every((k) => FLORA_KINDS[k].far <= 110 && FLORA_KINDS[k].cap <= 150));
// a deep desert (all round it desert for 250 m): plants, in stands, only on desert ground
const [cx, cz] = [1299, -750], ci0 = Math.floor(cx / DESERT_CELL), cj0 = Math.floor(cz / DESERT_CELL);
const C = {}; let n = 0, off = 0, perCell = [];
for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
  const l = planDesertCell(ci0 + i, cj0 + j); perCell.push(l.length);
  for (const p of l) { n++; C[p.kind] = (C[p.kind] || 0) + 1; if (biome(sample(p.x, p.z)) !== 'desert') off++; }
}
ok(`a deep desert grows a few of them, the pale ones (agave, brittlebush) no more (${n} plants in 576 m square: ${Object.entries(C).map(([k, v]) => k + ' ' + v).join(', ')})`, n > 30 && KINDS.filter((k) => C[k]).length >= 4 && !C.agave && !C.brittlebush);
ok('only on desert ground', off === 0);
perCell.sort((a, b) => a - b);
ok(`in stands, with bare sand between (cells: emptiest ${perCell[0]}, middle ${perCell[40]}, fullest ${perCell[80]})`, perCell[80] >= perCell[40] * 2 && perCell[0] <= perCell[40] / 2);
// the same for everyone, and none outside a desert
ok('the same plants every time', JSON.stringify(planDesertCell(ci0, cj0)) === JSON.stringify(planDesertCell(ci0, cj0)));
let forest = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) forest += planDesertCell(Math.floor(-264 / 64) + i, Math.floor(216 / 64) + j).length;
ok('none in the broadleaf wood', forest === 0);
const wf = readFileSync(new URL('../src/wonderFlora.js', import.meta.url), 'utf8');
ok('wonderFlora loads desert-flora.glb near a desert and lays out its cells', wf.includes("desert: 'assets/models/desert-flora.glb'") && wf.includes('layCells(desertCells, DESERT_CELL, DESERT_REACH, planDesertCell, px, pz, 1)') && wf.includes("if (files.desert === 'idle') load('desert')"));
ok('cells dropped when you leave the desert', wf.includes('if (!deserty && desertCells.size) desertCells.clear();'));
console.log(fail ? `\n${fail} FAILED` : '\nall desert-flora tests passed');
process.exit(fail ? 1 : 0);
