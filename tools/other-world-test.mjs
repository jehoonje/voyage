// The other side of a sky lens (src/other/): three calls open it, and only three in time; the pull comes slowly off the
// ground and then always faster, into the lens; what is over there (navy sand, rock, arches, whirls, a sea round it, not
// a plant or a coral), the same for everyone, out to twenty kilometres and no further; one way of getting about there
// and home's all put away; the save, the net and the words.
//   node tools/other-world-test.mjs
import { readFileSync, readdirSync } from 'fs';
import { createGate, createPull, createLanding, flashAt, gone, WINDOW, NEAR, RISE, RISE_H, OUT_T, FLASHES } from '../src/other/gate.js';
import { land, massifsNear, whirlsNear, piecesOf, bouldersIn, placeKind, keepIn, cleanOther, LANDING, SILVER, REACH, EDGE_SOFT, BASIN_R, BOULDER_CELL } from '../src/other/land.js';
import { solidsNear, spireShape, archShape, stoneShape } from '../src/other/rocks.js';
import { makeSquare, SEG, SMALL } from '../src/other/ground.js';
import { mapColour } from '../src/other/map.js';
import { createPhysics, RUN } from '../src/physics.js';
import { LENSES, LENS_R, BED_R } from '../src/lens.js';
import { FALLSES } from '../src/wonders.js';
import ko from '../src/i18n/ko.js';
globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {}, hidden: false }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { NAMES, nameOf, OFF } = await import('../src/other/side.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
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
{ const L = { x: 0, z: 0, cy: SILVER.cy, r: SILVER.r }, to = { x: LANDING.x, y: land(LANDING.x, LANDING.z, {}).h, z: LANDING.z }, q = createLanding(L, to), dt = 1 / 60; const s0 = { ...q.step(0) }; let last = null, v = 0, low = 1e9; while (!q.state.done) { last = { ...q.state }; q.step(dt); v = Math.hypot(q.state.x - last.x, q.state.y - last.y, q.state.z - last.z) / dt; low = Math.min(low, q.state.y - Math.max(0, land(q.state.x, q.state.z, {}).h)); }
  ok('out of the silver lens on the other side', Math.hypot(s0.x, s0.y - L.cy, s0.z) < L.r * 1.05); ok('and set down softly, just where one stands', v < 1.5 && q.state.x === to.x && q.state.y === to.y && q.state.z === to.z && low > -0.01, `${OUT_T} s, ${v.toFixed(2)} m/s at the end`); }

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
{ const arch = massifsNear(0, 0, 700, []).find((q) => q.kind === 'arch' && q.x > 0), P = piecesOf(arch).find((q) => q.kind === 'arch'), hit = (x, z) => solidsNear(x, z, []).some((s) => Math.hypot(s.x - x, s.z - z) < s.r);
  ok('one walks through under an arch', !hit(P.x, P.z) && !hit(P.x + Math.sin(P.yaw) * 6, P.z + Math.cos(P.yaw) * 6)); ok('but not through its feet', hit(P.x + Math.cos(P.yaw) * P.w * 0.95, P.z - Math.sin(P.yaw) * P.w * 0.95) && hit(P.x - Math.cos(P.yaw) * P.w * 0.95, P.z + Math.sin(P.yaw) * P.w * 0.95));
  ok('nothing stands where one lands, nor in the bowl', !hit(LANDING.x, LANDING.z) && !hit(0, 0) && !hit(BASIN_R * 0.5, 10));
  const fin = (g) => { const p = g.attributes.position.array; for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) return false; return p.length > 0; }; ok('every shape of rock is whole', [0, 1, 2, 3].every((v) => fin(spireShape(v, 0)) && fin(spireShape(v, 2))) && [0, 1].every((v) => fin(archShape(v, 1))) && [0, 1, 2].every((v) => fin(stoneShape(v)))); }
{ const o = { x: 0, z: REACH - 2, vx: 0, vz: RUN * 3 }; for (let i = 0; i < 600; i++) { o.vz = RUN * 3; keepIn(o); o.x += o.vx / 60; o.z += o.vz / 60; } keepIn(o); ok('twenty kilometres and no further, however one runs', Math.hypot(o.x, o.z) <= REACH + 1e-6, Math.hypot(o.x, o.z).toFixed(1) + ' m'); ok('free to walk everywhere within, and back', keepIn({ x: 0, z: REACH - EDGE_SOFT - 1, vx: 0, vz: 5 }) === 0 && (() => { const q = { x: 0, z: REACH - 1, vx: 0, vz: -5 }; keepIn(q); return q.vz === -5; })()); }
{ const q = makeSquare(15 * SMALL / 30, 600 + SMALL / 2, SMALL), g = q.geo.attributes.position, e = land(15 * SMALL / 30 - SMALL / 2, 600, {}).h; ok('the ground drawn is the ground stood on', Math.abs(g.getY(0) - e) < 1e-3 && g.count > (SEG + 1) ** 2); const s = makeSquare(300, 1500, SMALL * 8); ok('and the sea lies over it with its depth', !!s.sea && s.sea.attributes.aDeep.array.some((v) => v > 5)); const c = mapColour(300, 1700), d = mapColour(0, 300); ok('mint and teal on the map, pale sand beside it', c[1] > c[0] && c[2] > c[0] && d[0] > 150); }

/* ---------- on foot there ---------- */
{ const f = FALLSES[0], flat = { groundAt: () => 5, solidsNear: (x, z, out) => { out.length = 0; return out; } }, P = { x: f.x, y: 5, z: f.z, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false }, ph = createPhysics(flat, { colliders: () => [] }, { plain: true });
  for (let i = 0; i < 120; i++) ph.step(P, 1 / 60, 1, 0, true); ok("none of home's falls or cliffs are in the way over there", P.y === 5 && Math.abs(P.z - f.z) < 1e-6 && P.x - f.x > 7); }

/* ---------- one way to get about; everything of home's put away ---------- */
const html = read('index.html'), css = read('src/style.css'), main = read('src/main.js'), side = read('src/other/side.js');
ok('one button for the way to the lens, one for the call', (html.match(/class="hud act-btn ow-btn"/g) || []).length === 2 && html.includes('id="owLens"') && html.includes('id="owCall"') && html.includes('id="warp"'));
{ const off = css.match(/body\.other :is\(([^)]*)\)\{display:none!important\}/); ok("home's travel, rides, making, hook and context button are put away there", !!off && ['#wheelBtn', '#hookBtn', '#ctxBtn', '#travelBtn', '#rideBtn', '#campBtn', '#tray'].every((q) => off[1].includes(q))); ok('they are not shown at home', /\.ow-btn\{display:none/.test(css)); }
ok('its interface is home\'s turned inside out, pictures turned back', /body\.other \.hud:not\([^{]*\{filter:invert\(1\)\}/.test(css) && /body\.other :is\(#radarCv[^{]*\{filter:invert\(1\)\}/.test(css));
ok('no travel, ride, hook or key of home works there', /function teleport\([^)]*\) \{\n\s*if \(side\.busy\)/.test(main) && /function fireGrapple\(\) \{\n\s*if \(side\.busy\) return;/.test(main) && /if \(side\.busy\) \{ \/\/ on the other side/.test(main) && /onJump\(\) \{\n\s*if \(side\.busy\)/.test(main));
ok('the whole interface goes while a lens has you, and no hand moves you', /classList\.add\('cinema'/.test(read('src/other/passage.js')) && /const frozen = taken \|\|/.test(main) && /const onFoot = !\(taken \|\|/.test(main));
{ const src = readdirSync(new URL('../src/other/', import.meta.url)).map((f) => read('src/other/' + f)).join('\n'), imp = [...src.matchAll(/from '([^']+)'/g)].map((q) => q[1]); ok('nothing grows there, and no reef', !imp.some((q) => /grass|vegetation|treeModels|flora|Flora|seaModels|seaLife|swamp/.test(q)) && !/fern|coral|prickly|palm/i.test(imp.join())); }

/* ---------- the save, the net, the words ---------- */
ok('where you were over there is kept', JSON.stringify(cleanOther({ x: 12.345, z: -9, id: 'south' })) === '{"x":12.3,"z":-9,"id":"south"}');
ok('a save from before has none; one that makes no sense is home', [undefined, null, 5, {}, { x: 'a', z: 1 }, { x: 1, z: NaN }, { x: 3e4, z: 0 }].every((q) => cleanOther(q) === null));
{ const p = read('src/progress.js'); ok('the save has it only while you are there, and a new game none', /\.\.\.\(st\.other \? \{ other: st\.other \} : \{\}\)/.test(p) && /st\.other = null;/.test(p)); }
ok('its people are heard far from anywhere at home, within what the net carries', OFF > 3e5 && OFF + REACH < 1e6 && /OX = scene2 \? ox : 0/.test(read('src/net.js')) && /s\.wx \?\? s\.x/.test(read('src/net.js')));
ok('every lens of home leads there and back', LENSES.length === 5 && /lensOf\(P\.x, P\.z\)/.test(side));
{ const words = new Set(Object.values(NAMES).flat()); for (const f of ['src/other/side.js', 'src/other/passage.js', 'src/other/map.js']) for (const q of read(f).matchAll(/\btt\('((?:[^'\\]|\\.)+)'/g)) words.add(q[1]); for (const q of ['The Other Side', 'Sky lens', 'Travel to the sky lens?', 'You will leave this place and arrive before the silver lens.', 'Only the sky lens leads out of here', 'Echo', 'Call out']) words.add(q);
  const miss = [...words].filter((q) => !(q in ko)); ok('every word of it in Korean', miss.length === 0, miss.join(' | ')); ok('a name for every kind of place', ['basin', 'sea', 'shore', 'arch', 'spires', 'mount', 'dunes'].every((q) => NAMES[q].includes(nameOf(q, 4321, -987)))); }

console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
