// src/curl/: the blossom hills curled up overhead of an afternoon, and the trial of it anywhere (?curl). Where a place is drawn, how a round goes, that the bend finds its way into the
// shaders it should and into no others, that the lines it replaces in the far land's shader are still there, when and where
// it is up, that nothing of it runs elsewhere.
//   node tools/curl-test.mjs
import { readFileSync } from 'fs';
import * as THREE from 'three';
globalThis.addEventListener ??= () => {}; globalThis.matchMedia ??= () => ({ matches: false }); globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const B = await import('../src/curl/bend.js');
const { FAR_SHADERS } = await import('../src/farland.js');
let n = 0, bad = 0; const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + info : ''}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), R = 244, v = new THREE.Vector3(), w = new THREE.Vector3();

Object.assign(B.BEND, { k: 1 / R, x: 100, y: 5, z: -40, sx: 0.6, sz: 0.8 });
B.curled(100, 5, -40, v); ok('whoever stands there stands where they stand', v.distanceTo(new THREE.Vector3(100, 5, -40)) < 1e-6);
{ const h = Math.PI * R; B.curled(100 + 0.6 * h, 20, -40 + 0.8 * h, v); B.curled(100 - 0.6 * h, -3, -40 - 0.8 * h, w); ok('the two sides meet straight overhead, whatever their heights', v.distanceTo(w) < 0.5 && Math.abs(v.y - 5 - 2 * R) < 0.5, v.y.toFixed(1)); }
B.curled(100 + 0.8 * 500, 9, -40 - 0.6 * 500, v); ok('along the tube nothing moves', v.distanceTo(new THREE.Vector3(500, 9, -340)) < 1e-6);
{ B.curled(100 + 0.6 * 383, 5 + 400, -40 + 0.8 * 383, v); ok('a mountain on the wall does not reach across', Math.hypot(v.x - 100, v.z + 40) > R * 0.3, Math.hypot(v.x - 100, v.z + 40).toFixed(0)); }
B.BEND.k = 1e-6; B.curled(400, 30, 200, v); ok('barely begun, it lies all but flat', v.distanceTo(new THREE.Vector3(400, 30, 200)) < 0.1); B.BEND.k = 0;

const head = '#version 300 es\nuniform mat4 projectionMatrix;\nuniform mat4 viewMatrix;\n';
const world = head + 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', sky = head + 'void main(){ gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * .999998; }', full = head + 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }';
ok('what stands in the world is bent', B.bentSource(world).includes('curlV(') && B.bentSource(world).includes('void curlMain()'));
ok('the sky is not, nor a picture over the whole screen', B.bentSource(sky) === sky && B.bentSource(full) === full);
ok('older shaders are left alone', B.bentSource('void main(){ gl_Position = projectionMatrix * p; }') === 'void main(){ gl_Position = projectionMatrix * p; }');
{ const f = FAR_SHADERS.vert(), miss = B.FAR_VERT.filter(([a]) => f.split(a).length !== 2).map(([a]) => a.slice(0, 40)); ok('and its corners the two they take their height by', miss.length === 0, miss.join(' | ')); }
{ const f = '#version 300 es\n' + FAR_SHADERS.frag(), v = B.bentSource('#version 300 es\n' + FAR_SHADERS.vert()); ok('the far land as it lies flat keeps its own shader, to the letter', B.bentSource(f) === f && !v.includes('tCurlH')); }
{ const f = read('src/ocean.js'); ok('the near water still has the line that lets it give way to the far sea', f.split(B.NEAR_SEA[0]).length === 2 && read('src/sky.js').split(B.NEAR_EYE[0]).length === 2 && f.includes('uniform float uL,') && f.includes('uSeaGlow')); }
{ const f = FAR_SHADERS.frag(), miss = B.FAR_AIR.filter(([a]) => f.split(a).length !== 2).map(([a]) => a.slice(0, 40)); ok('the far land still has every line the trial replaces, once', miss.length === 0, miss.join(' | '));
  const g = B.bentSource('#version 300 es\n// CURLED\n' + f); ok('its haze goes by where it is drawn', g.includes('in vec3 vCurl') && g.includes('vL cuL') && !g.includes('airOver(col, normalize(vv), d')); }

const { isUp, NOON, SINKS, FLAT, UP, DOWN } = await import('../src/curl/hours.js');
{ const src = read('src/curl/index.js'), ease = read('src/curl/stay.js').match(/const ease = .*?\n/)[0], c = src.match(/export function closedAt.*\n/)[0].replace('export ', ''), STAY = +src.match(/STAY = (\d+)/)[1];
  const at = new Function('UP', 'STAY', 'DOWN', `${ease}\n${c}\nreturn closedAt;`)(UP, STAY, DOWN), all = UP + STAY + DOWN; let jump = 0, late = 0; for (let t = 0; t < all * 3; t += 1 / 60) { jump = Math.max(jump, Math.abs(at(t + 1 / 60) - at(t))); if (t > all) late = Math.max(late, at(t)); }
  ok('a round: flat, closed, flat, and no jolt on the way', at(0) === 0 && at(UP + 1) === 1 && at(all + 1) === 0 && jump < 0.006, jump.toFixed(4)); ok('and then it stays flat', late === 0 && /mode = 'down'/.test(src));
  // (in the hills: on its way up or down from wherever it was)
  const move = new Function('UP', 'DOWN', `let c = 0, from = null; ${ease}\n${src.match(/  function toward\(goal, dt\) \{.*?\n  \}/s)[0]}\nreturn (g, dt) => (c = toward(g, dt));`), go = move(UP, DOWN); let v = 0, w = 0, f = 0; jump = 0;
  const run = (g, s) => { for (let i = 0; i < s * 60; i++) { v = go(g, 1 / 60); jump = Math.max(jump, Math.abs(v - w)); w = v; } return v; };
  ok(`in the hills it is up in ${UP} s and down in ${DOWN}`, run(1, UP - 0.5) < 1 && run(1, 0.6) === 1 && run(1, 30) === 1 && run(0, DOWN - 0.5) > 0 && run(0, 0.6) === 0); f = run(1, UP * 0.45); run(0, 0.1); ok('turned round on the way it neither jumps nor sticks', f > 0.2 && jump < 0.006 && run(0, DOWN) === 0 && run(1, UP + 0.1) === 1, jump.toFixed(4)); }
{ const { AVENUE, avenueAt, blossomField, BLOSSOM } = await import('../src/blossom.js');
  ok('up from noon till seven', isUp(NOON) && isUp(0.625) && isUp(18.9 / 24) && !isUp(19 / 24) && SINKS === 19 / 24 && [0, 0.2, 0.45, 0.499, 0.795, 0.95].every((t) => !isUp(t)));
  { const DAY = +read('src/sky.js').match(/DAY_LENGTH = (\d+)/)[1], el = (t) => Math.sin((t - 0.25) * Math.PI * 2) * 0.9 + 0.18; ok('it lies down in the last red after the sun', Math.abs((FLAT - SINKS) * DAY - DOWN) < 1e-6 && el(SINKS) < 0 && el(FLAT) > -0.15, el(FLAT).toFixed(3)); }
  const { inside, EDGE } = await import('../src/curl/loop.js'); let up = 0, last = 0; for (let u = -AVENUE.len / 2; u <= AVENUE.len / 2; u += 20) { if (inside(...avenueAt(u))) up++; else last++; } ok('all along the cherry avenue one is well inside', up > 100 && last === 0, `${up}`);
  ok('outside the hills nothing', !inside(BLOSSOM.x + EDGE + 1, BLOSSOM.z) && !inside(0, 0) && blossomField(0, 0) === 0); }
{ // the ring closes: its end is its beginning
  const L = await import('../src/curl/loop.js'), W = await import('../src/world.js'), { avenueAt, BLOSSOM } = await import('../src/blossom.js'), { planBlossomTrees } = await import('../src/wonderFloraPlan.js'), C = 2 * Math.PI * R, { LOOP } = L;
  const flat = [[0, 0], [-23147, -1603], [-2146, 372]].map(([x, z]) => JSON.stringify([W.sample(x, z), W.land(x, z)])); ok('laid flat, the ground is the ground', flat.every((q) => { const [a, b] = JSON.parse(q); return JSON.stringify(a) === JSON.stringify(b); }) && !LOOP.on);
  let short = 0; const near = []; for (let k = 0; k < 40; k++) { const a = k * 2.4, r = 60 * k; near.push([BLOSSOM.x + Math.cos(a) * r, BLOSSOM.z + Math.sin(a) * r]); } for (let u = -1100; u <= 1100; u += 200) near.push(avenueAt(u));
  for (const [x, z] of near) { const q = L.choose(W.land, x, z, C), [ix, iz] = L.within(x, z), u = L.along(ix, iz, q); if (!(u >= L.J - 1 && u <= C - L.J + 1) || Math.abs(Math.hypot(q.Vx, q.Vz) - C) > 1e-6) short++; } ok('wherever one comes in, the seam lies far off', short === 0, `${near.length} places`);
  const [x0, z0] = avenueAt(0); L.lay(L.choose(W.land, x0, z0, C)); L.close(true); const { ax, az, sx, sz, Vx, Vz } = LOOP; let two = 0, step = 0;
  for (const t of [-120, 0, 60, 150]) { let was = null; for (let u = -90; u <= 90; u += 1) { const x = ax + sx * u - sz * t, z = az + sz * u + sx * t, a = W.sample(x, z).h, b = W.sample(x + Vx, z + Vz).h; two = Math.max(two, Math.abs(a - b)); if (was !== null && !t && Math.abs(u) < 60) step = Math.max(step, Math.abs(a - was)); was = a; } }
  ok('the ground at one end is the ground at the other', two < 1e-6, two.toExponential(1)); ok('and the avenue runs on into itself without a step', step < 0.6, step.toFixed(2));
  const A = L.gather(ax - 150, az - 60, ax + 150, az + 60, planBlossomTrees), B2 = L.gather(ax - 150 + Vx, az - 60 + Vz, ax + 150 + Vx, az + 60 + Vz, planBlossomTrees); ok('the same trees stand there', A.length > 5 && A.length === B2.length && A.every((p, i) => Math.hypot(p.x + Vx - B2[i].x, p.z + Vz - B2[i].z) < 1e-6), `${A.length}`);
  { const d = L.round(1), y = [LOOP.lap, LOOP.dx]; L.round(-1); ok('once round, one is put back as far as the picture goes on', d[0] === -Vx && d[1] === -Vz && y[0] === 1 && y[1] === Vx && LOOP.lap === 0); }
  { const q = { x: ax + sx * 5 , y: W.land(ax + sx * 5, az + sz * 5).h, z: az + sz * 5, g: true }, m = [ax + Vx - sx * 5, az + Vz - sz * 5], b = L.beside(q, m[0], m[1], W.sample, W.land); ok('someone just over the seam is ten metres off, on the ground', b && Math.abs(Math.hypot(b.x - m[0], b.z - m[1]) - 10) < 1e-6 && Math.abs(b.y - W.sample(q.x, q.z).h) < 1e-9);
    ok('and is listened for', !!L.across(...m) && !L.across(x0, z0)); }
  // the bend itself, closed: the same thing a ring's length on stands at the same spot
  Object.assign(B.BEND, { k: 1 / R, x: x0, y: 5, z: z0, sx, sz, C }); B.curled(x0 + sx * 200, 9, z0 + sz * 200, v); B.curled(x0 + sx * 200 - Vx, 9, z0 + sz * 200 - Vz, w); ok('what truly stands beyond the seam is drawn where it belongs', v.distanceTo(w) < 1e-6); B.BEND.C = 0;
  // the very top, closed: the two sides run on into each other, and what stands there keeps its height; on the way there they sink into the sky's edge
  { const e = 0.01, top = (d, y) => { B.curled(x0 + sx * d, y, z0 + sz * d, v); return v.clone(); }; B.BEND.join = 1; const p = top(C / 2 - e, 17), q = top(-C / 2 + e, 17), o = top(C / 2 + 20, 17), n = top(-C / 2 + 20, 17); ok('joined at the top, the two sides are one land', p.distanceTo(q) < 0.1 && o.distanceTo(n) < 0.1 && Math.abs(p.y - (5 + 2 * R - 12)) < 0.1);
    B.BEND.join = 0; ok('and else it is as it was', Math.abs(top(C / 2, 17).y - (5 + 2 * R)) < 0.1); }
  // someone whose true place is a ring's length on is put next to one, and their ink line goes by where they are drawn
  { const m = L.rounds(x0 + sx * 6 - Vx, z0 + sz * 6 - Vz, x0, z0); ok('who stands a ring off is put on once round', m === 1 && L.rounds(x0 + 5, z0, x0, z0) === 0); }
  for (const f of ['character/character.js', 'iglooShape.js']) { const t = read('src/' + f), n = t.split('gl_Position.xy += d / l * uPx * 2. / uRes * gl_Position.w;').length - 1, all = t.split('uPx * 2.').length - 1;
    const out = B.bentSource('#version 300 es\nuniform float uPx; uniform vec2 uRes; uniform mat4 projectionMatrix;\nvoid main(){ gl_Position = projectionMatrix * vec4(1.); { vec3 vn = vec3(1.); vec2 d = vn.xy; float l = length(d); if (l > 1e-5) gl_Position.xy += d / l * uPx * 2. / uRes * gl_Position.w; } }');
    ok('the ink line is drawn after the bend: ' + f, n > 0 && n === all && out.indexOf('cuInk = vn;') > 0 && out.lastIndexOf('uPx * 2.') > out.indexOf('v = curlV(v)')); }
  B.BEND.k = 0; L.close(false);
  // a day in the hills, played through
  const { createStay } = await import('../src/curl/stay.js'), { createFlash } = await import('../src/flash.js'), day = 960;
  const game = (x, z, tod) => { let n = 0, land = 0; const f = createFlash({ doc: null, onStart: () => { n++; } }), g = { x, z, tod, seen: true, may: true, air: false, ready: true, staged: 0, melts: 0, swaps: 0, laid: true }, s = createStay({ C, land: W.land, flash: f, ready: () => g.ready, settled: () => true, d: { stage: () => { g.staged++; return g.laid; }, melt: () => ++g.melts % 2 === 0, swap: () => { g.swaps++; }, drop() {}, land: () => { land++; g.air = false; }, aloft: () => g.air } });
    const go = (sec, vx = 0, vz = 0, dt = 1 / 30) => { for (let i = 0; i < Math.round(sec / dt); i++) { g.tod += dt / day; g.x += vx * dt; g.z += vz * dt; s.plan(g.x, g.z); const b = s.step(dt, g.x, g.z, g.tod, g.seen, g.may); if (b) { g.x += b[0]; g.z += b[1]; } } }; return { g, s, go, f, get n() { return n; }, get land() { return land; } }; };
  { const q = game(x0, z0, 0.49); q.go(8); const a = q.s.mode; q.go(6); const b = q.s.mode; q.go(14); ok('in there at noon, it rises before one, with no white', a === 'out' && b === 'rise' && q.s.mode === 'in' && q.s.c === 1 && q.n === 0);
    q.go(40, sx * 40, sz * 40); ok('round it goes and round, and stays closed', q.s.mode === 'in' && LOOP.lap === 1 && L.along(q.g.x, q.g.z) >= -1 && L.along(q.g.x, q.g.z) <= C + 1);
    q.g.seen = false; q.go(30); q.g.seen = true; q.go(1); const c = q.s.mode; q.go(90, 0, 0, 30); ok('a house, a long sleep: still closed', c === 'in' && q.s.mode === 'in' && q.n === 0);
    q.g.tod = SINKS - 1 / day; q.go(6); const m = q.s.mode; q.go(8); ok('at seven, gone round, it lies down as slowly as for anyone: the one land melts into the other, no white', m === 'sink' && q.s.mode === 'out' && q.n === 0 && q.g.melts === 2 && q.g.swaps === 1 && !LOOP.on && LOOP.lap === 0); }
  { const q = game(x0, z0, SINKS - 6 / day); q.go(4); const a = q.s.mode; q.go(4); const b = q.s.mode; q.go(10); ok('at seven, where one began, it lies down before one, and nothing has to melt', a === 'in' && b === 'sink' && q.s.mode === 'out' && !LOOP.on && q.g.melts === 0, `${a} ${b} ${q.s.mode}`); }
  { const q = game(x0, z0, SINKS - 6 / day); q.go(1); q.g.laid = false; q.go(12); const a = q.s.mode; q.g.laid = true; q.go(0.2); ok('and not before the ground under it is there', a === 'in' && q.s.mode === 'sink'); }
  { const q = game(x0, z0, 0.499); q.g.ready = false; q.go(9); const a = [q.s.mode, q.s.c, q.s.grounds]; q.g.ready = true; q.go(6); const b = q.s.c; q.go(9); ok('a phone not ready at noon: it rises as soon as it is, still with no white, and nobody flies meanwhile', a[0] === 'wait' && a[1] === 0 && a[2] && b > 0 && b < 1 && q.s.mode === 'in' && q.n === 0 && q.land === 0); }
  { const q = game(x0, z0, 0.499); q.g.air = true; q.go(16); ok('in the air at noon: nobody is put anywhere', q.s.mode === 'in' && q.n === 0 && q.land === 0 && q.g.air); }
  { const out = [BLOSSOM.x + L.EDGE + 60, BLOSSOM.z], q = game(out[0], out[1], 0.6); q.go(1); q.g.air = true; q.go(6, -20); ok('in over the edge: one white, set down on the ground', q.s.mode === 'in' && q.n === 1 && q.land === 1 && !q.g.air); q.go(8, 20); ok('and out again through another', q.s.mode === 'out' && q.n === 2); }
  { const q = game(BLOSSOM.x + L.EDGE + 60, BLOSSOM.z, 0.4); q.go(8, -20); q.go(8, 20); ok('in the morning one walks in and out as ever', q.s.mode === 'out' && q.n === 0 && q.land === 0); }
  { const q = game(0, 0, 0.6); q.go(1); q.g.x = x0; q.g.z = z0; q.s.step(1 / 30, x0, z0, q.g.tod, true, true); const white = q.f.veil; q.go(4); const a = q.s.mode; q.g.x = 0; q.g.z = 0; q.go(0.1); ok('carried in, it opens all white; carried off, it is flat at once', white === 1 && a === 'in' && q.s.mode === 'out' && !LOOP.on); }
}
{ // the trees seen from afar are the very ones that stand there
  const { planBlossomTrees, planBlossomCell, BLOSSOM_CELL, TREE_KINDS } = await import('../src/wonderFloraPlan.js'); let n = 0, same = 0; for (const [i, j] of [[-362, -26], [-355, -47], [-350, -30]]) { const a = planBlossomCell(i, j).filter((p) => TREE_KINDS.has(p.kind)), b = planBlossomTrees(i * BLOSSOM_CELL, j * BLOSSOM_CELL, (i + 1) * BLOSSOM_CELL, (j + 1) * BLOSSOM_CELL); n += a.length; if (JSON.stringify(a) === JSON.stringify(b)) same++; }
  const c = read('src/curl/crowns.js'), hills = c.match(/HILLS = \[(.*?)\]/)[1].match(/\w+/g), all = [...TREE_KINDS].filter((k) => ['cherry', 'redbud', 'tibetan', 'peach', 'almond'].some((w) => k.startsWith(w))); ok('the trees across the ring are the ones that stand there, every kind of them', n > 10 && same === 3 && all.every((k) => hills.includes(k)) && hills.length === 8, `${n} trees`); }
{ const m = read('src/main.js'), c = read('src/curl/index.js'); ok('one clock for all, one way for all', /createCurl\(\{[^}]*time: worldTime/.test(m) && /BEND\.sx = LOOP\.sx; BEND\.sz = LOOP\.sz/.test(c)); ok('elsewhere it does nothing at all', /if \(!near_ && c <= 0\) \{ awake = false; .*?return; \}/.test(c)); ok('carried off by a storm, it is let go', /if \(twister\.on\) \{ curl\.lay\(\);/.test(m));
  const ko = (await import('../src/i18n/ko.js')).default; ok('its button speaks Korean', ['Curl up the land', 'Lay the land flat'].every((k) => ko[k] || (ko.default && ko.default[k]))); }
{ const f = read('src/seaFlora.js'); ok('and the sea floor is thinned out beside the picture only when told to', /let sharp = false, cone = null/.test(f) && /!sharp \|\| under \|\| !camera \? null/.test(f)); }
{ // the sea floor, thinned out beside a tall phone's picture: nothing in view may go, turned and walked on as far as goes without a look round
  const { createSeaFlora } = await import('../src/seaFlora.js'), make = () => createSeaFlora(new THREE.Scene(), { ready: false, want() {}, get: () => null }), all = make(), few = make(); few.sharp = true;
  const cam = new THREE.PerspectiveCamera(60, 430 / 932, 0.1, 2000), F = new THREE.Frustum(), M = new THREE.Matrix4(), S = new THREE.Sphere(); let lost = 0, seen = 0, a = 0, b = 0;
  const look = (x, z, yaw, pitch) => { cam.rotation.set(pitch, yaw + Math.PI, 0, 'YXZ'); cam.position.set(x - Math.sin(yaw) * 8.5, 4 - pitch * 6, z - Math.cos(yaw) * 8.5); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorld.clone().invert())); };
  const items = (f) => { const out = new Map(); f.group.children.forEach((m, i) => { for (let j = 0; j < m.count; j++) { const k = new THREE.Matrix4(); m.getMatrixAt(j, k); out.set(i + ':' + k.elements.map((e) => e.toFixed(3)).join(), [m, k]); } }); return out; };
  for (const [x, z] of [[-2146, 372], [-2300, 520]]) for (const yaw of [0, 1.7, 3.4, 5]) for (const pitch of [-0.1, -0.4]) {
    look(x, z, yaw, pitch); for (let i = 0; i < 90; i++) for (const f of [all, few]) f.update(x, z, true, 0, false, cam);
    look(x + 3, z + 3, yaw + 0.43, pitch - 0.18); for (const f of [all, few]) f.update(x + 3, z + 3, true, 0, false, cam);
    const A = items(all), B2 = items(few); a += A.size; b += B2.size; for (const [k, [m, mm]] of A) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); if (Math.hypot(mm.elements[12] - x - 3, mm.elements[14] - z - 3) > 55) continue; /* (past there a cell more or less, as they come) */ S.copy(m.geometry.boundingSphere).applyMatrix4(mm); if (F.intersectsSphere(S)) { seen++; if (!B2.has(k)) lost++; } }
  }
  ok('the sea floor beside the picture is left out, nothing in it', seen > 500 && lost === 0 && b < a * 0.8, `${seen} in view, ${lost} lost, ${b} of ${a} drawn`);
}
{ // the ground taken back from the ring: what is asked of it as it truly lies, while the ring still stands, is what it is afterwards
  const L = await import('../src/curl/loop.js'), W = await import('../src/world.js'), { avenueAt } = await import('../src/blossom.js'), { LOOP } = L, [x, z] = avenueAt(0); L.lay(L.choose(W.land, x, z, 2 * Math.PI * R)); L.close(true); L.round(1);
  const px = LOOP.ax + LOOP.sx * 8, pz = LOOP.az + LOOP.sz * 8, a = L.as(L.FLAT, () => W.sample(px, pz).h), Qx = px + LOOP.dx, Qz = pz + LOOP.dz, q = L.pic(() => L.home(Qx, Qz)); ok('the true ground can be asked for while the ring stands', a === W.land(px, pz).h && LOOP.on && LOOP.lap === 1 && Math.abs(q[0] - px) < 1e-6);
  const moved = L.unsew(); ok('taken back, all lies where it truly is, and the picture where it was', moved && !LOOP.on && LOOP.lap === 0 && LOOP.dx === 0 && LOOP.fl === 1 && Math.abs(LOOP.fx - LOOP.Vx) < 1e-9 && W.sample(px, pz).h === a && L.stale(0, 0, 1, 1) && Math.abs(L.pic(() => L.home(Qx, Qz))[0] - px) < 1e-6);
  L.lay(L.choose(W.land, x, z, 2 * Math.PI * R)); ok('and the next day it begins afresh', LOOP.fold && LOOP.fx === 0 && LOOP.fl === 0 && LOOP.alls === LOOP.s); }
{ const m = read('src/main.js'), g = read('src/glider.js'); ok('nothing holds a wing up in there', /down: \(\) => curl\.within/.test(m) && /ceiling: \(x, z, y\) => \(curl\.within/.test(m) && /const target = down\(\) \?/.test(g)); }
{ // jehoon's recordings, Dec 30: dark slivers along the ceiling, and great pale triangles for a single frame as one ran
  const b = read('src/curl/bend.js'), c = read('src/curl/index.js'), f = read('src/farland.js');
  ok('where the two sides overlap at the top, the see-through sheet is painted once', /lay1st\(farland, scene, c > 0\)/.test(b) && /colorWrite: false/.test(b) && /\.\.\.bentOf\(land\), deepOf\(land\)/.test(c));
  const { dress, dressNew, bentOf } = await import('../src/curl/bend.js'), mk = () => new THREE.ShaderMaterial({ vertexShader: FAR_SHADERS.vert(), fragmentShader: FAR_SHADERS.frag() }), land = { group: new THREE.Group(), materials: [mk(), mk()] }, sc = new THREE.Scene(), F = new THREE.Frustum(), tile = (i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(384, 1, 384), land.materials[i]); land.group.add(m); return m; };
  tile(0); tile(1); B.BEND.k = 1 / R; dress(land, sc, F, 1); const m = [tile(0), tile(1)]; for (const q of m) dressNew(q, land, sc, F, 1); ok('a tile laid after the frame was dressed is dressed too, before it is drawn', m.every((q, i) => q.material === bentOf(land)[i]) && m[1].renderOrder === -10);
  const p = tile(0); dressNew(p, land, sc, F, 0); ok('and wears its own on the flat land', p.material === land.materials[0]); B.BEND.k = 0;
  ok('told of every tile as it is laid; and the next ones asked for in time', /api\.laid\(mesh\)/.test(f) && /farland\.laid = /.test(c) && /LOOP\.on \? 24 : 90/.test(f)); }
console.log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
