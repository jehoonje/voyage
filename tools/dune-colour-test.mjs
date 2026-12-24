// The sand seas' own light (colour only): a pale, scoured crest, a richer orange slip face of sand just slid,
// and paler, greyer flat corridors between the dunes. Off the sand seas nothing changes.
import { sample, groundColor } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
const acc = { trough: [0, 0, 0, 0], crest: [0, 0, 0, 0], slip: [0, 0, 0, 0], back: [0, 0, 0, 0] };
let off = 0, offBad = 0;
for (let x = -4000; x < 4000; x += 23) for (let z = -4000; z < 4000; z += 29) {
  const s = sample(x, z);
  if (s.duneF < 0) { if (off < 400 && s.duneSea === 0) off++; else if (s.duneSea !== 0) offBad++; continue; }
  if (s.duneSea < 0.9) continue;
  groundColor(s, x, z, o);
  const f = s.duneF, key = s.dune < 3 ? 'trough' : Math.abs(f - 0.66) < 0.03 ? 'crest' : f > 0.72 ? 'slip' : 'back';
  const a = acc[key]; a[0] += o[0]; a[1] += o[1]; a[2] += o[2]; a[3]++;
}
const m = (k) => acc[k].slice(0, 3).map((v) => v / acc[k][3]);
for (const k in acc) ok(acc[k][3] > 50, `${k}: ${acc[k][3]} samples`);
const L = (c) => c[0] + c[1] + c[2], warm = (c) => c[0] - c[2];
ok(L(m('crest')) > L(m('back')) + 0.02, `the crest is lighter than the dune's back (${L(m('crest')).toFixed(3)} vs ${L(m('back')).toFixed(3)})`);
ok(warm(m('slip')) > warm(m('back')) + 0.015, `the slip face is a richer orange (${warm(m('slip')).toFixed(3)} vs ${warm(m('back')).toFixed(3)})`);
ok(warm(m('trough')) < warm(m('back')) - 0.04, `the corridors between the dunes are greyer (${warm(m('trough')).toFixed(3)} vs ${warm(m('back')).toFixed(3)})`);
ok(offBad === 0, 'off the sand seas the sand-sea fields stay at their defaults');
// nothing new is drawn: the colours ride on the ground's vertex colours
import { readFileSync } from 'node:fs';
const w = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
ok(/duneCrest: \[/.test(w) && /slipFace: \[/.test(w) && /interdune: \[/.test(w), 'the three sand colours sit in the colour table');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
