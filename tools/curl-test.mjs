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

{ const src = read('src/curl/index.js'), ease = src.match(/const ease = .*?;\n/s)[0], c = src.match(/export function closedAt.*\n/)[0].replace('export ', ''), T = src.match(/UP = (\d+), STAY = (\d+), DOWN = (\d+)/).slice(1).map(Number);
  const at = new Function('UP', 'STAY', 'DOWN', `${ease}\n${c}\nreturn closedAt;`)(...T), all = T[0] + T[1] + T[2]; let jump = 0, late = 0; for (let t = 0; t < all * 3; t += 1 / 60) { jump = Math.max(jump, Math.abs(at(t + 1 / 60) - at(t))); if (t > all) late = Math.max(late, at(t)); }
  ok('a round: flat, closed, flat, and no jolt on the way', at(0) === 0 && at(T[0] + 1) === 1 && at(all + 1) === 0 && jump < 0.006, jump.toFixed(4)); ok('and then it stays flat', late === 0 && /mode = 'down'/.test(src)); }
{ const { risen, inHills, NOON, CLOSED, SINKS, FLAT } = await import('../src/curl/hours.js'), { AVENUE, avenueAt, blossomField, BLOSSOM } = await import('../src/blossom.js');
  ok('up from noon, closed from three till five, flat by sundown and all the rest of the day', risen(NOON) === 0 && risen(CLOSED + 1e-4) === 1 && risen(SINKS - 1e-4) === 1 && risen(FLAT) === 0 && [0, 0.2, 0.45, 0.499, 0.785, 0.95].every((t) => risen(t) === 0));
  { const DAY = +read('src/sky.js').match(/DAY_LENGTH = (\d+)/)[1], ease = (u) => u * u * u * (u * (u * 6 - 15) + 10), el = (t) => Math.sin((t - 0.25) * Math.PI * 2) * 0.9 + 0.18; let v = 0, a = 0, w = 0; for (let t = 0.49; t < 0.8; t += 1 / 60 / DAY) { const d = (ease(risen(t + 1 / DAY)) - ease(risen(t))); v = Math.max(v, Math.abs(d)); a = Math.max(a, Math.abs(d - w)); w = d; }
    ok('slowly, and with no jerk anywhere', v < 0.027 && a < 0.0002, `${v.toFixed(4)} a second at the most, ${(DAY * (CLOSED - NOON)).toFixed(0)} s up, ${(DAY * (FLAT - SINKS)).toFixed(0)} s down`); ok('it lies flat as the last of the sun goes', el(FLAT) < 0 && el(FLAT) > -0.03); }
  let up = 0, last = 0; for (let u = -AVENUE.len / 2; u <= AVENUE.len / 2; u += 20) { const [x, z] = avenueAt(u); if (inHills(blossomField(x, z)) === 1) up++; else last++; } ok('all along the cherry avenue one is well inside', up > 100 && last === 0, `${up}`);
  let from = null, to = null, back = 0, was = 0; for (let u = 3800; u > 2000; u -= 2) { const v = inHills(blossomField(AVENUE.x - AVENUE.c * u, AVENUE.z - AVENUE.s * u)); if (v < was - 0.02) back++; was = Math.max(was, v); if (v > 0 && from === null) from = u; if (v === 1 && to === null) to = u; } ok('walking in, it rises over a good stretch of the edge and does not falter', from - to > 200 && from - to < 600 && back === 0, `${from - to} m`);
  ok('outside the hills nothing', inHills(blossomField(BLOSSOM.x + 3500, BLOSSOM.z)) === 0 && inHills(blossomField(0, 0)) === 0); }
{ const m = read('src/main.js'), c = read('src/curl/index.js'); ok('one clock for all, one way for all', /createCurl\(\{[^}]*time: worldTime/.test(m) && /BEND\.sx = AVENUE\.c; BEND\.sz = AVENUE\.s/.test(c)); ok('elsewhere it does nothing at all', /if \(!about && s <= 0\) \{ awake = false; if \(was > 0\) lay\(farland\); return; \}/.test(c)); ok('carried off by a storm, it is let go', /if \(twister\.on\) \{ curl\.lay\(\);/.test(m));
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
