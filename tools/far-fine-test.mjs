// The far land just past the real ground, seen from up in the air (gliding over the desert): its plain sheet's nearest
// tiles are laid again at 12 m while you are high, their edges still meeting their 24 m neighbours with no gap, and the
// game hands it how high the camera is. (At 24 m from up there its corners showed as big pale triangles.)
import { SHEETS, tileOf, sheetFor, FINE_IN, FINE_OUT, FINE_UP, FINE_DOWN } from '../src/farland.js';
import { MESA_FIELDS } from '../src/greatMesas.js';
import fs from 'fs';
let failed = 0;
const ok = (name, pass, more = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${more ? ' (' + more + ')' : ''}`); if (!pass) failed++; };
const plain = { ...SHEETS[0], tiles: new Map() }, T = SHEETS[0].step * SHEETS[0].n;
const run = (ti, tj, fine) => { const it = tileOf(plain, ti, tj, fine); let r; do r = it.next(); while (!r.done); return r.value; };
// the desert where the photo was taken from the air (-1501, -126), and the tile east of it
const ti = Math.floor(-1501 / T), tj = Math.floor(-126 / T);
const fine = run(ti, tj, true), coarse = run(ti, tj, false), east = run(ti + 1, tj, false), eastFine = run(ti + 1, tj, true);
ok('up in the air the nearest tiles are laid at 12 m, else as before', fine.n === 32 && coarse.n === SHEETS[0].n, `${fine.n}, ${coarse.n}`);
// its east edge against the coarse tile to the east: same height every 12 m (the fine one follows the 24 m corners)
const W = fine.n + 1, Wc = east.n + 1;
let gap = 0;
for (let i = 0; i <= fine.n; i++) {
  const yf = fine.pos[(i * W + fine.n) * 3 + 1], c = i / 2, a = Math.floor(c), b = Math.min(east.n, a + 1), t = c - a;
  const yc = east.pos[(a * Wc) * 3 + 1] * (1 - t) + east.pos[(b * Wc) * 3 + 1] * t;
  gap = Math.max(gap, Math.abs(yf - yc));
}
ok('...and meet their coarse neighbours with no gap', gap < 0.01, `${gap.toFixed(3)} m`);
let gap2 = 0; const Wf = eastFine.n + 1;
for (let i = 0; i <= fine.n; i++) gap2 = Math.max(gap2, Math.abs(fine.pos[(i * W + fine.n) * 3 + 1] - eastFine.pos[(i * Wf) * 3 + 1]));
ok('...and their fine neighbours too', gap2 < 0.01, `${gap2.toFixed(3)} m`);
// the burning ring and the mesas keep their own sheets whether you are up or not (no laying them again for nothing)
const f = MESA_FIELDS[0], mi = Math.floor(f.x / T), mj = Math.floor(f.z / T), ri = 0, rj = Math.floor(32500 / T);
ok('the burning ring keeps its own finer sheet either way, the mesas 6 m close by and 12 m further', sheetFor(plain, ri, rj, true) === sheetFor(plain, ri, rj, false) && sheetFor(plain, mi, mj, true).step === 6 && sheetFor(plain, mi, mj, false).step === 12);
const flsrc = fs.readFileSync(new URL('../src/farland.js', import.meta.url), 'utf8');
ok('...and the mesas are laid finer close by whether you fly or not', flsrc.includes('(high || wood || sheetFor(sh, ti, tj, false) === MESA_FAR)'));
ok('laid finer only close by and only when high, stepped back once well past', FINE_IN < FINE_OUT && FINE_OUT < SHEETS[0].reach && FINE_DOWN < FINE_UP);
const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('the game hands the far land how high the camera is', /farland\.update\(PS\.x, PS\.z, env\.light, [^\n]*camera\.position\.y\)/.test(main));
// and lit as the near ground's own material is (the sky's light by which way it faces, and the sun's), so from the air
// the land just past the real ground's edge is not a dark brown band beside the pale sand
const fl = fs.readFileSync(new URL('../src/farland.js', import.meta.url), 'utf8'), sky = fs.readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8');
ok('the far land is lit as the near ground is', fl.includes('(mix(uHemiG, uHemiS, n.y * .5 + .5) + uSunL * nl * shade) / .92') && fl.includes('float shade = vSh, nl = max(dot(n, uLDir), 0.);') && fl.includes('shared.uSunL.value.copy(L.sunLin)') && sky.includes('light.hemiSky.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI)') && sky.includes('light.sunLin.copy(key.color).multiplyScalar(key.intensity / Math.PI)'));
if (failed) { console.log(`\n${failed} failed`); process.exitCode = 1; } else console.log('\nall passed');
