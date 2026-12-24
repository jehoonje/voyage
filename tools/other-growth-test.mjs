// Headless checks for what grows on the other side (src/other/growth.js, mushrooms.js, crystals.js, growthView.js) and the
// water the UFO tears up (spray.js).   node tools/other-growth-test.mjs
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {}, hidden: false }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { GROVES, BEDS, TALL, CAPS, CLUSTERS, grovesNear, giantsOf, growingIn, groveK, bedsNear, crystalsOf, tuftsIn, placeOf, groveAt } = await import('../src/other/growth.js');
const { land, canyonIn, canyonsNear, whirlsNear, massifsNear, LANDING, BASIN_R, REACH } = await import('../src/other/land.js');
const { createStand, SHEETS } = await import('../src/other/stand.js');
const { SMALL, SEG } = await import('../src/other/ground.js');
const { spireShape, archShape, stoneShape, sheet, SPIRES, ARCHES, STONES } = await import('../src/other/rocks.js');
const { growthSheets } = await import('../src/other/growthView.js');
const { shroomShape, tuftShape } = await import('../src/other/mushrooms.js');
const { clusterShape } = await import('../src/other/crystals.js');
const { createPhysics } = await import('../src/physics.js');
const { flyUfo, speedOf, CLEAR } = await import('../src/other/ufoFlight.js');
const { FLEET, LEAP, NAMES } = await import('../src/other/side.js');
const { pickSpot } = await import('../src/other/fling.js');
let n = 0, bad = 0; const ok = (w, c, x = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${w}${x !== '' ? '  ' + x : ''}`); }, read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
for (let v = 0; v < SPIRES; v++) sheet('spire', v, spireShape(v, 2)); for (let v = 0; v < ARCHES; v++) sheet('arch', v, archShape(v, 2)); for (let v = 0; v < STONES; v++) sheet('stone', v, stoneShape(v)); growthSheets();
const stand = createStand(SMALL / SEG), S = {}; let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/* ---------- where ---------- */
const all = grovesNear(0, 0, REACH), giants = all.flatMap(giantsOf);
ok('groves here and there over all the land', all.length > 90 && all.length < 420, all.length); ok('one is never far from the lens', GROVES.every((g) => Math.hypot(g.x, g.z) < 420 && Math.hypot(g.x, g.z) - g.r > BASIN_R));
ok('each has its great ones: fifty times as tall as a person, and more', all.every((g) => giantsOf(g).length >= 2) && giants.every((q) => q.h >= TALL[0] && q.h <= TALL[1]) && TALL[0] / 1.25 > 48, `${giants.length}, ${Math.min(...giants.map((q) => q.h)).toFixed(0)} – ${Math.max(...giants.map((q) => q.h)).toFixed(0)} m`);
{ const near = grovesNear(0, 0, 6000), k = near.map(growingIn); ok('and round their feet the lesser ones, down to knee height, and crystals', k.every((l) => l.filter((q) => q.kind === 'shroom' && q.h < 60).length > 25 && l.some((q) => q.kind === 'shroom' && q.h < 2.5)) && k.filter((l) => l.some((q) => q.kind === 'crystal')).length > k.length * 0.9);
  ok('some amber, most mint', (() => { const l = k.flat().filter((q) => q.kind === 'shroom'), w = l.filter((q) => q.tint > 0.6).length / l.length; return w > 0.1 && w < 0.6; })());
  let wet = 0, bowl = 0, up = 0; for (const q of k.flat()) { land(q.x, q.z, S); if (S.h < 0.5) wet++; if (q.y > S.h + 0.05) up++; for (const w of whirlsNear(q.x, q.z, 60, [])) if (!w.great && Math.hypot(w.x - q.x, w.z - q.z) < w.r) bowl++; } ok('all of it stands on dry ground, foot in it, none in a whirl', wet === 0 && up === 0 && bowl === 0, `${wet} ${up} ${bowl}`);
  ok('none in a canyon', near.every((g) => !canyonsNear(g.x, g.z, g.r, [])[0])); }
{ const clash = all.slice(0, 60).some((g) => { const l = giantsOf(g); return l.some((a, i) => l.some((b, j) => j > i && Math.hypot(a.x - b.x, a.z - b.z) < 18)); }); ok('no two great ones out of one spot', !clash); }
const beds = bedsNear(0, 0, REACH); ok('crystal in many places', beds.length > 700, beds.length); ok('some of the beds great, higher than a house', beds.filter((b) => b.big).length > 150 && beds.some((b) => b.tall > 15));
{ const near = bedsNear(0, 0, 7000), l = near.flatMap(crystalsOf); let up = 0, sea = 0, gorge = 0; for (const q of l) { land(q.x, q.z, S); if (q.y > S.h + 0.05) up++; if (S.h < -2) sea++; if (canyonIn(q.x, q.z)) gorge++; } ok('every cluster rooted in the ground; some in the sea, some down in the canyons', up === 0 && sea > 5 && gorge > 5, `${l.length}: ${sea} in the sea, ${gorge} in canyons`); }
ok('where one lands is kept clear, and the lens', [...BEDS.flatMap(crystalsOf), ...GROVES.flatMap(growingIn)].every((q) => Math.hypot(q.x - LANDING.x, q.z - LANDING.z) > 14 + (q.s || 0) * 0.5 && Math.hypot(q.x, q.z) > BASIN_R));
ok('the same for everyone', JSON.stringify(groveAt(3, 2)) === JSON.stringify(groveAt(3, 2)) && /hash2/.test(read('src/other/growth.js')) && !/Math\.random/.test(read('src/other/growth.js')));
{ const g = GROVES[0]; let c = 0; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) c += tuftsIn(Math.floor(g.x / 12) + i, Math.floor(g.z / 12) + j).length; ok('small shining plants under them, none out on the bare sand', c > 200 && tuftsIn(Math.floor(700 / 12), Math.floor(-400 / 12)).length + tuftsIn(Math.floor(-820 / 12), Math.floor(260 / 12)).length === 0, c); }
ok('places of their own', placeOf(GROVES[0].x, GROVES[0].z) === 'grove' && beds.some((b) => b.big && placeOf(b.x, b.z) === 'crystal') && placeOf(0, 100) === 'basin' && NAMES.grove.length > 1 && NAMES.crystal.length > 1);
{ let hit = 0; for (let k = 0; k < 60; k++) { const q = pickSpot(0, 300, rnd, (x, z) => stand.groundAt(x, z) < stand.drawn(x, z) + 0.6); if (stand.groundAt(q.x, q.z) > stand.drawn(q.x, q.z) + 0.6) hit++; } ok('no whirl throws you into one', hit === 0); }

/* ---------- how they are shaped ---------- */
{ let good = true, tris = []; for (let v = 0; v < CAPS; v++) for (let f = 0; f < 3; f++) { const g = shroomShape(v, f); g.computeBoundingBox(); const b = g.boundingBox; tris.push(g.index.count / 3); if (b.max.y < 0.97 || b.max.y > 1.06 || b.min.y < -0.08 || g.attributes.normal.array.some(Number.isNaN) || g.attributes.position.array.some(Number.isNaN)) good = false; } ok('a mushroom: 1 tall, sound in all three finenesses', good); ok('light enough: the fine one, the middling, the rough', tris[2] < 13000 && tris[1] < 2600 && tris[0] < 400, tris.slice(0, 3).join(', ')); }
{ const g = shroomShape(0, 2), p = g.attributes.position, a = g.attributes.aP, nm = g.attributes.normal; let up = 0, dn = 0, u = 0, d = 0; for (let i = 0; i < p.count; i++) { const k = a.getX(i); if (k === 1 && a.getZ(i) < 0.9) { u++; if (nm.getY(i) > 0) up++; } if (k === 2 && a.getZ(i) < 0.9) { d++; if (nm.getY(i) < 0) dn++; } } ok('its cap faces the sky, its gills the ground', up === u && dn > d * 0.98, `${up}/${u} ${dn}/${d}`); }
{ let out = 0, k = 0, co = 0, ck = 0; for (let v = 0; v < CAPS; v++) { const g = shroomShape(v, 2), p = g.attributes.position, a = g.attributes.aP, nm = g.attributes.normal, rows = new Map(); for (let i = 0; i < p.count; i++) if (a.getX(i) === 0 || a.getX(i) === 3) { const key = a.getX(i) + ':' + a.getW(i) + ':' + (a.getX(i) ? Math.floor(i / 6) : a.getZ(i).toFixed(4)); if (!rows.has(key)) rows.set(key, []); rows.get(key).push(i); }
  for (const [key, l] of rows) { if (key[0] === '0' && a.getZ(l[0]) < 0.02) continue; let cx = 0, cz = 0; for (const i of l) { cx += p.getX(i) / l.length; cz += p.getZ(i) / l.length; } for (const i of l) { const d = (p.getX(i) - cx) * nm.getX(i) + (p.getZ(i) - cz) * nm.getZ(i); if (key[0] === '0') { k++; if (d > 0) out++; } else if (Math.abs(d) > 1e-5) { ck++; if (d > 0) co++; } } } }
  ok('its stalk and its cords face outward', out > k * 0.97 && co > ck * 0.8, `${out}/${k} ${co}/${ck}`); }
ok('crystals: six-sided, a dozen and more to a cluster', Array.from({ length: CLUSTERS }, (_, v) => clusterShape(v, 1).attributes.position.count / 3).every((t) => t >= 13 * 18 && t < 420)); { let out = 0, k = 0; for (let v = 0; v < CLUSTERS; v++) { const g = clusterShape(v, 1), p = g.attributes.position, nm = g.attributes.normal, T = 18 * 3, a = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3(); for (let o = 0; o < p.count; o += T) { c.set(0, 0, 0); for (let i = 0; i < T; i++) c.add(a.fromBufferAttribute(p, o + i)); c.divideScalar(T); for (let i = 0; i < T; i += 3) { q.set(0, 0, 0); for (let j = 0; j < 3; j++) q.add(a.fromBufferAttribute(p, o + i + j)); q.divideScalar(3).sub(c); a.fromBufferAttribute(nm, o + i); k++; if (a.dot(q) > 0) out++; } } } ok('their faces outward', out === k, `${out}/${k}`); }
ok('and the plants', [0, 1].every((v) => tuftShape(v).index.count / 3 < 300));

/* ---------- walking and flying among them ---------- */
{ const q = giantsOf(GROVES[0])[0], top = stand.groundAt(q.x, q.z), c = Math.cos(q.yaw), s = Math.sin(q.yaw); ok('its cap can be stood on', top > q.y + q.h * 0.85, `${(top - q.y).toFixed(0)} of ${q.h.toFixed(0)} m`);
  let beneath = 0, roof = 0, k = 0; for (let a = 0; a < 40; a++) { const x = q.x + Math.cos(a * 0.157) * q.w * 0.42, z = q.z + Math.sin(a * 0.157) * q.w * 0.42, y = stand.drawn(x, z); k++; if (stand.groundAt(x, z, y) < y + 8) beneath++; if (stand.ceilingAt(x, z, y) < 1e6) roof++; } ok('and walked under', beneath > k * 0.9 && roof > k * 0.6, `${beneath}, ${roof} of ${k}`);
  ok('its stalk stops you', stand.groundAt(q.x, q.z, land(q.x, q.z, S).h) > q.y + q.h * 0.4 || stand.inside(q.x, land(q.x, q.z, S).h + 1.4, q.z)); }
{ const ph = createPhysics(stand, { colliders: () => [] }, { plain: true }); ph.setCeilings((x, z, y) => stand.ceilingAt(x, z, y)); let in_ = 0, steps = 0;
  const spots = [...GROVES.map((g) => [g.x, g.z, g.r]), ...BEDS.map((b) => [b.x, b.z, b.r + 6])];
  for (const dt of [1 / 60, 1 / 20]) for (const [gx, gz, r] of spots) for (let k = 0; k < 14; k++) { const a = rnd() * 6.283, b = rnd() * 6.283, P = { x: gx + Math.cos(a) * r * 0.9, z: gz + Math.sin(a) * r * 0.9, vx: 0, vy: 0, vz: 0, grounded: true, swim: false, face: 0, pace: 1.6 * FLEET, jumpH: 2 * LEAP, leap: LEAP }; P.y = stand.groundAt(P.x, P.z, land(P.x, P.z, S).h + 0.5); if (P.y > land(P.x, P.z, S).h + 2) continue;
    for (let i = 0; i < 9 / dt; i++) { if (i % 90 === 40) { P.jumping = true; } ph.step(P, dt, -Math.cos(a + Math.sin(i * dt) * 0.5) * 1, -Math.sin(a + Math.sin(i * dt + b) * 0.5), true); steps++; if (!P.swim && stand.groundAt(P.x, P.z, P.y) > P.y + 0.06) in_++; } }
  ok('no one walks into a stalk or a crystal', in_ < steps * 0.0005, `${in_} of ${steps}`); }
{ const world = { groundAt: (x, z, y) => stand.groundAt(x, z, y), ceilingAt: (x, z, y) => stand.ceilingAt(x, z, y), sea: () => 0 }; let in_ = 0, steps = 0, through = 0, runs = 0;
  for (const dt of [1 / 60, 1 / 20]) for (const g of GROVES) for (let k = 0; k < 24; k++) { const a = rnd() * 6.283, o = { x: g.x + Math.cos(a) * 320, z: g.z + Math.sin(a) * 320, vx: 0, vy: 0, vz: 0 }, off = (rnd() - 0.5) * 0.5; o.y = Math.max(0, stand.groundAt(o.x, o.z)) + CLEAR + rnd() * 90; runs++; let near = false;
    for (let i = 0; i < 5 / dt; i++) { flyUfo(o, dt, { x: -Math.cos(a + off), z: -Math.sin(a + off), up: k % 3 ? 0 : Math.sin(i * dt * 2) }, world, speedOf(FLEET)); steps++; if (stand.groundAt(o.x, o.z, o.y) > o.y - 0.3) in_++; near = near || Math.hypot(o.x - g.x, o.z - g.z) < g.r * 0.6; } if (near && Math.cos(a) * (o.x - g.x) + Math.sin(a) * (o.z - g.z) < -g.r) through++; }
  ok('the UFO flies in under the caps and out again, never through a stalk', in_ === 0 && through > runs * 0.5, `${in_} inside of ${steps}; ${through}/${runs} through`); }

/* ---------- the great dunes ---------- */
{ const { highsNear, highDune, HIGH0 } = await import('../src/other/land.js'), l = highsNear(0, 0, REACH); ok('great dunes here and there', l.length > 20 && l.length < 130 && Math.hypot(HIGH0.x, HIGH0.z) < 1500, l.length); let steep = 0, top = 0, k = 0, soft = 0, lens = 0; const Q = {};
  for (const q of l.slice(0, 14)) for (let i = 0; i < 900; i++) { const x = q.x + (rnd() * 2 - 1) * q.r, z = q.z + (rnd() * 2 - 1) * q.r, y = highDune(x, z); top = Math.max(top, y); if (y < 8) continue; k++; const g = Math.hypot(highDune(x + 2, z) - highDune(x - 2, z), highDune(x, z + 2) - highDune(x, z - 2)) / 4; if (g > 0.6) steep++; land(x, z, Q); if (Q.rock > 0.3) soft++; } for (let a = 0; a < 60; a++) lens = Math.max(lens, highDune(Math.cos(a) * 500, Math.sin(a) * 500));
  ok('as high as towers, and of sand all over: no slope of theirs so steep it would be rock', top > 70 && steep < k * 0.03, `${top.toFixed(0)} m, ${steep}/${k} steep`); ok('none about the lens', lens === 0); void soft; }

/* ---------- the spray ---------- */
{ const { createSpray, HIGHEST, SPRAY_SHADERS } = await import('../src/other/spray.js'), scene = new THREE.Scene(), s = createSpray(scene), g = s.group.children; let loud = 0, x = 0;
  for (let i = 0; i < 120; i++) loud = s.update(1 / 60, true, 300, 1.5, 1000, 0, 0, 0, 0, 20); const still = s.group.children.filter((m) => m.visible).length; ok('standing over the water it beats it down: foam, a curtain round it, drops', loud > 0.2 && still >= 3, loud.toFixed(2));
  for (let i = 0; i < 120; i++) { x += 192 / 60; loud = s.update(1 / 60, true, 300 + x, 1.5, 1000, 192, 0, 0.67, 0, 20); } const path = g[0].material.uniforms.uPath.value; ok('at speed two walls of it, along the way it came, and a lane behind', loud > 0.9 && g[0].visible && g[2].visible && path[0].x > path[14].x + 60 && Math.abs(path[14].y - 1000) < 1, `${(path[0].x - path[14].x).toFixed(0)} m`);
  for (let i = 0; i < 120; i++) loud = s.update(1 / 60, true, 300 + x, 40, 1000, 192, 0, 0.67, HIGHEST + 5, 20); ok('up in the air it lets the water be', loud < 0.02 && !g[0].visible); for (let i = 0; i < 400; i++) s.update(1 / 60, false); ok('and then nothing of it is drawn', !s.living);
  const N = Object.values(SPRAY_SHADERS).flat().join('\n'); ok('no plain round puffs: textured foam, torn rims, drops stretched along their way', /uFoam/.test(N) && /uVel/.test(N) && !/d\.fx\.splash\(P\.x, 0\.1/.test(read('src/other/ufo.js'))); s.dispose(); }
ok('the UFO and its water are made ready on the way over', /ufo\.ready\(\)/.test(read('src/other/side.js')) && /ready\(\) \{ if \(d\.level\(\) < UFO_LVL\) return;/.test(read('src/other/ufo.js')));
ok('drawn from far off, fine only near', /FAR = touch \? 5600/.test(read('src/other/growthView.js')) && SHEETS.shroom.length === CAPS && SHEETS.crystal.length === CLUSTERS);
ok('on the map, too', /grown\(g, 'grove'/.test(read('src/other/map.js')) && /grown\(g, 'crystal'/.test(read('src/other/map.js'))); void massifsNear; void groveK;
console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
