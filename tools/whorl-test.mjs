// The whorled meadow (src/whorl/, stepped by src/roll/side.js): it joins up all the way round, one can walk all of it, and the way over and back is the
// echo called beside a lone tree, there and here.   node tools/whorl-test.mjs
import { readFileSync } from 'fs';
/* a stand-in page: the vegetation paints its leaf textures on canvases */
const noop = () => {};
const ctx = new Proxy({}, {
  get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h })
    : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop })
    : k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : noop),
  set: (t, k, v) => { t[k] = v; return true; },
});
const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop, setAttribute: noop, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { createElement: el, getElementById: () => null, body: el(), documentElement: el(), addEventListener: noop, querySelector: () => null };
globalThis.addEventListener ??= noop; globalThis.matchMedia ??= () => ({ matches: false, addEventListener: noop }); globalThis.localStorage ??= { getItem: () => null, setItem: noop, removeItem: noop };
const L = await import('../src/whorl/land.js'), A = await import('../src/whorl/answer.js'), M = await import('../src/whorl/map.js'), W = await import('../src/whorl/way.js'), K = await import('../src/roll/kept.js');
const { basinTree, LEA_FIELDS } = await import('../src/greatMeadows.js'), { nearestTree } = await import('../src/leaTree.js'), ko = (await import('../src/i18n/ko.js')).default;
let n = 0, bad = 0; const ok = (what, cond, more = '') => { n++; if (!cond) bad++; console.log((cond ? 'PASS  ' : 'FAIL  ') + what + (more !== '' ? ` (${more})` : '')); }, read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

/* ---------- the land ---------- */
{ const t0 = performance.now(); let most = 0; for (;;) { const t = performance.now(), done = L.bake(2); most = Math.max(most, performance.now() - t); if (done) break; } ok('the land is worked out a little at a time', most < 60, `${(performance.now() - t0).toFixed(0)} ms in all, ${most.toFixed(0)} at most`); }
{ let off = 0, look = 0; const S = L.SHEET; for (let z = L.Z0 + 3; z < L.Z1 - 3; z += 7.3) for (const u of [0, 0.7, 311.3]) off = Math.max(off, Math.abs(L.height(u, z) - L.height(u + L.C, z)), Math.abs(L.drawn(u, z) - L.drawn(u - 3 * L.C, z)));
  for (let j = 0; j < L.NZ; j++) { const a = j * L.NU, q = (k) => Math.abs(S.h[a + ((k + 1) % L.NU)] - S.h[a + k]); look = Math.max(look, q(L.NU - 1) - Math.max(q(L.NU - 2), q(0)) * 1.8); } ok('gone right round, one stands where one stood: no seam', off < 1e-9 && look < 0.6, look.toFixed(2)); }
{ let lo = 1e9, hi = -1e9, steep = 0; const steepAt = []; for (let z = L.WALK0; z <= L.WALK1; z += 2) for (let u = 0; u < L.C; u += 2) { const h = L.drawn(u, z); lo = Math.min(lo, h); hi = Math.max(hi, h); const s = Math.hypot(L.drawn(u + 1, z) - L.drawn(u - 1, z), L.drawn(u, z + 1) - L.drawn(u, z - 1)) / 2; if (s > steep) { steep = s; steepAt[0] = u; steepAt[1] = z; } }
  ok('all of it is dry, and its ridges are high', lo > 0.6 && hi > 24, `${lo.toFixed(1)} … ${hi.toFixed(1)} m`); ok('and none of it too steep to walk', steep < 1.4, `${steep.toFixed(2)} at ${steepAt}`); }
{ // the coil: whoever keeps to a ridge comes round further in by LAP, on the ridge's own other end
  const f = (u, z) => L.coilAt(u, z); let e = 0; for (let z = 200; z < 600; z += 13) { const a = f(-L.C / 2 + 0.01, z), b = f(L.C / 2 - 0.01, z); const d = Math.abs(a - b); e = Math.max(e, Math.min(d, 1 - d)); } ok('its ridges wind: each comes round into another', e < 0.01 && L.LAP / L.COILS === 128, e.toFixed(4)); }
{ const T = L.TREE; let low = 1e9; for (let a = 0; a < 6.28; a += 0.2) low = Math.min(low, L.drawn(T.u + Math.cos(a) * L.BOWL, T.z + Math.sin(a) * L.BOWL)); ok('the tree stands in a hollow of its own', low > L.drawn(T.u, T.z) + 1.5, (low - L.drawn(T.u, T.z)).toFixed(1) + ' m');
  const c = [T.u + W.COME.u, T.z + W.COME.z], cy = L.drawn(...c) + 2.4, ty = L.drawn(T.u, T.z) + 4; let clear = true; for (let k = 0.05; k < 0.97; k += 0.02) if (L.drawn(c[0] + (T.u - c[0]) * k, c[1] + (T.z - c[1]) * k) > cy + (ty - cy) * k) clear = false; ok('and is seen from where one comes to', clear && c[1] > L.WALK0 + 20); }
ok('it is lighter where one comes in than in its depths', L.dayAt(L.TREE.z) > 0.95 && L.dayAt(660) < 0.3);

/* ---------- the tree's answer ---------- */
const play = (o) => { const log = [], a = A.createAnswer({ cross() { log.push(['cross', t]); return o.cross ? o.cross() : true; }, sound: (k) => log.push(['sound', k]) }); let t = 0, top = 0, jump = 0, was = 0; if (o.over) { a.over(); was = a.level; } if (o.other !== undefined) a.heard(o.other, 5); else if (!o.over) a.called(o.d ?? 8);
  const run = (secs, d = o.d ?? 8, may = true, hold = false) => { for (const e = t + secs; t < e; t += 1 / 60) { const l = a.tick(1 / 60, typeof d === 'function' ? d(t) : d, may, hold); top = Math.max(top, l); jump = Math.max(jump, Math.abs(l - was)); was = l; } }; return { a, log, run, get top() { return top; }, get jump() { return jump; } }; };
{ const p = play({}); p.run(A.TAKE - 0.1); ok('called to from beside it, it lights up slowly before it takes one', !p.log.some((q) => q[0] === 'cross') && Math.abs(p.a.level - A.FULL) < 0.01 && p.jump < 0.03 && p.log[0][1] === 1, p.jump.toFixed(3)); p.run(0.3); ok('and then takes one over, once', p.log.filter((q) => q[0] === 'cross').length === 1); }
{ const p = play({ d: 60 }); p.run(5); ok('from farther off it only glimmers', !p.log.some((q) => q[0] === 'cross') && p.top > 0.15 && p.top <= A.FAINT + 1e-9 && p.a.level === 0 && p.a.kind === null); }
{ const p = play({ d: 900 }); p.run(4); ok('a call from very far off, or anywhere else, does nothing here', p.top === 0 && !p.log.length); }
{ const p = play({ other: 5 }); p.run(8); ok('someone else called: one sees it light up, and stays where one is', p.top > 0.55 && !p.log.some((q) => q[0] === 'cross') && p.a.level === 0); }
{ const p = play({}); p.run(6, (t) => 8 + t * 14); ok('gone off before it is done, one is let be', !p.log.some((q) => q[0] === 'cross') && p.a.level === 0); }
{ const p = play({}); p.run(1.2); p.run(5, 8, false); ok('and so when one gets on a ride or is busy', !p.log.some((q) => q[0] === 'cross') && p.a.level === 0); }
{ const p = play({ over: true }); p.run(2, 8, true, true); const held = p.a.level; p.a.called(5); p.run(0.1, 8, true, true); const still = p.a.kind; p.run(4); ok('the tree one comes to is alight, and goes dark once one can see it', held === A.FULL && still === 'over' && p.a.level === 0); }
{ const p = play({ over: true }); p.run(1, 8); p.a.called(5); p.run(A.TAKE + 0.1, 5); ok('called to again at once, it takes one back', p.log.some((q) => q[0] === 'cross') && p.jump < 0.03); }
{ const p = play({ cross: () => false }); p.run(8); ok('not taken after all, its light goes down', p.log.filter((q) => q[0] === 'cross').length === 1 && p.a.level === 0); }
ok('it is never very bright, nor does it flash', A.FULL <= 0.6 && A.RISE >= 1.2 && A.FADE >= 2);

/* ---------- there and back ---------- */
{ // in front of a pretend game: in by one basin's tree, and out by the same one, just as one stood to the tree in there
  let worst = 0, face = 0; for (let f = 0; f < 4; f++) for (const yaw of [-2.4, 0.3, 1.9]) {
    const T = basinTree(f), P = { x: T.x + 6, z: T.z - 5, face: 0.4, vx: 0, vz: 0 }, cam = { yaw, pitch: 0.3, dist: 11 }, io = { P, cam, d: { leaTree: () => null, canCross: () => true }, on: false, flash: { busy: false }, world: { glow() {}, tree: { turn(a) { io.turned = a; } } }, base: null };
    const way = W.WHORL.make({ ...io, get on() { return io.on; }, get base() { return io.base; } }), was = { x: P.x, z: P.z, face: P.face, yaw, vx: 0, vz: 0 }; io.base = way.arrive(was, () => { io.on = true; }).base;
    if (P.x !== W.COME.u || cam.yaw !== Math.PI || nearestTree(P.x, P.z) === undefined) worst = 99; P.x = L.C * 2 + 5; P.z = L.TREE.z - 7; P.face = 0; cam.yaw = Math.PI; const q = way.depart(), a = Math.atan2(q.x - T.x, q.z - T.z), b = Math.atan2(5, -7);
    worst = Math.max(worst, Math.abs(Math.hypot(q.x - T.x, q.z - T.z) - Math.hypot(5, 7))); const turn = Math.atan2(Math.sin(a - b - q.face), Math.cos(a - b - q.face)); face = Math.max(face, Math.abs(turn), Math.abs(Math.cos(q.yaw) - Math.cos(yaw))); }
  ok('one is back beside the very tree one went by, as one stood to the other, and looking that way', worst < 1e-6 && face < 1e-6, `${worst.toExponential(1)}, ${face.toExponential(1)}`); }
ok('never set down inside the trunk', (() => { const q = W.homeBy({ x: 0, z: 0 }, 0.1, 0, 1); return Math.hypot(q.x, q.z) >= 2.19; })());
ok('there is a tree to go by in each of the great meadows', LEA_FIELDS.length === 4 && LEA_FIELDS.every((f, i) => nearestTree(basinTree(i).x, basinTree(i).z) === i));
{ const q = W.whorlStart('', 0, 0), r = W.whorlStart('10,300,1', 0, 0); ok('?whorl opens before the tree, ?whorl=u,z anywhere', q.x === W.COME.u && r.x === 10 && r.z === 300 && r.face === 1 && Math.hypot(q.base.x, q.base.z) > 30000); }
{ const s = () => { const q = new Map(); return { getItem: (k) => q.get(k) ?? null, setItem: (k, v) => q.set(k, v), removeItem: (k) => q.delete(k) }; }; globalThis.localStorage = s(); globalThis.sessionStorage = s(); const a = K.createKept('echo-whorl'), b = K.createKept('echo-roll'); a.keepIn({ x: 1, z: 300, face: 0, yaw: 0, pitch: 0, dist: 9, base: { x: 5, z: 6 } }); ok('shut in there, one is put back there, and not in the autumn', a.keptIn(5, 6)?.z === 300 && b.keptIn(5, 6) === null); }

/* ---------- the map, the words, the rest ---------- */
{ const P = { x: 700, z: 300, face: 0 }, m = M.createWhorlMap({ P, tt: (s, v) => s.replace('{m}', v?.m) }); let round = 0; for (let i = -200; i < 200; i++) if (m.lit(i, 20)) round++; ok('its map shows it once round, and how far the tree is', round === L.C / 16 && /tt\('Tree \{m\} m', \{ m: away\(P\.x, P\.z\) \}\)/.test(readFileSync(new URL('../src/whorl/map.js', import.meta.url), 'utf8')) && M.away(L.C, L.TREE.z - 40) === 40 && m.colour(3, 20) === m.colour(3 - L.C / 16, 20)); }
{ const all = ['src/whorl/way.js', 'src/whorl/map.js'].map(read).join('\n'), said = [...all.matchAll(/tt\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]), more = [...Object.values(W.WHORL.names), W.WHORL.country, ...W.WHORL.back, ...['hint', 'told', 'edge'].map((k) => W.WHORL[k]((s) => s)).flat().filter(Boolean), 'Long grass', 'Winding ridge', 'The tree that takes you back'], miss = [...said, ...more].filter((k) => !ko[k]); ok('all it says is said in Korean too', !miss.length, miss.join(' | ')); }
{ const main = read('src/main.js'), side = read('src/roll/side.js'), css = read('src/style.css'), way = read('src/whorl/way.js');
  ok('the tree hears one’s own call, and other people’s', /side\.passage\.called\(\); whorlSide\.called\(\);/.test(main) && /echoes\.hear\([^;]+; whorlSide\.heard\(m\.x, m\.z\);/.test(main));
  ok('only one of these lands has one at a time', /rollSide\.tick\(dt, [^)]*whorlSide\.busy/.test(main) && /whorlSide\.tick\(dt, [^)]*rollSide\.busy/.test(main) && /either\(lensSide, rollSide, whorlSide\)/.test(main));
  ok('nothing on the map gives it away till one has been', /getWhorled: \(\) => \(progress\.knows\('ow:whorl'\)/.test(main) && W.WHORL.known === 'ow:whorl');
  ok('the wire hook takes its tree; no ride, no camp', !!W.WHORL.hooks && /body\.roll:not\(\.hooks\) #hookBtn/.test(css) && /body\.roll :is\(#campBtn[^)]*#rideBtn/.test(css) && W.WHORL.hooks({ tree: { at: { x: 1, y: 2, z: 3 } } }, [])[0].top === 17.5);
  ok('no page-drawing three.js scene of the other land is made before it is needed', !/createWhorlWorld\(/.test(way) && /if \(w\) return; w = W\.world/.test(side)); }
{ // the grass: home's own blades, with this land's lay, waves and light put in their place (a change of wording at home once left them home's, and nothing said so)
  const THREE = await import('three'), { createMeadowGrass } = await import('../src/whorl/grassView.js'), sc = new THREE.Scene(); createMeadowGrass(sc); const mats = new Set(); sc.traverse((o) => { if (o.material) mats.add(o.material); });
  const near = [...mats].filter((m) => !m.vertexShader.startsWith('#define SHEET')), far = [...mats].filter((m) => m.vertexShader.startsWith('#define SHEET')), all = [...near, ...far];
  ok('its grass lies and goes in waves its own way, near and far', near.length > 0 && far.length === 5 && all.every((m) => /#define WIND gWind/.test(m.vertexShader) && !/const vec2 WIND/.test(m.vertexShader) && ['leaLay', 'leaWave', 'leaGusts', 'leaCrest', 'leaSwirl', 'leaMound', 'gustAt'].every((k) => m.vertexShader.includes(k + 'Home(')) && /p = rollP\(p\); vWorld = p;/.test(m.vertexShader) && /viewMatrix \* vec4\(p, 1\.\)/.test(m.vertexShader)));
  ok('and the far ones wear the light of where they stand', far.every((m) => /vec3 eye = cameraPosition - rollP\(root\)/.test(m.vertexShader) && /dot\(n, gSun\)/.test(m.vertexShader) && /lit \+= vFar/.test(m.fragmentShader) && !/vCloudSh/.test(m.fragmentShader.split('void main')[1]))); }
console.log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
