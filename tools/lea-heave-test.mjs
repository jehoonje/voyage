// The great meadows' waves (src/leaHeave.js) and what they do to one's feet (src/leaRide.js): by day, on the hour and for half of it; the shaders' sums
// and the game's the same; and on them one slides, is thrown, and flies far off a well timed jump, and nowhere else is anything different.
//   node tools/lea-heave-test.mjs
import { readFileSync } from 'node:fs';
const W = await import('../src/leaHeave.js'), { createLeaRide } = await import('../src/leaRide.js'), { createPhysics } = await import('../src/physics.js'), { sample } = await import('../src/world.js'), { LEA_FIELDS, basinTree } = await import('../src/greatMeadows.js');
let bad = 0; const ok = (m, c, i = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m} ${i}`); if (!c) bad++; }, read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
let on = 0, n = 0, night = 0, starts = 0, was = 0; for (let t = 0; t < 1; t += 1 / 9600) { const k = W.heaveAt(t); n++; if (k > 0) on++; if (k > 0 && (t < 0.25 || t > 0.75)) night++; if (k > 0 && !was) starts++; was = k; }
ok('by day two hours on and two hours off, never by night', starts === 3 && night === 0 && Math.abs(on / n - 0.25) < 0.01 && [6.5, 7.5, 11, 15].every((h) => W.heaveAt(h / 24) === 1) && [0, 3, 5.9, 8.5, 9.5, 13, 17, 18.5, 22].every((h) => W.heaveAt(h / 24) === 0), `${starts}, ${((on / n) * 960 / starts).toFixed(1)} s each`);
const X0 = 16351, Z0 = 39090, o = { h: 0, up: 0, gx: 0, gz: 0 };
W.setHeave(1000, 1, X0, Z0); let worst = 0, hi = 0; for (let i = 0; i < 400; i++) { const x = X0 + i * 3.7, z = Z0 - i * 2.1, e = 0.001, a = { ...W.heave(x, z, o) }, b = W.heave(x + e, z, o).h, c = W.heave(x, z + e, o).h; W.HEAVE.T += e; const d = W.heave(x, z, o).h; W.HEAVE.T -= e; hi = Math.max(hi, Math.abs(a.h)); worst = Math.max(worst, Math.abs((b - a.h) / e - a.gx), Math.abs((c - a.h) / e - a.gz), Math.abs((d - a.h) / e - a.up)); }
ok('great waves, their slope and speed as they truly are', hi > 3.5 && hi < 5 && worst < 0.05, `${hi.toFixed(1)} m, ${worst.toExponential(1)}`);
{ // the shader's sum, run here
  W.tellHeave(X0 + 5, Z0 - 8); const { A, B } = W.HEAVE; let e = 0;
  for (let i = 0; i < 300; i++) { const qx = Math.sin(i) * i * 0.9, qz = Math.cos(i * 1.7) * i * 0.9; let h = 0; W.WAVES.forEach((w, j) => { const kx = (B.x * w.c - B.y * w.s) * w.k, kz = (B.y * w.c + B.x * w.s) * w.k; h += Math.sin(kx * qx + kz * qz + A['xyz'[j]]) * w.a * A.w; }); e = Math.max(e, Math.abs(h - W.heave(X0 + 5 + qx, Z0 - 8 + qz, o).h)); }
  ok('the shaders stand everything where the game has it', e < 1e-3, e.toExponential(1)); }
const f0 = LEA_FIELDS[0]; ok('they die away toward the field’s edge', Math.abs(W.heave(f0.x + 2100, f0.z, o).h) === 0);
{ const T0 = basinTree(0); W.setHeave(1000, 1, T0.x, T0.z); let m = 0, by = 0; for (let t = 0; t < 30; t += 0.5) { W.HEAVE.T = 1000 + t; for (let a = 0; a < 6.28; a += 0.4) { for (const r of [0, 40, 120, 210]) m = Math.max(m, Math.abs(W.heave(T0.x + Math.cos(a) * r, T0.z + Math.sin(a) * r, o).h)); by = Math.max(by, Math.abs(W.heave(T0.x + Math.cos(a) * 380, T0.z + Math.sin(a) * 380, o).h)); } } ok('the lone tree’s basin and its whole hill lie still, and the waves go round it', m === 0 && by > 2.5, `${m} m; beyond it ${by.toFixed(1)}`); }
W.setHeave(1000, 1, X0, Z0); W.tellHeave(X0, Z0); W.carry([[X0 + 3, Z0 - 6, 1.5], [X0 + 400, Z0, 1], [X0 - 9, Z0, 1.6]]); ok('a figure is carried whole, by where it stands', Math.abs(W.carried[2] - W.heave(X0 + 3, Z0 - 6, o).h) < 1e-5 && W.carried[3] === 1.5 && W.carried[7] > 1.5 && W.carried[11] === 0);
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
ok('but not into the clouds', Math.max(well.top, still.top) < 16, `${Math.max(well.top, still.top).toFixed(1)} m over the land`);
const at30 = run({ wx: -0.8, wz: -0.6, fast: true, jump: (v) => v > 4.6, dt: 1 / 30 }); ok('much the same on a slower phone', Math.abs(at30.mean / well.mean - 1) < 0.35 && !well.bad && !at30.bad, `${at30.mean.toFixed(0)} m at 30 a second`);
{ // on the wing, over waves that come up and lie down again: as straight as over a still land
  const P = { x: X0, y: 60, z: Z0, vx: 34, vy: 0, vz: -12 }, R = createLeaRide(P); let worst = 0, moved = 0; W.setHeave(500, 0, P.x, P.z);
  for (let t = 0; t < 20; t += 1 / 60) { const k = Math.min(1, t / 3, (20 - t) / 3); W.setHeave(500 + t, k, P.x, P.z); R.before(1 / 60, false, true); P.x += P.vx / 60; P.z += P.vz / 60; R.after(true); const h = W.heave(P.x, P.z, o).h; worst = Math.max(worst, Math.abs(P.y + h - 60)); moved = Math.max(moved, Math.abs(h)); }
  ok('on the wing nothing of it is felt', worst < 0.1 && moved > 3, `${worst.toFixed(3)} m, the land ${moved.toFixed(1)}`); }
const main = read('main.js'); ok('and the eye stands where one puts it', !/Math\.max\(distNow, 11\.5\)/.test(main) && !/Math\.max\(pitchNow, 0\.42\)/.test(main) && /HEAVE\.amp > 0 && !glider\.active/.test(main) && /leaStill\.keep\(\)/.test(main)); ok('nowhere else are there any', /HEAVE\.amp = 0; P\.swell = null;/.test(main) && /leaView\.near > 0\.5 \? /.test(main));
ok('everything drawn goes with them, and is looked for where it is drawn', /heaveSum\(/.test(read('curl/bend.js')) && /r \+= HEAVE\.slack/.test(read('meadowBlades.js')) && /HEAVE\.amp > 0 \? 18/.test(read("skyline.js")));
console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
