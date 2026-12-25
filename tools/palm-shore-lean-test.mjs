// A coconut palm at the top of the tide leans out further over the water (chunks.js palmLean): up to half as much again
// on the lowest sand, as the sea undercuts it and it grows toward the open light; still out toward the water; on
// higher sand as before; no steeper than the bowed trunk keeps its bow (the hook and what you bump into follow it).
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const chunks = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const WOOD_LEAN = new Function(`return ${chunks.match(/const WOOD_LEAN = ({[^}]*})/)[1]}`)();
const body = chunks.slice(chunks.indexOf('export function palmLean'), chunks.indexOf('\n}\n', chunks.indexOf('export function palmLean')) + 2);
const palmLean = new Function('WOOD_LEAN', body.replace('export function palmLean', 'return function'))(WOOD_LEAN);
const beach = (base) => (x, z) => base - 0.12 * x; // (the sand falls toward +x, the sea)
const N = 2000, stat = (base) => { let mx = 0, sum = 0, out = 0; for (let q = 0; q < N; q++) { const [l, d] = palmLean('palm', (q + 0.5) / N, 0, 0, beach(base)); mx = Math.max(mx, l); sum += l; if (Math.cos(d) > 0.4) out++; } return { mx, avg: sum / N, out: out / N }; };
const low = stat(1.0), high = stat(3.0);
ok(low.avg > high.avg * 1.4 && low.avg < high.avg * 1.55, `on the lowest sand they lean half as much again  avg ${(low.avg * 57.3).toFixed(1)}° vs ${(high.avg * 57.3).toFixed(1)}° up the beach`);
ok(low.out > 0.85 && high.out > 0.85, `still out over the water  ${(low.out * 100).toFixed(0)}% / ${(high.out * 100).toFixed(0)}%`);
ok(low.mx < 0.4, `none past ${(low.mx * 57.3).toFixed(0)}° (the bowed trunk eases off only beyond 17°, gone by 37°)`);
const [l1] = palmLean('cabbage', 0.7, 0, 0, beach(1.0)), [l2] = palmLean('cabbage', 0.7, 0, 0, beach(3.0));
ok(l1 === l2, 'the cabbage trees and the rest as they were');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
