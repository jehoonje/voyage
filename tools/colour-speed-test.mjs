// Colouring the ground stays quick (it runs for every corner of every chunk as it is built): no noise is drawn and no
// far-off thing is looked up per colour channel, the falls are only measured near one, and the shared weights are
// worked out once a point.
import { readFileSync } from 'node:fs';
import { sample, groundColor } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const w = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
const body = w.split('export function groundColor')[1], loop = body.slice(body.indexOf('for (let k = 0; k < 3; k++) {'), body.indexOf('o[k] = g * v;'));
ok(loop.length > 500 && !/vnoise\(|fbm\(|peakSnow\(|fallsDist\(|lensOf\(|meadowField\(/.test(loop), 'no noise or lookups inside the per-channel loop');
ok(w.includes('sh < 30 && nearFalls(x, z)) {'), 'the falls are measured only within 500 m of one');
ok(w.includes('const fineAt = (wl, step) =>') && !/const fine = /.test(body), 'no little function made afresh for each point');
ok(w.includes('const FALLS_XZ = Float64Array.from(') && w.includes('if (beachW < 1) {') && w.includes("sfull > 0 ? mix(mix(C.snow[k]") && w.includes('if (sh > 34 && s.h < 60) mt1 ='), 'no work for what cannot show: the beach inland, drifts where no snow lies thick, the mountain\'s patterns off their heights');
// and a rough budget: colouring a point costs no more than finding it (sample) does
const pts = []; for (let i = 0; i < 60000; i++) pts.push([(i * 37.13) % 9000 - 4500, (i * 91.71) % 9000 - 4500]);
const S = pts.map(([x, z]) => sample(x, z)), o = [0, 0, 0];
let tc = 1e9, ts = 1e9;
for (let r = 0; r < 5; r++) {
  let t0 = performance.now(); for (let i = 0; i < pts.length; i++) groundColor(S[i], pts[i][0], pts[i][1], o); tc = Math.min(tc, performance.now() - t0);
  t0 = performance.now(); for (let i = 0; i < pts.length; i++) sample(pts[i][0], pts[i][1]); ts = Math.min(ts, performance.now() - t0);
}
ok(tc < ts, `colouring a point costs less than sampling it (${tc.toFixed(0)} vs ${ts.toFixed(0)} ms for 60k points)`);
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
