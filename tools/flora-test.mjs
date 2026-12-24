// Headless checks for the TreeGen plants and the swamps:
//   · the swamps (src/swamp.js) begin just beyond the eight hunting grounds nearest the plazas, are low wet ground with shallow pools and
//     hummocks, and are a terrain of their own (name, Korean name, perk, the terrain count);
//   · the plants (src/wonderFloraPlan.js) grow where they should — the falls' riverside wood on dry banks and not in
//     the water or the open views, the salt flat's scrub round its edge and never on the crust, the swamps' cypresses,
//     reeds and lilies in and round the pools — the same for everyone;
//   · the baked models (public/assets/models/wonder-flora.glb, swamp-flora.glb) hold every kind, and stay small.
//
//   node tools/flora-test.mjs
import fs from 'fs';
import path from 'path';
import { sample, biome, BIOME_NAME } from '../src/world.js';
import { SWAMP_FROM, swampField, inSwamp, SWAMP_MUD, SWAMP_WADE, SWAMP_WHEELS } from '../src/swamp.js';
import { BEDS } from '../src/soundscape.js';
import { FALLS, SALT, saltAt, fallsWater, wonderClear, floraGround } from '../src/wonders.js';
import { FLORA_KINDS, TREE_KINDS, planFalls, planSalt, planSwampCell, SWAMP_CELL } from '../src/wonderFloraPlan.js';
import { meetingCamps } from '../src/hubs.js';
import { zoneOf } from '../src/zones.js';
import { PERKS } from '../src/perks.js';
import ko from '../src/i18n/ko.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const hubD = (x, z) => Math.min(...meetingCamps().map((h) => Math.hypot(h.x - x, h.z - z)));
const KO = ko.default || ko;
const tr = (s) => (KO.strings || KO)[s];

/* ---------------- the swamps ---------------- */
{
  // nothing of it inside the ring of the eight hunting grounds nearest the plazas; it starts just past them
  let near = 0;
  for (let r = 1000; r < SWAMP_FROM - 60; r += 700) for (let a = 0; a < 6.283; a += 0.02) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (swampField(x, z) > 0 || sample(x, z).swamp > 0) near++;
  }
  ok('no swamp short of SWAMP_FROM', near === 0, `${near} points`);
  {
    const L = [];
    for (let j = -8; j < 8; j++) for (let i = -8; i < 8; i++) { const q = zoneOf(i, j); if (q && !q.kind) L.push(q); } // (the hunting grounds on land: not the swamps' or the sea's)
    L.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    const edge = Math.max(...L.slice(0, 8).map((q) => Math.hypot(q.x, q.z) + q.r)), ninth = Math.hypot(L[8].x, L[8].z) + L[8].r;
    ok('the swamps begin just beyond the eight hunting grounds nearest the plazas', SWAMP_FROM >= edge && SWAMP_FROM < ninth + 500, `8th edge ${edge | 0} m, swamps from ${SWAMP_FROM} m`);
  }
  // beyond it: a fair share of the land
  let land = 0, sw = 0, first = Infinity;
  const pts = [];
  for (let r = SWAMP_FROM - 500; r < SWAMP_FROM + 6000; r += 250) for (let a = 0; a < 6.283; a += 0.01) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r, s = sample(x, z), b = biome(s);
    if (b === 'sea') continue;
    land++;
    if (b === 'swamp') { sw++; first = Math.min(first, hubD(x, z)); pts.push([x, z, s]); }
  }
  ok('the first swamp lies beyond that ring (from every plaza)', first >= SWAMP_FROM - 700, `${first | 0} m`);
  ok('beyond it swamps take up a fair share of the land (3–35 %)', sw / land > 0.03 && sw / land < 0.35, `${(sw / land * 100).toFixed(1)} %`);
  const hs = pts.map((p) => p[2].h);
  ok('its pools are shallow (never more than about a metre deep)', Math.min(...hs) > -1.0, `min ${Math.min(...hs).toFixed(2)} m`);
  ok('it has pools of water and hummocks between them', hs.some((h) => h < -0.25) && hs.some((h) => h > 0.4));
  ok('low ground: no swamp stands high', Math.max(...hs) < 3, `max ${Math.max(...hs).toFixed(2)} m`);
  ok('a terrain of its own: named, in Korean, with a perk', BIOME_NAME.swamp === 'Swamp' && tr('Swamp') === '늪지대' && !!PERKS.swamp && !!tr(PERKS.swamp.text));
  const inv = fs.readFileSync(path.join(ROOT, 'src/inventory.js'), 'utf8');
  ok('counted among the terrains to find', /TERRAINS = \[[^\]]*'swamp'/.test(inv));

  // going through it, and its sound
  ok('slow going on foot, slower wading its pools; wheels bog down', SWAMP_MUD < 0.8 && SWAMP_WADE < SWAMP_MUD && SWAMP_WHEELS < 0.8 && pts.every((p) => inSwamp(p[2])));
  const main = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8'), veh = fs.readFileSync(path.join(ROOT, 'src/vehicles.js'), 'utf8');
  ok('the walker\'s pace takes the swamp in (main.js), the scooter and buggy too but not the hovercraft or boats', /\* mire \* falls\.pace/.test(main) && /D\.amphibious \|\| !inSwamp/.test(veh));
  ok('its own sound: frogs and insects by day and night, rain on still water', BEDS.swamp && ['day', 'night', 'rain'].every((k) => fs.existsSync(path.join(ROOT, 'public/assets/sfx/amb', BEDS.swamp[k] + '.mp3'))));
  // its plants
  const [x0, z0] = pts.find((p) => p[2].swamp > 0.95) || pts[0];
  const ci = Math.floor(x0 / SWAMP_CELL), cj = Math.floor(z0 / SWAMP_CELL);
  const plants = [];
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) plants.push(...planSwampCell(ci + i, cj + j));
  const again = planSwampCell(ci, cj), once = planSwampCell(ci, cj);
  ok('swamp plants are laid out the same for everyone', JSON.stringify(again) === JSON.stringify(once) && again.length > 0);
  const kinds = new Set(plants.map((p) => p.kind));
  ok('cypresses, reeds, cattails and lilies grow there', ['lily', 'reed', 'cattail'].every((k) => kinds.has(k)) && (kinds.has('cypressA') || kinds.has('cypressB')), [...kinds].join(' '));
  ok('only on swamp ground', plants.every((p) => sample(p.x, p.z).swamp >= 0.5));
  ok('lilies float on open water', plants.filter((p) => p.kind === 'lily').every((p) => sample(p.x, p.z).h < -0.2 && Math.abs(p.y) < 0.15));
  const trees = plants.filter((p) => TREE_KINDS.has(p.kind));
  ok('a wood, not a thicket (trees per hectare)', trees.length / (25 * SWAMP_CELL * SWAMP_CELL / 1e4) > 2 && trees.length / (25 * SWAMP_CELL * SWAMP_CELL / 1e4) < 40, `${(trees.length / (25 * SWAMP_CELL * SWAMP_CELL / 1e4)).toFixed(1)}/ha`);
  ok('tree trunks are solid', trees.every((p) => p.r > 0.2));
  ok('nothing far from the swamps is laid out', planSwampCell(0, 0).length === 0 && planSwampCell(100, 100).length === 0);
}

/* ---------------- the great falls' riverside wood ---------------- */
{
  const L = planFalls();
  const trees = L.filter((p) => TREE_KINDS.has(p.kind));
  ok('a riverside wood round the falls (trees, shrubs and ferns)', trees.length > 60 && L.some((p) => p.kind === 'dogwood') && L.some((p) => p.kind === 'swordfern'), `${trees.length} trees, ${L.length} in all`);
  ok('not in the water up top', L.every((p) => { const w = fallsWater(p.x, p.z); return !(w > 0 && w > sample(p.x, p.z).h - 0.6); }));
  ok('not in the sea or the pool below', L.every((p) => sample(p.x, p.z).h >= 0.9));
  ok('no trees in the open views of the falls', trees.every((p) => wonderClear(p.x, p.z) < 0.3));
  ok('only on the falls\' banks', L.every((p) => floraGround(p.x, p.z) > 0));
  ok('the land\'s own wood gives way to it there (and is untouched far off)', floraGround(FALLS.x, FALLS.z) === 1 && floraGround(FALLS.x + 3000, FALLS.z) === 0);
  ok('laid out the same for everyone', JSON.stringify(planFalls().slice(0, 50)) === JSON.stringify(L.slice(0, 50)));
}

/* ---------------- the salt flat's scrub ---------------- */
{
  const L = planSalt();
  ok('saltbush, sage and dropseed round the salt flat', ['saltbush', 'sage', 'dropseed'].every((k) => L.some((p) => p.kind === k)), `${L.length}`);
  ok('nothing grows on the white crust', L.every((p) => saltAt(p.x, p.z) < 0.9));
  ok('all of it near the edge', L.every((p) => Math.hypot(p.x - SALT.x, p.z - SALT.z) < SALT.r + SALT.edge + 200));
}

/* ---------------- the baked models ---------------- */
function glbNames(file) {
  const b = fs.readFileSync(file);
  const len = b.readUInt32LE(12);
  const json = JSON.parse(b.slice(20, 20 + len).toString('utf8'));
  return new Set((json.meshes || []).map((m) => m.name).concat((json.nodes || []).map((n) => n.name)));
}
for (const [file, which] of [['wonder-flora.glb', undefined], ['swamp-flora.glb', 'swamp'], ['desert-flora.glb', 'desert']]) {
  const f = path.join(ROOT, 'public/assets/models', file);
  ok(`${file} is there, and small (< 1.6 MB)`, fs.existsSync(f) && fs.statSync(f).size < 1.6e6, fs.existsSync(f) ? `${(fs.statSync(f).size / 1024) | 0} KB` : 'missing');
  if (!fs.existsSync(f)) continue;
  const names = glbNames(f);
  const want = Object.keys(FLORA_KINDS).filter((k) => FLORA_KINDS[k].file === which);
  ok(`${file} holds every kind's leaves`, want.every((k) => names.has(k + '_leaf')), want.filter((k) => !names.has(k + '_leaf')).join(' '));
}
const lic = fs.readFileSync(path.join(ROOT, 'public/assets/LICENSES.md'), 'utf8');
ok('TreeGen Studio is credited (MIT)', /TreeGen/.test(lic) && /MIT/.test(lic));

console.log(failed ? `${failed} check(s) failed` : 'all passed');
process.exit(failed ? 1 : 0);
