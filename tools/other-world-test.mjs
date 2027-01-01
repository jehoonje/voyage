// The other side of a sky lens (src/other/): three calls open it, and only three in time; the pull comes slowly off the
// ground and then always faster, into the lens; what is over there (navy sand, rock, arches, whirls, a sea round it, not
// a plant or a coral), the same for everyone, out to twenty kilometres and no further; its rock is as solid as it looks,
// however fast one comes at it; five times home's jump, twice its pace, ten times its XP; home's own interface turned
// inside out, with a map of its own to light; a sea to dive in, deep and uneven, with a hollow hill on its floor, a metal
// chest in it and a diving suit in that; the save, the net and the words.
//   node tools/other-world-test.mjs
import { readFileSync, readdirSync } from 'fs';
import { createGate, createPull, createPlunge, createLanding, flashAt, gone, WINDOW, NEAR, RISE, RISE_H, OUT_T, FLASHES, PLUNGE_T, PLUNGE_NEAR, EYE_WIDE, plungeEye, FLUNG } from '../src/other/gate.js';
import { land, massifsNear, whirlsNear, piecesOf, bouldersIn, placeKind, keepIn, cleanOther, LANDING, SILVER, REACH, EDGE_SOFT, BASIN_R, BOULDER_CELL } from '../src/other/land.js';
import { spireShape, archShape, stoneShape, sheet } from '../src/other/rocks.js';
import { CAVE, CAVE_MID } from '../src/other/land.js';
import { roof, back, way, toWorld, within, ROOM, CHEST } from '../src/other/cave.js';
import { createStand } from '../src/other/stand.js';
import { makeSquare, SEG, SMALL } from '../src/other/ground.js';
import { createPhysics, RUN, SWIM_Y } from '../src/physics.js';
import { nearestLand } from '../src/dive.js';
import { LENSES, LENS_R, BED_R } from '../src/lens.js';
import { FALLSES } from '../src/wonders.js';
import ko from '../src/i18n/ko.js';
globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {}, hidden: false }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { NAMES, nameOf, placeKey, OFF, FLEET, LEAP, LIGHT_G, BOUNCE, otherWater } = await import('../src/other/side.js');
const { mapColour, createOtherMap } = await import('../src/other/map.js');
const { OVER_CELLS, OVER_XP, CELL } = await import('../src/progress.js');
for (let v = 0; v < 4; v++) sheet('spire', v, spireShape(v, 2)); for (let v = 0; v < 2; v++) sheet('arch', v, archShape(v, 2)); for (let v = 0; v < 6; v++) sheet('stone', v, stoneShape(v)); // (as the game does when it makes the place)
const stand = createStand(SMALL / SEG), physics = () => { const ph = createPhysics(stand, { colliders: () => [] }, { plain: true }); ph.setCeilings((x, z, y) => stand.ceilingAt(x, z, y)); return ph; };
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const read_ = (f) => read(f), main_ = () => read('src/main.js');
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

/* ---------- the calls ---------- */
{ const g = createGate();
  ok('three calls in time: the first, the second, the third', g.call(100) === 1 && g.call(107) === 2 && g.call(114) === 3);
  ok('and after the third it starts again', g.call(121) === 1);
  ok('too late, and the call is a first one again', g.call(121 + WINDOW + 0.1) === 1 && g.call(121 + WINDOW + 8) === 2 && g.call(121 + WINDOW * 2 + 9) === 1);
  const h = createGate(); h.call(10); ok('it says how many it has heard, and for how long that counts', h.heard(11) === 1 && h.left(11) > WINDOW - 2 && h.heard(10 + WINDOW + 1) === 0 && h.left(10 + WINDOW + 1) === 0);
  ok('there is time enough for the next call (the voice needs 5.5 s between two)', WINDOW > 5.5 * 2 + 3); }
{ const peaks = (k, secs) => { let c = 0, up = false, last = 0; for (let t = 0; t < secs; t += 0.005) { const f = flashAt(k, t); if (f > last + 1e-4) up = true; else if (f < last - 1e-4 && up) { if (last > 0.3) c++; up = false; } last = f; } return c; };
  ok('the first call: one flash', peaks(1, 3) === 1); ok('the second: several', peaks(2, 3) >= 4, peaks(2, 3) + ' of ' + FLASHES.length);
  ok('both die away again', flashAt(1, 3) < 0.01 && flashAt(2, 3.2) < 0.01); ok('the third: it stays lit while it pulls, brighter at the end', flashAt(3, 4) > 0.3 && flashAt(3, 9) > flashAt(3, 3)); ok('never before it has been heard', [1, 2, 3].every((k) => flashAt(k, -0.1) === 0)); }

/* ---------- the pull ---------- */
{ let steady = true, fast = true, into = true, slow = true, dip = true, time = true, worst = 1e9;
  const from = []; for (const d of [2, 14, 40, 70, 95, NEAR]) for (const a of [0, 1.9, 4]) from.push([Math.cos(a) * d, Math.sin(a) * d]);
  for (const [dx, dz] of from) {
    const L = { x: 0, z: 0, cy: 56, r: LENS_R }, y0 = 21.9 - (Math.hypot(dx, dz) < BED_R ? 4 : 0), p = createPull({ x: dx, y: y0, z: dz }, L), dt = 1 / 60, v = [], y = [], near = [];
    let atRise = 0; while (!p.state.done && p.state.t < 20) { const was = p.state.d, s = p.step(dt); if (s.phase === 'pull') near.push((was - s.d) / dt);  if (s.phase === 'rise') { y.push(s.y); atRise = s.y - y0; } if (s.phase === 'pull') v.push(s.v); }
    const avg = []; for (let i = 12; i < near.length; i += 12) avg.push(near.slice(i - 12, i).reduce((q, w) => q + w, 0) / 12); // (how fast the lens comes nearer)
    for (let i = 3; i < avg.length; i++) if (avg[i] < avg[i - 1] - 0.25) steady = false; // (a little swing on the way does not count)
    const end = v[v.length - 1]; worst = Math.min(worst, end); if (end < 14 || end < avg[2] * 7) fast = false;
    if (atRise > RISE_H + 0.6 || atRise < RISE_H - 0.8 || y[Math.floor(1 / dt)] - y0 > 0.7) slow = false;
    let down = false; for (let i = 1; i < y.length; i++) if (y[i] < y[i - 1] - 1e-4) down = true; if (!down) dip = false;
    const s = p.state; if (Math.hypot(s.x - L.x, s.y - L.cy, s.z - L.z) > L.r) into = false; if (p.total < 6.5 || p.total > 11 || s.shown !== 0) time = false;
  }
  ok('off the ground slowly, a couple of metres in three seconds', slow, `${RISE} s, ${RISE_H} m`); ok('unsteadily: it sinks back before it lifts again', dip);
  ok('then never slower, always faster', steady); ok('very fast at the end', fast, `at least ${worst.toFixed(0)} m/s`); ok('and wholly into the lens, gone', into); ok('all of it in seven to eleven seconds', time);
  let grow = true; for (let i = 2; i < 100; i++) { const d1 = gone(i / 100, 0.1) - gone((i - 1) / 100, 0.1), d0 = gone((i - 1) / 100, 0.1) - gone((i - 2) / 100, 0.1); if (d1 < d0 - 1e-9) grow = false; } ok('its pace grows at every step of the way', grow && Math.abs(gone(1, 0.1) - 1) < 1e-9); }
{ let near = true, fast = true, full = true, more = true; for (const e of [{ x: 40, y: 20, z: 5 }, { x: 0, y: 30, z: 60 }, { x: -20, y: 18, z: -22 }]) { const L = { x: 0, z: 0, cy: 56, r: LENS_R }, q = createPlunge(e, L), dt = 1 / 60, D = () => Math.hypot(q.state.x - L.x, q.state.y - L.cy, q.state.z - L.z); const cover = () => { const t = Math.tan((plungeEye(52, q.state.k) * Math.PI) / 360) * Math.hypot(1, 2.17); return Math.asin(Math.min(1, L.r / D())) / Math.atan(t); }; let last = D(), v0 = 0, v = 0, i = 0, c0 = cover(); while (!q.state.done && i++ < 400) { q.step(dt); const d = D(), c = cover(); if (c < c0 - 1e-6) more = false; c0 = c; if (d > last + 1e-9) near = false; v = (last - d) / dt; if (i === 3) v0 = v; last = d; }
    if (v < v0 * 2) fast = false; const half = Math.tan((EYE_WIDE * Math.PI) / 360), corner = Math.atan(half * Math.hypot(1, 2.17)); if (Math.abs(last - L.r - PLUNGE_NEAR) > 0.02 || Math.asin(L.r / last) < corner) full = false; }
  ok('and the eye goes in after the body, nearer and nearer, faster and faster', near && fast, PLUNGE_T + ' s'); ok('until the lens is all there is on the screen, to its corners, on a phone either way up', full); ok('filling more of it at every step', more); }
{ const dry = (x, z) => stand.drawn(x, z), flat = () => 3; let out = true, on = true, thumps = true, over = true, down = true, end = true, smooth = true;
  for (const [L, to, fl] of [[{ x: 0, z: 0, cy: SILVER.cy, r: SILVER.r }, { x: LANDING.x, z: LANDING.z }, dry], ...[1, 9, 30, 60, 100, NEAR].map((d) => [{ x: 0, z: 0, cy: 56, r: LENS_R }, { x: d * 0.6, z: d * 0.8 }, flat])]) {
    to.y = fl(to.x, to.z); const q = createLanding(L, to, fl), dt = 1 / 60, s0 = { ...q.step(0) }, phases = new Set(), air = []; if (Math.abs(Math.hypot(s0.x - L.x, s0.y - L.cy, s0.z - L.z) / L.r - 0.96) > 0.05) out = false;
    let r0 = Math.hypot(s0.x - to.x, s0.z - to.z), last = { ...s0 }, spin = 0, hit = [];
    while (!q.state.done) { q.step(dt); const s = q.state, r = Math.hypot(s.x - to.x, s.z - to.z); phases.add(s.phase); if (s.y < fl(s.x, s.z) - 0.01) down = false; if (s.phase !== 'air' && r > r0 + 1e-6) on = false; r0 = r; if (s.spin < spin - 1e-9) over = false; spin = s.spin; if (s.hits > hit.length) hit.push(s.hard); if (Math.hypot(s.x - last.x, s.y - last.y, s.z - last.z) > 1.7) smooth = false; last = { ...s }; }
    if (hit.length !== 3 || !(hit[0] > hit[1] && hit[1] > hit[2])) thumps = false; if (Math.abs(spin - Math.PI * 8) > 1e-6) over = false; if (q.state.x !== to.x || q.state.y !== to.y || q.state.z !== to.z || !['air', 'hop', 'roll', 'lie', 'rise'].every((v) => phases.has(v))) end = false; }
  ok('flung out of the lens on the other side', out && smooth); ok('it hits the ground three times, each softer than the last', thumps); ok('over and over, always the same way, four times in all, and ends on its back the right way up', over); ok('along the ground, never through it, and never back', on && down); ok('lies there, gets up, and stands just where one should, wherever one was', end, `${OUT_T.toFixed(1)} s, ${FLUNG} s of it in the air`); }

/* ---------- the land ---------- */
{ const a = land(1234.5, -6789.1, {}), b = land(1234.5, -6789.1, {}); ok('the same for everyone', a.h === b.h && a.rock === b.rock);
  let fin = true, lo = 1e9, hi = -1e9; for (let i = 0; i < 30000; i++) { const r = Math.sqrt((i * 0.618034) % 1) * 21000, t = i * 2.39996, s = land(Math.cos(t) * r, Math.sin(t) * r, {}); if (!Number.isFinite(s.h) || !(s.rock >= 0 && s.rock <= 1)) fin = false; lo = Math.min(lo, s.h); hi = Math.max(hi, s.h); } ok('a height and a rockiness everywhere', fin, `${lo.toFixed(0)} … ${hi.toFixed(0)} m`);
  const L = land(LANDING.x, LANDING.z, {}), sl = Math.hypot(land(1, LANDING.z, {}).h - land(-1, LANDING.z, {}).h, land(0, LANDING.z + 1, {}).h - land(0, LANDING.z - 1, {}).h) / 2;
  ok('one lands on dry, gentle sand, before the lens', L.h > 1 && L.rock < 0.05 && sl < 0.25 && Math.hypot(LANDING.x, LANDING.z) < NEAR && placeKind(LANDING.x, LANDING.z) === 'basin');
  let near = 1e9; for (let i = 0; i < 360; i++) for (let r = 100; r < 1500; r += 20) if (land(Math.cos(i / 57.3) * r, Math.sin(i / 57.3) * r, {}).h < -1) { near = Math.min(near, r); break; } ok('the sea is a walk away', near > 300 && near < 1000, near + ' m'); ok('and deep further out', lo < -40);
  let ring = true; for (let i = 0; i < 360; i++) if (land(Math.cos(i / 57.3) * 19300, Math.sin(i / 57.3) * 19300, {}).h > -4) ring = false; ok('nothing but sea at its edge', ring);
  let wet = 0, dry = 0; for (let i = 0; i < 20000; i++) { const r = Math.sqrt((i * 0.618034) % 1) * 12000, t = i * 2.39996; if (land(Math.cos(t) * r, Math.sin(t) * r, {}).h > 0) dry++; else wet++; } ok('mostly desert within twelve kilometres, with bays and lakes in it', dry > wet * 3 && wet > 200, `${Math.round(dry / 200)} % land`); }
{ const m = massifsNear(0, 0, REACH, []), k = (q) => m.filter((v) => v.kind === q).length; ok('rock stands here and there: spires, mountains, arches', k('spires') > 20 && k('mount') > 10 && k('arch') > 10, `${k('spires')} / ${k('mount')} / ${k('arch')}`);
  const nearby = massifsNear(0, 0, 700, []); ok('spires on the left as one lands, the arch on the right', nearby.some((q) => q.kind === 'spires' && q.x < -100 && q.z < 0) && nearby.some((q) => q.kind === 'arch' && q.x > 100 && q.z < 0));
  const w = whirlsNear(0, 0, REACH, []); ok('the mist turns in many places, on the sand and on the sea', w.length > 300 && w.some((q) => q.sea) && w.some((q) => !q.sea) && w[0].great, w.length); let flat = true; for (const q of w.slice(1, 200)) if (!q.sea) { const c = land(q.x, q.z, {}).h, e = land(q.x + q.r * 0.8, q.z, {}).h; if (Math.abs(c - e) > 1.6) flat = false; } ok('each in a shallow bowl of its own', flat);
  let stones = 0, big = 0; for (let j = -8; j < 8; j++) for (let i = -8; i < 8; i++) for (const b of bouldersIn(i, j)) { stones++; if (b.s > 5) big++; } ok('dark rocks lie about', stones > 120 && big > 4, `${stones} in ${((16 * BOULDER_CELL) / 1000).toFixed(1)} km square`); }
{ const arch = massifsNear(0, 0, 700, []).find((q) => q.kind === 'arch' && q.x > 0), P = piecesOf(arch).find((q) => q.kind === 'arch'), up = (x, z) => { const y = stand.drawn(x, z); return stand.groundAt(x, z, y) - y; };
  ok('one walks through under an arch', up(P.x, P.z) < 0.01 && up(P.x + Math.sin(P.yaw) * 6, P.z + Math.cos(P.yaw) * 6) < 0.01 && stand.ceilingAt(P.x, P.z, stand.drawn(P.x, P.z)) > stand.drawn(P.x, P.z) + 20); ok('but not through its feet', up(P.x + Math.cos(P.yaw) * P.w * 0.95, P.z - Math.sin(P.yaw) * P.w * 0.95) > 5 && up(P.x - Math.cos(P.yaw) * P.w * 0.95, P.z + Math.sin(P.yaw) * P.w * 0.95) > 5); ok('and could stand on top of it', stand.groundAt(P.x, P.z) > P.y + P.h * 0.6);
  ok('nothing stands where one lands, nor in the bowl', up(LANDING.x, LANDING.z) < 0.01 && up(0, 0) < 0.01 && up(BASIN_R * 0.5, 10) < 0.01);
  const fin = (g) => { const p = g.attributes.position.array; for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) return false; return p.length > 0; }; ok('every shape of rock is whole', [0, 1, 2, 3].every((v) => fin(spireShape(v, 0)) && fin(spireShape(v, 2))) && [0, 1].every((v) => fin(archShape(v, 1))) && [0, 1, 2].every((v) => fin(stoneShape(v)))); }
{ const o = { x: 0, z: REACH - 2, vx: 0, vz: RUN * 3 }; for (let i = 0; i < 600; i++) { o.vz = RUN * 3; keepIn(o); o.x += o.vx / 60; o.z += o.vz / 60; } keepIn(o); ok('twenty kilometres and no further, however one runs', Math.hypot(o.x, o.z) <= REACH + 1e-6, Math.hypot(o.x, o.z).toFixed(1) + ' m'); ok('free to walk everywhere within, and back', keepIn({ x: 0, z: REACH - EDGE_SOFT - 1, vx: 0, vz: 5 }) === 0 && (() => { const q = { x: 0, z: REACH - 1, vx: 0, vz: -5 }; keepIn(q); return q.vz === -5; })()); }
{ const q = makeSquare(15 * SMALL / 30, 600 + SMALL / 2, SMALL), g = q.geo.attributes.position, e = land(15 * SMALL / 30 - SMALL / 2, 600, {}).h; ok('the ground drawn is the ground stood on', Math.abs(g.getY(0) - e) < 1e-3 && g.count > (SEG + 1) ** 2); const s = makeSquare(300, 1500, SMALL * 8); ok('and the sea lies over it with its depth', !!s.sea && s.sea.attributes.aDeep.array.some((v) => v > 5)); const c = mapColour(300, 1700), d = mapColour(0, 300); ok('mint and teal on the map, navy sand beside it', c[1] > c[0] && c[2] > c[0] && d[2] > d[0] && d[2] > 100); }

/* ---------- its rock is solid ---------- */
{ const goals = []; for (const m of massifsNear(0, 0, 1700, [])) for (const q of piecesOf(m)) goals.push([m.kind, q.x, q.z, q.w * 2]); for (let j = -5; j < 5; j++) for (let i = -5; i < 5; i++) for (const b of bouldersIn(i, j)) if (b.s > 1.4) goals.push(['stone', b.x, b.z, b.s]);
  const ph = physics(); let in_ = 0, worst = 0, steps = 0, stopped = 0, runs = 0;
  for (const dt of [1 / 60, 1 / 20]) for (const g of goals) for (let a = 0; a < 4; a++) for (const jump of [false, true]) {
    const t = a * 1.571 + g[1], d = g[3] + 8, P = { x: g[1] + Math.cos(t) * d, z: g[2] + Math.sin(t) * d, vx: 0, vy: 0, vz: 0, grounded: true, swim: false, face: 0, pace: 1.6 * FLEET, jumpH: 2 * LEAP, leap: LEAP }; P.y = stand.drawn(P.x, P.z); if (P.y < 0 || stand.groundAt(P.x, P.z, P.y) > P.y + 0.3) continue;
    const y0 = P.y; let x1 = 0, z1 = 0; runs++;
    for (let i = 0; i < 3 / dt; i++) { const x = g[1] - P.x, z = g[2] - P.z, l = Math.hypot(x, z) || 1; if (jump && P.grounded && i > 4) ph.jump(P); x1 = P.x; z1 = P.z; ph.step(P, dt, x / l, z / l, true); steps++; const top = stand.groundAt(P.x, P.z, P.y); if (top > P.y + 0.05) { in_++; worst = Math.max(worst, top - P.y); } }
    if (!jump && g[0] === 'spires' && P.y < y0 + 12 && Math.hypot(P.x - g[1], P.z - g[2]) > g[3] * 0.2) stopped++;
  }
  ok('no one ever gets into it: every rock near the lens, run at and leapt at from all sides, on a fast phone and a slow one', in_ === 0 && runs > 300, `${goals.length} rocks, ${runs} runs, ${steps} steps` + (in_ ? `, ${in_} inside, ${worst.toFixed(2)} m` : '')); ok('a spire stops who runs at it', stopped > 20, stopped);
  // a mountain's own cliffs, which are land: never a leap up them in one step
  const m = massifsNear(0, 0, 1700, []).find((q) => q.kind === 'mount'); let hop = 0; for (let a = 0; a < 24; a++) { const t = a * 0.262, P = { x: m.x + Math.cos(t) * m.r * 1.2, z: m.z + Math.sin(t) * m.r * 1.2, vx: 0, vy: 0, vz: 0, grounded: true, swim: false, face: 0, pace: 1.6 * FLEET, jumpH: 1 }; P.y = stand.groundAt(P.x, P.z, stand.drawn(P.x, P.z)); for (let i = 0; i < 900; i++) { const x = m.x - P.x, z = m.z - P.z, l = Math.hypot(x, z) || 1, was = P.y; ph.step(P, 1 / 60, x / l, z / l, true); hop = Math.max(hop, P.y - was); } } ok('its mountains are climbed only where they can be', hop < 1.3, hop.toFixed(2) + ' m at most in a frame'); }

/* ---------- on foot there ---------- */
{ const run = (leap, fleet) => { const ph = createPhysics({ groundAt: () => 5 }, { colliders: () => [] }, { plain: true }), P = { x: 0, y: 5, z: 0, vx: 0, vy: 0, vz: 0, face: 0, grounded: true, swim: false, jumpH: 1.6 * leap, leap, pace: 1.4 * fleet, light: leap > 1 ? LIGHT_G : 1 }; let top = 0; ph.jump(P); for (let i = 0; i < 600 && (i < 2 || !P.grounded); i++) { ph.step(P, 1 / 240, 0, 0, false); top = Math.max(top, P.y - 5); } for (let i = 0; i < 240; i++) ph.step(P, 1 / 60, 1, 0, true); return [top, P.vx]; }, a = run(1, 1), b = run(LEAP, FLEET);
  ok('one jumps five times as high as at home', LEAP === 5 && Math.abs(b[0] / a[0] - 5) < 0.12, `${a[0].toFixed(1)} → ${b[0].toFixed(1)} m`); ok('and goes twice as fast', FLEET === 2 && Math.abs(b[1] / a[1] - 2) < 0.02, `${a[1].toFixed(1)} → ${b[1].toFixed(1)} m/s`); const sd = read_('src/other/side.js'); ok('only there: put back on leaving', /P\.pace \*= FLEET; P\.jumpH \*= LEAP;/.test(sd) && /P\.leap = 1; P\.light = 1;/.test(sd)); ok('lighter on the ground there, and it gives once under who comes down', LIGHT_G < 0.8 && LIGHT_G > 0.5 && BOUNCE > 0.3 && BOUNCE < 0.5 && /if \(!sprung && fell < -6\.5\) \{ sprung = true;/.test(sd)); }
{ const deep = [60, 1010], ph = physics(), P = { x: deep[0], y: SWIM_Y, z: deep[1], vx: 0, vy: 0, vz: 0, face: 0, grounded: true, swim: true, dive: true, diveVy: -1.7, pace: 1 }; for (let i = 0; i < 1500; i++) ph.step(P, 1 / 60, 0, 0, false); const f = stand.drawn(P.x, P.z);
  ok('one dives in its sea, down to its floor and not through it', f < -10 && P.swim && Math.abs(P.y - f - 0.3) < 0.05, `${P.y.toFixed(1)} m`); const L = nearestLand(deep[0], deep[1], (x, z) => land(x, z, {}), 4000, () => ''); ok('out of breath, one comes to on its own shore', !!L && land(L.x, L.z, {}).h > 0.3 && L.d < 700, L && L.d + ' m off'); const a = otherWater(0, 1), b = otherWater(40, 1); ok('mint at the top, dark teal below', a.g > a.r * 3 && a.g > b.g * 2 && b.b > b.r); }
{ const f = FALLSES[0], flat = { groundAt: () => 5 }, P = { x: f.x, y: 5, z: f.z, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false }, ph = createPhysics(flat, { colliders: () => [] }, { plain: true });
  for (let i = 0; i < 120; i++) ph.step(P, 1 / 60, 1, 0, true); ok("none of home's falls or cliffs are in the way over there", P.y === 5 && Math.abs(P.z - f.z) < 1e-6 && P.x - f.x > 7); }

/* ---------- the sea's floor, the hollow hill, the chest and the suit ---------- */
{ const d = [], S = {}; let steep = 0, n0 = 0, rocky = 0; for (let i = 0; i < 20000; i++) { const x = -1400 + ((i * 0.618034) % 1) * 3400, z = 700 + ((i * 0.41421) % 1) * 2700; land(x, z, S); if (S.h < -1) { d.push(-S.h); n0++; if (S.rock > 0.5) rocky++; if (Math.abs(land(x + 3, z, {}).h - S.h) > 4) steep++; } } d.sort((a, b) => a - b); const q = (k) => d[Math.floor(d.length * k)];
  ok('the sea is of many depths, shoals to trenches', q(0.1) < 8 && q(0.5) > 11 && q(0.9) > 32 && d[d.length - 1] > 70, `${q(0.1).toFixed(0)} / ${q(0.5).toFixed(0)} / ${q(0.9).toFixed(0)} / ${d[d.length - 1].toFixed(0)} m`); ok('with cliffs down there, and bare rock', steep > n0 * 0.01 && rocky > n0 * 0.1, `${((steep / n0) * 100).toFixed(1)} % sheer, ${((rocky / n0) * 100).toFixed(0)} % rock`);
  let top = -1e9; for (let i = 0; i < 20000; i++) { const x = -1000 + ((i * 0.618034) % 1) * 2600, z = 1100 + ((i * 0.41421) % 1) * 1900; if (land(x, z, S).e < -0.12) top = Math.max(top, S.h); } ok('and none of it comes up out of the sea', top < -2.5, top.toFixed(1) + ' m'); const sm = massifsNear(0, 0, REACH, []).filter((m) => m.sea); ok('pinnacles and arches stand on it', sm.length > 5 && new Set(sm.map((m) => m.kind)).size === 2, sm.length); }
{ // swum in from the open sea, down the winding way, to the chest
  const ph = physics(), a = toWorld(-16, 0), P = { x: a.x, y: CAVE.y + 1, z: a.z, vx: 0, vy: 0, vz: 0, face: 0, grounded: true, swim: true, dive: true, diveVy: 0, pace: 1.6 * FLEET }; let u = -16, roofed = 0, through = 0, t = 0;
  while (u < ROOM.u - 1 && t < 60) { u = Math.min(ROOM.u, u + 0.12); const g = toWorld(u, way(u)); for (let k = 0; k < 40 && Math.hypot(g.x - P.x, g.z - P.z) > 0.5; k++) { const x = g.x - P.x, z = g.z - P.z, l = Math.hypot(x, z); P.diveVy = Math.sin(t * 1.3) * 3.4; ph.step(P, 1 / 60, x / l, z / l, false); t += 1 / 60; if (within(P.x, P.y, P.z) > 0.5) roofed++; const at = stand.groundAt(P.x, P.z, P.y); if (at > P.y + 0.35) through++; } }
  ok('a diver can swim in and all the way to the room, up and down as they go', u >= ROOM.u - 1 && Math.hypot(P.x - toWorld(ROOM.u, ROOM.v).x, P.z - toWorld(ROOM.u, ROOM.v).z) < 2 && roofed > 200, `${t.toFixed(0)} s`); ok('and never into its rock', through === 0, through);
  let out = 0; for (let k = 0; k < 24; k++) { const c = toWorld(ROOM.u, ROOM.v), Q = { x: c.x, y: CAVE.y + 1, z: c.z, vx: 0, vy: 0, vz: 0, face: 0, grounded: true, swim: true, dive: true, diveVy: 3.4, pace: 4 }, an = k * 0.262; for (let i = 0; i < 600; i++) ph.step(Q, 1 / 30, Math.cos(an), Math.sin(an), true); if (Q.y > CAVE.y + 12 || Math.hypot(Q.x - c.x, Q.z - c.z) > 60) out++; else if (stand.groundAt(Q.x, Q.z, Q.y) > Q.y + 0.4) out++; } ok('no way out of the room through its walls or its roof', out === 0, out);
  const depth = -land(CAVE.x, CAVE.z, {}).h; ok('it lies well down, by the nearest shore', depth > 22 && depth < 32 && Math.hypot(CAVE.x, CAVE.z) < 1400 && back(31, 0) > 14 && roof(ROOM.u, ROOM.v) > 6, depth.toFixed(0) + ' m'); ok('the chest stands on the floor of the room, in reach', Math.abs(land(CHEST.x, CHEST.z, {}).h - CHEST.y) < 0.5 && within(CHEST.x, CHEST.y + 0.5, CHEST.z) > 0.9 && stand.groundAt(CHEST.x, CHEST.z, CHEST.y) > CHEST.y + 0.8);
  const pr = read('src/progress.js'), dv = read('src/dive.js'), st = read('src/store.js'), ch = read('src/character/character.js'), nt = await import('../src/net.js');
  ok('the suit is kept with the save, from whichever device found it, and a save without it is as before', /\.\.\.\(st\.suit \? \{ suit: st\.suit \} : \{\}\)/.test(pr) && /st\.suit = null; st\.other = null;/.test(pr) && /base\.suit \|\| extra\.suit/.test(st)); ok('worn, the breath does not run out', /breathStep\(breath, dt, under && !tank\(\), secs\(\)\)/.test(dv) && /tank: \(\) => suited\(\)/.test(main_())); ok('its tank and regulator are on only in the water', /dress\(suited && !!p\.swim\)/.test(ch)); ok('others see it too, and an app from before sees a swimmer', nt.MD_RE.test('s') && /p\.md !== 's'/.test(read('src/net.js'))); }

/* ---------- one way to get about; everything of home's put away ---------- */
const html = read('index.html'), css = read('src/style.css'), main = read('src/main.js'), side = read('src/other/side.js');
ok('its menu holds four: Emote, Echo, Ride, Travel; Run, Jump and the menu itself as at home', html.includes('id="callBtn"') && !html.includes('owLens') && html.includes('id="warp"') && /body\.other :is\(#campBtn,#viewBtn[^{]*\{display:none!important\}/.test(css) && !/body\.other[^{]*#(wheelBtn|runBtn|jumpBtn|travelBtn|emoteBtn)[^{]*\{display:none/.test(css) && /body:not\(\.other,\.roll\) #callBtn\{display:none!important\}/.test(css));
ok('Travel there opens the lens and one’s friends (in the rolled lands it asks at once); Echo calls out', /travelBtn\.addEventListener\('click', \(\) => \{ if \(side\.on && !lensSide\.on\) \{ wheel\.close\(\); askLens\(\); \}/.test(main) && /getElementById\('callBtn'\)\.addEventListener\('click', \(\) => \{ wheel\.close\(\); emote\('call'\); \}\)/.test(main));
{ const own = css.slice(css.indexOf('The other side of a sky lens (body.other')); ok("its interface is home's own turned inside out, pictures turned back, no shape or letter of its own", /body\.other \.hud:not\([^{]*#map[^{]*\{filter:invert\(1\)\}/.test(own) && /body\.other :is\([^{]*\.rows \.ico[^{]*\{filter:invert\(1\)\}/.test(own) && !/font-family|border-radius|letter-spacing/.test(own)); ok('the words on the world itself stay light', /body\.other \.hud:not\([^)]*#toast,#stats,#place,#pickup\)/.test(own) && /#toast \.t,#toast \.x\)\{color:#fff\}/.test(own)); }
ok('a flashbang between the worlds: all white at once, and the sight coming back', /<div id="warp"[^>]*><i><\/i><i><\/i>/.test(html) && !/wp-ring|conic-gradient\(from 8deg/.test(css) && /#warp\.on>i\{opacity:1;animation:wf-in \.05s/.test(css) && /#warp\.off>i/.test(css));
ok('playing on over there: no white, but a dark sheet while it is put together', /warp\.className = 'on now calm'/.test(read('src/other/passage.js')) && /#warp\.calm>i\{background:#0b0a18\}/.test(css) && /class=\"wait\"/.test(html));
ok('the page is dark from its first paint: nothing fetched stands in its head before it', !/<link rel=\"stylesheet\"/.test(html.slice(0, html.indexOf('<\/head>'))) && html.indexOf('id=\"boot\"') < html.indexOf('/src/style.css'));

/* ---------- its map, its XP ---------- */
{ const m = createOtherMap({ P: { x: 0, z: 0 }, tt: (q) => q }), prog = read('src/progress.js'), mapJs = read('src/map.js');
  ok('its map is the explorer\'s own, dark until walked: a cell of it kept far east of all of home\'s', m.key('3,-7') === `${3 + OVER_CELLS},-7` && OVER_CELLS * CELL === OFF && REACH / CELL < OVER_CELLS / 2); ok('home\'s map does not show those, nor this one home\'s', /if \(i > OVER_CELLS \/ 2 !== !!over\) continue;/.test(mapJs) && /revealAll \|\| st\.cells\.has\(over \? over\.key\(k\) : k\)/.test(mapJs)); ok('ten times the XP there', OVER_XP === 10 && /rate = on \? OVER_XP : 1/.test(prog) && /st\.xp \+= Math\.round\(n \* rate\)/.test(prog)); ok('a cell comes out in its own colour once the screen is turned', (() => { const c = m.colour(5, 5).match(/[\d.]+/g).map(Number), w = mapColour(5.5 * CELL, 5.5 * CELL); return [0, 1, 2].every((i) => Math.abs(255 - c[i] - w[i]) < 1.5); })());
  ok('a place is found once, wherever in it one comes', placeKey('dunes', 10, 10) === placeKey('dunes', 1400, 900) && placeKey('dunes', 10, 10) !== placeKey('dunes', 1600, 10)); }
ok('no travel, ride or key of home works there; the hook there is one of its own', /function teleport\([^)]*\) \{\n\s*if \(side\.busy\)/.test(main) && /function fireGrapple\(\) \{\n\s*if \(lensSide\.on\)[^\n]*return; \}[^\n]*\n\s*(?:if \(whorlSide\.on\)[^\n]*return; \}[^\n]*\n\s*)?if \(side\.busy\) return;/.test(main) && /if \(side\.busy\) \{ \/\/ on the other side/.test(main) && /onJump\(\) \{\n\s*if \(side\.busy\)/.test(main));
ok('the whole interface goes while a lens has you, and no hand moves you', /classList\.add\('cinema'/.test(read('src/other/passage.js')) && /const frozen = taken \|\|/.test(main) && /const onFoot = !\(taken \|\|/.test(main));
{ const src = readdirSync(new URL('../src/other/', import.meta.url)).map((f) => read('src/other/' + f)).join('\n'), imp = [...src.matchAll(/from '([^']+)'/g)].map((q) => q[1]); ok('nothing of home grows there, and no reef', !imp.some((q) => /grass|vegetation|treeModels|flora|Flora|seaModels|seaLife|swamp/.test(q)) && !/fern|coral|prickly|palm/i.test(imp.join())); }

/* ---------- the save, the net, the words ---------- */
ok('where you were over there is kept', JSON.stringify(cleanOther({ x: 12.345, z: -9, id: 'south' })) === '{"x":12.3,"z":-9,"id":"south"}');
ok('a save from before has none; one that makes no sense is home', [undefined, null, 5, {}, { x: 'a', z: 1 }, { x: 1, z: NaN }, { x: 3e4, z: 0 }].every((q) => cleanOther(q) === null));
{ const p = read('src/progress.js'); ok('the save has it only while you are there, and a new game none', /\.\.\.\(st\.other \? \{ other: st\.other \} : \{\}\)/.test(p) && /st\.other = null;/.test(p)); }
ok('its people are heard far from anywhere at home, within what the net carries', OFF > 3e5 && OFF + REACH < 1e6 && /OX = scene2 \? ox : 0/.test(read('src/net.js')) && /s\.wx \?\? s\.x/.test(read('src/net.js')));
ok('every lens of home leads there and back', LENSES.length === 5 && /lensOf\(P\.x, P\.z\)/.test(side));
{ const words = new Set(Object.values(NAMES).flat()); for (const f of ['src/other/side.js', 'src/other/passage.js', 'src/other/map.js', 'src/other/ufo.js']) { for (const q of read(f).matchAll(/\btt\('((?:[^'\\]|\\.)+)'/g)) words.add(q[1]); for (const q of read(f).matchAll(/dot\([^,]+(?:\([^)]*\))?, '([^']+)'/g)) words.add(q[1]); } for (const q of ['The Other Side', 'Sky lens', 'Travel to the sky lens?', 'You will leave this place and arrive before the silver lens.', 'Only the sky lens leads out of here', 'Echo', 'Call out', 'Rock spires', 'Rock arch', 'Rock mountain', 'Region discovered']) words.add(q);
  const miss = [...words].filter((q) => !(q in ko)); ok('every word of it in Korean', miss.length === 0, miss.join(' | ')); ok('a name for every kind of place', ['basin', 'sea', 'shore', 'arch', 'spires', 'mount', 'canyon', 'high', 'grove', 'crystal', 'dunes'].every((q) => NAMES[q].includes(nameOf(q, 4321, -987)))); }

/* ---------- the way back is light, and a page lost on it is told of ---------- */
ok('going back, this side is let go of behind the light, frames before home is drawn', /ready\(late\) \{ if \(on\) return lighten\(\);/.test(side) && /w\.ground\.dispose\(\); stage = 0;/.test(side) && /return letGo > 4;/.test(side) && /if \(homeward && letGo\) return;/.test(side));
ok('from the first moment of the way back the save has you home', /if \(on\) \{ homeward = true; letGo = 0; d\.progress\.setOther\(null\); d\.save\(\); \}/.test(side) && /where: \(\) => \(homeward \? null :/.test(side) && cleanOther(null) === null);
ok('the picture keeps its size while a lens has you', main.includes('RES.tick(now, document.hidden || side.held ||') && /Between two worlds both are in memory/.test(main));
{ const kept = new Map(); globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  const { trace, lostCrossing } = await import('../src/other/trace.js'); trace('home · plunge'); const a = lostCrossing(), b = lostCrossing(); trace('home · warp'); trace(null); ok('where a crossing was lost is told once, and never after one that was finished', a === 'home · plunge' && b === '' && lostCrossing() === ''); delete globalThis.localStorage; }

/* ---------- the page started over ---------- */
{ const { cleanHref } = await import('../src/restart.js'), all = readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.js') && f !== 'restart.js').map((f) => read('src/' + f)).join('\n');
  ok('a "#" left in the address never keeps the page from loading again', cleanHref('https://a.b/#') === 'https://a.b/' && cleanHref('https://a.b/?x=1,2#top') === 'https://a.b/?x=1,2' && cleanHref('capacitor://localhost/#') === 'capacitor://localhost/' && cleanHref('https://a.b/?lang=ko&x=1#', ['lang']) === 'https://a.b/?x=1' && !/location\.(replace|reload)\(/.test(all)); }

console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
