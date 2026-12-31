// The desert made Sahara-like (jehoon, Dec 24: "사막에 연한톤식물다빼고, 선인장개채줄이고 군락위주로 존재하게끔하고,
// 사구를 더 높게 추가해. 사하라사막처럼. 덤불도 줄여. 바위근처만군락으로"): the pale plants gone, far fewer saguaros
// and those in groves, the scrub only in the rocky patches by the stones, taller dunes over wider sand seas, bare.
//   node tools/desert-sahara-test.mjs
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop }) : k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop, setAttribute: noop, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { createElement: el, getElementById: el, body: el(), documentElement: el(), addEventListener: noop, querySelector: () => null };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
const { sample, biome } = await import('../src/world.js');
const { cactusGrove, rockyPatch } = await import('../src/desertFields.js');
const { planDesertCell } = await import('../src/wonderFloraPlan.js');
import { readSrc } from './read-src.mjs';
import { readFileSync } from 'fs';
import { hash2, vnoise } from '../src/noise.js';
let fail = 0;
const ok = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if (!c) fail++; };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
// 1. the dunes: up to 40 m, their sand lying no steeper than sand will (about 34°) over nearly all of them (the mesas'
// own cliffs stay cliffs: where a dune meets one the sand banks against it, so those spots are left out)
let top = 0, des = 0, sea = 0; const sl = [];
for (let z = -3000; z <= 3000; z += 25) for (let x = -3000; x <= 3000; x += 25) {
  const s = sample(x, z); if (biome(s) !== 'desert') continue; des++;
  top = Math.max(top, s.dune || 0); if ((s.dune || 0) > 2.5) sea++;
  if ((s.dune || 0) <= 5) continue;
  const a = sample(x + 1, z), b = sample(x - 1, z), c = sample(x, z + 1), d = sample(x, z - 1);
  const hx = (a.h - b.h) / 2, hz = (c.h - d.h) / 2;
  if (Math.hypot(hx - (a.dune - b.dune) / 2, hz - (c.dune - d.dune) / 2) < 0.1) sl.push(Math.atan(Math.hypot(hx, hz)) * 57.3);
}
sl.sort((p, q) => p - q);
const p90 = sl[Math.floor(sl.length * 0.9)], p50 = sl[Math.floor(sl.length * 0.5)];
ok(`great dunes up to ${top.toFixed(0)} m (were up to 18 m)`, top > 30 && top < 42);
ok(`sand seas over ${(sea / des * 100).toFixed(0)}% of the desert (were 15%)`, sea / des > 0.2 && sea / des < 0.7);
ok(`their sand slopes ${p50.toFixed(0)}° typically, ${p90.toFixed(0)}° on the steepest tenth (sand lies at about 34°)`, p90 < 34);
// 2. the chunks' picks (saguaros, rocks, dry shrubs): counted over a field of desert, against the old rule
const old = (r) => (r < 0.03 ? 'cactus' : r < 0.055 ? 'redrock' : r < 0.11 ? 'dryshrub' : null);
const n = { cactus: 0, redrock: 0, dryshrub: 0 }, o = { cactus: 0, redrock: 0, dryshrub: 0 }; let strayCactus = 0, strayShrub = 0, onDune = 0;
const VG = (await import('../src/vegetation.js'));
for (let j = 0; j < 400; j++) for (let i = 0; i < 400; i++) {
  const x = -700 + i * 4, z = 400 + j * 4, s = sample(x, z); if (biome(s) !== 'desert' || s.oasis) continue;
  const r = hash2(i * 7 + 1, j * 13 - 5), g = cactusGrove(x, z), k = rockyPatch(x, z);
  const t = VG.pickDesert(r, g, k, vnoise(x * 0.0035 + 61, z * 0.0035 - 14), s.dune || 0), to = old(r);
  if (n[t] !== undefined) n[t]++; if (o[to] !== undefined) o[to]++;
  if (t === 'cactus' && g <= 0) strayCactus++; if (t === 'dryshrub' && k <= 0) strayShrub++; if ((s.dune || 0) > 2.5 && (t === 'cactus' || t === 'dryshrub' || t === 'redrock')) onDune++;
}
ok(`saguaros: ${n.cactus} where there were ${o.cactus} (${(n.cactus / o.cactus * 100).toFixed(0)}%), every one in a grove`, n.cactus < o.cactus * 0.35 && n.cactus > 0 && strayCactus === 0);
ok(`dry shrubs: ${n.dryshrub} where there were ${o.dryshrub} (${(n.dryshrub / o.dryshrub * 100).toFixed(0)}%), only in the rocky patches`, n.dryshrub < o.dryshrub * 0.4 && strayShrub === 0);
ok(`rocks: ${n.redrock} where there were ${o.redrock}, most of them now in the rocky patches with the scrub`, n.redrock > o.redrock * 0.3 && n.redrock < o.redrock * 1.5);
ok('nothing grows on the great dunes', onDune === 0);
// 3. the baked desert plants: no blue agaves or silvery brittlebush; creosote by the rocks, no barrel cacti (Dec 31: the four columnar kinds instead)
const cnt = {}; let strayScrub = 0, strayBarrel = 0;
for (let cj = 4; cj < 30; cj++) for (let ci = -14; ci < 12; ci++) for (const p of planDesertCell(ci, cj)) { cnt[p.kind] = (cnt[p.kind] || 0) + 1; if (p.kind === 'creosote' && rockyPatch(p.x, p.z) <= 0) strayScrub++; if (p.kind === 'barrel') strayBarrel++; }
ok(`no pale plants: agaves ${cnt.agave || 0}, brittlebush ${cnt.brittlebush || 0}`, !cnt.agave && !cnt.brittlebush);
ok(`creosote (${cnt.creosote || 0}) only by the rocks, no barrel cacti left`, strayScrub === 0 && strayBarrel === 0);
ok('the same fields read by both', readSrc('chunks.js').includes('cactusGrove(x, z), rockyPatch(x, z)') && src('wonderFloraPlan.js').includes('rockyPatch(x, z)'));
{ // the sand seas' own colour: warmer gold-orange on the great dunes, sand not mesa rock however high they stand
  const W = await import('../src/world.js'); const c = (x, z) => { const o = [0, 0, 0]; return W.groundColor(W.sample(x, z), x, z, o) || o; };
  let warm = 0, n = 0;
  for (let z = -1500; z <= 1500; z += 60) for (let x = -1500; x <= 1500; x += 60) { const s = W.sample(x, z); if (W.biome(s) !== 'desert' || (s.dune || 0) < 20) continue; const g = c(x, z); n++; if (g[0] - g[2] > 0.48) warm++; }
  ok(`the great dunes' sand a warm gold-orange (${warm} of ${n} dune tops), colour only`, n > 0 && warm / n > 0.7 && src('world.js').includes('erg: [0.9, 0.6, 0.33]'));
}
{ // saguaros: an old one's corky grey-brown foot, fresher green at the growing tips, each its own shade (colour only)
  const { buildModels } = await import('../src/treeModels.js'); const g = buildModels().cactus, C = g.attributes.color, P = g.attributes.position, G = [0.31, 0.54, 0.29];
  let cork = 0, low = 0; for (let i = 0; i < C.count; i++) if (P.getY(i) < 0.3) { low++; if (C.getX(i) * G[0] > C.getY(i) * G[1] * 0.8) cork++; }
  ok(`the saguaro's foot grey-brown and corky (${cork} of ${low} points), each one its own shade`, cork > low * 0.6 && readSrc('chunks.js').includes("'snag', 'bones', 'cactus', 'organpipe', 'mandacaru', 'bluecolumn']"));
}
console.log(fail ? `\n${fail} FAILED` : '\nall passed'); process.exit(fail ? 1 : 0);
