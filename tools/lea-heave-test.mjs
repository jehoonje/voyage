// The great meadows' waves (src/leaHeave.js) and what they do to one's feet (src/leaRide.js): by day, on the hour and for half of it; the shaders' sums
// and the game's the same; and on them one slides, is thrown, and flies far off a well timed jump, and nowhere else is anything different.
//   node tools/lea-heave-test.mjs
import { readFileSync } from 'node:fs';
const W = await import('../src/leaHeave.js'), { createLeaRide } = await import('../src/leaRide.js'), { createPhysics } = await import('../src/physics.js'), { sample } = await import('../src/world.js'), { LEA_FIELDS, greatMeadowAt, makeLea, facePlace } = await import('../src/greatMeadows.js');
let bad = 0; const ok = (m, c, i = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m} ${i}`); if (!c) bad++; }, read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
let on = 0, n = 0, night = 0, starts = 0, was = 0; for (let t = 0; t < 1; t += 1 / 9600) { const k = W.heaveAt(t); n++; if (k > 0) on++; if (k > 0 && (t < 0.25 || t > 0.75)) night++; if (k > 0 && !was) starts++; was = k; }
ok('twelve times a day, half an hour of the game each, never by night', starts === 12 && night === 0 && Math.abs(on / n - 0.25) < 0.01, `${starts}, ${((on / n) * 960 / starts).toFixed(1)} s each`);
const LM = makeLea(), lay = (x, z) => greatMeadowAt(x, z, 0, LM).h, X0 = 16351, Z0 = 39090;
for (let j = Math.floor(Z0 / W.CELL) - W.N / 2, n = 0; n < W.N; n++, j++) for (let i = Math.floor(X0 / W.CELL) - W.N / 2, m = 0; m < W.N; m++, i++) W.setLift((((j % W.N) + W.N) % W.N) * W.N + (((i % W.N) + W.N) % W.N), lay((i + 0.5) * W.CELL, (j + 0.5) * W.CELL), LM);
const o = { h: 0, up: 0, gx: 0, gz: 0 };
W.setHeave(1000, 1, X0, Z0); let worst = 0, hi = 0; for (let i = 0; i < 400; i++) { const x = X0 + i * 3.7, z = Z0 - i * 2.1, e = 0.001, a = { ...W.heave(x, z, o) }, b = W.heave(x + e, z, o).h, c = W.heave(x, z + e, o).h; W.HEAVE.T += e; const d = W.heave(x, z, o).h; W.HEAVE.T -= e; hi = Math.max(hi, Math.abs(a.h)); worst = Math.max(worst, Math.abs((b - a.h) / e - a.gx), Math.abs((c - a.h) / e - a.gz), Math.abs((d - a.h) / e - a.up)); }
ok('great waves, their slope and speed as they truly are', hi > 30 && hi < 75 && worst < 0.5, `${hi.toFixed(1)} m, ${worst.toExponential(1)}`);
{ // the hills go down into the ground, and the level ground becomes hills: over one whole wave, place by place
  let sunk = 0, hills = 0, rose = 0, flats = 0, over = 0, all = 0; const pairs = [];
  for (let a = -700; a <= 700; a += 35) for (let b = -700; b <= 700; b += 35) { const x = X0 + a, z = Z0 + b, h = lay(x, z); if (LM.k < 1 || LM.shore < 300 || LM.river > 0) continue; let lo = 1e9, hi = -1e9; for (let t = 0; t < 60; t += 0.5) { W.HEAVE.T = 1000 + t; const y = h + W.heave(x, z, o).h; lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (h > 55) { hills++; if (lo < 26) sunk++; } if (h > 9 && h < 16) { flats++; if (hi > 46) rose++; } all++; if (hi > 95 || lo < -12) over++; }
  ok('hills sink down to the ground', hills > 30 && sunk / hills > 0.9, `${sunk} of ${hills}`); ok('and the level ground becomes hills', flats > 30 && rose / flats > 0.9, `${rose} of ${flats}`); ok('none of it into the sky or under the sea', over / all < 0.02, `${over} of ${all}`);
  const [rx, rz] = facePlace('river', 0); W.HEAVE.T = 1000; let wet = 0; for (let t = 0; t < 30; t++) { W.HEAVE.T = 1000 + t; wet = Math.max(wet, Math.abs(W.heave(rx, rz, o).h)); } ok('the river stays where it is, but for the short waves', wet < 9, `${wet.toFixed(1)} m`); W.HEAVE.T = 1000; }
{ // the phases the shaders are told
  W.tellHeave(X0 + 5, Z0 - 8); const { A, B, C } = W.HEAVE; let e = 0;
  for (let i = 0; i < 300; i++) { const qx = Math.sin(i) * i * 0.9, qz = Math.cos(i * 1.7) * i * 0.9, K = (w) => [(B.x * w.c - B.y * w.s) * w.k, (B.y * w.c + B.x * w.s) * w.k]; let h = 0, m = 0.5; W.WAVES.forEach((w, j) => { const [kx, kz] = K(w); h += Math.sin(kx * qx + kz * qz + A['xyz'[j]]) * w.a * A.w; }); W.GREAT.forEach((w, j) => { const [kx, kz] = K(w); m -= W.SWING * Math.cos(kx * qx + kz * qz + C['zw'[j]]); });
    const u = (qx / W.SPAN + C.x) * W.N - 0.5, v = (qz / W.SPAN + C.y) * W.N - 0.5, iu = Math.floor(u), iv = Math.floor(v), at = (a, b) => W.LIFT.m[(((iv + b) % W.N + W.N) % W.N) * W.N + (((iu + a) % W.N + W.N) % W.N)], fu = u - iu, fv = v - iv; h += m * ((at(0, 0) * (1 - fu) + at(1, 0) * fu) * (1 - fv) + (at(0, 1) * (1 - fu) + at(1, 1) * fu) * fv);
    e = Math.max(e, Math.abs(h - W.heave(X0 + 5 + qx, Z0 - 8 + qz, o).h)); }
  ok('the shaders stand everything where the game has it', e < 1e-3, e.toExponential(1)); }
const f0 = LEA_FIELDS[0]; ok('they die away toward the field’s edge', Math.abs(W.heave(f0.x + 2100, f0.z, o).h) === 0);
W.setHeave(1000, 0, X0, Z0); ok('and asleep they are nothing at all', W.heave(X0, Z0, o).h === 0 && W.HEAVE.slack === 0);
const ph = createPhysics({ solidsNear: (x, z, l = []) => { l.length = 0; return l; } }, { colliders: () => [] });
function run({ wx = 0, wz = 0, fast = false, jump = null, secs = 40, T = 0, k = 1, dt = 1 / 60 }) {
  const P = { x: X0, y: sample(X0, Z0).h, z: Z0, vx: 0, vy: 0, vz: 0, face: Math.atan2(wx, wz), grounded: true, jumpH: 1, runPace: 1.2, pace: 1 }, L = { throws: 0, leaps: [], top: 0, slid: 0, bad: 0 }, R = createLeaRide(P, { onThrown: () => L.throws++ }); let from = null;
  for (let t = 0; t < secs; t += dt) { W.setHeave(T + t, k, P.x, P.z); const h = W.heave(P.x, P.z, o), v = h.up + h.gx * P.vx + h.gz * P.vz; if (jump && P.grounded && t > 2 && jump(v) && ph.jump(P)) { R.jumped(); from = [P.x, P.z]; }
    R.before(dt, true); ph.step(P, dt, wx, wz, fast); L.top = Math.max(L.top, P.y - sample(P.x, P.z).h); if (P.grounded && !jump) L.slid = Math.max(L.slid, Math.hypot(P.vx, P.vz)); if (from && P.grounded) { L.leaps.push(Math.hypot(P.x - from[0], P.z - from[1])); from = null; } if (!Number.isFinite(P.y + P.vx + P.vz)) L.bad++; }
  L.mean = L.leaps.length ? L.leaps.reduce((a, b) => a + b) / L.leaps.length : 0; return L;
}
const still = run({}), calm = run({ k: 0 }), flat = run({ wx: -0.8, wz: -0.6, fast: true, k: 0, jump: () => true }), well = run({ wx: -0.8, wz: -0.6, fast: true, jump: (v) => v > 4.6 }), ill = run({ wx: -0.8, wz: -0.6, fast: true, jump: (v) => v < -3 });
ok('standing there one slides, and is thrown now and then', still.slid > 3 && still.throws >= 3 && still.throws <= 12, `${still.slid.toFixed(1)} m/s, ${still.throws} times in 40 s`); ok('without them one stands still', calm.slid < 0.05 && calm.throws === 0);
ok('a jump as the land comes up goes far; one as it sinks does not', well.mean > flat.mean * 3 && well.mean > ill.mean * 2, `${well.mean.toFixed(0)} m, ordinary ${flat.mean.toFixed(1)}, ill timed ${ill.mean.toFixed(1)}`);
ok('but not into the clouds', Math.max(well.top, still.top) < 30, `${Math.max(well.top, still.top).toFixed(1)} m over the land`);
const at30 = run({ wx: -0.8, wz: -0.6, fast: true, jump: (v) => v > 4.6, dt: 1 / 30 }); ok('much the same on a slower phone', Math.abs(at30.mean / well.mean - 1) < 0.35 && !well.bad && !at30.bad, `${at30.mean.toFixed(0)} m at 30 a second`);
const main = read('main.js'); ok('nowhere else are there any', /HEAVE\.amp = 0; P\.swell = null;/.test(main) && /leaView\.near > 0\.5 \? /.test(main));
ok('everything drawn goes with them, and is looked for where it is drawn', /heaveSum\(/.test(read('curl/bend.js')) && /y \+= drawnUp\(x, z\)/.test(read('meadowBlades.js')) && /loose > 0/.test(read('skyline.js')));
console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
