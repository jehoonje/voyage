// The broadleaf's crown grows in billows (a clump at each limb's end and a mass over the middle), not as one ball: the
// same 95 leaf cards (same load), much the same size, shaded as before on the whole (brightness kept).
import { buildModels } from '../src/treeModels.js';
import { readFileSync } from 'fs';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const g = buildModels().broadCrown, P = g.attributes.position, C = g.attributes.color;
ok('95 leaf cards, as before', P.count === 95 * 6);
let s = 0, low = 99, high = -9, reach = 0;
for (let i = 0; i < P.count; i++) { s += C.getX(i); low = Math.min(low, P.getY(i)); high = Math.max(high, P.getY(i)); reach = Math.max(reach, Math.hypot(P.getX(i) - 0.15, P.getZ(i))); }
ok(`about as tall and wide as before (${low.toFixed(1)}–${high.toFixed(1)} m up, reach ${reach.toFixed(2)})`, low > 2.2 && low < 3.8 && high > 7 && high < 7.9 && reach > 2.9 && reach < 3.7);
ok(`shaded as before on the whole (${(s / C.count).toFixed(3)} against 0.928)`, Math.abs(s / C.count - 0.928) < 0.02);
const src = readFileSync(new URL('../src/treeModels.js', import.meta.url), 'utf8');
ok('a clump at each limb end and one over the middle', src.includes('for (const t of tips)') && src.includes('limbs.push(limb(from, tip, 0.13, true)); tips.push(tip);'));
// the birch: loose sprays along its rising limbs, a thin core and a top tuft, not one solid egg (same 80 cards)
{
  const b = buildModels().birchCrown, P = b.attributes.position, C = b.attributes.color;
  ok('birch: 80 leaf cards, as before', P.count === 80 * 6);
  let s = 0, lo = 99, hi = -9; for (let i = 0; i < P.count; i++) { s += C.getX(i); lo = Math.min(lo, P.getY(i)); hi = Math.max(hi, P.getY(i)); }
  ok(`birch: about as tall as before (${lo.toFixed(1)}–${hi.toFixed(1)} m up, was 3.0–8.5)`, lo > 2.6 && lo < 3.5 && hi > 8 && hi < 9.1);
  ok(`birch: shaded as before on the whole (${(s / C.count).toFixed(3)} against 0.928)`, Math.abs(s / C.count - 0.928) < 0.02);
  ok('birch: a spray at each limb end', src.includes('for (const t of tips) crown(cards, V(t.x * 0.95, t.y - 0.5'));
}
// the jungle giant: heavy clusters at its great limbs' ends round a middle mass, not one flat cushion (same 70 cards)
{
  const b = buildModels().jungCrown, P = b.attributes.position, C = b.attributes.color;
  ok('jungle: 70 leaf cards, as before', P.count === 70 * 6);
  let s = 0, lo = 99, hi = -9; for (let i = 0; i < P.count; i++) { s += C.getX(i); lo = Math.min(lo, P.getY(i)); hi = Math.max(hi, P.getY(i)); }
  ok(`jungle: the canopy about where it was (${lo.toFixed(1)}–${hi.toFixed(1)} m up, was 6.3–11.9)`, lo > 6 && lo < 8 && hi > 11.4 && hi < 12.4);
  ok(`jungle: shaded as before on the whole (${(s / C.count).toFixed(3)} against 0.906)`, Math.abs(s / C.count - 0.906) < 0.02);
  ok('jungle: a cluster at each great limb', src.includes('for (const t of tips) { const q = t.clone().lerp(V(cx, t.y, 0), 0.1);'));
}
console.log(fail ? `\n${fail} FAILED` : '\nall crown-shape tests passed');
process.exit(fail ? 1 : 0);
