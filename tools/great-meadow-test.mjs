// The great meadows past the mesas (greatMeadows.js): four stretches of open grass hills 40 to 45 km out, each with its firs, daisies, folded
// hills and wind-blown plain; soft to walk everywhere, dry, one land (no line between its faces), and not a metre of ground nearer in changed.
import fs from 'fs';
import { sample, biome, groundColor, autumnAt } from '../src/world.js';
import { MESA_FIELDS } from '../src/greatMesas.js';
import { LEA_FIELDS, LEA_FROM, FACES, facePlace, leaPlace, greatMeadowAt, makeLea, leaVista, leaDaisy, firsIn, firAt, plantAt, firSize } from '../src/greatMeadows.js';
import '../src/walks.js';
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (f) => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');

ok('four of them, one behind each of the mesa countries', LEA_FIELDS.length === 4 && LEA_FIELDS.every((f) => MESA_FIELDS.some((m) => Math.abs(Math.atan2(m.x, m.z) - Math.atan2(f.x, f.z)) < 0.03 && Math.hypot(m.x, m.z) < Math.hypot(f.x, f.z))));

// nothing within 40 km: neither ground nor anything told of it
let inside = 0; const M = makeLea();
for (let r = 0; r < LEA_FROM; r += 400) for (let a = 0; a < 6.28; a += 0.02) if (greatMeadowAt(Math.sin(a) * r, Math.cos(a) * r, 5, M).k > 0) inside++;
for (let r = LEA_FROM - 60; r < LEA_FROM; r += 20) for (let a = 0; a < 6.28; a += 0.001) if (sample(Math.sin(a) * r, Math.cos(a) * r).lea > 0) inside++;
ok('the land within 40 km is as it was', inside === 0, `${inside} places`);

let n = 0, wet = 0, notMeadow = 0, steep = 0, very = 0, autumn = 0, top = 0, jump = 0, colour = 0; const share = Object.fromEntries(FACES.map((k) => [k, 0])), c = [0, 0, 0], d = [0, 0, 0];
for (const f of LEA_FIELDS) for (let u = -2100; u <= 2100; u += 42) for (let v = -2100; v <= 2100; v += 42) {
  const [x, z] = leaPlace(f, u, v), s = sample(x, z); if (s.lea < 0.97) continue;
  n++; if (s.h < 1) wet++; if (biome(s) !== 'meadow') notMeadow++; if (autumnAt(x, z) > 0) autumn++; top = Math.max(top, s.h);
  const hx = sample(x + 2, z).h, hz = sample(x, z + 2).h, g = Math.hypot(hx - s.h, hz - s.h) / 2; if (g > 0.7) steep++; if (g > 1.05) very++; jump = Math.max(jump, Math.abs(hx - s.h));
  for (const k of FACES) if (s[k] > 0.6) share[k]++;
  groundColor(s, x, z, c, 1); const t = sample(x + 4, z); groundColor(t, x + 4, z, d, 1); colour = Math.max(colour, Math.abs(c[0] - d[0]), Math.abs(c[1] - d[1]), Math.abs(c[2] - d[2]));
}
ok('all of it dry grassland, no autumn walk across it', wet === 0 && notMeadow === 0 && autumn === 0, `${n} places looked at: ${wet} wet, ${notMeadow} of another kind, ${autumn} in autumn`);
ok('soft hills: nowhere too steep to walk up', very === 0 && steep / n < 0.02, `steeper than 0.7: ${((100 * steep) / n).toFixed(2)} %, the highest ground ${top.toFixed(0)} m`);
ok('one land: neither its ground nor its colour jumps', jump < 2.2 && colour < 0.2, `at most ${jump.toFixed(2)} m in 2 m, ${colour.toFixed(3)} of colour in 4 m`);
ok('each face has its share, and open swells between', FACES.every((k) => share[k] / n > 0.04 && share[k] / n < 0.3), FACES.map((k) => `${k} ${((100 * share[k]) / n).toFixed(0)} %`).join(', '));
for (const k of FACES) { let good = 0; for (let i = 0; i < 4; i++) { const [x, z] = facePlace(k, i); if (sample(x, z)[k] > 0.95) good++; } ok(`the middle of every ${k} face is that face`, good === 4); }

// the firs: in groups, where the chunks plant and where the far ones stand the very same
{ let bad = 0, all = 0; for (let i = 0; i < 4; i++) { const [x, z] = facePlace('fir', i), l = firsIn(x - 400, z - 400, x + 400, z + 400); all += l.length; for (const q of l) { const wi = Math.floor(q[0] / 4), wj = Math.floor(q[1] / 4); let hit = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const p = plantAt(wi + a, wj + b); if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6 && firAt(...p)) hit = true; } if (!hit || q[2] < 0.29) bad++; } }
  ok('the far firs are the near ones: same places, none small', bad === 0 && all > 300 && all < 1600, `${all} in four stretches 800 m square`); }
ok('and nothing else is planted there', /s\.lea > 0\.3 \? \(firAt\(x, z\) \? 'spire' : null\)/.test(read('chunks.js')) && firSize(0) >= 0.3);
{ const [x, z] = facePlace('daisy', 0), s = sample(x, z), [a, b] = facePlace('fold', 0), t = sample(a, b); ok('daisies on their own hills, none on the folded ones', leaDaisy(x, z, s) > 0.4 && leaDaisy(a, b, t) === 0); }
ok('its sky and its long view fade in at its edge and are nowhere else', leaVista(...facePlace('fir', 0)) === 1 && leaVista(-1800, 1140) === 0 && leaVista(15413, 35560) === 0);
ok('its clouds, flowers and far firs are only made there', /if \(near > 0 && !parts\)/.test(read('leaView.js')) && /if \(k <= 0\.004\) \{ mesh\.visible = false; return; \}/.test(read('leaClouds.js')));
process.exit(failed ? 1 : 0);
