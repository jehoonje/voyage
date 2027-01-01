// The corner map's outline (src/radarShape.js): what it draws by is what the page cuts out.   node tools/radar-shape-test.mjs
import { readFileSync } from 'node:fs';
const { CUT, within, toRim } = await import('../src/radarShape.js'), css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
let bad = 0; const ok = (m, c) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; }, R = 128;
ok('the page cuts out the same corners', css.includes(`clip-path:polygon(0 0,100% 0,100% ${CUT.right * 100}%,${CUT.foot * 100}% 100%,0 100%)`));
ok('three square corners are in it, the fourth is not', within(-127, -127, R) > 0 && within(127, -127, R) > 0 && within(-127, 127, R) > 0 && within(120, 120, R) < 0);
let w = 0; for (let a = 0; a < 6.283; a += 0.01) for (const d of [200, 900]) { const [x, y] = toRim(R + Math.cos(a) * d, R + Math.sin(a) * d, R, 14); w = Math.max(w, Math.abs(within(x - R, y - R, R) - 14), Math.abs(Math.atan2(Math.sin(Math.atan2(y - R, x - R) - a), Math.cos(Math.atan2(y - R, x - R) - a)))); }
ok('what is far off sits along its rim, the way it lies', w < 1e-6); ok('what is near stays where it is', toRim(140, 100, R, 14).join() === '140,100');
process.exit(bad ? 1 : 0);
