// A red mesa's walls show their beds (colour only): cream and deep red sandstone in level bands some 5 m thick,
// a little wavy. Same overall shade; nothing new drawn; off the mesas nothing changes.
import { readFileSync } from 'node:fs';
import { sample, groundColor } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
const stat = (f) => {
  let a = 0, b = 0, n = 0;
  for (let x = -5000; x < 5000; x += 13) for (let z = -5000; z < 5000; z += 89) {
    const s = sample(x, z); if (!(s.mesaRise > 4) || s.dune > 2) continue;
    f(s); groundColor(s, x, z, o); const L = o[0] + o[1] + o[2]; a += L; b += L * L; n++;
  }
  const m = a / n; return { n, m, sd: Math.sqrt(b / n - m * m) };
};
const W = stat(() => {}), O = { sd: 0.157, m: 1.838 }; // (the mesas before their beds were drawn: measured so, at 949b87c's parent)
ok(W.n > 300, `${W.n} samples on the mesas`);
ok(W.sd > O.sd * 1.3, `their walls are banded: the shade varies more (spread ${W.sd.toFixed(3)}, was ${O.sd.toFixed(3)})`);
ok(Math.abs(W.m - O.m) < 0.05, `and the mesas keep their overall shade (${W.m.toFixed(3)} vs ${O.m.toFixed(3)})`);
// level bands: the same height reads the same bed a few metres along the wall
let same = 0, tot = 0;
for (let x = -4000; x < 4000; x += 37) for (let z = -4000; z < 4000; z += 53) {
  const s = sample(x, z); if (!(s.mesaRise > 4) || s.dune > 2) continue;
  const s2 = { ...s }; groundColor(s, x, z, o); const a = o[0] + o[1] + o[2];
  groundColor(s2, x + 3, z, o); const b = o[0] + o[1] + o[2]; tot++; if (Math.abs(a - b) < 0.12) same++;
}
ok(tot > 50 && same / tot > 0.8, `the beds lie level (${Math.round(same / tot * 100)}% read the same 3 m along at one height)`);
let off = 0;
for (let x = -3000; x < 3000; x += 71) for (let z = -3000; z < 3000; z += 67) { const s = sample(x, z); if (s.mesaRise !== 0 && !(s.mesaRise > 0)) off++; }
ok(off === 0, 'off the mesas the field rests at 0');
ok(/mesaCream: \[/.test(readFileSync(new URL('../src/world.js', import.meta.url), 'utf8')), 'the two bed colours sit in the colour table');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
