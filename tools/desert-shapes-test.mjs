// The desert as in jehoon's picture: saguaros each their own size, great dunes here and there, rock arches.
import { readSrc } from './read-src.mjs';
import { readFileSync } from 'fs';
import { sample, biome } from '../src/world.js';
import { archSite, archRoofsAt, archClear, ARCH, ARCH_B, ARCH_KINDS, halfL, halfT, ARCH_NEAR, farCell, nearestArch } from '../src/arches.js';
import { buildArch, buildModels } from '../src/treeModels.js';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');

// 1. saguaros: from young ones to old giants, the average about as before (the same weight on the phone)
{
  const m = readSrc('chunks.js').match(/export const cactusSize = \(rr\) => \((.+?)\) \* CACTUS_UP;/);
  const f = new Function('rr', `return (${m[1]}) * 1.3;`), hs = [];
  for (let i = 0; i < 1000; i++) hs.push(3.45 * f((i + 0.5) / 1000));
  const avg = hs.reduce((a, b) => a + b) / hs.length, before = 3.45 * 1.05 * 1.3;
  ok(`saguaros from ${hs[0].toFixed(1)} m to ${hs[999].toFixed(1)} m tall`, hs[0] < 2.2 && hs[999] > 7.5);
  ok(`more young ones than giants (median ${hs[500].toFixed(1)} m)`, hs[500] < (hs[0] + hs[999]) / 2);
  ok(`the average about as before (${avg.toFixed(2)} m vs ${before.toFixed(2)} m)`, Math.abs(avg - before) / before < 0.12);
  ok('the drawn size and the one you bump into agree', readSrc('chunks.js').includes('cactusSize(rr) : treeSize(t, rr, L[q * 6 + 1])') && readSrc('chunks.js').includes('r: TRUNK_R[t] * cactusSize(rr)'));
}
// 2. great dunes here and there: tall sand hills in some of the desert, small ripples in the rest
{
  let tall = 0, des = 0;
  for (let x = -6000; x <= 6000; x += 97) for (let z = -6000; z <= 6000; z += 89) {
    const s = sample(x, z); if (biome(s) !== 'desert') continue; des++;
    let hi = 0; for (let k = 0; k < 8; k++) hi = Math.max(hi, sample(x + k * 0.82 * 35, z + k * 0.57 * 35).dune); // (along one dune's length of wind)
    if (hi > 8) tall++;
  }
  ok(`tall dunes rise over part of the desert, not all of it (${(tall / des * 100).toFixed(0)}% of ${des} spots)`, tall / des > 0.08 && tall / des < 0.6);
  ok('dune seas with a gentle back and a steeper slip face, banked against the mesas', src('world.js').includes('great dunes, wide sand seas of them as in the Sahara') && src('world.js').includes('* sea - mesaH)'));
}
// 3. rock arches
{
  const all = [];
  for (let cj = -10; cj <= 10; cj++) for (let ci = -10; ci <= 10; ci++) { const a = archSite(ci, cj); if (a) all.push(a); }
  ok(`arches stand in the deserts round the start (${all.length})`, all.length >= 10);
  ok('each its own size and turn', new Set(all.map((a) => a.sx.toFixed(3) + a.ang.toFixed(3))).size === all.length && Math.max(...all.map((a) => a.sx)) / Math.min(...all.map((a) => a.sx)) > 1.3);
  ok('on open desert ground, the same for everyone', all.every((a) => biome(sample(a.x, a.z)) === 'desert' && !sample(a.x, a.z).oasis) && JSON.stringify(archSite(2, 1)) === JSON.stringify(archSite(2, 1)));
  let walk = 0;
  for (const a of all) {
    const ca = Math.cos(a.ang), sa = Math.sin(a.ang), at = (u, v) => archRoofsAt(a.x + ca * u * a.sx - sa * v * a.sz, a.z + sa * u * a.sx + ca * v * a.sz);
    const A = ARCH_KINDS[a.kind], leg = at(A.win > 0 ? -12 : 12, 0), win = at(A.win, 0), beside = at(0, A.T / 2 + 2);
    if (win.length === 1 && win[0].under - a.y > A.Ho * a.sy * 0.9 && win[0].under - a.y > 5 && win[0].top - a.y > win[0].under - a.y + 4 && leg.length === 1 && leg[0].under < a.y && beside.length === 0) walk++;
  }
  ok(`under the window you walk through, the legs are walls, the top somewhere to stand (${walk} of ${all.length})`, walk === all.length);
  ok('cacti, plants and props kept out of the rock', archClear(all[0].x, all[0].z) && !archClear(all[0].x + 200, all[0].z + 200) && readSrc('chunks.js').includes("archClear(x, z)) continue;") && src('wonderFloraPlan.js').includes('archClear(x, z)') && src('biomeProps.js').includes('!archClear(x, z, 3)'));
  ok(`two kinds: slender fins with a wide window and squat buttes with a small one (${all.filter((a) => a.kind === 1).length} buttes of ${all.length})`, all.some((a) => a.kind === 1) && all.some((a) => a.kind === 0));
  for (const A of ARCH_KINDS) {
    const g = buildArch(A, (y) => halfT(y, A), A.win, halfL), P = g.attributes.position;
    let y1 = -Infinity, x1 = 0, openMid = true;
    for (let i = 0; i < P.count; i++) { y1 = Math.max(y1, P.getY(i)); x1 = Math.max(x1, Math.abs(P.getX(i))); }
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); if (Math.abs(x - A.win) < 1.5 && y > 0.5 && y < A.Ho - 2 && Math.abs(P.getZ(i)) < A.T / 2 - 1) openMid = false; }
    ok(`the sculpted ${A === ARCH ? 'arch' : 'butte'}: ${(2 * x1).toFixed(0)} m long, ${y1.toFixed(0)} m high, ${P.count / 3} triangles, a window through it`, x1 > 14 && y1 > 16 && P.count / 3 < 40000 && openMid);
  }
  {
    const near = buildArch(ARCH, (y) => halfT(y, ARCH), ARCH.win, halfL).attributes.position.count, far = buildArch({ ...ARCH, cell: farCell(ARCH) }, (y) => halfT(y, ARCH), ARCH.win, halfL).attributes.position.count;
    ok(`past ${ARCH_NEAR} m a coarser sculpt (${far / 3} triangles against ${near / 3})`, far < near * 0.3 && read('archView.js').includes('(d > ARCH_NEAR ? 1 : 0)') && read('archWorker.js').includes('cell: farCell(A)'));
  }
  ok('layered sandstone colours, sculpted off the main thread', src('treeModels.js').includes('sandstone(x * 0.5, y * 0.38, z * 0.5, ny)') && src('archView.js').includes("new Worker(new URL('./archWorker.js'"));
  { // the game's own drawing, with a worker that (as archWorker.js does) answers only when it is asked
    const noop = () => {}, was = [globalThis.document, globalThis.Worker]; let asked = 0;
    const any = new Proxy(noop, { get: (_, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? new Uint8ClampedArray(4 << 20) : any), set: () => true, apply: () => any }); // (a canvas that takes whatever is drawn on it)
    globalThis.document ??= { createElement: () => ({ getContext: () => any, style: {} }), getElementById: () => null, addEventListener: noop };
    globalThis.Worker = class { postMessage() { asked++; const a = () => new Float32Array(9); queueMicrotask(() => this.onmessage({ data: ARCH_KINDS.flatMap(() => [0, 1].map(() => ({ position: a(), normal: a(), color: a() }))) })); } terminate() {} };
    const { createArches } = await import('../src/archView.js'), put = [], A = nearestArch(0, 0, 8000), view = createArches({ add: (m) => put.push(m) });
    view.update(1, A.x, A.z); await 0; await 0; view.update(1, A.x, A.z);
    ok(`by an arch the worker is asked once (${asked}) and the arches stand in the scene (${view.count} drawn)`, asked === 1 && put.length === ARCH_KINDS.length * 2 && view.count >= 1);
    [globalThis.document, globalThis.Worker] = was;
  }
  ok('drawn far (1.6 km), dithered out at the edge; in the game and in the walking', src('archView.js').includes('FAR = 1600') && src('main.js').includes('arches.update(dt, P.x, P.z);') && src('main.js').includes('archRoofsAt(x, z)'));
}
// 4. the desert's rock towers are gone (jehoon, Dec 25: "바위탑 없애줘"): no model, no pick, no footing, no collision, no shade
{
  const M = buildModels(), all = ['vegetation.js', 'chunks.js', 'footing.js', 'treeModels.js'].map(readSrc).join('\n');
  ok('no rock towers anywhere: not drawn near or far, nothing to bump into', !M.hoodoo && !M.hoodooLite && !/hoodoo|towerStone/.test(all));
  const body = readSrc('vegetation.js').split('export function pickDesert')[1].split('\n}')[0], picks = [...body.matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
  ok(`the desert picks only saguaros, red rocks, scrub and bones (${[...new Set(picks)].join(', ')}; the towers' share left bare)`, picks.length > 0 && picks.every((t) => ['cactus', 'redrock', 'dryshrub', 'bones'].includes(t)));
}
{
  const g = buildModels().bones, n = g.attributes.position.count / 3;
  ok(`the bones: a horned skull, vertebrae, ribs arching out of the sand, about the same weight as before (${n} triangles)`, n < 700 && src('treeModels.js').includes('// the horns: a sweep out and up'));
}
{
  const g = buildModels().giantbones, n = g.attributes.position.count / 3;
  ok(`a giant's bones half buried in the sand: great ribs in a row, the spine, a tusk (${n} triangles), now and then in the desert`, n < 4500 && readSrc('vegetation.js').includes('giantbones: [[G.giantbones, M.bone]]') && readSrc('chunks.js').includes("< 0.00003 && !s.oasis ? 'giantbones'"));
}
{
  const c = buildArch(ARCH, (y) => halfT(y, ARCH), ARCH.win, halfL).attributes.color; let olive = 0;
  for (let i = 0; i < c.count; i++) if (c.getY(i) > c.getX(i) * 0.95 && c.getZ(i) < c.getY(i) * 0.7) olive++;
  ok(`dry scrub in patches on the arches' flat tops (${(olive / c.count * 100).toFixed(1)}% of the rock), colour only`, olive / c.count > 0.005 && olive / c.count < 0.15);
}
{ // desert varnish: dark streaks down the steep faces from the rim (colour only)
  const c = buildArch(ARCH, (y) => halfT(y, ARCH), ARCH.win, halfL).attributes.color; let dark = 0;
  for (let i = 0; i < c.count; i++) if (c.getX(i) + c.getY(i) + c.getZ(i) < 1.0) dark++;
  ok(`desert varnish: dark streaks down the arch's steep faces (${(dark / c.count * 100).toFixed(1)}% of the rock), colour only`, dark / c.count > 0.015 && dark / c.count < 0.15);
}
{ // the far arches (past ARCH_NEAR) draw nothing into the sun's shadow map: its box (sky.js) ends ~340 m off, so they never could reach it
  const sky = src('sky.js'), back = +sky.match(/const SUN_BACK = (\d+)/)[1], ext = 55;
  ok(`far arches throw no shadow they could never show (the shadow box reaches ${Math.round(Math.hypot(back + 40, ext))} m at most, they stand past 350 m)`, src('archView.js').includes('mesh.castShadow = k % 2 === 0;') && Math.hypot(back + 40, ext) < 350);
}
{ // desert boulders: a dark patina on the faces turned up, paler stone scoured by sand low down (colour only)
  const { buildModels } = await import('../src/treeModels.js'); const g = buildModels().redrock, C = g.attributes.color, N = g.attributes.normal; const a = [0, 0], b = [0, 0];
  for (let i = 0; i < C.count; i++) { const v = C.getX(i) + C.getY(i) + C.getZ(i); if (N.getY(i) > 0.6) { a[0] += v; a[1]++; } else if (N.getY(i) < -0.2) { b[0] += v; b[1]++; } }
  ok(`desert boulders darker on top (${(a[0] / a[1]).toFixed(2)}) than below (${(b[0] / b[1]).toFixed(2)}), colour only`, a[0] / a[1] < b[0] / b[1] - 0.08);
}
console.log(fail ? `\n${fail} FAILED` : '\nall desert-shape tests passed');
process.exit(fail ? 1 : 0);
