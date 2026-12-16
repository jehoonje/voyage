// The sea floor (world.js seaDeepen, seaFlora.js, seaShapes.js): deeper and more varied offshore — a drop-off, the
// deep, canyons, rocks standing up — while the beaches and the shallows stay as they were and no new island breaks
// the surface; reefs crowded with coral in many colours, kelp, seagrass meadows, walls and the deep's own things,
// all of it under the water and the same for every player; the surface seen from below glitters with the sun; and the
// 1.1.1 apps and before (with the old, shallower floor) still see a diver on their floor, not inside it.
//   node tools/seabed-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
globalThis.document = { createElement: () => ({ getContext: () => null, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });

const { sample, biome, seaDeepen } = await import('../src/world.js');
const { seaCell, PALETTES, REEF } = await import('../src/seaFlora.js');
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
{
  const kinds = {}, palettes = new Set();
  let dry = 0, items = 0;
  for (let j = -60; j < 60; j++) for (let i = -60; i < 60; i++) {
    const c = seaCell(i, j); if (!c.kind) continue;
    kinds[c.kind] = (kinds[c.kind] || 0) + 1;
    if (c.d < 1) dry++;
  }
  ok('the floor has every kind of ground', ['reef', 'kelp', 'meadow', 'wall', 'deep', 'sand'].every((k) => kinds[k] > 10), JSON.stringify(kinds));
  ok('reefs are common (a fifth of the sea floor or more)', kinds.reef / Object.values(kinds).reduce((a, b) => a + b, 0) > 0.2);
  ok('nothing grows out of the water', dry === 0);
  ok('the cells are the same for everyone', JSON.stringify(seaCell(7, -9)) === JSON.stringify(seaCell(7, -9)));
  for (const p of ['bright', 'fan', 'soft', 'sponge']) for (const c of PALETTES[p]) palettes.add(c);
  const hues = new Set([...palettes].map((c) => { const r = (c >> 16) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn < 0.15) return 'grey'; const h = mx === r ? ((g - b) / (mx - mn) + 6) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; return Math.floor(h); }));
  ok('a reef\'s colours run round the colour wheel', hues.size >= 6, [...hues].join(' '));
  ok('the scanned corals have their colours too', Object.values(REEF).every((r) => PALETTES[r.pal]));
}

// 3. a reef cell laid out (on stand-in scans)
{
  const THREE = await import('three');
  const { createSeaFlora } = await import('../src/seaFlora.js');
  const box = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
  const models = { want: noop, ready: true, has: () => true, get: () => ({ parts: [{ geometry: new THREE.BoxGeometry(1, 1, 1), material: new THREE.MeshLambertMaterial() }], box }) };
  const scene = new THREE.Scene(), flora = createSeaFlora(scene, models);
  let reef = null;
  for (let j = -40; j < 40 && !reef; j++) for (let i = -40; i < 40; i++) { const c = seaCell(i, j); if (c.kind === 'reef' && c.d > 6) { reef = c; break; } }
  flora.update(reef.x, reef.z, true, 0, true);
  const items = flora.cellItems(reef.i, reef.j);
  const kinds = new Set(items.map(([k]) => k.replace(/[0-9]$/, '').replace(/B$|C$|A$/, '')));
  ok('a reef is crowded', items.length > 120, `${items.length} things in a 32 m cell`);
  ok('...with rock, scanned corals, branching corals, tables, fans, soft corals and anemones', ['rock', 'branch', 'table', 'fan', 'soft', 'ane'].every((k) => kinds.has(k)) && [...kinds].some((k) => k.startsWith('scan:')), [...kinds].join(' '));
  const cols = new Set(items.map(([, , c]) => c));
  ok('...in many colours', cols.size > 20, `${cols.size} colours`);
  const v = new THREE.Vector3();
  let above = 0;
  for (const [, m] of items) { v.setFromMatrixPosition(m); if (v.y > sample(v.x, v.z).h + 6) above++; }
  ok('...each on the floor or on a rock (none floating off)', above === 0);
  const c = flora.counts;
  ok('grown round the eye, nearest first', c.rock0 + c.rock1 + c.rock2 > 50 && c.branchA > 10, JSON.stringify(c));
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
