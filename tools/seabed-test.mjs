// The sea floor (world.js seaDeepen, seaFlora.js, seaShapes.js): deeper and more varied offshore — a drop-off, the
// deep, canyons, rocks standing up — while the beaches and the shallows stay as they were and no new island breaks
// the surface; reefs crowded with coral in many colours where a continuous field runs high (bare sand channels
// between), seagrass fringing them and in meadows of its own, kelp, the walls' fans, the deep's own things, rock
// everywhere and now and then a rock mountain (solid: a diver goes round it); most things small and a few large,
// leaning with the slope; all of it under the water and the same for every player; the surface seen from below
// glitters with the sun; and the 1.1.1 apps and before (with the old, shallower floor) still see a diver on their
// floor, not inside it.
//   node tools/seabed-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
globalThis.document = { createElement: () => ({ getContext: () => null, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });

const { sample, biome, seaDeepen } = await import('../src/world.js');
const { seaCell, PALETTES, REEF, reefField, REEF_AT, rockMountain, MOUNTAIN_CELL } = await import('../src/seaFlora.js');
const { createPhysics, SWIM_Y } = await import('../src/physics.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

// 1. the floor's shape
{
  let shoreSame = 0, shoreAll = 0, land = 0, landSame = 0, islands = 0, deep = 0, sea = 0, maxD = 0, steep = 0;
  for (let x = -5000; x <= 5000; x += 47) for (let z = -5000; z <= 5000; z += 53) {
    const s = sample(x, z), old = s.h + s.deepen, b = biome(s);
    if (old > -1) { land++; if (s.deepen === 0) landSame++; continue; }
    if (b !== 'sea') continue;
    sea++;
    if (old > -2.4) { shoreAll++; if (Math.abs(s.deepen) < 1e-9) shoreSame++; } // (under 3 m before the ground's small unevenness, ±0.5 m)
    if (old < -3 && s.h > -1.99) islands++;
    if (-s.h > 40) deep++;
    maxD = Math.max(maxD, -s.h);
  }
  ok('dry land is just as it was', landSame === land, `${land} spots`);
  ok('the beaches and the shallows (under ~3 m) are just as they were', shoreSame === shoreAll, `${shoreAll} spots`);
  ok('no new island breaks the surface (rocks stop 2 m under)', islands === 0);
  ok('the deep: water over 40 m now', deep / sea > 0.08, `${(deep / sea * 100).toFixed(0)}% of the sea, to ${maxD.toFixed(0)} m`);
  ok('...and near 100 m in places', maxD > 85, `${maxD.toFixed(0)} m`);
  // a drop-off: somewhere the floor falls steeply
  for (let x = -3000; x <= 3000 && steep < 20; x += 29) for (let z = -3000; z <= 3000 && steep < 20; z += 31) {
    const s = sample(x, z); if (biome(s) !== 'sea' || -s.h < 8) continue;
    const g = Math.hypot(sample(x + 2, z).h - sample(x - 2, z).h, sample(x, z + 2).h - sample(x, z - 2).h) / 4;
    if (g > 0.8) steep++;
  }
  ok('walls: places where the floor drops steeply', steep >= 20);
  ok('seaDeepen leaves the shallows alone', seaDeepen(100, 100, -2.5) === 0 && seaDeepen(100, 100, -1.2) === 0);
}

// 2. what grows there
const OI = Math.floor(-4000 / 32), OJ = Math.floor(3000 / 32); // (a warm sea's cells, ~5 km west-south-west: its reefs)
{
  const kinds = {}, palettes = new Set();
  let dry = 0, items = 0;
  for (let j = -60; j < 60; j++) for (let i = -60; i < 60; i++) {
    const c = seaCell(i, j); if (!c.kind) continue;
    kinds[c.kind] = (kinds[c.kind] || 0) + 1;
    if (c.d < 1) dry++;
  }
  // off the plazas: every reef there ever was (seaFields.js plazaSea)
  ok('the floor has every kind of ground', ['reef', 'kelp', 'meadow', 'wall', 'deep', 'sand'].every((k) => kinds[k] > 10), JSON.stringify(kinds));
  ok('reefs are common off the plazas (a fifth of the sea floor or more)', kinds.reef / Object.values(kinds).reduce((a, b) => a + b, 0) > 0.2);
  // further out: only in the warm seas (seaFields.js reefWarmth); one ~5 km west-south-west of the plazas
  const wk = {};
  for (let j = OJ - 30; j < OJ + 30; j++) for (let i = OI - 30; i < OI + 30; i++) { const c = seaCell(i, j); if (c.kind) wk[c.kind] = (wk[c.kind] || 0) + 1; }
  ok('reefs are common in the warm seas (an eighth of the floor in their depths there or more)', wk.reef / (wk.reef + wk.sand + wk.meadow + wk.kelp) > 0.12, JSON.stringify(wk));
  ok('nothing grows out of the water', dry === 0);
  ok('the cells are the same for everyone', JSON.stringify(seaCell(7, -9)) === JSON.stringify(seaCell(7, -9)));
  for (const p of ['bright', 'fan', 'soft', 'sponge']) for (const c of PALETTES[p]) palettes.add(c);
  const hues = new Set([...palettes].map((c) => { const r = (c >> 16) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn < 0.15) return 'grey'; const h = mx === r ? ((g - b) / (mx - mn) + 6) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; return Math.floor(h); }));
  ok('a reef\'s colours run round the colour wheel', hues.size >= 6, [...hues].join(' '));
  ok('the scanned corals have their colours too', Object.values(REEF).every((r) => PALETTES[r.pal]));
}

// 3. a reef cell laid out (on stand-in scans): one off the plazas, one in the warm sea further out
for (const [where, MI, MJ] of [['off the plazas', 0, 0], ['a warm sea', OI, OJ]]) {
  console.log(`      (${where})`);
  const THREE = await import('three');
  const { createSeaFlora } = await import('../src/seaFlora.js');
  const box = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
  const models = { want: noop, ready: true, has: () => true, get: () => ({ parts: [{ geometry: new THREE.BoxGeometry(1, 1, 1), material: new THREE.MeshLambertMaterial() }], box }) };
  const scene = new THREE.Scene(), flora = createSeaFlora(scene, models);
  let reef = null;
  for (let j = MJ - 40; j < MJ + 40 && !reef; j++) for (let i = MI - 40; i < MI + 40; i++) { const c = seaCell(i, j); if (c.kind === 'reef' && c.d > 6) { reef = c; break; } }
  flora.update(reef.x, reef.z, true, 0, true);
  // the reef's heart: the cell whose middle the reef field is highest in, near the first reef cell
  let best = null;
  for (let j = reef.j - 8; j <= reef.j + 8; j++) for (let i = reef.i - 8; i <= reef.i + 8; i++) { const c = seaCell(i, j); if (c.kind !== 'reef' || c.d < 4 || c.d > 16) continue; const v = reefField(c.x, c.z); if (!best || v > best.v) best = { v, c }; }
  const heart = best.c;
  const items = flora.cellItems(heart.i, heart.j);
  const kinds = new Set(items.map(([k]) => k.replace(/[0-9]$/, '').replace(/B$|C$|A$/, '')));
  ok('a reef is crowded', items.length > 120, `${items.length} things in a 32 m cell`);
  ok('...with rock, scanned corals, branching corals, tables, fans, soft corals and anemones', ['rock', 'branch', 'table', 'fan', 'soft', 'ane'].every((k) => kinds.has(k)) && [...kinds].some((k) => k.startsWith('scan:')), [...kinds].join(' '));
  const cols = new Set(items.map(([, , c]) => c));
  ok('...in many colours', cols.size > 20, `${cols.size} colours`);
  const v = new THREE.Vector3();
  let above = 0;
  for (const [k, m] of items) { v.setFromMatrixPosition(m); if (!/^spire/.test(k) && v.y > sample(v.x, v.z).h + 4.5 && !items.some(([k2, m2]) => /^(spire|boulder)/.test(k2) && new THREE.Vector3().setFromMatrixPosition(m2).distanceTo(v) < 40)) above++; }
  ok('...each on the floor or on rock (none floating off)', above === 0, `${above}`);
  // most small, a few large (random^1.8): the median branching coral well under the middle of its range
  const sizes = items.filter(([k]) => k.startsWith('branch')).map(([, m]) => new THREE.Vector3().setFromMatrixScale(m).y).sort((a, b) => a - b);
  ok('sizes run small to large, most of them small', sizes.length > 20 && sizes[sizes.length >> 1] < 0.45 + (1.5 - 0.45) * 0.42, `median ${sizes[sizes.length >> 1].toFixed(2)} m of 0.45–1.5`);
  for (let k = 0; k < 80; k++) flora.update(heart.x, heart.z, true, 0, true); // (a cell a frame)
  const c = flora.counts;
  ok('grown round the eye, nearest first, a cell a frame', flora.pending === 0 && c.rock0 + c.rock1 + c.rock2 > 50 && c.branchA > 50 && c.grass > 200, JSON.stringify(c));
  // the reef and its fringe: coral in the heart, bare channels between, seagrass round the edge (the field's other face)
  let inReef = 0, coralIn = 0, fringe = 0, grassFringe = 0, grassIn = 0;
  for (let j = heart.j - 4; j <= heart.j + 4; j++) for (let i = heart.i - 4; i <= heart.i + 4; i++) for (const [k, m] of flora.cellItems(i, j)) {
    v.setFromMatrixPosition(m); const p = reefField(v.x, v.z), d = -sample(v.x, v.z).h;
    if (d > 9) continue;
    if (p > REEF_AT + 0.05) { inReef++; if (/^(branch|scan|table|soft|fan)/.test(k)) coralIn++; if (k === 'grass') grassIn++; }
    if (p > REEF_AT - 0.16 && p < REEF_AT - 0.04) { fringe++; if (k === 'grass') grassFringe++; }
  }
  ok('the reef\'s heart is coral', coralIn > inReef * 0.3, `${coralIn} of ${inReef}`);
  ok('seagrass fringes it, and keeps out of it', grassFringe > fringe * 0.4 && grassIn < inReef * 0.05, `${grassFringe} of ${fringe} round it, ${grassIn} in it`);
}

// 3b. rock mountains
{
  const THREE = await import('three');
  const { createSeaFlora } = await import('../src/seaFlora.js');
  const models = { want: noop, ready: false, has: () => false, get: () => null };
  const flora = createSeaFlora(new THREE.Scene(), models);
  let m = null, count = 0;
  for (let b = -15; b < 15; b++) for (let a = -15; a < 15; a++) { const r = rockMountain(a, b); if (r) { count++; if (!m && r.d > 9 && r.d < 20) m = r; } }
  ok('rock mountains stand here and there in the sea', count > 20, `${count} in a ${(30 * MOUNTAIN_CELL / 1000).toFixed(1)} km square`);
  ok('...the same for everyone', JSON.stringify(rockMountain(3, -4)) === JSON.stringify(rockMountain(3, -4)));
  ok('...under the water, tops at least a metre down', (() => { for (let b = -15; b < 15; b++) for (let a = -15; a < 15; a++) { const r = rockMountain(a, b); if (r && r.h > r.d - 1.4) return false; } return true; })());
  const ci = Math.floor(m.x / 32), cj = Math.floor(m.z / 32), items = flora.cellItems(ci, cj), solids = flora.cellSolids(ci, cj);
  const spires = items.filter(([k]) => k.startsWith('spire')), onIt = items.filter(([k, mm]) => /^(branch|fan|soft|ane)/.test(k) && new THREE.Vector3().setFromMatrixPosition(mm).y > -m.d + 2);
  ok('a mountain: spires of rock, boulders round its foot', spires.length >= 2 && items.filter(([k]) => k.startsWith('boulder')).length >= 5, `${spires.length} spires`);
  ok('...corals and fans on its ledges', onIt.length >= 5, `${onIt.length}`);
  ok('...and it is solid', solids.some((s) => Math.hypot(s.x - m.x, s.z - m.z) < 1 && s.top > -m.d + 4));
  // a diver swimming at it is turned aside
  const physics = createPhysics({ solidsNear: (x, z, out) => { out.length = 0; } }, { colliders: () => [] });
  physics.setStatics(() => { flora.cellItems(ci, cj); return flora.colliders(P.x, P.z); });
  const P = { x: m.x - m.R * 2 - 3, z: m.z, y: -m.d + 2, vx: 0, vz: 0, vy: 0, face: Math.PI / 2, swim: true, grounded: true, dive: true, diveVy: 0 };
  let minD = 1e9;
  const main = solids.find((s) => Math.hypot(s.x - m.x, s.z - m.z) < 1);
  // (straight at it, nothing else in the way: only the mountain's own spire)
  physics.setStatics(() => [main]);
  for (let t = 0; t < 900; t++) { physics.step(P, 1 / 30, 1, 0, false); minD = Math.min(minD, Math.hypot(P.x - m.x, P.z - m.z)); }
  ok('...a diver swimming at it stops at its side, not inside', minD > main.r * 0.95 && minD < main.r + 1.5, `${minD.toFixed(1)} m from its middle (rock ${main.r.toFixed(1)} m)`);
}

// 4. seen from below; and the older apps
{
  const oc = readFileSync(new URL('../src/ocean.js', import.meta.url), 'utf8');
  ok('from below the surface: the sun\'s glitter and the light\'s net across it', /glit = pow\(sd, 300\.\)/.test(oc) && /float net = /.test(oc));
  const net = readFileSync(new URL('../src/net.js', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  ok("a diver below the old floor: y kept on the old floor for the 1.1.1 apps, the true depth as dy", /s\.h \+ \(s\.deepen \|\| 0\) \+ 0\.3/.test(main) && /y: old, dy: y/.test(main));
  ok('dy goes out only when there is one', /\.\.\.\(s\.dy !== undefined \? \{ dy: /.test(net));
  ok('the newer apps take dy if it is a sane number, else y as ever', /Number\.isFinite\(m\.dy\) && Math\.abs\(m\.dy\) < 2000 \? m\.dy : num\(m\.y, 2000\)/.test(net));
}

console.log(`\n${n - bad}/${n} passed`);
if (bad) process.exit(1);
