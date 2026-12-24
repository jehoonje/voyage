// Headless checks for the great tornado (tornado.js, tornadoView.js):
//   · it stands only over big deserts, by day, the same for every player, walks smoothly, comes down and thins away;
//   · its wind draws one in but a runner gets away from its edge; it takes one on foot or on the wing;
//   · one is always set down 5 km or more away, in any direction, on dry level open ground, clear of what stands there;
//   · the way there: round it several times and up into the cloud, out over the top, no jolt anywhere, never through the land;
//   · the picture of it: the shader has the same shape, its cost is the same near and far, it covers what it must.
//
//   node tools/tornado-test.mjs
import { readFileSync } from 'fs';
import * as THREE from 'three';
import * as T from '../src/tornado.js';
import { sample, biome } from '../src/world.js';
import { RUN } from '../src/physics.js';
globalThis.matchMedia ??= () => ({ matches: true });
const { screenRect, pictureSize, PIX, STEPS, TORNADO_GLSL, createTornadoView } = await import('../src/tornadoView.js');

let failed = 0;
const ok = (name, c, extra = '') => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
let seed = 4711; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

ok('the shared day is as long as the sky has it', read('sky.js').includes(`export const DAY_LENGTH = ${T.DAY_SECS};`));

/* ---------- where and when ---------- */
const squares = []; for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) if (T.anchorOf(i, j)) squares.push([i, j]);
ok('there are deserts big enough for one', squares.length >= 12, `(${squares.length} of 64 squares of 3 km)`);
let steps = 0, lost = 0, days = 0, seen = 0, off = 0, night = 0, over = 0, fast = 0, calm = 0, len = [], per = new Map(), standing = 0, all = 0;
for (let d = 1000; d < 1012; d++) for (let q = 0; q < 4; q++) for (const [i, j] of squares) {
  const tw = T.tornadoOf(i, j, d * 4 + q); if (q === 0) days++; if (!tw) continue; seen++; per.set(i + ',' + j, (per.get(i + ',' + j) || 0) + 1);
  let was = null, n = 0;
  for (let s = d * 960 + q * 240 - 2; s < d * 960 + q * 240 + 260; s += 2) {
    all++; const a = T.tornadoAt(tw, s); if (!a) { was = null; continue; } n += 2; const t = (s / 960) % 1; if (t < 0.24 || t > 0.76) night++; if (s >= d * 960 + (q + 1) * 240) over++; standing++;
    if (d < 1004) { const b = biome(sample(a.x, a.z)); steps++; if (b !== 'desert') off++; if (!['desert', 'mountain', 'river', 'beach'].includes(b)) lost++; }
    if (was) { const v = Math.hypot(a.x - was.x, a.z - was.z) / 2; fast = Math.max(fast, v); if (Math.abs(a.grow - was.grow) > 0.2) calm++; } was = a;
  }
  len.push(n);
}
ok('about one a day over each big desert', seen / days > 0.8 && seen / days < 1.8, `(${(seen / days).toFixed(2)} a shared day of 16 minutes)`);
ok('by day only, and gone before the next may come', night === 0 && over === 0);
ok('it keeps to the desert, its rocks and streams', off / steps < 0.2 && lost / steps < 0.02, `(${(100 - 100 * off / steps).toFixed(0)}% of the time over sand)`);
ok('it wanders at a walking pace up to a run', fast > 2 && fast < 9, `(at most ${fast.toFixed(1)} m/s)`);
ok('it stands for some three minutes', Math.min(...len) > 160 && Math.max(...len) < 218);
ok('it lets itself down and thins away smoothly', calm === 0);
{ const [i, j] = squares[0], k = 4001 + [...Array(400).keys()].find((n) => T.tornadoOf(i, j, 4001 + n)), tw = T.tornadoOf(i, j, k), day = (tw.birth + 60) / 960, a = T.tornadoesNear(tw.ax, tw.az, day), b = T.tornadoesNear(tw.ax + 900, tw.az, day);
  ok('the same one for every player, from wherever they look', a.length && b.length && a[0].id === b.find((q) => q.id === a[0].id)?.id && a[0].x === b.find((q) => q.id === a[0].id).x, `(${a[0]?.id})`); }
{ const sc = T.createScout(); let n = 0, worst = 0, done = false, t0; T.anchorOf(131, 131); while (!done && n < 20000) { t0 = performance.now(); done = sc.tick(400000, 400000, 0.5); worst = Math.max(worst, performance.now() - t0); n++; }
  ok('the squares about you are looked over a little at a time', done && worst < 12, `(${n} frames, ${worst.toFixed(1)} ms at worst)`); const day = 1000.4; ok('and give what looking them over at once gives', JSON.stringify(T.tornadoesNear(400000, 400000, day, 3600, true)) === JSON.stringify(T.tornadoesNear(400000, 400000, day, 3600))); }

/* ---------- its size and its wind ---------- */
ok('huge and tall', T.H >= 800 && T.radiusAt(1) > 150 && T.FOOT * 2 > 60, `(${T.H} m tall; ${T.FOOT * 2} m across at the foot, ${Math.round(T.radiusAt(1) * 2)} m under the cloud)`);
ok('wider the higher', [...Array(50).keys()].every((i) => T.radiusAt((i + 1) / 50) > T.radiusAt(i / 50)));
ok('its wind draws you in, stronger the nearer', T.pullAt(110).inward > T.pullAt(160).inward && T.pullAt(160).inward > T.pullAt(260).inward && T.pullAt(350).inward === 0);
ok('a runner gets away from all but the nearest of it', T.pullAt(140).inward < RUN * 0.75, `(${T.pullAt(140).inward.toFixed(1)} m/s at 140 m; a run is ${RUN})`);
ok('someone who stands there within its reach is drawn into it', (() => { let d = 180, t = 0; while (d > T.CATCH_R && t < 120) { d -= T.pullAt(d).inward * 0.05; t += 0.05; } return t < 60; })());
const tw = { ...T.calledTornado(0, 0, 0, 1, 0, 0), x: 0, z: 0, k: 1, base: 5, t: 100 };
ok('it takes one on foot', T.caught(tw, 40, 5, 10, 5, 100) && !T.caught(tw, 130, 5, 0, 5, 100));
{ const s = T.spineAt(0.4, 100, tw.lean, tw.ph); ok('and on the wing, wherever the funnel leans to just there', T.caught(tw, s.x + 60, 5 + 0.4 * T.H, s.z, 5, 100) && !T.caught(tw, s.x + 220, 5 + 0.4 * T.H, s.z, 5, 100)); }
ok('not while it is still letting itself down', !T.caught({ ...tw, k: 0.3 }, 10, 5, 0, 5, 100));

/* ---------- where one comes down ---------- */
{ let near = 0, bad = 0, none = 0, steep = 0; const dirs = new Set(), kinds = {}, t0 = performance.now(); let N = 0, worst = 0;
  for (const [i, j] of squares) for (let k = 0; k < 24; k++) {
    const A = T.anchorOf(i, j), x = A.x + (rnd() - 0.5) * A.room, z = A.z + (rnd() - 0.5) * A.room, t1 = performance.now(), q = T.landingFor(x, z, rnd); worst = Math.max(worst, performance.now() - t1); N++;
    if (!q) { none++; continue; } const d = Math.hypot(q.x - x, q.z - z), s = sample(q.x, q.z), b = biome(s); kinds[b] = (kinds[b] || 0) + 1; if (d < 5200) near++; if (s.h < 1 || s.wet || b === 'sea' || b === 'river') bad++;
    const g = Math.hypot(sample(q.x + 3, q.z).h - sample(q.x - 3, q.z).h, sample(q.x, q.z + 3).h - sample(q.x, q.z - 3).h) / 6; if (g > 0.6) steep++; dirs.add(i + ',' + j + ':' + Math.floor((Math.atan2(q.x - x, q.z - z) + Math.PI) / (Math.PI / 4)));
  }
  ok('there is always somewhere to come down', none === 0, `(${N} tries, ${((performance.now() - t0) / N).toFixed(1)} ms each, ${worst.toFixed(0)} ms at worst)`);
  ok('always more than five kilometres off', near === 0); ok('never in the water, never on a steep slope', bad === 0 && steep === 0, JSON.stringify(kinds)); ok('in any direction', dirs.size / squares.length > 4.5, `(${(dirs.size / squares.length).toFixed(1)} of 8 on average)`); ok('and on more than one kind of land', Object.keys(kinds).length >= 3); }
ok('a tree in the way: a few steps aside', (() => { const A = T.anchorOf(...squares[0]), q = T.clearOf(A.x, A.z, () => [{ x: A.x, z: A.z, r: 1 }]); const d = Math.hypot(q.x - A.x, q.z - A.z); return d > 2 && d < 15; })());

/* ---------- the way there ---------- */
{ let turns = 1e9, top = 1e9, jolt = 0, low = 1e9, secs = [], end = 0, miss = 0, climb = true, first = 1e9, peak = 0, slow = 0;
  for (const [i, j] of squares) for (let k = 0; k < 6; k++) for (const turn of [1, -1]) {
    const A = T.anchorOf(i, j), a = rnd() * 6.283, x = A.x + Math.cos(a) * 100, z = A.z + Math.sin(a) * 100, to = T.landingFor(x, z, rnd), w = { ...tw, x: A.x, z: A.z, base: T.groundUnder(A.x, A.z), t: 50, turn }, floor = (p, q) => Math.max(0, sample(p, q).h);
    to.y = floor(to.x, to.z); const from = { x, y: sample(x, z).h, z }, R = T.createRide(from, w, to), dt = 1 / 60; let v = null, m = null, round = 0, a0 = R.state.a, high = 0, y0 = from.y, fly = false;
    while (!R.state.done) {
      w.t += dt; w.x += 4 * dt; const s = R.step(dt); high = Math.max(high, s.y);
      if (s.phase === 'whirl') { round = Math.abs(s.a - a0); if (s.t > 3.6 && s.my < y0 - 0.5) { climb = false; if (process.env.DBG) console.log('sinks', s.t, s.my, y0); } y0 = s.my; if (s.t < 2) first = Math.min(first, 1); } else if (s.u < 0.9) { fly = true; low = Math.min(low, s.my - floor(s.mx, s.mz)); }
      if (m) { const n = [(s.mx - m[0]) / dt, (s.my - m[1]) / dt, (s.mz - m[2]) / dt]; peak = Math.max(peak, Math.hypot(...n)); if (v) { const j2 = Math.hypot(n[0] - v[0], n[1] - v[1], n[2] - v[2]); if (s.t > 0.2 && !s.done) { if (j2 > 14 && process.env.DBG) console.log(i, j, turn, s.t.toFixed(3), s.phase, s.u.toFixed(3), j2.toFixed(0), n.map((q) => q | 0) + '', v.map((q) => q | 0) + ''); jolt = Math.max(jolt, j2); } } v = n; } m = [s.mx, s.my, s.mz];
      if (s.t > 80) break;
    }
    const s = R.state; turns = Math.min(turns, round / 6.283); top = Math.min(top, high - from.y); secs.push(s.t); end = Math.max(end, Math.abs(s.my - to.y - T.DROP_H)); miss = Math.max(miss, Math.abs(Math.hypot(s.mx - to.x, s.mz - to.z) - 85.5)); slow = Math.max(slow, Math.hypot(v[0], v[2])); if (!fly) climb = false;
  }
  ok('round and round it on the way up', turns > 2.6, `(${turns.toFixed(1)} times at the least)`); ok('all the way up into the cloud', top > T.H * 0.95, `(${top.toFixed(0)} m up at the least)`); ok('always up, once off the ground', climb);
  ok('no jolt anywhere, letting go at the top either', jolt < 25, `(at most ${jolt.toFixed(1)} m/s between two frames, at speeds up to ${peak.toFixed(0)} m/s)`);
  ok('well over the land on the way across', low > 40, `(${low.toFixed(0)} m at the least)`); ok('it lets go just before the place, over it, no longer fast', end < 25 && miss < 1 && slow < 60, `(${slow.toFixed(0)} m/s)`);
  ok('not for ever: under 33 s', Math.max(...secs) < 33, `(${Math.min(...secs).toFixed(0)}–${Math.max(...secs).toFixed(0)} s)`); }

/* ---------- the picture ---------- */
ok('the shader has the same shape as the rest of the game', TORNADO_GLSL.includes(T.SHAPE_GLSL) && T.SHAPE_GLSL.includes('.2 * h + 1.5 * q * q') && Math.abs(T.radiusAt(0.5) - T.FOOT * (1 + 0.1 + 1.5 / 64)) < 1e-9);
{ const cam = new THREE.PerspectiveCamera(60, 0.46, 0.3, 3600), vp = new THREE.Matrix4(), W = 704, Hh = 1530, rows = []; let same = true, cover = true;
  for (const d of [120, 300, 700, 1200, 2000, 3000]) { cam.position.set(0, 8, -d); cam.lookAt(0, 8 + Math.min(d * 0.5, 330), 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const q = { ...tw, base: 0 }, r = screenRect(q, vp, cam.position), [w, h] = pictureSize((r[2] - r[0]) / 2 * W, (r[3] - r[1]) / 2 * Hh); if (w * h > PIX * 1.02) same = false; rows.push(`${d} m: ${w}×${h}`);
    for (const [x, y, z] of [[0, 30, 0], [30, 5, 0], [-100, 10, 0]]) { const p = new THREE.Vector3(x, y, z).applyMatrix4(vp); if (Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && (p.x < r[0] || p.x > r[2] || p.y < r[1] || p.y > r[3])) cover = false; } }
  ok('its picture never costs more than that, near or far', same, rows.join(', ') + `; at most ${PIX} px × ${STEPS} steps`); ok('and is fitted round what is seen of it', cover);
  cam.position.set(0, 8, -900); cam.lookAt(0, 8, -2000); cam.updateMatrixWorld(); vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); ok('behind you, nothing is drawn', screenRect({ ...tw, base: 0 }, vp, cam.position) === null); }
{ const sc = new THREE.Scene(), v = createTornadoView(sc); const good = (x) => typeof x === 'number' || x === null || (x && (x.isVector2 || x.isVector3 || x.isVector4 || x.isColor || x.isMatrix4 || x.isTexture || typeof x.x === 'number')), bad = [];
  for (const m of sc.children) for (const [k, u] of Object.entries(m.material.uniforms)) if (!good(u.value)) bad.push(m.name + '.' + k); ok('every uniform holds a value WebGL takes', !bad.length, bad.join(', ')); ok('nothing drawn while none stands', sc.children.every((m) => !m.visible) && !v.on); }

/* ---------- its end ---------- */
{ const d = T.dyingTornado(0, 0, 0, 1, 1000, 600, 7), a = [...Array(d.life + 1).keys()].map((t) => T.tornadoAt(d, 1000 + t)); ok('?ending: one that stands there and dies away', a[3].rope === 0 && a[a.length - 1].rope === 1 && a.every((q) => q.x === 0 && q.z === 600) && T.tornadoAt(d, 1000 + d.life + 1) === null, `(${T.ROPE} s)`);
  ok('dying it takes no one any more', a.filter((q) => q.rope > 0.35).every((q) => !T.caught({ ...d, ...q }, 0, 5, 600, 5, 5)));
  ok('smaller and smaller, off down the wind, torn open', /float f = 1\. - \.66 \* uRope/.test(TORNADO_GLSL) && TORNADO_GLSL.includes('blownOff(p.y)') && TORNADO_GLSL.includes('* torn')); }

/* ---------- the wind on an ordinary day ---------- */
{ const W = await import('../src/sandWind.js'), { createSandWindView } = await import('../src/sandWindView.js'); let on = 0, n = 0, jump = 0, longest = 0, run = 0; const dirs = new Set();
  for (let c = 0; c < 24; c++) { let was = 0; run = 0; for (let s = 0; s < 9600; s += 1) { const w = W.sandWindAt(c * W.CELL + 50, -c * 7000, 5e5 + s); n++; if (w.k > 0.1) { on++; run++; dirs.add(Math.round(Math.atan2(w.dx, w.dz) * 2)); } else run = 0; longest = Math.max(longest, run); jump = Math.max(jump, Math.abs(w.k - was)); was = w.k; } }
  ok('it blows now and then, not always', on / n > 0.15 && on / n < 0.4 && longest < 130, `(${(100 * on / n).toFixed(0)}% of the time, ${longest} s at the longest)`); ok('gets up and lies down gently, from every side', jump < 0.25 && dirs.size > 6);
  ok('the same for two who stand together', JSON.stringify(W.sandWindAt(100, 100, 777777)) === JSON.stringify(W.sandWindAt(130, 90, 777777)));
  const sc = new THREE.Scene(), v = createSandWindView(sc, { rnd }), A = { x: -8160, z: 480 }, cam = new THREE.PerspectiveCamera(60, 0.46, 0.3, 3600); cam.position.set(A.x, sample(A.x, A.z).h + 4, A.z + 9); cam.updateMatrixWorld();
  let worst = 0, under = 0, high = 0, seen = 0, hard = 0; const was = new Map();
  for (let k = 0; k < 600; k++) { const t0 = performance.now(); v.update(1 / 30, 1, 0.8, 0.6, A.x, A.z, null, cam, 1); if (k > 5) worst = Math.max(worst, performance.now() - t0);
    const g = v.mesh.geometry, a = g.attributes.aAt.array, q = g.attributes.aIs.array; for (let n = 0; n < g.instanceCount; n++) { const over = a[n * 4 + 1] - sample(a[n * 4], a[n * 4 + 2]).h; seen++; if (over < -1.2) under++; if (over > 1) high++; const id = q[n * 4], w = was.get(id); if (w !== undefined && q[n * 4 + 1] > 0.05 && Math.abs(q[n * 4 + 3] - w) > 0.2) hard++; was.set(id, q[n * 4 + 3]); } }
  ok('its dust is in the air, not painted on the ground', high / seen > 0.35 && under / seen < 0.02, `(${(100 * high / seen).toFixed(0)}% of it more than a metre up)`); ok('none of it blinks in or out', hard === 0, `(${worst.toFixed(1)} ms a frame at worst, ${v.mesh.geometry.instanceCount} of them, one draw)`);
  { const { SANDWIND_GLSL: G } = await import('../src/sandWindView.js'), c = G.match(/mix\(mix\(vec3\(([^)]*)\)/)[1].split(',').map(Number), sand = [0.89, 0.71, 0.44]; ok('its darkest fold is as light as the sand under it, so it never looks like a shadow', c[1] > sand[1] && c[2] > sand[2] && c[0] > sand[0] * 0.95); }
  for (let k = 0; k < 400; k++) v.update(1 / 30, 0, 0.8, 0.6, A.x, A.z, null, cam, 1); ok('and costs nothing on a still day', !v.mesh.visible && v.k === 0);
  // where: about the dunes and the cliffs, not by palms and water (sandPlace.js)
  { const { sandPlace, sandPlaceBudget } = await import('../src/sandPlace.js'); sandPlaceBudget(Infinity);
    const avg = { dune: [0, 0], cliff: [0, 0], open: [0, 0] }; let palms = 0, windy = 0, near = 0, step = 0, dune = null, beach = null;
    for (let x = -9000; x < 9000; x += 140) for (let z = -9000; z < 9000; z += 140) { const s = sample(x, z), b = biome(s); if (b !== 'desert' && b !== 'beach') continue; const v = sandPlace(x, z);
      if (b === 'beach' || s.oasis > 0.1) { palms++; if (v > 0.25) windy++; if (b === 'beach' && !beach) for (const [i, j] of [[70, 0], [-70, 0], [0, 70], [0, -70]]) if (biome(sample(x + i, z + j)) === 'desert' && sandPlace(x + 4 * i, z + 4 * j) > 0.8) beach = { x, z }; continue; }
      let shore = 1e9, drop = 0, tall = 0; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const d = Math.hypot(i, j) * 30, q = sample(x + i * 30, z + j * 30); if (q.h < 2 || q.riv || q.swamp > 0.4 || q.marsh > 0.4) shore = Math.min(shore, d); if (d < 70) { tall = Math.max(tall, q.dune || 0); drop = Math.max(drop, Math.abs(sample(x + i * 30 + 20, z + j * 30).h - q.h), Math.abs(sample(x + i * 30, z + j * 30 + 20).h - q.h)); } }
      if (shore < 40 && v > 0.4) near++; if (shore > 130 || shore === 1e9) { const c = tall > 9 ? 'dune' : drop > 14 ? 'cliff' : tall < 1 && drop < 6 ? 'open' : null; if (c) { avg[c][0]++; avg[c][1] += v; if (c === 'dune' && v > 0.95 && !dune) dune = { x, z }; } }
      for (let m = 0; m < 40; m += 4) step = Math.max(step, Math.abs(sandPlace(x + m, z) - sandPlace(x + m + 2, z))); }
    const m = (c) => avg[c][1] / avg[c][0]; ok('it blows about the dunes and the cliffs, hardly on open flats', avg.dune[0] > 5 && avg.cliff[0] > 5 && m('dune') > 0.85 && m('cliff') > 0.75 && m('open') < 0.45, `(${['dune', 'cliff', 'open'].map((c) => `${c} ${m(c).toFixed(2)} of ${avg[c][0]}`).join(', ')})`);
    ok('it is still by the palms: beaches, banks, oases', palms > 300 && windy === 0 && near === 0, `(${palms} places, ${windy}, ${near})`); ok('it fades over the land, never at a line', step < 0.12, `(${step.toFixed(3)} in 2 m at most)`);
    const blow = (p) => { const w = createSandWindView(new THREE.Scene(), { rnd }); cam.position.set(p.x, sample(p.x, p.z).h + 4, p.z + 9); cam.updateMatrixWorld(); let most = 0, close = 0; for (let k = 0; k < 400; k++) { w.update(1 / 30, 1, 0.8, 0.6, p.x, p.z, null, cam); most = Math.max(most, w.mesh.geometry.instanceCount); if (w.mesh.visible) for (const q of w.list) if (q.d > 0 && q.d < 900 && q.k > 0.1) close++; } return { here: w.here, most, close }; };
    const a = blow(dune), b = blow(beach); ok('dust at the dunes; none near you on the palm beach beside them, and no grains or howl', a.here > 0.8 && a.most > 40 && a.close > 0 && b.here < 0.02 && b.close === 0, `(${a.most} at the dunes, on the beach ${b.most} far off)`); }
  const main = read('main.js'); ok('on the ground, in the air, in the ear', main.includes('weather.blow(sandWind.here') && main.includes("sandWind.here * 0.3") && read('weather.js').includes('run * 0.5')); }

/* ---------- on the map ---------- */
{ const main = read('main.js'), map = read('map.js'), ride = read('tornadoRide.js'); ok('the map marks each while it stands, moving with it', main.includes('getStorms: () => twister.marks(worldDay())') && map.includes('stormy ? 1000 : 3000') && ride.includes('tornadoesNear(P.x, P.z, day, MARKS, true, marks)'));
  let most = 0, some = 0, tries = 0; for (const [i, j] of squares) { const A = T.anchorOf(i, j); for (let q = 0; q < 8; q++) { const l = T.tornadoesNear(A.x, A.z, 1003.3 + q * 0.05 + q, 6000); tries++; most = Math.max(most, l.length); some += l.length; } } ok('a few at a time', most < 14, `(${(some / tries).toFixed(1)} on average by day in a desert, ${most} at most)`); }

/* ---------- wired in ---------- */
const main = read('main.js'), ko = read('i18n/ko.js'), ride = read('tornadoRide.js');
ok('the walk feels its wind, the ear its roar', main.includes('devilWind.x += twister.wind.x;') && main.includes('twister.loud * 1.8'));
ok('a game stopped on the way goes on from where one would have come down', main.includes('progress.save(twister.to.x, twister.to.z); return;'));
ok('anything going wrong sets one on the ground with the screen as it was', main.includes('catch (e) { twister.abort(); env.water.visible = true; throw e; }') && ride.includes("body.classList.remove('cinema')"));
ok('the far land goes by the ground near the eye only', read('farland.js').includes('!c.ahead && !c.cut && by(c, px, pz)) ready['));
ok('said in Korean', ["'Sandstorm':", "'Great sandstorm':", "'A great sandstorm is whirling over the desert':", "'Go near and it takes you up, and far away':", "'The sandstorm carried you {km} km':", "'Look round: this is where it let go':"].every((k) => ko.includes(k)));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
