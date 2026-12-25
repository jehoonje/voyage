// Here and there an old coconut frond dead (treeModels.js FROND_TAG, vegetation.js): straw-brown, hanging down against
// the trunk until it falls, as on a real coconut palm; one or two a palm, some palms none; only the old fronds, told
// apart by a trace taken off their blue too small to see; in the palm fronds' own shader (no more drawn).
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const tm = readFileSync(new URL('../src/treeModels.js', import.meta.url), 'utf8'), veg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8');
const TAG = Number(tm.match(/export const FROND_TAG = ([\d.]+);/)[1]), COUNT = Number(tm.match(/function fronds\(cards, tx, ty, count = (\d+)\)/)[1]);
const old = [...Array(COUNT).keys()].filter((k) => k % 3 === 2);
ok(tm.includes('age === 2 ? (k + 1) * FROND_TAG : 0') && tm.includes('this.col.push(shades[j], shades[j], shades[j] - tag);'), `only the ${old.length} old fronds of ${COUNT} are told apart`);
ok((COUNT + 1) * TAG < 0.008, `the trace off their blue unseen: at most ${((COUNT + 1) * TAG * 255).toFixed(1)} of 255`);
const fract = (x) => x - Math.floor(x);
const palmHash = (px, pz, k) => { let q = [fract((px + k) * 0.1031), fract((pz + k) * 0.1031), fract((px + k) * 0.1031)]; const d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33); q = q.map((v) => v + d); return fract((q[0] + q[1]) * q[2]); };
const cut = Number(veg.match(/\* 1\.7 \+ 19\.\) < (\.\d+)\)/)[1]);
let sum = 0, none = 0; const N = 3000;
for (let i = 0; i < N; i++) { const x = i * 5.37 - 2000, z = i * 2.91 + 700; let n = 0; for (const k of old) if (palmHash(x, z, (k + 1) * 1.7 + 19) < cut) n++; sum += n; if (!n) none++; }
ok(sum / N > 0.8 && sum / N < 1.8 && none / N > 0.15 && none / N < 0.45, `${(sum / N).toFixed(1)} dead fronds a palm on average, ${(none / N * 100).toFixed(0)}% of palms none`);
const tint = veg.match(/vColor \*= vec3\(([\d., ]+)\);\n    \}\n#endif\n  \}/)[1].split(',').map(Number), green = [0.25, 0.38, 0.17];
const dead = green.map((v, i) => v * tint[i]);
ok(dead[0] > dead[1] && dead[1] > dead[2] && dead[0] > 0.4, `straw-brown: the frond's green (${green}) made ${dead.map((v) => v.toFixed(2))}`);
ok(veg.includes('transformed.y -= .3 * d * d;') && veg.includes('+ h * .5;') && veg.includes("key() + '|fronds'"), 'hanging down against the trunk, in the fronds\' own program');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
