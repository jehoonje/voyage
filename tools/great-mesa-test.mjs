// The great mesas past the burning ring (greatMesas.js): four stretches of canyon country in the desert round the
// ring, flat-topped tablelands 120–180 m high with sheer walls, a valley floor between, a river; no thin rock towers
// (jehoon, Dec 25: "바위탑 없애줘"); bare red rock and desert, never snow or mountain pines up there.
import { sample, biome, peakSnow, splat } from '../src/world.js';
import { MESA_FIELDS, greatMesaAt, mesaVista, MESA_R } from '../src/greatMesas.js';
import { ringAt, FIRE_TO, SAND_TO } from '../src/volcano.js';
import fs from 'fs';
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

ok('four of them, out past the burning ring in its desert', MESA_FIELDS.length === 4 && MESA_FIELDS.every((f) => { const r = Math.hypot(f.x, f.z); return r - f.R > FIRE_TO + 300 && r + f.R < SAND_TO + 200; }), MESA_FIELDS.map((f) => Math.round(Math.hypot(f.x, f.z))).join(','));
ok('nowhere near the plazas: the land within the ring is as it was', greatMesaAt(-460, 400, 10).k === 0 && greatMesaAt(MESA_R * 0.5, 0, 10).k === 0);

const step = 20;
const sizes = []; let tops = 0, cells = 0, maxWall = 0, snow = 0, notDesert = 0, river = 0, fireIn = 0, topH = [], small = 0, comps = 0;
for (const f of MESA_FIELDS) {
  const N = Math.round((f.R * 2) / step), grid = new Uint8Array(N * N), riseAt = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = f.x - f.R + i * step, z = f.z - f.R + j * step, s = sample(x, z);
    if (s.mesaRise > 60) { grid[j * N + i] = 1; riseAt[j * N + i] = s.mesaRise; } // (what stands 60 m and more over the floor, even at the field's edge: a thin tower would be a piece of a cell or two)
    if (!(s.gmesa > 0.9)) continue;
    cells++;
    if (ringAt(x, z).fire > 0.5) fireIn++;
    if (s.gmTop > 0.5) { tops++; topH.push(s.mesaRise); }
    if (s.mesaRise > 60 && peakSnow(s) > 0.1) snow++;
    if (s.mesaRise > 60 && biome(s) !== 'desert') notDesert++;
    if (s.rw > 0.5 && s.h < 0) river++;
  }
  // the tablelands as pieces: a thin tower would be a piece of a cell or two
  const seen = new Uint8Array(N * N);
  for (let q = 0; q < N * N; q++) {
    if (!grid[q] || seen[q]) continue;
    let n = 0, top = 0; const st = [q]; seen[q] = 1;
    while (st.length) { const c = st.pop(); n++; top = Math.max(top, riseAt[c]); const ci = c % N, cj = (c / N) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = ci + di, b = cj + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue; const k = b * N + a; if (grid[k] && !seen[k]) { seen[k] = 1; st.push(k); } } }
    comps++; if (n < 9 && top > 100) small++; sizes.push(n); // (a thin tower: under some 60 m across, and standing 100 m and more)
  }
  // a wall: the steepest rise between two points 6 m apart, along a line through the field
  for (let d = -f.R; d < f.R; d += 3) { const a = sample(f.x + d, f.z).h, b = sample(f.x + d + 6, f.z).h; maxWall = Math.max(maxWall, Math.abs(b - a)); }
}
topH.sort((a, b) => a - b);
ok('tablelands stand over a good part of it, with valley floor between', tops / cells > 0.12 && tops / cells < 0.45, `${Math.round((100 * tops) / cells)}% up top`);
ok('120–200 m high', topH[Math.floor(topH.length * 0.1)] > 110 && topH[topH.length - 1] < 210, `${Math.round(topH[0])}..${Math.round(topH[topH.length - 1])} m`);
ok('their walls sheer (40 m and more within 6 m)', maxWall > 40, `${maxWall.toFixed(0)} m`);
ok('broad tablelands and buttes, hardly any thin pieces (no rock towers)', small === 0, `${small} small of ${comps}: ${sizes.sort((a, b) => a - b).slice(0, 8).join(",")}`);
ok('up there desert and bare: no snow, no mountain', snow === 0 && notDesert === 0, `${snow} snowy, ${notDesert} not desert`);
ok('a river through the valley floor', river > 0, `${river} cells`);
ok('none of it in the burning ring itself', fireIn === 0);
const t = MESA_FIELDS[0]; const sp = [0, 0, 0, 0]; let rockTop = 0, n = 0;
for (let i = -40; i < 40; i++) { const s = sample(t.x + i * 25, t.z); if (s.mesaRise > 100) { splat(s, sp, 0); n++; if (sp[2] > 0.9) rockTop++; } }
ok('the tops bare red rock to the ground shader', n > 0 && rockTop === n, `${rockTop}/${n}`);
// the view: the haze stands back among them, and the far land is laid finer over them
ok('among them the haze stands back (as at the great falls)', mesaVista(t.x, t.z) === 1 && mesaVista(0, 0) === 0);
const fl = fs.readFileSync(new URL('../src/farland.js', import.meta.url), 'utf8'), wv = fs.readFileSync(new URL('../src/wondersView.js', import.meta.url), 'utf8');
ok('...the far land there with the same red rock beds as close by', fl.includes('if (mesaVista(cx, cz, T * 0.75) > 0) return fine ? MESA_SHEET : MESA_FAR') && fl.includes('float gmW = smoothstep(34800., 35600., length(vW.xz))') && wv.includes('mesaVista(px, pz)'));
// the far land picks its finer sheets for the copy of the plain sheet the game hands it (it had compared with SHEETS[0]
// itself, so neither the burning ring's 12 m sheet nor the mesas' ever came into use)
{
  const { SHEETS, tileOf } = await import('../src/farland.js');
  const run = (ti, tj, fine) => { const it = tileOf({ ...SHEETS[0], tiles: new Map() }, ti, tj, fine); let r; do r = it.next(); while (!r.done); return r.value.n; };
  const T = SHEETS[0].step * SHEETS[0].n, f = MESA_FIELDS[0], ring = 32500;
  const nMesa = run(Math.floor(f.x / T), Math.floor(f.z / T), true), nMesaFar = run(Math.floor(f.x / T), Math.floor(f.z / T), false), nRing = run(Math.floor(0 / T), Math.floor(ring / T)), nHome = run(2, 2);
  ok('the far land over a mesa field is laid at 6 m close by and 12 m further, over the burning ring at 12 m, elsewhere as before', nMesa === 64 && nMesaFar === 32 && nRing === 32 && nHome === SHEETS[0].n, `${nMesa}, ${nMesaFar}, ${nRing}, ${nHome}`);
}
if (failed) { console.log(`\n${failed} failed`); process.exitCode = 1; } else console.log('\nall passed');
