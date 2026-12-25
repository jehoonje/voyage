// The open desert between dunes and mesas, as in the Sahara (colour only): broad plains of dark, wind-polished gravel
// (reg), and here and there a pale crusted clay pan. The sand seas, mesas, oases and the salt flat keep their ground.
import { readFileSync } from 'node:fs';
import { sample, groundColor, biome } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
let n = 0, L = 0, L2 = 0, dark = 0, pale = 0, seaSame = 0, seaN = 0;
for (let x = -6000; x < 6000; x += 11) for (let z = -6000; z < 6000; z += 89) {
  const s = sample(x, z); if (biome(s) !== 'desert') continue;
  groundColor(s, x, z, o); const l = o[0] + o[1] + o[2];
  if (s.dune > 8) { seaN++; const a = l; groundColor({ ...s }, x, z, o); if (Math.abs(o[0] + o[1] + o[2] - a) < 1e-9) seaSame++; continue; }
  if (s.dune > 1 || s.mesaRise > 0.5) continue;
  L += l; L2 += l * l; n++; if (l < 1.6) dark++; if (l > 2.25) pale++;
}
const m = L / n, sd = Math.sqrt(L2 / n - m * m);
ok(n > 3000, `${n} samples on the open desert`);
ok(sd > 0.19, `dark gravel plains and pale clay pans break up the one sand colour (spread ${sd.toFixed(3)}, was 0.167)`);
ok(dark > 0 && pale > 0, `both show (${dark} dark, ${pale} pale samples)`);
ok(Math.abs(m - 1.839) < 0.12, `the desert keeps about its brightness (${m.toFixed(3)} vs 1.839)`);
ok(seaN > 100 && seaSame === seaN, 'deterministic, and on the tall dunes nothing of it');
const w = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
ok(/reg: \[/.test(w) && /clayPan: \[/.test(w) && w.includes('(1 - sstep(1, 6, s.dune || 0))'), 'gravel and clay pan sit in the colour table, kept off the dunes');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
