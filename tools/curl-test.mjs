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
{ const f = read('src/ocean.js'); ok('the near water still has the line that lets it give way to the far sea', f.split(B.NEAR_SEA[0]).length === 2 && f.includes('uniform float uL,') && f.includes('uSeaGlow')); }
{ const f = FAR_SHADERS.frag(), miss = B.FAR_AIR.filter(([a]) => f.split(a).length !== 2).map(([a]) => a.slice(0, 40)); ok('the far land still has every line the trial replaces, once', miss.length === 0, miss.join(' | '));
  const g = B.bentSource('#version 300 es\n// CURLED\n' + f); ok('its haze goes by where it is drawn', g.includes('in vec3 vCurl') && g.includes('vL cuL') && !g.includes('airOver(col, normalize(vv), d')); }

const { isUp, inHills, isLow, NOON, SINKS, FLAT, UP, DOWN } = await import('../src/curl/hours.js');
{ const src = read('src/curl/index.js'), ease = src.match(/const ease = .*?;\n/s)[0], c = src.match(/export function closedAt.*\n/)[0].replace('export ', ''), STAY = +src.match(/STAY = (\d+)/)[1];
  const at = new Function('UP', 'STAY', 'DOWN', `${ease}\n${c}\nreturn closedAt;`)(UP, STAY, DOWN), all = UP + STAY + DOWN; let jump = 0, late = 0; for (let t = 0; t < all * 3; t += 1 / 60) { jump = Math.max(jump, Math.abs(at(t + 1 / 60) - at(t))); if (t > all) late = Math.max(late, at(t)); }
  ok('a round: flat, closed, flat, and no jolt on the way', at(0) === 0 && at(UP + 1) === 1 && at(all + 1) === 0 && jump < 0.006, jump.toFixed(4)); ok('and then it stays flat', late === 0 && /mode = 'down'/.test(src));
  // (in the hills: on its way up or down from wherever it was)
  const move = new Function('UP', 'DOWN', `let c = 0, from = null; ${ease}\n${src.match(/  function toward\(goal, dt\) \{.*?\n  \}/s)[0]}\nreturn (g, dt) => (c = toward(g, dt));`), go = move(UP, DOWN); let v = 0, w = 0, f = 0; jump = 0;
  const run = (g, s) => { for (let i = 0; i < s * 60; i++) { v = go(g, 1 / 60); jump = Math.max(jump, Math.abs(v - w)); w = v; } return v; };
  ok(`in the hills it is up in ${UP} s and down in ${DOWN}`, run(1, UP - 0.5) < 1 && run(1, 0.6) === 1 && run(1, 30) === 1 && run(0, DOWN - 0.5) > 0 && run(0, 0.6) === 0); f = run(1, UP * 0.45); run(0, 0.1); ok('turned round on the way it neither jumps nor sticks', f > 0.2 && jump < 0.006 && run(0, DOWN) === 0 && run(1, UP + 0.1) === 1, jump.toFixed(4)); }
{ const { AVENUE, avenueAt, blossomField, BLOSSOM } = await import('../src/blossom.js');
  ok('up from noon till seven', isUp(NOON) && isUp(0.625) && isUp(18.9 / 24) && !isUp(19 / 24) && SINKS === 19 / 24 && [0, 0.2, 0.45, 0.499, 0.795, 0.95].every((t) => !isUp(t)));
  { const DAY = +read('src/sky.js').match(/DAY_LENGTH = (\d+)/)[1], el = (t) => Math.sin((t - 0.25) * Math.PI * 2) * 0.9 + 0.18; ok('it lies down in the last red after the sun', Math.abs((FLAT - SINKS) * DAY - DOWN) < 1e-6 && el(SINKS) < 0 && el(FLAT) > -0.15, el(FLAT).toFixed(3)); }
  let up = 0, last = 0; for (let u = -AVENUE.len / 2; u <= AVENUE.len / 2; u += 20) { const [x, z] = avenueAt(u); if (inHills(blossomField(x, z))) up++; else last++; } ok('all along the cherry avenue one is well inside', up > 100 && last === 0, `${up}`);
  let turns = 0, was = false, out = 0, into = 0; for (let u = 3800; u > 2000; u -= 2) { const v = inHills(blossomField(AVENUE.x - AVENUE.c * u, AVENUE.z - AVENUE.s * u), was); if (v !== was) { turns++; into = u; } was = v; } for (let u = 2000; u < 3800; u += 2) { const v = inHills(blossomField(AVENUE.x - AVENUE.c * u, AVENUE.z - AVENUE.s * u), was); if (v !== was) { turns++; out = u; } was = v; }
  ok('walking in, it rises once; walking out, it sinks once, a little further out', turns === 2 && out - into > 25, `${out - into} m`); ok('nobody flies into the ceiling', isLow(3) && !isLow(20) && isLow(20, true) && !isLow(40, true));
  ok('outside the hills nothing', !inHills(blossomField(BLOSSOM.x + 3500, BLOSSOM.z), true) && !inHills(blossomField(0, 0), true)); }
{ // the trees seen from afar are the very ones that stand there
  const { planBlossomTrees, planBlossomCell, BLOSSOM_CELL, TREE_KINDS } = await import('../src/wonderFloraPlan.js'); let n = 0, same = 0; for (const [i, j] of [[-362, -26], [-355, -47], [-350, -30]]) { const a = planBlossomCell(i, j).filter((p) => TREE_KINDS.has(p.kind)), b = planBlossomTrees(i * BLOSSOM_CELL, j * BLOSSOM_CELL, (i + 1) * BLOSSOM_CELL, (j + 1) * BLOSSOM_CELL); n += a.length; if (JSON.stringify(a) === JSON.stringify(b)) same++; }
  const c = read('src/curl/crowns.js'), hills = c.match(/HILLS = \[(.*?)\]/)[1].match(/\w+/g), all = [...TREE_KINDS].filter((k) => ['cherry', 'redbud', 'tibetan', 'peach', 'almond'].some((w) => k.startsWith(w))); ok('the trees across the ring are the ones that stand there, every kind of them', n > 10 && same === 3 && all.every((k) => hills.includes(k)) && hills.length === 8, `${n} trees`); }
{ const m = read('src/main.js'), c = read('src/curl/index.js'); ok('one clock for all, one way for all', /createCurl\(\{[^}]*time: worldTime/.test(m) && /BEND\.sx = AVENUE\.c; BEND\.sz = AVENUE\.s/.test(c)); ok('elsewhere it does nothing at all', /if \(!about && c <= 0\) \{ awake = false; if \(was > 0\) lay\(farland\); return; \}/.test(c)); ok('carried off by a storm, it is let go', /if \(twister\.on\) \{ curl\.lay\(\);/.test(m));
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
console.log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
