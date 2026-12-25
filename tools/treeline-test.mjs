// Up toward the treeline the firs grow smaller and wind-bent (chunks.js treelineK, treeSize): full size in the woods
// below, shrinking smoothly to some 58% at the line, all leaning away from the west wind; the felled tree, the trunk you
// bump into and the hook all go by the same size and lean.
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const chunks = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const i = chunks.indexOf('export function treelineK'), treelineK = new Function(chunks.slice(i, chunks.indexOf('\n}\n', i) + 2).replace('export function treelineK', 'return function'))();
const size = (t, y) => 1 - 0.42 * treelineK(t, y);
ok([0, 10, 25, 32].every((y) => size('pine', y) === 1), 'the woods below as they were (up to 32 m)');
ok(Math.abs(size('pine', 48) - 0.58) < 1e-9 && Math.abs(size('snowpine', 64) - 0.58) < 1e-9, `the last firs at the line some 58% of the size  ${size('pine', 48).toFixed(2)}`);
let jump = 0; for (let y = 30; y < 50; y += 0.5) jump = Math.max(jump, Math.abs(size('pine', y + 0.5) - size('pine', y)));
ok(jump < 0.03, `smoothly, no line on the slope  largest step per half metre ${jump.toFixed(3)}`);
ok(treelineK('broad', 60) === 0 && treelineK('birch', 60) === 0, 'only the firs');
ok(chunks.includes("sc = P ? P[1] + rr * P[2] : (t === 'cactus' ? cactusSize(rr) : treeSize(t, rr, L[q * 6 + 1]))") && chunks.includes('rr, sc: treeSize(t, rr, L[q * 6 + 1]), meshes'), 'drawn and felled and bumped into at the same size');
ok(chunks.includes('if (k > 0 && k * 0.17 > l) { l = k * 0.17; d = (((L[q * 6 + 3] * 6.17) % 1) - 0.5) * 0.7; }'), 'bent away from the west wind toward the line (up to ~10°), through the same lean the hook and the felling follow');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
