// Each birch its own bark (chunks.js birchShade): chalk white to an older, duller grey, a few a touch creamy or pinkish,
// never the oaks' warm brown; on the instance colour the trunk takes (its program warmed up with the rest).
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails++; };
const src = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const birchShade = new Function(`return ${src.match(/export function birchShade\(rr\) \{[\s\S]*?\n\}/)[0].replace('export function birchShade', 'function')}`)();
let lo = 9, hi = 0, maxTint = 0;
for (let i = 0; i < 1000; i++) { const [r, g, b] = birchShade((i + 0.5) / 1000); lo = Math.min(lo, g); hi = Math.max(hi, g); maxTint = Math.max(maxTint, Math.abs(r - b) / g); }
ok(lo > 0.8 && hi < 1.06 && hi - lo > 0.15, `from chalk to grey  ${lo.toFixed(2)}–${hi.toFixed(2)}`);
ok(maxTint < 0.06, `never brown: at most ${(maxTint * 100).toFixed(1)}% warmer or cooler`);
ok(src.includes('BARK_VARY = new Set([TREE_MAT.bark, TYPES.snowlog[0][1], BIRCH_BARK, PALM_BARK, DATE_BARK, TYPES.spire[0][1]])') && src.includes('mat === BIRCH_BARK ? birchShade(rr)'), 'on the birch trunks\' instance colour (warmed up with the other bark)');
const palmBarkShade = new Function(`return ${src.match(/export function palmBarkShade\(rr\) \{[\s\S]*?\n\}/)[0].replace('export function palmBarkShade', 'function')}`)();
let warm = 0, grey = 0; for (let i = 0; i < 1000; i++) { const [r, , b] = palmBarkShade((i + 0.5) / 1000); if (r > b * 1.08) warm++; if (b > r * 1.04) grey++; }
ok(warm > 150 && grey > 150 && src.includes('mat === PALM_BARK || mat === DATE_BARK ? palmBarkShade(rr)'), `each coconut palm's trunk its own: ${(warm / 10).toFixed(0)}% warmer brown, ${(grey / 10).toFixed(0)}% silver-grey`);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
