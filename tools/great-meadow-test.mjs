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
ok('steep, but hardly anywhere too steep to walk up', sheer / dry < 0.03, `${((100 * sheer) / dry).toFixed(2)} %`);
ok('one land: neither its ground nor its colour jumps', jump < 6 && colour < 0.2, `at most ${jump.toFixed(2)} m in 2 m, ${colour.toFixed(3)} of colour in 4 m`);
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
  ok(`field ${i}: its lone tree stands in a bowl on a hill's top`, Math.abs(sample(b.x, b.z).h - b.y) < 0.02 && rim > b.y + 4 && foot < b.y - 45, `the rim ${(rim - b.y).toFixed(1)} m over its foot, the hill's foot ${(b.y - foot).toFixed(0)} m under it`);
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
{ // groves on some of the hilltops, most of the hills bare, the lone tree's own hill the barest of them
  const G = await import('../src/greatMeadows.js'), { FIR_MELT, CHUNK, CHUNK_RADIUS } = await import('../src/reach.js'); let n = [], low = 0, close = 0, thin = 0;
  LEA_FIELDS.forEach((f, q) => { const { x: bx, z: bz } = basinTree(q), l = []; for (let j = Math.floor((f.z - 3300) / 340); j <= (f.z + 3300) / 340; j++) for (let i = Math.floor((f.x - 3300) / 340); i <= (f.x + 3300) / 340; i++) { const c = G.firCrown(i, j); if (c && Math.hypot(c.x - f.x, c.z - f.z) < 3300) l.push(c); } n.push(l.length);
    for (const c of l) { const h = sample(c.x, c.z).h; let up = 0; for (let a = 0; a < 8; a++) if (sample(c.x + Math.cos(a * 0.785) * 110, c.z + Math.sin(a * 0.785) * 110).h < h - 4) up++; if (up < 6) low++; if (Math.hypot(c.x - bx, c.z - bz) < 400) close++; if (firsIn(c.x - 60, c.z - 60, c.x + 60, c.z + 60).length < 12) thin++; } });
  ok('groves stand on some of the hilltops of every meadow', n.every((v) => v > 8 && v < 45) && low <= n.reduce((a, b) => a + b) * 0.15 && thin === 0, `${n.join(', ')}; ${low} not quite on top, ${thin} thin`);
  ok('none of them by the lone tree', close === 0);
  // the change from a fir's picture to the fir itself (reach.js FIR_MELT): one whole before the other goes, and all inside what the chunks have standing
  ok('a far fir is a picture of the real one, and melts into it', FIR_MELT[0] < FIR_MELT[1] && FIR_MELT[1] < FIR_MELT[2] && FIR_MELT[2] < CHUNK * CHUNK_RADIUS && /TYPES\.spire, picture = createFirPicture/.test(read('leaFirs.js')) && /smoothstep\(\$\{num\(FIR_MELT\[0\]\)\}, \$\{num\(FIR_MELT\[1\]\)\}, d\)/.test(read('firGlsl.js')) && /FIR_MELT\[1\]/.test(read('vegetation.js')));
  ok('and leans, turns and stands as it does', /palmLean\('spire', rr, 0, 0, null\)/.test(read('leaFirs.js')) && /firFoot\(/.test(read('leaFirs.js')) && /firFoot\(/.test(read('chunks.js'))); }
{ // what the hills and the nearer trees hide is not drawn: and what is not drawn is hidden, three and a half metres to any side too (skyline.js, throng.js)
  const { createSkyline } = await import('../src/skyline.js'), { throng } = await import('../src/throng.js'), { treeGirth, treeStretch } = await import('../src/forestry.js'), G = await import('../src/greatMeadows.js'), M = makeLea(), land = (x, z) => greatMeadowAt(x, z, 0, M).h;
  const SH = { full: 1.7, top: 10.35, wide: 1.65 }, rnd = ((k) => () => (k = (k * 16807) % 2147483647) / 2147483647)(77), out = []; let wrong = 0, asked = 0, hid = 0, sq = 0;
  for (const [name, ex, ez] of [['before the wood', 17450, 40053], ['in the wood', 17500, 40420], ['in a grove', 17196, 38955], ['on a ridge', 18225, 38800], ['under the basin', 17207, 38162]]) {
    const ey = land(ex, ez) + 3, S = createSkyline(land); S.look(ex, ey, ez); const l = firsIn(ex - 700, ez - 700, ex + 700, ez + 700), T = new Float32Array(l.length * 5);
    l.forEach(([x, z, rr], i) => { const sc = (0.75 + rr * 0.6) * 3.5; T.set([x, G.firFoot(x, z, land(x, z)), z, sc * treeGirth(rr, 'spire'), sc * treeStretch(rr, 'spire')], i * 5); });
    const seen = l.map(() => []); for (const _ of throng(T, l.length, ex, ey, ez, 1000, SH, S, (i, a, b) => seen[i].push([a, b]))); let whole = 0; for (const p of seen) if (p.length && p.some(([a, b]) => a <= 0 && b > 1e8)) whole++;
    const near = l.map((_, i) => i).sort((a, b) => Math.hypot(T[a * 5] - ex, T[a * 5 + 2] - ez) - Math.hypot(T[b * 5] - ex, T[b * 5 + 2] - ez));
    const blocked = (px, py, pz, x, y, z, me) => { const dx = x - px, dy = y - py, dz = z - pz, L = Math.hypot(dx, dz); for (let t = 8; t < L - 1; t += 3) if (land(px + (dx * t) / L, pz + (dz * t) / L) > py + (dy * t) / L) return true;
      for (const i of near) { if (i === me) continue; const o = i * 5, t = ((T[o] - px) * dx + (T[o + 2] - pz) * dz) / L; if (t > L) { if (t > L + 30) break; continue; } if (t < 5) continue; const off = Math.abs((T[o] - px) * dz - (T[o + 2] - pz) * dx) / L, up = (py + (dy * t) / L - T[o + 1]) / T[o + 4]; if (up > 1.4 && up < 10.1 && off < 1.5 * ((10.3 - up) / 8.9) * T[o + 3]) return true; } return false; };
    for (let n = 0; n < 900; n++) { const i = Math.floor(rnd() * l.length), up = rnd() * 9.9, o = i * 5; if (Math.hypot(T[o] - ex, T[o + 2] - ez) < 60 || seen[i].some(([a, b]) => up >= a && up <= b)) continue; if (up < 1.2) continue; asked++;
      const a = rnd() * 6.283, off = (rnd() * 2 - 1) * 1.3 * (1 - up / 10.5) * T[o + 3], w = Math.atan2(T[o] - ex, T[o + 2] - ez); if (!blocked(ex + Math.sin(a) * 3.6, ey, ez + Math.cos(a) * 3.6, T[o] + Math.cos(w) * off, T[o + 1] + up * T[o + 4], T[o + 2] - Math.sin(w) * off, i)) wrong++; }
    for (let n = 0; n < 400; n++) { const a = rnd() * 6.283, d = 30 + rnd() * 430, x = ex + Math.sin(a) * d, z = ez + Math.cos(a) * d, h = land(x, z); sq++; if (!S.hides(x, z, 6, h + 3)) continue; hid++; let clear = true; for (let t = 6; t < d - 2; t += 1.5) if (land(ex + Math.sin(a) * t, ez + Math.cos(a) * t) > ey + ((h + 1.5 - ey) * t) / d) { clear = false; break; } if (clear) wrong += 100; }
    out.push(`${name}: ${whole} of ${l.length} whole`); if (name === 'in the wood' && whole > l.length * 0.15) wrong += 1000;
  }
  ok('what the hills and the nearer trees hide is left out, and nothing else is', wrong <= asked * 0.01 && asked > 500 && hid > 100, `${wrong} of ${asked} wrongly; ${hid} of ${sq} places behind a hill; ${out.join('; ')}`); }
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
// its own light (jehoon, Jan 1: "빛이중요해"): pools of it that move, mist in some of its valleys and nowhere on its hills, one great cloud
{ const { leaPool, leaMistAt } = await import('../src/greatMeadows.js'), T = basinTree(0), L = makeLea(), f = LEA_FIELDS[0]; let lit = 0, all = 0, moved = 0, fog = 0, half = 0;
  for (let a = -1900; a <= 1900; a += 50) for (let b = -1900; b <= 1900; b += 50) { const x = f.x + a, z = f.z + b, p = leaPool(x, z, 0, T), q = leaPool(x, z, 60, T), m = leaMistAt(x, z, greatMeadowAt(x, z, 0, L), T); all++; lit += p; if (Math.abs(p - q) > 0.05) moved++; if (m > 0.3) fog++; if (!(m >= 0 && m <= 1.4) || !(p >= 0 && p <= 1)) half = 1; }
  ok('pools of light over part of it, slowly moving on', lit / all > 0.45 && lit / all < 0.8 && moved / all > 0.2 && !half, `${((100 * lit) / all).toFixed(0)} % lit`);
  ok('mist in some places only, never where the meadows are not', fog / all > 0.05 && fog / all < 0.45 && leaMistAt(0, 0, greatMeadowAt(0, 0, 0, L), T) === 0, `${((100 * fog) / all).toFixed(0)} %`);
  ok('the basin’s hill stands in the light at any time', [0, 500, 5000, 50000].every((t) => leaPool(T.x + 30, T.z, t, T) > 0.9));
  const sky = read('sky.js'), view = read('leaView.js'); ok('its sky, its low sun and its mist come and go with it', /setMeadow\(k\) \{ lea = k; \}/.test(sky) && /if \(k <= 0\.002\) return el;/.test(sky) && /env\.setMeadow\(near\)/.test(view) && /L\.w = 0; F\.w = 0;/.test(read('leaLight.js')) && /uLeaF\.w > \.003/.test(read('airlight.js')) && /uLeaF\.w > \.003/.test(read('farland.js'))); }
{ // standing still: the eye draws back at the basin and on a crest, and one touch brings all of it back
  const { createLeaStill, BOWL_EYE, placeFor } = await import('../src/leaStill.js'), h = (x, z) => sample(x, z).h, heard = {}, cls = new Set(), body = { classList: { toggle: (c, v) => (v ? cls.add(c) : cls.delete(c)) } }, S = createLeaStill(h, body, { addEventListener: (e, f) => { heard[e] = f; } }), T = basinTree(0), run = (s, free = true, x = T.x + 5, near = 1) => { for (let i = 0; i < s * 60; i++) S.update(1 / 60, x, T.z, near, free); };
  run(2); const early = S.k; run(11); const back = S.k, hid = cls.has('lea-still'); heard.pointerdown(); const at1 = cls.has('lea-still'); run(0.5); const again = S.k; run(4); const wait = S.k;
  ok('standing still by the lone tree the eye draws back and the buttons fade; one touch and all is back at once', early === 0 && back === 1 && hid && S.eye === BOWL_EYE && !at1 && again === 0 && wait === 0);
  run(12); run(0.5, false); ok('and so does a step', S.k === 0 && !cls.has('lea-still')); run(12, true, 0, 0); ok('nowhere else', S.k === 0 && placeFor(0, 0, h) === null && placeFor(-1800, 1140, h) === null);
  let tops = 0, all = 0; for (let a = -1800; a < 1800; a += 60) for (let b = -1800; b < 1800; b += 60) { all++; const p = placeFor(LEA_FIELDS[0].x + a, LEA_FIELDS[0].z + b, h); if (p && p !== BOWL_EYE) tops++; } ok('crests are few', tops / all > 0.02 && tops / all < 0.16, `${((100 * tops) / all).toFixed(1)} %`); }
{ const m = read('main.js'); ok('there the eye keeps over the tall grass and the hill before it, and nowhere else', /if \(leaView\.near > 0\.01 && !homes\.inIgloo && !P\.dive\)/.test(m) && /\} else leaLift = 0;/.test(m)); }
process.exit(failed ? 1 : 0);
