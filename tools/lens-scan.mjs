// Finds open, level ground for the sky lenses (lens.js LENSES): a one-off scan, its picks written into lens.js.
//   node tools/lens-scan.mjs [rMin] [rMax] [step]
import { sample, nearPit } from '../src/world.js';
import { SALTS, FALLSES } from '../src/wonders.js';
import { meetingCamps } from '../src/hubs.js';
import { sitesWithin } from '../src/landmarks.js';
const [rMin = 2500, rMax = 16000, step = 260] = process.argv.slice(2).map(Number);
const BLOSSOM = { x: -22380, z: -2350, r: 2950 }; // (claude/blossom-land: kept well clear of)
const hubs = meetingCamps();
const out = []; const cnt = {};const bump=(k)=>{cnt[k]=(cnt[k]||0)+1};
for (let x = -rMax; x <= rMax; x += step) for (let z = -rMax; z <= rMax; z += step) {
  const d0 = Math.hypot(x, z);
  if (d0 < rMin || d0 > rMax) continue;
  const c = sample(x, z);
  if (c.h < 9 || c.h > 34 || c.riv || c.salt || c.lift || c.swamp || c.marsh) continue; bump('land');
  if (SALTS.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 1600)) continue;
  if (FALLSES.some((g) => Math.hypot(g.x - x, g.z - z) < 2300)) continue;
  if (Math.hypot(BLOSSOM.x - x, BLOSSOM.z - z) < BLOSSOM.r + 1200) continue;
  if (hubs.some((h) => Math.hypot(h.x - x, h.z - z) < 900)) continue; bump('far');
  let ok = true, lo = Infinity, hi = -Infinity;
  for (let r = 20; r <= 130 && ok; r += 26) for (let a = 0; a < 6.283; a += 0.35) {
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, s = sample(px, pz);
    if (s.h < 4 || s.riv || s.swamp > 0.1 || s.marsh > 0.1 || s.salt || s.lift || nearPit(px, pz)) { ok = false; break; }
    lo = Math.min(lo, s.h); hi = Math.max(hi, s.h);
  }
  if (!ok) continue; bump('dry'); if (hi - lo > 22) continue; bump('level');
  const lm = ['mine', 'ruin', 'lookout'].reduce((n, k) => n + sitesWithin(k, x, z, 170).length, 0);
  if (lm) continue;
  out.push({ x, z, d: Math.round(d0), h: +c.h.toFixed(1), rough: +(hi - lo).toFixed(1) });
}
out.sort((a, b) => a.rough - b.rough);
console.log(out.length, 'candidates', cnt);
for (const o of out.slice(0, 60)) console.log(JSON.stringify(o));
