// Each tree its own girth (forestry.js treeGirth): some stouter, some slimmer, trunk and crown together, not tied to its
// height (another of its numbers), the palms most (jehoon asked for palms of different thickness); the trunk you bump into
// as thick as the one drawn, and a felled tree grows back as it was.
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const f = readFileSync(new URL('../src/forestry.js', import.meta.url), 'utf8'), chunks = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const mod = new Function(`${f.match(/const STRETCH = [^\n]*/)[0]}\n${f.match(/export const treeStretch = [^\n]*/)[0].replace('export ', '')}\n${f.match(/const GIRTH = [^\n]*/)[0]}\n${f.match(/export const treeGirth = [^\n]*/)[0].replace('export ', '')}\nreturn { treeStretch, treeGirth };`)();
const N = 3000;
for (const [t, lo, hi] of [['broad', 0.86, 1.16], ['pine', 0.86, 1.16], ['palm', 0.79, 1.26]]) {
  let mn = 9, mx = 0, cov = 0, ms = 0, mg = 0;
  const S = [], G = [];
  for (let q = 0; q < N; q++) { const rr = (q + 0.5) / N, g = mod.treeGirth(rr, t), s = mod.treeStretch(rr, t); mn = Math.min(mn, g); mx = Math.max(mx, g); S.push(s); G.push(g); ms += s; mg += g; }
  ms /= N; mg /= N; let sg = 0, ss = 0; for (let q = 0; q < N; q++) { cov += (S[q] - ms) * (G[q] - mg); ss += (S[q] - ms) ** 2; sg += (G[q] - mg) ** 2; }
  const corr = cov / Math.sqrt(ss * sg);
  ok(mn >= lo && mx <= hi && mx - mn > 0.25, `${t}: girth ${mn.toFixed(2)}–${mx.toFixed(2)} of the model's`);
  ok(Math.abs(corr) < 0.1, `${t}: girth not tied to height  (correlation ${corr.toFixed(2)})`);
}
ok(chunks.includes('const w = sc * treeGirth(rr, t); dummy.scale.set(w, sc * treeStretch(rr, t), w);'), 'set down with it');
ok(chunks.includes('r: TRUNK_R[t] * tree.sc * treeGirth(rr, t)'), 'the trunk you bump into as thick as the one drawn');
ok(f.includes('const w = g * treeGirth(t.rr, t.type);\n  d.scale.set(w, g * treeStretch(t.rr, t.type), w);'), 'a felled tree falls and grows back with its own girth');
{ const g = new Function(`${chunks.match(/export const cactusGirth = [^\n]*/)[0].replace('export ', '')}; return cactusGirth;`)();
  let mn = 9, mx = 0; for (let q = 0; q < N; q++) { const v = g((q + 0.5) / N); mn = Math.min(mn, v); mx = Math.max(mx, v); }
  ok(mn > 0.85 && mx < 1.17 && chunks.includes("else if (t === 'cactus') { const w = sc * cactusGirth(rr); dummy.scale.set(w, sc, w); }") && chunks.includes('r: TRUNK_R.cactus * cactusSize(rr) * cactusGirth(rr)'), `saguaros stout or slim too  ${mn.toFixed(2)}–${mx.toFixed(2)}, bumped into as drawn`); }
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
