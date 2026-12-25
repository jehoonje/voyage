// The far land (farland.js, points 24 and 64 m apart) and the map (16 m cells) colour the ground with the step they
// sample at: a pattern finer than their points (a mesa's beds, a dune's crest, the beach's weed line, the bed rings,
// moss cushions, drift lines in snow) is drawn as its average there, not as speckle from point to point.
import { readFileSync } from 'node:fs';
import { sample, groundColor } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const speck = (step, filter) => {
  let n = 0, d = 0; const a = [0, 0, 0], b = [0, 0, 0];
  for (let x = -6000; x < 6000; x += 64 * 3) for (let z = -6000; z < 6000; z += 64 * 3) {
    const s = sample(x, z); if (!filter(s)) continue;
    const t = sample(x + 64, z); if (!filter(t)) continue;
    groundColor(s, x, z, a, step); groundColor(t, x + 64, z, b, step);
    d += Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); n++;
  }
  return { n, d: d / n };
};
for (const [name, f] of [['mesas', (s) => s.mesaRise > 2 && !(s.dune > 2)], ['snow', (s) => s.h > 56], ['dunes', (s) => s.dune > 6]]) {
  const near = speck(1.5, f), far = speck(64, f);
  ok(near.n > 20 && far.d < near.d * (name === 'snow' ? 1 : 0.95), `${name}: far points 64 m apart vary no more, mostly less, from one to the next (${far.d.toFixed(3)} vs ${near.d.toFixed(3)} with the near ground's detail; ${near.n} pairs)`);
}
// near by, nothing changes
const s = sample(-460, 400), a = [0, 0, 0], b = [0, 0, 0]; groundColor(s, -460, 400, a); groundColor(s, -460, 400, b, 1.5);
ok(a.every((v, i) => v === b[i]), 'the near ground (1.5 m) is coloured as before');
ok(readFileSync(new URL('../src/farland.js', import.meta.url), 'utf8').includes('groundColor(s, x, z, c, step);') && readFileSync(new URL('../src/map.js', import.meta.url), 'utf8').includes('groundColor(s, x, z, tmp, CELL);'), 'the far land and the map pass their step');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
