// The coconuts their own colour (vegetation.js NUT_TINT), not the trunk's grey-brown bark they were painted with: most
// palms' nuts green, some the orange-gold of the king coconut, some dry brown, each nut a little its own; on the vertex
// colour (no sum more per pixel); the date palms' dates keep their painted orange (their own program key).
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const veg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8');
const tint = veg.match(/const NUT_TINT = \/\* glsl \*\/ `([\s\S]*?)`;/)[1];
const fract = (x) => x - Math.floor(x);
const palmHash = (px, pz, k) => { let q = [fract((px + k) * 0.1031), fract((pz + k) * 0.1031), fract((px + k) * 0.1031)]; const d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33); q = q.map((v) => v + d); return fract((q[0] + q[1]) * q[2]); };
const [a, b] = tint.match(/kind < (\.\d+) \? vec3\([^)]*\) : kind < (\.\d+)/).slice(1).map(Number);
const vecs = [...tint.matchAll(/vec3\(([\d., ]+)\)/g)].map((m) => m[1].split(',').map(Number));
const bark = [0.51, 0.42, 0.33].map((v) => v * 1.05); // (barkPalm's base hsl(32,22,42), shaded 1.05 up by the crown)
const hue = ([r, g, bl]) => { const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), d = mx - mn; const h = mx === r ? ((g - bl) / d) % 6 : mx === g ? (bl - r) / d + 2 : (r - g) / d + 4; return ((h * 60) + 360) % 360; };
const cols = vecs.map((t) => t.map((v, i) => v * bark[i])), names = ['green', 'king coconut', 'dry husk'];
ok(hue(cols[0]) > 70 && hue(cols[0]) < 110 && hue(cols[1]) > 30 && hue(cols[1]) < 48 && hue(cols[2]) > 20 && hue(cols[2]) < 35, `the three colours: ${cols.map((c, i) => `${names[i]} hue ${hue(c).toFixed(0)}°`).join(', ')} (the bark ${hue(bark).toFixed(0)}°)`);
let n = [0, 0, 0];
for (let i = 0; i < 3000; i++) { const k = palmHash(i * 7.31 - 900, i * 3.17 + 400, 17); n[k < a ? 0 : k < b ? 1 : 2]++; }
ok(n[0] > 1650 && n[1] > 450 && n[2] > 400, `most palms green-nutted: ${n.map((v, i) => `${names[i]} ${(v / 30).toFixed(0)}%`).join(', ')}`);
ok(veg.includes("palmShape(mat === M.palmBark ? NUT_TINT : DATE_TINT)") && veg.includes("'|nuts|tint' : '|nuts|dates'"), 'the coconuts these, the dates their own (amber, golden, red: DATE_TINT), each in its own program');
ok(tint.includes('#if defined( USE_COLOR )') && tint.includes('vColor *=') && !/gl_FragColor|diffuseColor/.test(tint), 'on the vertex colour (the palm bark is drawn with vertex colours): no sum more per pixel');
const dt = veg.match(/const DATE_TINT = \/\* glsl \*\/ `([\s\S]*?)`;/)[1], dv = [[1, 1, 1], ...[...dt.matchAll(/vec3\(([\d., ]+)\)/g)].slice(1).map((m) => m[1].split(',').map(Number))];
const date = [0.48 * 2.1, 0.38 * 1.15, 0.28 * 0.32], dc = dv.map((t) => t.map((v, i) => v * date[i])); // (the dates' painted amber: tone [2.1, 1.15, 0.32] on the date bark)
ok(dv.length === 3 && hue(dc[1]) > hue(dc[0]) + 8 && hue(dc[2]) < hue(dc[0]) - 8, `each date palm's dates: amber hue ${hue(dc[0]).toFixed(0)}°, golden ${hue(dc[1]).toFixed(0)}°, red ${hue(dc[2]).toFixed(0)}°`);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
