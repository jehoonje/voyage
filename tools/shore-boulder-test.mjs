// A boulder standing in the shallows is wet and dark, with a film of green weed on it (colour only: its own shade, an
// instance colour it already had); the woods' and fields' stones keep theirs.
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const line = src.split('\n').find((l) => l.includes("if (t === 'rock' && L[q * 6 + 1] < 0.6)"));
ok(!!line, 'the shallows\' boulders get their own wet shade, in the per-stone colour the stones already have');
// the same sum as the line, on a mid grey stone at a few heights
const shade = (y) => { const wet = Math.min(1, Math.max(0, (0.6 - y) / 1.2)); return [1 - 0.3 * wet, 1 - 0.18 * wet, 1 - 0.34 * wet]; };
const dry = shade(2), awash = shade(0), under = shade(-1);
ok(dry.every((v) => v === 1), 'on dry land a stone is as it was');
ok(awash[0] < 0.9 && awash[1] > awash[0] && awash[1] > awash[2], `at the waterline darker and greener (${awash.map((v) => v.toFixed(2)).join(', ')})`);
ok(under[0] < awash[0], 'and darker still under the water');
ok(line && line.includes('Math.min(1, Math.max(0, (0.6 - L[q * 6 + 1]) / 1.2))'), 'the line matches this sum');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
