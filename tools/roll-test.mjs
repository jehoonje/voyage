// The rolled land (src/roll/): the land that curls up into a tube, ahead and behind as one goes down its road: the same place again after C metres, its heights on
// one sheet that the shader draws and the feet stand on; the way in at the end of the autumn walk and the same way out;
// a body that walks right round it, over the ridge and through the lakes' shores, always on the ground; its trees; its words.
//   node tools/roll-test.mjs
import { readFileSync, statSync } from 'fs';
import * as THREE from 'three';
import * as L from '../src/roll/land.js';
import { gate, byGate, fromGate, seen, seenFrom, crosses, through, inward, outward, homeRoad, HALF, LIP } from '../src/roll/gate.js';
import { createPhysics, RUN, SWIM_Y } from '../src/physics.js';
import { sample } from '../src/world.js';
import { walkOf, WALK_CELL } from '../src/walks.js';
import ko from '../src/i18n/ko.js';
globalThis.addEventListener ??= () => {}; globalThis.matchMedia ??= () => ({ matches: false }); globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const B = await import('../src/roll/bend.js');
let n = 0, bad = 0; const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + info : ''}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), size = (f) => statSync(new URL('../' + f, import.meta.url)).size;

/* ---------- the land ---------- */
{ let k = 0; const t = performance.now(); while (!L.bake(6)) k++; ok('its heights are worked out a little at a time', k > 5, `${k} pieces, ${(performance.now() - t).toFixed(0)} ms`); }
{ let worst = 0, steep = 0; for (let j = 0; j < L.NZ; j++) for (let i = 0; i < L.NU; i++) { const d = Math.abs(L.SHEET.h[j * L.NU + ((i + 1) % L.NU)] - L.SHEET.h[j * L.NU + i]) / L.STEP; if (i === L.NU - 1) worst = Math.max(worst, d); else steep = Math.max(steep, d); }
  ok('it comes round to itself without a step', worst <= steep, worst.toFixed(2)); ok('nowhere too steep to walk', steep < 1.15, steep.toFixed(2)); }
ok('the same place a whole way round', [0, 13.7, 400, 1535.9].every((u) => [0, 330, 700, 1500].every((z) => Math.abs(L.height(u, z) - L.height(u + L.C, z)) < 1e-6 && Math.abs(L.drawn(u, z) - L.drawn(u - L.C, z)) < 1e-6)));
ok('what the feet stand on is what the corners say', [0, 5, 77, 300].every((i) => [10, 200, 600].every((j) => Math.abs(L.drawn(i * L.STEP, L.Z0 + j * L.STEP) - L.SHEET.h[j * L.NU + i]) < 1e-4)));
{ let wet = 0; for (const l of L.LAKES) if (L.drawn(l.u, l.z) < -4) wet++; ok('every lake is deep enough to swim in', wet === L.LAKES.length, wet); }
{ let dry = 0, all = 0; for (let j = 0; j < L.NZ; j += 3) for (let i = 0; i < L.NU; i += 3) { const u = i * L.STEP, z = L.Z0 + j * L.STEP; if (L.lakeAt(u, z) < -0.2) { all++; if (L.SHEET.h[j * L.NU + i] > 0.5) dry++; } } ok('and no water but in them', dry === all, `${dry} of ${all}`); }
ok('the ridge winds: its crest is under one a turn further in at the same place round', [0, 1, 2, 3].every((k) => Math.abs(L.coilAt(100, L.COIL_Z + (L.COIL * 100) / L.C + k * L.COIL)) < 10));

/* ---------- the road: home's own avenue, and right round ---------- */
{ const w = walkOf(Math.floor(-762 / WALK_CELL), Math.floor(2166 / WALK_CELL)); let off = 0, high = 0; for (let u = -18; u <= 165; u += 3) { const h = homeRoad(u); off = Math.max(off, Math.abs(L.ROAD - h.side - L.roadZ(u))); high = Math.max(high, Math.abs(h.h - homeRoad(0).h - (L.roadY(u) - L.roadY(0)))); }
  ok('the road one comes to lies as the avenue at home does, bends, rise and fall', off < 0.05 && high < 0.06, `${off.toFixed(3)} m, ${high.toFixed(3)} m`);
  const mine = w.trees.filter((t) => { const q = byGate(t.x, t.z); return q.on > 4 && q.on < 150 && Math.abs(q.side - homeRoad(q.on).side) < 14; }); let far = 0, close = 0; for (const t of mine) { const q = byGate(t.x, t.z); const m = Math.min(...L.avenue().map((a) => (a.kind === L.KINDS.indexOf(t.kind) ? Math.hypot(a.u - q.on, L.ROAD - q.side - a.z) : 99))); far = Math.max(far, m); if (q.on < 80) close = Math.max(close, m); }
  ok('and every tree of it stands there again', mine.length > 70 && close < 0.7 && far < 2.2, `${mine.length} trees, ${close.toFixed(2)} m off at most close by, ${far.toFixed(2)} far down it`);
  let step = 0, low = 9, up = 0; for (let u = 0; u < L.C; u += 2) { step = Math.max(step, Math.abs(L.roadZ(u + 2) - L.roadZ(u)) / 2); low = Math.min(low, L.drawn(u, L.roadZ(u))); up = Math.max(up, Math.abs(L.drawn(u + 2, L.roadZ(u + 2)) - L.drawn(u, L.roadZ(u))) / 2); }
  ok('it goes right round and meets itself, dry and gentle', step < 0.45 && low > 3 && up < 0.35 && Math.abs(L.roadZ(0) - L.roadZ(L.C)) < 1e-6, `turns ${step.toFixed(2)}, climbs ${up.toFixed(2)}, ${low.toFixed(1)} m at its lowest`);
  ok('no cloud stands on it', (await import('../src/roll/cloudsView.js')).CLOUDS.every(([, z, high, size]) => Math.abs(z - L.ROAD) > size * 0.75 + 12 || high > 60));
  ok('leaves lie down the road and straw along it', L.litterAt(400, L.roadZ(400)) > 0.5 && L.pathAt(400, L.roadZ(400)) === 1 && L.pathAt(400, L.roadZ(400) + 8) === 0 && L.avenueAt(400, L.roadZ(400) + 10) === 1 && L.avenueAt(400, L.ROAD + 80) === 0); }

/* ---------- the bend ---------- */
{ const v = new THREE.Vector3(), w = new THREE.Vector3(), f = {}; B.setBend(50, 1 / L.R);
  B.rolled(50, 3, 0, v); ok('whoever walks stands where they stand', v.distanceTo(new THREE.Vector3(50, 3, 0)) < 1e-6);
  B.rolled(50 + L.C / 2, 0, 0, v); B.rolled(50 - L.C / 2, 0, 0, w); ok('what lies ahead and what lies behind meet straight overhead', v.distanceTo(w) < 1e-3 && Math.abs(v.y - 2 * L.R) < 1e-3, v.y.toFixed(1) + ' m up');
  let e = 0; for (const [x, y] of [[60, 4], [300, 20], [-500, 2], [700, 9]]) { B.rolled(x, y, 0, v); B.unrolled(v.x, v.y, f); e = Math.max(e, Math.hypot(L.near(f.x - x), f.y - y)); } ok('and back from where it is drawn to where it lies', e < 1e-3, e);
  B.setBend(50, 1e-7); B.rolled(350, 8, 5, v); ok('unbent, it lies flat', v.distanceTo(new THREE.Vector3(350, 8, 5)) < 0.02); }

/* ---------- the way over ---------- */
{ const g = gate(), eye = (on, side, up = 3) => { const p = fromGate(on, side); return seenFrom(p.x, g.y + up, p.z); };
  ok('the hidden way stands on the metasequoia avenue, 22 m short of its end', Math.abs(Math.hypot(g.x - g.end.x, g.z - g.end.z) - 21.6) < 1 && Math.abs(g.end.x + 1103) < 2 && Math.abs(g.end.z - 2012) < 2, `${g.x.toFixed(0)}, ${g.z.toFixed(0)}`);
  ok('dry ground before it and beyond', [-20, -10, 0, 10, 30].every((d) => { const p = fromGate(d, 0); return sample(p.x, p.z).h > 1; }));
  const q = fromGate(-20, 4), r = byGate(q.x, q.z); ok('its own measure, there and back', Math.abs(r.on + 20) < 1e-6 && Math.abs(r.side - 4) < 1e-6);
  ok('seen whole from the end of the walk, looking back', [-10, -18, -26, -34].every((d) => eye(d, 0) > 0.98));
  ok('not at all by one coming down the avenue, nor from its far side', [1, 5, 20, 60, 200].every((d) => [-6, 0, 6].every((s) => eye(d, s) === 0)));
  ok('nor from out among the trees at the side', [-8, -14, -20, -26, -34].every((d) => { const s = 4.6 + 0.36 * -d; return eye(d, s) === 0 && eye(d, -s) === 0; }) && eye(-24, 9) === 0 && eye(-24, -9) === 0);
  ok('close to it, seen from anywhere across the path', [-5.4, -3, 0, 3, 5.4].every((s) => eye(-9.5, s) > 0.9));
  { const l = walkOf(Math.floor(-762 / WALK_CELL), Math.floor(2166 / WALK_CELL)).trees.map((t) => byGate(t.x, t.z)).filter((q) => Math.abs(q.on) < 1 && Math.abs(q.side) < 9); ok('it fills the path between two trees that stand face to face', l.length === 2 && l[0].side * l[1].side < 0 && l.every((q) => Math.abs(Math.abs(q.side) - HALF.w) < 0.7), l.map((q) => q.side.toFixed(1)).join(', ')); }
  ok('nor from far off, or from high in the air', eye(-70, 0) === 0 && eye(-20, 0, 40) === 0);
  let worst = 0; for (let d = -70; d < 5; d += 0.1) worst = Math.max(worst, Math.abs(eye(d, 1) - eye(d + 0.1, 1))); ok('it comes and goes softly', worst < 0.07, worst.toFixed(3));
  const go = (a, b, s = 0) => { const p = fromGate(a, s), o = fromGate(b, s); return crosses(p.x, p.z, o.x, o.z, g.y); };
  ok('one goes in from its own side only', go(-1.2, -0.7) && !go(0.5, -1.2) && !go(3, 0) && !go(-9, -8)); ok('and anywhere across the path, not past the trees', [-5.5, -3, 0, 3, 5.5].every((s) => go(-1.2, -0.7, s)) && !go(-1.2, -0.7, HALF.w) && !go(-1.2, -0.7, -HALF.w));
  ok('in there it is gone through from the road beyond it, and not from standing in it', through(1.2, 0.7, 0, 0) && !through(-1.2, 0.7, 0, 0) && !through(-3, -3.2, 0, 0) && seen(12, 0, 3) > 0.98);
  ok('one goes on the way one was going', Math.abs(inward(g.a) - Math.PI / 2) < 1e-9 && Math.abs(outward(inward(1.2)) - 1.2) < 1e-9); }
/* ---------- the clouds and the water ---------- */
{ const V = await import('../src/roll/cloudsView.js'), W = await import('../src/roll/lakes.js'), { gunzipSync } = await import('node:zlib'), p = V.tiles(), all = p.at.flat();
  ok('each cloud has a place in the sheet for its picture, none over another', all.length === V.CLOUDS.length && p.h <= 2048 && all.every((a, i) => a.x >= 0 && a.x + a.s <= p.w && a.y + a.s <= p.h && all.every((b, j) => i === j || a.x + a.s <= b.x || b.x + b.s <= a.x || a.y + a.s <= b.y || b.y + b.s <= a.y)), `${p.w} × ${p.h}`);
  const b = gunzipSync(readFileSync(new URL('../public/assets/roll-clouds.bin', import.meta.url))); let o = 0, n = 0, good = true; while (o + 64 <= b.length) { const d = [0, 1, 2, 3, 4, 5].map((i) => b.readUInt32LE(o + i * 4)), f = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => b.readFloatLE(o + 24 + i * 4)); o += 64; const v = d[0] * d[1] * d[2]; let inn = 0; for (let i = 0; i < v; i += 7) if (b[o + i] < 128) inn++; if (inn / (v / 7) < 0.08 || inn / (v / 7) > 0.6 || !(f[9] > 0.4 && f[9] < 1.4) || !(f[3] > f[0])) good = false; o += v + d[3] * d[4] * d[5] * 4; o += (4 - (o % 4)) % 4; n++; }
  ok('its file holds three volumes of vapour', n === 3 && o === b.length && good); { const src = read('src/roll/cloudsView.js'), march = src.slice(src.indexOf('const WF'), src.indexOf('/* ---------- its square')), square = src.slice(src.indexOf('const F = '), src.indexOf('export function createClouds'));
    ok('a cloud\'s picture is made anew before it is off by half a pixel, and not at all by one who stands', V.SLIP <= 0.5 && V.WORK <= 262144 / 2 && /if \(order\[0\]\.off < SLIP\) return;/.test(src));
    ok('nothing in it hangs on the hour, or on where in the sheet it lies: it would crawl over the cloud', !/uT\b|uTime|gl_FragCoord\.xy, vec2|fract\(52/.test(march) && (march.match(/gl_FragCoord/g) || []).length === 1 && !/uAirNoise|n3\(/.test(square)); }
  const { WATER_SHADERS } = await import('../src/sky.js'), m = W.lakeMaterial({ uAirNoise: {} }, {}, 'H', 'B', 'L').mat; ok('the lakes are home\'s own water: its ripples, how it mirrors, how clear it is', 'ROLLED' in m.defines && ['g *= .75 + uRain * .5;', 'float fres = .02 + .98 * pow(1. - ndv', 'mix(.4, .95, fres) * smoothstep(-.02, .35, vDeep)', 'vec3 skyBack(vec3 r)'].every((q) => m.fragmentShader.includes(q)) && !/ROLLED_WATER|rolled_water/.test(WATER_SHADERS.frag()));
  let shelf = 0, deep = 0; for (const l of L.LAKES) { for (let q = 0; q < 1; q += 0.01) { const h = L.height(l.u + Math.cos(l.turn) * l.a * q, l.z + Math.sin(l.turn) * l.a * q); if (h < -0.1 && h > -2) shelf++; if (h < -4) deep++; } } ok('a clear shelf to wade and see the bottom of, then the deep', shelf > 40 && deep > 40, `${shelf}, ${deep}`); }

/* ---------- the way out, and staying in ---------- */
{ const M = await import('../src/roll/map.js'), E = M, K = await import('../src/roll/kept.js'), F = await import('../src/flash.js'), side = read('src/roll/side.js') + read('src/roll/autumn.js'), css = read('src/style.css'), view = read('src/roll/map.js');
  ok('how far the way out is, the short way round', E.away(300) === 300 && E.away(-300) === 300 && E.away(L.C - 52) === 50 && E.away(3 * L.C + 700) === 700 && E.away(1) === 5);
  const P = { x: 700, z: 906, face: 0 }, m = M.createRollMap({ P, tt: (s) => s }); let round = 0; for (let i = -200; i < 200; i++) if (m.lit(i, 50)) round++; ok('its map shows it once round, whole from the start', m.whole && round === L.C / 16 && !m.lit(44, 2) && !m.lit(44, 200) && m.colour(5, 50) === m.colour(5 + L.C / 16, 50));
  ok('nothing on it pulses, and the way out is on the map alone: no arrow, no distance and no light in the land', !/Date\.now|performance\.now|uTime|animation/.test(view) && !/rollWay/.test(css) && !/exitView|pointAt|fk-spot/.test(side));
  ok('it leads out from either side', /through\(a, b, s, y\) \|\| through\(-a, -b, s, y\)/.test(side));
  // shut and opened again
  const store = () => { const q = new Map(); return { getItem: (k) => q.get(k) ?? null, setItem: (k, v) => q.set(k, v), removeItem: (k) => q.delete(k) }; }; globalThis.localStorage = store(); globalThis.sessionStorage = store(); globalThis.location = { search: '?a' };
  const at = { x: 611.5, z: 900, face: 1, yaw: 2, pitch: 0.1, dist: 9, base: { x: -1090, z: 2030 } }; K.keepIn(at); const b = K.keptIn(-1090.4, 2030.3);
  ok('shut in there, one is put back just so, still curled up', !!b && b.x === 611.5 && b.base.x === -1090); ok('not if one has gone on from elsewhere since', K.keptIn(200, 90, false) !== null && (sessionStorage.removeItem('echo-roll'), K.keptIn(200, 90, false) === null));
  K.keepIn(at); ok('a link to a place goes there, but a page read again stays in', K.keptIn(5, 5, true) !== null && (location.search = '?b', K.keptIn(5, 5, true) === null)); K.forget(); ok('gone out, nothing is kept', K.keptIn(-1090, 2030) === null); delete globalThis.location;
  // nothing about it ever lies flat
  const idx = read('src/roll/index.js'); ok('it is curled up all the way from the first moment in, and never lies down: only going out puts one home', /bend\(x\) \{ setBend\(x, 1 \/ R\); \}/.test(idx) && (idx + side).match(/setBend\(/g).length === 1 && !/curlAt|lerp/.test(side + idx) && (side.match(/goOut\(\)/g) || []).length === 2);
  ok('and no button leads out of it', /body\.roll :is\([^)]*#travelBtn/.test(css));
  // the white: the screen is cleared before it comes, and back once it has gone
  const log = [], cl = new Set(), el = { style: {}, hidden: true }, doc = { createElement: () => el, body: { appendChild() {}, classList: { toggle: (k, on) => (on ? cl.add(k) : cl.delete(k)), remove: (k) => cl.delete(k) } } }; let loaded = false; const f = F.createFlash({ doc }); f.start({ ready: () => loaded, act: () => log.push(['act', f.veil, cl.has('hushed')]), done: () => log.push(['done', f.veil, cl.has('hushed')]) });
  let first = -1, t = 0, bare = true; for (; f.busy && t < 6; t += 1 / 60) { if (t > 1) loaded = true; if (f.veil > 0.01 && first < 0) first = t; if (f.veil > 0.01 && !cl.has('hushed')) bare = false; f.tick(1 / 60); }
  ok('the screen is cleared before the white, and what was on it is back only after', first >= F.HUSH - 0.02 && bare && log.length === 2 && log[0][1] === 1 && log[0][2] && log[1][1] === 0 && !log[1][2] && /body\.hushed :is\(\.hud/.test(css), `${first.toFixed(2)} s before it, ${t.toFixed(1)} s in all`); }
{ const F = await import('../src/flash.js'); const play = (dt, there) => { let shown = 0, t = 0, n = 0; const f = F.createFlash({ doc: null }); let swapped = false; f.start({ ready: () => true, act: () => { swapped = true; }, clear: () => ++n > 5 && t > there }); let early = false, open = -1; for (; f.busy && t < 12; t += dt) { f.tick(dt); if (swapped && f.veil < 0.995) { if (open < 0) open = t; if (n <= 5) early = true; } } return { early, open, t }; };
  const a = play(1 / 60, 0), b = play(1 / 8, 0), c = play(1 / 60, 2), e = play(1 / 60, 99); ok('the white stays till the new land is all there, on a slow phone too, and never for good', !a.early && !b.early && a.open < 0.8 && c.open >= 2 && c.open < 2.3 && e.open > F.LATE && e.open < F.LATE + 1, [a, b, c, e].map((q) => q.open.toFixed(2)).join(', '));
  ok('and it is there when each cloud has its picture', /clear: \(\) => \+\+frames > 5 && \(!on \|\| w\.settled\)/.test(read('src/roll/side.js')) && /return trees\.ready && clouds\.settled;/.test(read('src/roll/index.js'))); }
{ const side = read('src/roll/side.js'), post = read('src/post.js'); ok('no mark on the map gives it away, till one has been in by it', /getRolled: \(\) => \(progress\.knows\('ow:roll'\) \? hiddenGate\(\) : null\)/.test(read('src/main.js')) && /came && d\.progress\.know\(W\.known\)/.test(side) && /known: 'ow:roll'/.test(read('src/roll/autumn.js')));
  { globalThis.document ??= { getElementById: () => null }; const src = read('src/progress.js'); ok('what one knows is kept with the regions of one\'s save', /know\(key\) \{ if \(st\.regions\.has\(key\)\) return false; st\.regions\.add\(key\); dirty = true/.test(src) && /regions: \[\.\.\.st\.regions\]/.test(src)); }
  ok('going over is a moment of white, and one keeps walking through it', /background:#fffdf8/.test(read('src/style.css')) && /d\.putAway\(true\)/.test(side) && /if \(!walking\) input\.reset\(\);/.test(read('src/main.js'))); ok('off its line the picture passes do nothing for it', /if \(uGate\.x > \.004\) c = hiddenGate\(c\);/.test(post) && /if \(k <= 0\) return null;/.test(read('src/roll/gateView.js'))); }

/* ---------- a walk right round ---------- */
{ const land = { groundAt: (x, z) => L.drawn(x, z), drawn: L.drawn }, ph = createPhysics(land, { colliders: () => [] }, { plain: true });
  for (const z0 of [L.COIL_Z, 620, L.ROAD, 1180]) { const P = { x: 0, y: L.drawn(0, z0), z: z0, vx: 0, vy: 0, vz: 0, grounded: true, face: 0, pace: 2.6 }; let t = 0, off = 0, up = 0; while (P.x < L.C && t < 400) { const s = P.swim; ph.step(P, 1 / 60, 1, 0, true); t += 1 / 60; if (!P.swim && !s && P.grounded) off = Math.max(off, Math.abs(P.y - L.drawn(P.x, P.z))); up = Math.max(up, P.y); }
    ok(`right round from z = ${z0}, feet on the ground all the way`, P.x >= L.C && off < 0.05 && Math.abs(P.y - L.drawn(0, P.z)) < 1, `${t.toFixed(0)} s, ${up.toFixed(0)} m up at most`); }
  const P = { x: 0, y: L.drawn(0, 330), z: 330, vx: 0, vy: 0, vz: 0, grounded: true, face: 0, pace: 1, jumpH: 2.4, light: 0.72 }; ph.jump(P); let top = 0; for (let i = 0; i < 200; i++) { ph.step(P, 1 / 60, 0, 0, false); top = Math.max(top, P.y - L.drawn(0, 330)); } ok('one jumps higher there, and comes down', top > 3 && P.grounded, top.toFixed(1) + ' m'); }

/* ---------- the trees ---------- */
{ const a = L.treesIn(3, 12), b = L.treesIn(3 + L.C / L.TILE, 12); ok('the wood comes round too', a === b && a.length > 0); let wet = 0, many = 0, near = 9; for (let j = 0; j < 32; j++) for (let i = 0; i < L.C / L.TILE; i++) { const l = L.treesIn(i, j); many += l.length / L.TREE; for (let k = 0; k < l.length; k += L.TREE) if (l[k + 1] < 0.3) wet++; }
  ok('none of them stands in the water', wet === 0, `${many} trees`); for (const t of L.avenue()) near = Math.min(near, L.offRoad(t.u, t.z)); ok('the avenue leaves its path clear', near > 3, near.toFixed(1) + ' m'); }

/* ---------- the stand-ins further off ---------- */
{ const b = readFileSync(new URL('../public/assets/models/autumn.glb', import.meta.url)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array, 5121: Uint8Array };
  const part = (name) => { const p = j.meshes[j.nodes.find((q) => q.name === name).mesh].primitives[0], g = new THREE.BufferGeometry(), get = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], w = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], o = (v.byteOffset || 0) + (a.byteOffset || 0), K = T[a.componentType], z = K.BYTES_PER_ELEMENT, st = v.byteStride || w * z, out = new K(a.count * w); for (let k = 0; k < a.count; k++) out.set(new K(new Uint8Array(bin.subarray(o + k * st, o + k * st + w * z)).buffer), k * w); return new THREE.BufferAttribute(out, w, !!a.normalized); };
    g.setAttribute('position', get(p.attributes.POSITION)); g.setAttribute('color', get(p.attributes.COLOR_0)); g.setIndex(get(p.indices)); return g; };
  const leaves = (g) => { const p = g.attributes.position.array, ix = g.index.array, l = []; for (let t = 0; t < ix.length; t += 3) for (const w of [0, 1, 2]) for (const a of [0, 1, 2]) l.push([0, 1, 2].reduce((m, c) => m + p[ix[t + c] * 3 + a] * (c === w ? 0.6 : 0.2), 0)); return l; }; // (the leaves lie within their cards)
  const wide = (p, y0, y1, k) => { const l = []; for (let i = 0; i < p.length; i += 3) if (p[i + 1] > y0 && p[i + 1] <= y1) l.push(Math.hypot(p[i], p[i + 2])); l.sort((a, c) => a - c); return l[Math.floor(l.length * k)] || 0; };
  const S = await import('../src/roll/standIn.js'); let worst = 0, tall = 0, bark = true, tris = [], fat = 0;
  for (const k of ['mapleA', 'mapleB', 'ginkgo', 'seqA', 'seqB']) { const c = part(k + '_crown'), t = part(k + '_trunk'), slim = k[0] === 's', g = S.standIn(c, t, slim ? 12 : 8, slim ? 9 : 12), ao = g.attributes.aAo.array, p = g.attributes.position.array, top = Math.max(...c.attributes.position.array.filter((_, i) => i % 3 === 1)); tris.push(g.index.count / 3);
    const f = [...p].filter((_, i) => ao[Math.floor(i / 3)] > 0), l = leaves(c); tall = Math.max(tall, Math.abs(Math.max(...p.filter((_, i) => i % 3 === 1)) - top) / top);
    for (let q = 0.35; q < 0.88; q += 0.18) { const a = wide(l, top * q, top * (q + 0.18), 0.9), e = wide(f, top * q, top * (q + 0.18), 0.6); worst = Math.max(worst, Math.abs(a - e) / Math.max(a, 1)); }
    let low = 9, foot = 0; for (let i = 0; i < ao.length; i++) if (ao[i] < 0) { low = Math.min(low, p[i * 3 + 1]); if (p[i * 3 + 1] < 0.5) foot = Math.max(foot, Math.hypot(p[i * 3], p[i * 3 + 2])); } if (low > 0 || foot < 0.25) bark = false;
    for (const [q, n] of [[g, 6], [S.standIn(c, t, slim ? 7 : 5, 7), 4]]) { const Q = q.attributes.position.array, A = q.attributes.aAo.array, first = A.findIndex((v) => v < 0); for (let i = first + n; i < A.length && Q[i * 3 + 1] > Q[(i - n) * 3 + 1]; i += n) { const m = [0, 0]; for (let e = 0; e < n; e++) { m[0] += Q[(i + e) * 3] / n; m[1] += Q[(i + e) * 3 + 2] / n; } if (Q[i * 3 + 1] > 1.5) fat = Math.max(fat, Math.hypot(Q[i * 3] - m[0], Q[i * 3 + 2] - m[1])); } } }
  ok('a tree far off has the outline of the tree it stands in for', worst < 0.3 && tall < 0.09, `${(worst * 100).toFixed(0)}% off at most, ${(tall * 100).toFixed(0)}% in height`); ok('and a trunk that stands on the ground', bark); ok('no thicker up in its crown than the real stem (its boughs are not counted in)', fat < 0.5, `${fat.toFixed(2)} m`); ok('and stays cheap', tris.every((t) => t < 330), tris.join(', '));
  const same = S.toneOf(0.4, 100, 500, 0), again = S.toneOf(0.4, 100, 500, 0); ok('its colour is its own, near or far', same.every((v, i) => v === again[i] && v > 0 && v < 1) && /cl\[c \+ a\] \* pt\[a\]/.test(read('src/roll/treesView.js')) && /q\.col\[n \* 3 \+ a\] = cl\[c \+ a\]/.test(read('src/roll/treesView.js'))); }

/* ---------- its files, its words, its place in the game ---------- */
ok('what it downloads stays small', ['roll-clouds.bin', 'textures/roll/litter.webp', 'textures/roll/litter-n.webp'].reduce((s, f) => s + size('public/assets/' + f), 0) < 1.7e6);
{ const src = read('src/roll/autumn.js'), said = [...src.matchAll(/tt\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]), names = [...src.match(/const NAMES = \{(.*?)\};/s)[1].matchAll(/: '([^']+)'/g)].map((m) => m[1]); ok('all it says is said in Korean too', [...said, ...names, 'Go back to the autumn walk?', 'You will leave this place and arrive at the end of the walk.', 'The Rolled Autumn'].every((k) => ko[k]), [...said, ...names].filter((k) => !ko[k]).join(' | ')); }
{ const m = read('src/main.js'), names = new Set([...m.matchAll(/(?<![\w./])side\.(?!js\b)(\w+)/g)].map((q) => q[1])), src = read('src/roll/side.js'); const miss = [...names].filter((k) => !new RegExp(`(get ${k}\\(|\\b${k}[:(,]|\\b${k} \\})`).test(src.slice(src.indexOf('  return {\n    passage')))); ok('it answers to every name the game asks the other side by', miss.length === 0, miss.join(', ')); }
console.log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
