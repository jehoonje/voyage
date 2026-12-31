// The great meadows past the mesas (greatMeadows.js): four stretches of steep grass ridges 40 to 45 km out, long grass over nearly all of them,
// each with a lone tree in its bowl, a stream and its mere, a wood with lawns round it, and a bay; one land, and not a metre of ground nearer in changed.
import fs from 'fs';
import { sample, biome, groundColor, autumnAt } from '../src/world.js';
import { MESA_FIELDS } from '../src/greatMesas.js';
import { LEA_FIELDS, LEA_FROM, facePlace, leaPlace, basinTree, greatMeadowAt, makeLea, leaVista, leaDaisy, firsIn, firAt, plantAt, firSize } from '../src/greatMeadows.js';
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

const c = [0, 0, 0], d = [0, 0, 0];
let n = 0, wet = 0, odd = 0, autumn = 0, top = 0, jump = 0, colour = 0, flat = 0, slopes = 0, sheer = 0, dry = 0, long = 0, wood = 0, lawn = 0, sea = 0, river = 0;
for (const f of LEA_FIELDS) for (let u = -2050; u <= 2050; u += 41) for (let v = -2050; v <= 2050; v += 41) {
  const [x, z] = leaPlace(f, u, v), s = sample(x, z), h = s.h; greatMeadowAt(x, z, 0, M); if (M.k < 0.99) continue;
  n++; if (autumnAt(x, z) > 0) autumn++; top = Math.max(top, h);
  if (h < 0) { wet++; const b = biome(s); if (b === 'sea') sea++; else if (b === 'river') river++; continue; }
  if (s.lea < 0.97) continue; // (the sand by the water)
  dry++; if (biome(s) !== 'meadow') odd++; if (s.wind > 0.6) long++; if (s.wood > 0.5) wood++; if (s.lawn > 0.6) lawn++; const lw = s.wood > 0.02 || s.lawn > 0.02;
  groundColor(s, x, z, c, 1);
  const hx = sample(x + 2, z).h, hz = sample(x, z + 2).h, g = Math.hypot(hx - h, hz - h) / 2; if (g < 0.1 && !lw) flat++; if (g > 0.25) slopes++; if (g > 1.4) sheer++; jump = Math.max(jump, Math.abs(hx - h));
  const t = sample(x + 4, z); if (t.lea < 0.97) continue; groundColor(t, x + 4, z, d, 1); colour = Math.max(colour, Math.abs(c[0] - d[0]), Math.abs(c[1] - d[1]), Math.abs(c[2] - d[2]));
}
const pc = (q) => Math.round((100 * q) / n);
ok('all of its dry land is grassland, no autumn walk across it', odd === 0 && autumn === 0, `${n} places looked at: ${odd} of another kind, ${autumn} in autumn`);
ok('ridges and slopes, little of it flat', flat / dry < 0.18 && slopes / dry > 0.42 && top > 110, `open and flat ${((100 * flat) / dry).toFixed(0)} %, sloping ${((100 * slopes) / dry).toFixed(0)} %, the highest ground ${top.toFixed(0)} m`);
ok('steep, but hardly anywhere too steep to walk up', sheer / dry < 0.012, `${((100 * sheer) / dry).toFixed(2)} %`);
ok('one land: neither its ground nor its colour jumps', jump < 5 && colour < 0.2, `at most ${jump.toFixed(2)} m in 2 m, ${colour.toFixed(3)} of colour in 4 m`);
ok('most of it long grass; a wood and its lawns, a stream and a bay', long / n > 0.5 && pc(wood) >= 5 && pc(lawn) >= 8 && river > 0 && sea > 0, `long grass ${pc(long)} %, wood ${pc(wood)} %, lawn ${pc(lawn)} %, stream ${((100 * river) / n).toFixed(1)} %, bay ${((100 * sea) / n).toFixed(1)} %`);
for (const [k, is] of Object.entries({ fir: (s) => s.fir > 0.9, daisy: (s) => s.daisy > 0.9, wind: (s) => s.wind > 0.9, fold: (s) => s.wind > 0.5, wood: (s) => s.wood > 0.9 && s.h > 2, lawn: (s) => s.lawn > 0.9 && s.wood < 0.1, river: (s, x, z) => riverNear(x, z), sea: (s, x, z) => seaNear(x, z) })) {
  let good = 0; for (let i = 0; i < 4; i++) { const [x, z] = facePlace(k, i); if (is(sample(x, z), x, z)) good++; } ok(`the place told for its ${k} is one`, good === 4, `${good} of 4`);
}
function near(x, z, r, is) { for (let a = 0; a < 6.28; a += 0.3) for (let q = 0; q <= r; q += r / 6) { const s = sample(x + Math.sin(a) * q, z + Math.cos(a) * q); if (is(s)) return true; } return false; }
function riverNear(x, z) { return near(x, z, 90, (s) => s.h < -0.5 && biome(s) === 'river'); }
function seaNear(x, z) { return near(x, z, 500, (s) => s.h < -0.5 && biome(s) === 'sea'); }
// the lone tree: on open ground in its bowl, a rim all round it higher than its foot
for (let i = 0; i < 4; i++) {
  const b = basinTree(i); let rim = 1e9, foot = -1e9; for (let a = 0; a < 6.28; a += 0.2) { rim = Math.min(rim, sample(b.x + Math.sin(a) * b.r, b.z + Math.cos(a) * b.r).h); foot = Math.max(foot, sample(b.x + Math.sin(a) * 190, b.z + Math.cos(a) * 190).h); }
  ok(`field ${i}: its lone tree stands in a bowl on a hill's top`, Math.abs(sample(b.x, b.z).h - b.y) < 0.02 && rim > b.y + 3 && foot < b.y - 8, `the rim ${(rim - b.y).toFixed(1)} m over its foot, the hill's foot ${(b.y - foot).toFixed(0)} m under it`);
}
// and one can walk to all of it: no place shut in by what is too steep to climb, or by the water
{ let shut = []; const S = 20, R = 105;
  LEA_FIELDS.forEach((f, i) => {
    const H = new Float32Array((2 * R + 1) ** 2), seen = new Uint8Array(H.length), at = (a, b) => (a + R) * (2 * R + 1) + b + R, q = [];
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) H[at(a, b)] = sample(...leaPlace(f, a * S, b * S)).h;
    seen[at(-R, 0)] = 1; q.push([-R, 0]); // (from the mesas' side)
    while (q.length) { const [a, b] = q.pop(); for (const [p, r] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = a + p, v = b + r; if (Math.abs(u) > R || Math.abs(v) > R || seen[at(u, v)] || H[at(u, v)] < -0.6 || H[at(u, v)] - H[at(a, b)] > S * 1.25) continue; seen[at(u, v)] = 1; q.push([u, v]); } }
    let land = 0, got = 0; for (let k = 0; k < H.length; k++) if (H[k] > 0.2) { land++; got += seen[k]; } if (got / land < 0.75) shut.push(`${i}: ${((100 * got) / land).toFixed(0)} %`);
    for (const k of ['bowl', 'fir', 'daisy', 'wind', 'fold', 'wood', 'lawn', 'river']) { const [x, z] = facePlace(k, i), dx = x - f.x, dz = z - f.z, u = Math.round((dx * f.s + dz * f.c) / S), v = Math.round((dx * f.c - dz * f.s) / S); if (![-1, 0, 1].some((p) => [-1, 0, 1].some((r) => seen[at(u + p, v + r)]))) shut.push(`${i} ${k}`); }
  });
  ok('one can walk to every place told of, and to nearly all the land this side of the stream', shut.length === 0, shut.join(', ')); }

// the firs: in groups, where the chunks plant and where the far ones stand the very same
{ let bad = 0, all = 0; for (let i = 0; i < 4; i++) { const [x, z] = facePlace('fir', i), l = firsIn(x - 400, z - 400, x + 400, z + 400); all += l.length; for (const q of l) { const wi = Math.floor(q[0] / 4), wj = Math.floor(q[1] / 4); let hit = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const p = plantAt(wi + a, wj + b); if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6 && firAt(...p)) hit = true; } if (!hit || q[2] < 0.29) bad++; } }
  ok('the far firs are the near ones: same places, none small', bad === 0 && all > 300 && all < 1600, `${all} in four stretches 800 m square`); }
ok('and nothing else is planted there', /s\.lea > 0\.3 \? \(firAt\(x, z\) \? 'spire' : null\)/.test(read('chunks.js')) && firSize(0) >= 0.3);
{ const [x, z] = facePlace('daisy', 0), s = sample(x, z), [a, b] = facePlace('fold', 0), t = sample(a, b); ok('daisies on their own hills, none on the folded ones', leaDaisy(x, z, s) > 0.4 && leaDaisy(a, b, t) === 0); }
ok('its sky and its long view fade in at its edge and are nowhere else', leaVista(...facePlace('fir', 0)) === 1 && leaVista(-1800, 1140) === 0 && leaVista(15413, 35560) === 0);
ok('its clouds, flowers and far firs are only made there', /if \(near > 0 && !parts\)/.test(read('leaView.js')) && /if \(k <= 0\.004\) \{ mesh\.visible = false; return; \}/.test(read('leaClouds.js')));
{ // the grass past the blades about one's feet: real ones, ring by ring, on a picture of the land that keeps up with whoever goes there
  const { RINGS } = await import('../src/sheetBlades.js'), BLADES = +/BLADES = .*touch \? (\d+)/.exec(read('grass.js'))[1], { createLeaSheet, CELL, N } = await import('../src/leaSheet.js');
  ok('blades of grass from the feet on to 400 m and more, no gap between one ring and the next', RINGS[0].in[1] <= BLADES && RINGS.every((R, i) => !i || (R.in[0] === RINGS[i - 1].out[0] && R.in[1] === RINGS[i - 1].out[1])) && RINGS.at(-1).out[0] >= 400 && RINGS.at(-1).out[1] < (N * CELL) / 2);
  const S = createLeaSheet(), [x0, z0] = facePlace('fold', 0), out = [0, 0]; S.update(0.02, x0, z0, 1, 1e9); let worst = 0, bare = 0, all = 0;
  const go = (x, z) => { S.update(0.02, x, z, 1, 1e9); for (let a = -480; a <= 480; a += 48) for (let b = -480; b <= 480; b += 48) { const px = Math.round((x + a) / 4) * 4, pz = Math.round((z + b) / 4) * 4, w = (i) => ((i / 4) % N + N) % N; worst = Math.max(worst, Math.abs(S.uniforms.uLsH.value.image.data[w(pz) * N + w(px)] - sample(px, pz).h)); const s = sample(px, pz); if (s.lea > 0.6 && s.wood < 0.5 && s.h > 1) { all++; if (!S.stand(px, pz, 12, out)) bare++; } } };
  go(x0, z0); go(x0 + 90, z0 - 60); go(x0 + 700, z0 + 300); ok('their ground is the land’s own, wherever one has walked or been set down', worst < 0.02 && all > 300 && bare === 0, `${worst.toFixed(3)} m, ${bare} bare of ${all}`); }
process.exit(failed ? 1 : 0);
