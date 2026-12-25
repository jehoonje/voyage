// The mountains' own stone (colour only): cool grey and warm iron-brown rock in broad patches, alpine turf at the
// rock's lower edge, and old snow lingering in hollows a little below the snowline. Nothing new drawn.
import { readFileSync } from 'node:fs';
import { sample, groundColor, biome, peakSnow } from '../src/world.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const o = [0, 0, 0];
const band = (lo, hi) => {
  let n = 0, w = 0, w2 = 0, white = 0, green = 0;
  for (let x = -6000; x < 6000; x += 17) for (let z = -6000; z < 6000; z += 83) {
    const s = sample(x, z); if (s.h < lo || s.h >= hi || biome(s) === 'desert') continue;
    groundColor(s, x, z, o); n++; const wr = o[0] - o[2]; w += wr; w2 += wr * wr;
    if (o[0] + o[1] + o[2] > 2.3) white++; if (o[1] > o[0] + 0.03) green++;
  }
  const m = w / n; return { n, warmSd: Math.sqrt(w2 / n - m * m), white: white / n, green: green / n };
};
const rock = band(40, 45), hollow = band(46, 52), low = band(30, 36);
ok(rock.n > 500 && hollow.n > 500, `${rock.n} samples on bare rock, ${hollow.n} just below the snowline`);
ok(rock.warmSd > 0.04, `the rock goes from cool grey to warm brown in patches (spread of warmth ${rock.warmSd.toFixed(3)})`);
ok(hollow.white > 0.03 && hollow.white < 0.2, `old snow lies in some hollows below the snowline (${(hollow.white * 100).toFixed(1)}%)`);
ok(low.green > 0.6, `the lower slopes keep their green (${(low.green * 100).toFixed(0)}%)`);
const w = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
ok(/rockCool: \[/.test(w) && /rockWarm: \[/.test(w) && /alpine: \[/.test(w), 'the stone colours sit in the colour table');
{ // (outside the burning ring, volcano.js, whose hot rock wears no snow)
  let same = true; for (let h = 40; h <= 70; h += 0.5) for (const d of [0, 0.3, 1]) { const t = Math.min(1, Math.max(0, (h - 52) / 8)), k = t * t * (3 - 2 * t) * (1 - d); if (Math.abs(peakSnow({ h, fire: 0 }, d) - k) > 1e-12 || Math.abs(peakSnow({ h }, d) - k) > 1e-12) same = false; }
  ok(same, 'the snowline itself (and what grows or is called snow) is as it was');
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
