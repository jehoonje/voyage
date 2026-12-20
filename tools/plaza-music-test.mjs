// The plazas' music (src/plazaMusic.js, sfx.plaza, main.js plazaMusicTick): only round the meeting plazas, 3 % there,
// softer the further off and gone a little way out; the four pieces shuffled, never one twice in a row; the files
// shipped; none while the radio plays or during the first-visit walk.
//   node tools/plaza-music-test.mjs
import fs from 'fs';
import { PLAZA_TRACKS, PLAZA_MUSIC, levelAt, nextTrack } from '../src/plazaMusic.js';
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

ok('four pieces, each shipped (assets/music/plaza/, small enough to stream)', PLAZA_TRACKS.length === 4 && PLAZA_TRACKS.every((t) => { try { const s = fs.statSync(`public/assets/music/plaza/${t}.mp3`).size; return s > 2e5 && s < 3e6; } catch { return false; } }));
ok('at the plaza: 3 %', Math.abs(levelAt(0) - 0.03) < 1e-9 && Math.abs(levelAt(PLAZA_MUSIC.near) - 0.03) < 1e-9 && PLAZA_MUSIC.level === 0.03);
let down = true; for (let d = 0; d < 100; d += 1) if (levelAt(d + 1) > levelAt(d) + 1e-12) down = false;
ok('softer the further off, never louder', down, [0, 20, 30, 45, 60, 69].map((d) => `${d} m ${(levelAt(d) * 100).toFixed(2)} %`).join(' · '));
ok('gone a little way out (and nowhere near a plaza)', levelAt(PLAZA_MUSIC.far) === 0 && levelAt(500) === 0 && levelAt(Infinity) === 0 && PLAZA_MUSIC.far <= 90);
// shuffled: every piece comes up, never the same one twice in a row
let last = -1, again = 0; const seen = new Set(); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
for (let i = 0; i < 400; i++) { const k = nextTrack(last, rnd()); if (k === last) again++; if (k < 0 || k >= PLAZA_TRACKS.length) again += 100; seen.add(k); last = k; }
ok('the pieces in a shuffled order: each comes up, never the same one twice running', seen.size === 4 && again === 0);
ok('…from the very first (any of the four)', new Set([0, 0.3, 0.6, 0.99].map((r) => nextTrack(-1, r))).size >= 3);
const S = fs.readFileSync('src/sfx.js', 'utf8'), M = fs.readFileSync('src/main.js', 'utf8');
ok('sfx: the next piece when one ends, its level under the background volume, faded out then paused',
  /addEventListener\('ended', \(\) => \{ if \(plazaWant > 0\) plazaPlay\(\); \}\)/.test(S) && /\(bgOn \? bgVol : 0\) \* plazaWant/.test(S) && /plazaEl\.pause\(\)/.test(S));
ok('main: only round the meeting plazas, none while the radio plays or on the first-visit walk',
  /if \(started && !tour\.active && !radio\.on\) for \(const h of campsNear\(P\.x, P\.z, 800\)\) d = Math\.min\(d, Math\.hypot\(h\.x - P\.x, h\.z - P\.z\)\);\s*\n\s*sfx\.plaza\(plazaLevelAt\(d\)\);/.test(M) && /plazaMusicTick\(\);/.test(M));
ok('the pieces are credited in LICENSES.md', PLAZA_TRACKS.every((t) => fs.readFileSync('public/assets/LICENSES.md', 'utf8').includes(`plaza/${t}.mp3`)));
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
