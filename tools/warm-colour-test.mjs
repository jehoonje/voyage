// The shader warm-up (chunks.js warm) builds every program a chunk will draw with before the first chunk shows. The
// stones, deadwood and bones each get a shade of their own (STONE_VARY, an instance colour), and an instance colour is
// a program of its own: the warm-up must build that one, or the first log, snag or grey rock seen stalls a frame.
//   node tools/warm-colour-test.mjs
import { readFileSync } from 'fs';
let fail = 0;
const ok = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if (!c) fail++; };
const s = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
const warm = s.slice(s.indexOf('  warm(renderer, camera'), s.indexOf('this._warmGroup = g;'));
const dress = s.slice(s.indexOf('const L = lists[t], cnt'), s.indexOf('group.add(im);'));
ok('chunks give the stones, deadwood and bones an instance colour each', /STONE_VARY\.has\(t\)\)[^]*setColorAt/.test(dress));
ok('the warm-up builds those programs with an instance colour too', warm.includes('tint0 || STONE_VARY.has(t)') && warm.includes('if (tint) im.setColorAt(0, col);'));
ok('one program per material with and without instance colours (not one per kind)', warm.includes("mat.uuid + (tint ? '+c' : '')"));
console.log(fail ? `\n${fail} FAILED` : '\nall passed'); process.exit(fail ? 1 : 0);
