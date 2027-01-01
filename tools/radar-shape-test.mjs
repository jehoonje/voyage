// The corner map's outline (src/radarShape.js): what it draws by is what the page cuts out and rims.   node tools/radar-shape-test.mjs
import { readFileSync } from 'node:fs';
const { STONE, RIM, within, toRim } = await import('../src/radarShape.js'), read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), css = read('src/style.css'), html = read('index.html');
let bad = 0; const ok = (m, c) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; }, R = 128;
ok('the page cuts out the same corners', css.includes(`clip-path:polygon(${STONE.map(([a, b]) => `${a}% ${b}%`).join(',')})`));
ok('and rims them, open and folded', html.split(`<polygon points="${STONE.map((q) => q.join(',')).join(' ')}"/>`).length === 3 && css.includes(`stroke-width:${RIM}}`));
ok('no side of it goes in: every corner lies on its outline', STONE.every(([a, b]) => Math.abs(within((a / 50 - 1) * R, (b / 50 - 1) * R, R) + (RIM / 100) * R) < 1e-6) && within(0, 0, R) > 90);
let w = 0, n = 0, off = 0; for (let a = 0; a < 6.283; a += 0.01) for (const d of [200, 900]) for (const pad of [14, 17]) {
  const [x, y] = toRim(R + Math.cos(a) * d, R + Math.sin(a) * d, R, pad), t = Math.atan2(y - R, x - R) - a, k = within(x - R, y - R, R); if (k < pad - 1e-6) n++;
  if (y < R * 0.45 && Math.abs(Math.abs(x - R) - R * 0.2) < 1) off = Math.max(off, Math.abs(Math.atan2(Math.sin(t), Math.cos(t)))); else w = Math.max(w, Math.abs(k - pad), Math.abs(Math.atan2(Math.sin(t), Math.cos(t))));
}
ok('what is far off sits along its rim, the way it lies', w < 1e-6 && n === 0); ok(`beside the N, not under it (off by ${(off * 57.3).toFixed(0)} degrees at most)`, off < 0.33);
ok('what is near stays where it is', toRim(140, 100, R, 14).join() === '140,100');
process.exit(bad ? 1 : 0);
