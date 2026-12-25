// The woods' trees not all bolt upright (chunks.js WOOD_LEAN, palmLean): most straight, a few leaning a little, each its
// own way; the birches most, the willows out over the water (downhill), the firs hardly at all. Set through the same lean
// the palms have, so the hook and the felling follow it.
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const chunks = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const WOOD_LEAN = new Function(`return ${chunks.match(/const WOOD_LEAN = ({[^}]*})/)[1]}`)();
const i = chunks.indexOf('export function palmLean'), body = chunks.slice(i, chunks.indexOf('\n}\n', i) + 2);
const palmLean = new Function('WOOD_LEAN', body.replace('export function palmLean', 'return function'))(WOOD_LEAN);
const N = 4000, deg = (r) => r * 57.2958;
const stats = (t, ground = () => 0) => { let mx = 0, straight = 0, sum = 0, down = 0; for (let q = 0; q < N; q++) { const [l, d] = palmLean(t, (q + 0.5) / N, 0, 0, ground); mx = Math.max(mx, l); sum += l; if (l < 0.0175) straight++; if (Math.cos(d) > 0.4) down++; } return { mx: deg(mx), mean: deg(sum / N), straight: straight / N, down: down / N }; };
const B = stats('birch'), O = stats('broad'), P = stats('pine'), W = stats('willow', (x) => -0.1 * x);
ok(B.mx > 6 && B.mx < 8 && B.straight > 0.25, `birches: up to ${B.mx.toFixed(1)}°, ${(B.straight * 100).toFixed(0)}% within 1°`);
ok(O.mx < 4.2 && O.straight > 0.4, `broadleaf trees: up to ${O.mx.toFixed(1)}°, ${(O.straight * 100).toFixed(0)}% within 1°`);
ok(P.mx < 1.6, `firs hardly at all: up to ${P.mx.toFixed(1)}°`);
ok(W.down > 0.8, `willows lean out over the water below them  ${(W.down * 100).toFixed(0)}% downhill`);
const D = stats('snag');
ok(D.mx > 12 && D.mx < 15 && D.mx > B.mx * 1.6, `dead snags lean most: up to ${D.mx.toFixed(1)}°`);
ok(/snag: \[\[G\.snag, M\.bone\]\]/.test(readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8')) && /PROPS = \{[^}]*snag: \[0\.3/.test(chunks), 'a snag still one mesh and one post to bump into at its foot (nothing more drawn)');
ok(/const LEANS = new Set\(\['palm', 'nikau', 'cabbage', 'datepalm', 'pohutukawa', \.\.\.Object\.keys\(WOOD_LEAN\)\]\)/.test(chunks), "set through the palms' lean (the hook and the felling follow it)");
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
