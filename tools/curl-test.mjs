// ?curl (src/curl/): the land curled up overhead. Where a place is drawn, how a round goes, that the bend finds its way into the
// shaders it should and into no others, that the lines it replaces in the far land's shader are still there, that nothing of
// it runs without ?curl.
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
{ const f = FAR_SHADERS.frag(), miss = B.FAR_AIR.filter(([a]) => f.split(a).length !== 2).map(([a]) => a.slice(0, 40)); ok('the far land still has every line the trial replaces, once', miss.length === 0, miss.join(' | '));
  const g = B.bentSource('#version 300 es\n' + f); ok('its haze goes by where it is drawn', g.includes('in vec3 vCurl') && g.includes('dC * (.5') && !g.includes('airOver(col, normalize(vv), d')); }

{ const src = read('src/curl/index.js'), ease = src.match(/const ease = .*?;\n/s)[0], c = src.match(/export function closedAt.*\n/)[0].replace('export ', ''), T = src.match(/UP = (\d+), STAY = (\d+), DOWN = (\d+), REST = (\d+)/).slice(1).map(Number);
  const at = new Function('UP', 'STAY', 'DOWN', 'REST', `${ease}\n${c}\nreturn closedAt;`)(...T); let jump = 0; for (let t = 0; t < T[0] + T[1] + T[2] + T[3]; t += 1 / 60) jump = Math.max(jump, Math.abs(at(t + 1 / 60) - at(t)));
  ok('a round: flat, closed, flat, and no jolt on the way', at(0) === 0 && at(T[0] + 1) === 1 && at(T[0] + T[1] + T[2] + 1) === 0 && jump < 0.006, jump.toFixed(4)); }
{ const m = read('src/main.js'); ok('without ?curl it is never made, and nothing asks for it', /const curl = DEBUG\.has\('curl'\) \? createCurl\(/.test(m) && /if \(curl\) curl\.update\(/.test(m)); 
  const ko = (await import('../src/i18n/ko.js')).default; ok('its button speaks Korean', ['Curl up the land', 'Lay the land flat'].every((k) => ko[k] || (ko.default && ko.default[k]))); }
console.log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
