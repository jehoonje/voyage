// Headless checks for the canyons of the other side, the whirls that throw you and the UFO (src/other/land.js canyonIn,
// fling.js, ufoFlight.js, ufo.js).   node tools/other-ufo-test.mjs
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {}, hidden: false }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { land, canyonsNear, canyonIn, canyonPieces, CANYON0, CANYON_CELL, canyonAt, gorgeAt, gorgeHalf, gorgePoint, placeKind, whirlsNear, shadeAt, REACH } = await import('../src/other/land.js');
const { createStand } = await import('../src/other/stand.js');
const { SMALL, SEG } = await import('../src/other/ground.js');
const { spireShape, archShape, stoneShape, sheet, SPIRES, ARCHES, STONES } = await import('../src/other/rocks.js');
const { createPhysics, RUN } = await import('../src/physics.js');
const { pickSpot, createFling, flown, FAR_MIN, SPIN, FLY, GRIP } = await import('../src/other/fling.js');
const { flyUfo, speedOf, UFO_LVL, UFO_TIMES, CLEAR, ROOF } = await import('../src/other/ufoFlight.js');
const { FLEET, LEAP } = await import('../src/other/side.js');
const { MD_RE } = await import('../src/net.js');
let n = 0, bad = 0; const ok = (w, c, x = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${w}${x !== '' ? '  ' + x : ''}`); }, read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
for (let v = 0; v < SPIRES; v++) sheet('spire', v, spireShape(v, 2)); for (let v = 0; v < ARCHES; v++) sheet('arch', v, archShape(v, 2)); for (let v = 0; v < STONES; v++) sheet('stone', v, stoneShape(v));
const stand = createStand(SMALL / SEG), S = {};
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/* ---------- the canyons ---------- */
const all = canyonsNear(0, 0, REACH);
ok('canyons here and there over the land, none crowding another', all.length >= 8 && all.length < 30 && all.every((a) => all.every((b) => a === b || Math.hypot(a.x - b.x, a.z - b.z) > a.r + b.r)), all.length);
ok('one of them within a walk of the lens', Math.hypot(CANYON0.x, CANYON0.z) < 2400 && Math.hypot(CANYON0.x, CANYON0.z) > CANYON0.r + 400);
{ let out = 0; for (let j = -6; j < 6; j++) for (let i = -6; i < 6; i++) { const c = canyonAt(i, j); if (c && (c.x - c.r * 1.26 < i * CANYON_CELL || c.x + c.r * 1.26 > (i + 1) * CANYON_CELL || c.z - c.r * 1.26 < j * CANYON_CELL || c.z + c.r * 1.26 > (j + 1) * CANYON_CELL)) out++; } ok('none reaches out of its cell (so who asks at a place finds it)', out === 0); }
{ let sheer = 0, deep = 0, wet = 0, k = 0, jump = 0; for (const c of all) for (let u = -0.75; u <= 0.75; u += 0.05) {
    const m = gorgeAt(c, u * c.r), w = gorgeHalf(c, u * c.r), a = gorgePoint(c, u * c.r, m), f = land(a.x, a.z, S).h; k++; if (f < -1) wet++;
    let top = f, steep = 0, was = f; for (let q = 0; q < w + 60; q += 1.5) { const p = gorgePoint(c, u * c.r, m + q), h = land(p.x, p.z, S).h; top = Math.max(top, h); steep = Math.max(steep, (h - was) / 1.5); was = h; } if (top - f > c.top * 0.7) deep++; if (steep > 3) sheer++; }
  ok('a gorge as deep as the tableland is high goes all the way through each', deep > k * 0.85, `${deep}/${k}`); ok('its walls are cliffs', sheer > k * 0.9, `${sheer}/${k}`); ok('with a stream along the floor', wet > k * 0.9, `${wet}/${k}`);
  for (const c of all) for (let a = 0; a < 40; a++) { const r = c.r * 1.26, x = c.x + Math.cos(a * 0.157) * r, z = c.z + Math.sin(a * 0.157) * r, q = Math.cos(a * 0.157) * 0.6, t = Math.sin(a * 0.157) * 0.6; jump = Math.max(jump, Math.abs(land(x + q, z + t, S).h - land(x - q, z - t, S).h)); } ok('the land comes up to them without a step', jump < 4, jump.toFixed(1) + ' m'); }
ok("the same rock as the rest of the place: its spires and its arches, all within it", all.every((c) => { const p = canyonPieces(c); return p.filter((q) => q.kind === 'arch').length === 4 && p.filter((q) => q.kind === 'spire').length > 20 && p.every((q) => canyonIn(q.x, q.z) === c && Number.isFinite(q.y)); }));
ok('no whirl turns in one', all.every((c) => whirlsNear(c.x, c.z, c.r, []).every((w) => canyonIn(w.x, w.z) !== c || w.great)));
ok('it is a place of its own, stream and all', placeKind(CANYON0.x, CANYON0.z) === 'canyon' && (() => { const p = gorgePoint(CANYON0, 0, gorgeAt(CANYON0, 0)); return land(p.x, p.z, S).h < -1.2 && placeKind(p.x, p.z) === 'canyon'; })());
{ let dark = 0, k = 0; for (let i = 0; i < 400; i++) { const c = CANYON0, u = (rnd() * 1.4 - 0.7) * c.r, p = gorgePoint(c, u, gorgeAt(c, u)); k++; if (shadeAt(p.x, p.z) > 6) dark++; } ok('some of its floor lies in shadow, some in the light; none out on the dunes', dark > k * 0.1 && dark < k * 0.95 && shadeAt(400, 700) === -1e3, `${dark}/${k}`); }
{ const ph = createPhysics(stand, { colliders: () => [] }, { plain: true }); ph.setCeilings((x, z, y) => stand.ceilingAt(x, z, y)); let in_ = 0, steps = 0, held = 0, runs = 0, c = CANYON0;
  for (const dt of [1 / 60, 1 / 20]) for (let k = 0; k < 60; k++) { const u = (rnd() * 1.6 - 0.8) * c.r, p = gorgePoint(c, u, gorgeAt(c, u)), a = rnd() * 6.28, P = { x: p.x, z: p.z, y: stand.groundAt(p.x, p.z, 0), vx: 0, vy: 0, vz: 0, grounded: true, swim: false, face: 0, pace: 1.6 * FLEET, jumpH: 2, leap: LEAP }; runs++; if (land(p.x, p.z, S).h < -1.2) P.y = -1.1;
    let hi = -1e9; for (let i = 0; i < 9 / dt; i++) { ph.step(P, dt, Math.cos(a), Math.sin(a), true); steps++; if (stand.groundAt(P.x, P.z, P.y) > P.y + 0.05 && !P.swim) in_++; hi = Math.max(hi, P.y); } if (hi < c.top * 0.6) held++; }
  ok('no one gets into its rock, and its walls hold who runs at them', in_ === 0 && held > runs * 0.85, `${steps} steps, ${in_} inside, ${held}/${runs} held`); }

/* ---------- the whirls ---------- */
{ let near = 1e9, far = 0, wetN = 0, inn = 0, ways = new Set(), out = 0; const from = [[0, 300], [9000, 2000], [-15500, 1000], [4000, -12000], [300, 1700]];
  for (const [x, z] of from) for (let k = 0; k < 40; k++) { const q = pickSpot(x, z, rnd), d = Math.hypot(q.x - x, q.z - z); near = Math.min(near, d); far = Math.max(far, d); if (land(q.x, q.z, S).h < 1) wetN++; if (Math.hypot(q.x, q.z) > REACH - 1000) out++; if (canyonIn(q.x, q.z)) inn++; ways.add(Math.floor(q.dir / (Math.PI / 4))); }
  ok('thrown five kilometres and more, from anywhere', near >= FAR_MIN && far < 9200, `${near.toFixed(0)} – ${far.toFixed(0)} m`); ok('any way at all', ways.size === 8); ok('onto dry open ground, in reach of the lens', wetN === 0 && out === 0 && inn === 0, `${wetN} ${out} ${inn}`); }
{ const w = { x: 10, z: 20, r: 24, spin: 1, y: 5 }, to = { x: 6000, z: 1000, y: 8, dir: Math.atan2(5990, 980) }, f = createFling(w, { x: 20, y: 5, z: 20 }, to, () => 6); let t = 0, last = f.state.turn, w1 = 0, w2 = 0, lo = 1e9, top = 0, jump = 0, px = 20, pz = 20, py = 5;
  while (f.state.phase !== 'done' && t < 30) { const was = { ...f.state }, s = f.step(1 / 60); t += 1 / 60; const dw = (s.turn - was.turn) * 60; if (s.phase === 'spin') { if (s.t < 0.5) w1 = dw; w2 = dw; lo = Math.min(lo, Math.hypot(s.x - w.x, s.z - w.z)); } if (s.phase === 'spin' || s.t < SPIN + 0.05) jump = Math.max(jump, Math.hypot(s.x - px, s.y - py, s.z - pz)); px = s.x; py = s.y; pz = s.z; top = Math.max(top, s.y); }
  ok('round and round first, faster and faster, drawn in', w2 > w1 * 3 && w2 > 14 && lo < 7 && f.state.turn > 12, `${w1.toFixed(1)} → ${w2.toFixed(1)} rad/s`); ok('then off in one go: no jump between', jump < 2.5, jump.toFixed(2) + ' m'); ok('high over the land, and down where the landing takes over', top > 400 && Math.hypot(f.state.x - f.end.x, f.state.z - f.end.z) < 1 && Math.abs(f.state.y - f.end.y) < 1 && Math.abs(t - SPIN - FLY) < 0.05, `${top.toFixed(0)} m, ${t.toFixed(1)} s`); }
ok('the way there only ever goes on', Array.from({ length: 50 }, (_, i) => flown((i + 1) / 50) - flown(i / 50)).every((d) => d >= 0) && flown(0) === 0 && flown(1) === 1);
{ const w = read('src/other/whirls.js'), t = read('src/other/thrown.js'); ok('the great one under the lens lets everyone by', /holds: \(x, z\) => found\.find\(\(w\) => !w\.great/.test(w) && GRIP > 0.3 && GRIP < 0.8); ok('and none takes you again at once', /calm = 5/.test(t) && /calm > 0\) return false/.test(t)); ok('the land there is made ready on the way', /d\.ground\.ahead\(to\.x, to\.z/.test(t)); }

/* ---------- the UFO ---------- */
ok('from Lv.30, at ten times the pace of the place', UFO_LVL === 30 && UFO_TIMES === 10 && speedOf(FLEET) === RUN * FLEET * 10, `${speedOf(FLEET)} m/s`);
{ const sea = () => 0, world = { groundAt: (x, z, y) => stand.groundAt(x, z, y), ceilingAt: (x, z, y) => stand.ceilingAt(x, z, y), sea }, top = speedOf(FLEET); let in_ = 0, wet = 0, steps = 0, fast = 0, stuck = 0, high = 0, runs = 0;
  for (const dt of [1 / 60, 1 / 20]) for (const [x, z] of [[-1980, -120], [-1000, -120], [-300, -200], [262, -100], [700, -900], [300, 1000], [0, 0], [-1400, -60]]) for (let k = 0; k < 10; k++) {
    const a = rnd() * 6.28, o = { x: x + rnd() * 60, z: z + rnd() * 60, y: 0, vx: 0, vy: 0, vz: 0 }; o.y = Math.max(stand.groundAt(o.x, o.z), 0) + CLEAR + rnd() * 20; const s0 = { ...o }; runs++;
    for (let i = 0; i < 8 / dt; i++) { const t = i * dt, up = Math.sin(t * 0.9 + k) > 0.2 ? 1 : -1; flyUfo(o, dt, { x: Math.cos(a + t * 0.2), z: Math.sin(a + t * 0.2), up: k < 5 ? up : -1 }, world, top); steps++; if (stand.groundAt(o.x, o.z, o.y) > o.y - 0.4) in_++; if (o.y < 0.9) wet++; high = Math.max(high, o.y); fast = Math.max(fast, Math.hypot(o.vx, o.vz)); }
    if (Math.hypot(o.x - s0.x, o.z - s0.z) < 20) stuck++; }
  ok('flown every way at everything, up and down, it is never in the rock or the ground', in_ === 0, `${runs} flights, ${steps} steps, ${in_} inside`); ok('nor in the sea', wet === 0); ok('it gets up to its speed and no more', fast > top * 0.97 && fast < top * 1.03, fast.toFixed(0) + ' m/s'); ok('and is not held fast by a wall', stuck < runs * 0.1, `${stuck}/${runs}`);
  const o = { x: 0, z: 400, y: 30, vx: 0, vy: 0, vz: 0 }; for (let i = 0; i < 60 * 40; i++) flyUfo(o, 1 / 60, { x: 0, z: 0, up: 1 }, world, top); ok('up to its ceiling', Math.abs(o.y - ROOF) < 1e-6); const y = o.y; for (let i = 0; i < 300; i++) flyUfo(o, 1 / 60, { x: 0, z: 0, up: 0 }, world, top); ok('left alone it hangs where it is', Math.abs(o.y - y) < 0.5 && Math.hypot(o.vx, o.vz) < 0.01); }
ok('others see you up on it', MD_RE.test('u') && MD_RE.test('s') && !MD_RE.test('x') && /k === 'u' \? \(side\.on \? side\.ufoGhost\(\) : null\)/.test(read('src/main.js')));
{ const side = read('src/other/side.js'), main = read('src/main.js'), veh = read('src/vehicles.js'), ufo = read('src/other/ufo.js');
  ok('the ride tray has it over there, and home\'s rides stay home', /get rides\(\) \{ return on \? rides : null; \}/.test(side) && /setAway\(\(\) => \(side\.on \? side\.rides : null\)\)/.test(main) && /if \(a\) return a\.items\(\);/.test(veh)); ok('not called below its level, nor from the water, nor under a roof', /d\.level\(\) < UFO_LVL/.test(ufo) && /P\.swim \|\| P\.dive/.test(ufo) && /ceilingAt\(P\.x, P\.z, P\.y\) < 1e6/.test(ufo));
  ok('a lens or a journey takes you off it', /begin\(\) \{ if \(ufo\) ufo\.drop\(\);/.test(side) && /ufo\.drop\(\); d\.leftGround\(\); P\.x = LANDING\.x;/.test(side)); ok('from it the map opens one cell at a time', /ufo\.riding \? 0 : undefined/.test(side) && /exploreOver\(px, pz, R = perks\.reveal/.test(read('src/progress.js'))); }
{ const { buildUfo, hullAt } = await import('../src/other/ufo.js'), g = buildUfo().g; g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g), s = b.getSize(new THREE.Vector3()); ok('two cones grown together at the waist, longer than wide', hullAt(0) < hullAt(0.84) * 0.8 && hullAt(1.68) < hullAt(0.84) * 0.7 && s.z > s.x * 2 && s.z < 4, `${s.z.toFixed(1)} × ${s.x.toFixed(1)} m`); }
console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
