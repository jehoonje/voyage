// The sky whales, the hanging isles and the jellies (drift.js), drawn, and what they do to one: a whale carries whoever
// stands on it; a jelly throws whoever comes down on it, and its light runs on to the others; the UFO going by scatters them.
//
// The whale is the game's own (models/echo-whale.glb: LICENSES.md), here with a sky inside it. An isle is the spire of this
// place turned upside down (rocks.js) under a flat top of its own, with threads of light let down from its edge.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gltfLoader } from '../glb.js';
import { serverNow } from '../clock.js';
import { whaleSong, bell, carried } from '../echoVoice.js';
import { OU } from './ground.js';
import { SHEETS, MOVING, bakeSheet } from './stand.js';
import { spireShape, rockMaterial } from './rocks.js';
import { tuftMaterial } from './mushrooms.js';
import { NOISE_LOOK } from './sky.js';
import { LIGHT } from './land.js';
import { grovesNear } from './growth.js';
import { whalesNear, whaleAt, islesNear, isleEdge, isleTop, ISLES, DEEP, jelliesOf, jellyAt, SPRING } from './drift.js';
import { hash2, clamp } from '../noise.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, TAU = Math.PI * 2;
const L3 = `vec3(${LIGHT.map((v) => v.toFixed(4)).join(', ')})`, WHALES = 3, SEEN = touch ? 3400 : 4600, ISLE_FAR = touch ? 5200 : 7200, JELLIES = 70;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
const now_ = () => (serverNow() / 1000) % 1e6;

/* ---------- the whale ---------- */
const WHALE_V = /* glsl */ `
#include <fog_pars_vertex>
uniform float uW, uLen; varying vec3 vN, vW, vP;
void main(){
  // nose at −x. It swims up and down, from the shoulders back: where one stands on it hardly moves; the long flippers beat
  vec3 p = position; float x = p.x + .5, k = max(0., x - .35), amp = .125 * k * k, ph = uW * .62 - x * 2.6, dy = sin(ph) * amp, sl = cos(ph) * -2.6 * amp + sin(ph) * .25 * k;
  float fl = smoothstep(.1, .26, abs(p.z)) * (1. - smoothstep(.4, .62, x)); dy += sin(uW * .47 - 1.) * .06 * fl * fl; p.x += fl * .03 * sin(uW * .47); p.y += dy;
  vec3 n = normalize(vec3(normal.x - sl * normal.y, normal.y + sl * normal.x, normal.z)); vec4 wp = modelMatrix * vec4(p, 1.);
  vN = normalize(mat3(modelMatrix) * n); vW = wp.xyz; vP = position; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WHALE_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec3 vN, vW, vP; uniform float uW, uSeed, uCall; uniform samplerCube uStill;
${NOISE_LOOK}
void main(){
  vec3 v = normalize(vW - cameraPosition), n = normalize(vN); float dist = distance(vW, cameraPosition), up = n.y, face = max(dot(-v, n), 0.), rim = pow(1. - face, 2.6), x = vP.x + .5, near = 1. - smoothstep(500., 1500., dist);
  // the sky seen through it, bent; dark along its back, clear underneath
  vec3 rf = refract(v, n, .8), sky = textureLod(uStill, normalize(vec3(rf.x, abs(rf.y) + .05, rf.z)), 2.).rgb;
  float under = smoothstep(.25, -.55, up), skin = f3(vP * 26. + uSeed) * .6 + f3(vP * 71.) * .4;
  vec3 c = mix(vec3(.085, .07, .22), vec3(.16, .13, .36), under) * (.6 + .8 * skin); { float close = 1. - smoothstep(15., 110., dist), m = f3(vP * vec3(180., 260., 260.)) * .6 + f3(vP * vec3(620., 900., 900.)) * .4; c *= mix(1., .45 + 1.15 * m, close); c += vec3(.2, .75, .7) * smoothstep(.62, .78, f3(vP * 95. + 7.)) * close * .16; } // (its hide, close to)
  c += c * max(dot(n, ${L3}), 0.) * 1.5; c = mix(c, sky, .3 + .28 * under);
  // the river of stars it has swallowed: along its belly and up its sides
  vec3 q = vP * vec3(9., 16., 16.) + uSeed; float w = vP.y * 9. + (f3(q * .6) - .5) * 1.6 + .25, band = exp(-w * w * 1.6), cloud = f3(q * 1.7 + vec3(uW * .012, 0., 0.));
  c += (vec3(.3, .95, .85) * smoothstep(.45, .75, cloud) + vec3(.75, .38, 1.05) * smoothstep(.42, .7, 1. - cloud)) * band * (.3 + .5 * under) * (.35 + .9 * f3(q * 4.));
  vec3 g = vP * 150., i = floor(g), o = fract(g) - .5; float h = fract(sin(dot(i, vec3(12.9898, 78.233, 37.719)) + uSeed) * 43758.5453);
  c += mix(vec3(.6, 1., .95), vec3(1.05, .85, 1.2), fract(h * 91.)) * step(.955 - .05 * band, h) * smoothstep(.34, .05, length(o)) * (.45 + .55 * sin(uW * 1.3 + h * 300.)) * (.4 + .9 * band + .5 * under) * near * 1.5;
  // the grooves of its throat, lit from within; and a wave of light down its sides when it sings
  float gr = smoothstep(.5, 1., sin(vP.z * 250.)) * smoothstep(-.015, -.055, vP.y) * smoothstep(.12, -.14, vP.x); c += vec3(.35, 1., .85) * gr * (.14 + .5 * uCall) * mix(.4, 1., near);
  float run = exp(-pow((x - fract(uW * .16) * 1.4 + .2) * 9., 2.)); c += vec3(.4, 1., .9) * run * uCall * (.25 + .5 * band + .4 * rim);
  c += mix(vec3(.42, .34, .95), vec3(.5, 1., .95), .5 + .5 * up) * rim * .55 + vec3(.6, .42, .62) * rim * pow(max(dot(v, ${L3}), 0.), 2.) * .8;
  gl_FragColor = vec4(c, 1.);
  #include <fog_fragment>
}`;
const DUST_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aS; uniform float uW, uLen, uPx; varying float vA, vH;
void main(){ // let go along its sides, left hanging behind it
  float life = fract(aS.w + uW * .03); vec3 p = vec3((aS.x - .42) * .9 + life * .75, (aS.y - .5) * .16 + sin(life * 5. + aS.w * 40.) * .03, (aS.z - .5) * .34 * (1. + life * 1.3)); vH = aS.y;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition; vA = smoothstep(0., .12, life) * (1. - life) * smoothstep(2600., 900., -mvPosition.z); gl_PointSize = clamp(uPx * (.25 + .6 * aS.z) / max(-mvPosition.z, 1.), 1.2, 16.);
  #include <fog_vertex>
}`;
const DUST_F = 'varying float vA, vH; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(mix(vec3(.45, 1., .9), vec3(.9, .65, 1.2), vH) * 1.2, (pow(1. - d, 2.) + smoothstep(.35, .1, d) * .6) * vA); }';

/* ---------- the jelly ---------- */
/** its bell is 1 from middle to edge, its arms hang to about −2.6. aK: what (0 bell, 1 its inside, 2 an arm, 3 the fringe), how far along, which way round */
export function jellyShape() {
  const p = [], k = [], ix = []; const grid = (A, B, at) => { const o = p.length / 3; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const q = at(i / A, j / B); p.push(q[0], q[1], q[2]); k.push(q[3], q[4], q[5]); } for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = o + j * (A + 1) + i, b = a + A + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } };
  grid(28, 9, (i, j) => { const a = -i * TAU, d = Math.sin(j * 1.72), y = Math.cos(j * 1.72) * 0.78; return [Math.cos(a) * d, y, Math.sin(a) * d, 0, j, i]; });
  grid(20, 5, (i, j) => { const a = i * TAU, d = Math.sin(j * 1.6) * 0.8, y = Math.cos(j * 1.6) * 0.5 - 0.04; return [Math.cos(a) * d, y, Math.sin(a) * d, 1, j, i]; });
  for (let q = 0; q < 6; q++) { const a = (q / 6) * TAU, r = hash2(q, 3), l = 1.6 + r; grid(2, 9, (i, j) => { const w = (i - 0.5) * (0.26 * (1 - j) + 0.03), d = 0.22 + 0.1 * Math.sin(j * 7 + r * 6), b = a + Math.sin(j * 9 + r * 9) * 0.35; return [Math.cos(b) * d - Math.sin(b) * w, 0.05 - j * l, Math.sin(b) * d + Math.cos(b) * w, 2, j, q / 6]; }); }
  for (let q = 0; q < 14; q++) { const a = (q / 14) * TAU, l = 0.7 + 1.1 * hash2(q, 8); grid(1, 6, (i, j) => { const w = (i - 0.5) * 0.028 * (1 - 0.6 * j), d = 0.96 - 0.12 * j; return [Math.cos(a) * d - Math.sin(a) * w, -0.12 - j * l, Math.sin(a) * d + Math.cos(a) * w, 3, j, q / 14]; }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(k), 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const JELLY_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec3 aK; attribute vec4 iP, iQ; varying vec3 vN, vW, vK; varying vec2 vI; uniform float uW;
void main(){
  vec3 p = position; float t = uW * 1.7 + iQ.x * 3., beat = pow(.5 + .5 * sin(t), 2.), q = iQ.w, hang = clamp(-p.y, 0., 3.);
  if (aK.x < 1.5) { float e = aK.y * aK.y; p.xz *= 1. - .17 * beat * e; p.y += .1 * beat * (1. - e); p.y *= 1. - .62 * q; p.xz *= 1. + .3 * q; }
  else { p.xz += vec2(sin(t * .6 - hang * 1.7 + aK.z * 9.), cos(t * .5 - hang * 1.5 + aK.z * 7.)) * .13 * hang; p.xz *= 1. - .1 * beat; p.y *= 1. - .1 * beat + .25 * q; }
  float c = cos(iQ.x * 5.), s = sin(iQ.x * 5.); p.xz = mat2(c, s, -s, c) * p.xz; vec3 n = normal; n.xz = mat2(c, s, -s, c) * n.xz; vN = n; vK = aK; vI = iQ.yz; vW = p * iP.w + iP.xyz;
  vec4 mvPosition = viewMatrix * vec4(vW, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const JELLY_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec3 vN, vW, vK; varying vec2 vI; uniform float uW; uniform sampler2D uAirNoise;
float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
void main(){
  vec3 v = normalize(vW - cameraPosition), n = normalize(vN); float rim = pow(1. - abs(dot(v, n)), 2.), thru = pow(max(dot(v, ${L3}), 0.), 3.), al, fl = vI.y, dist = distance(vW, cameraPosition);
  vec3 a = mix(vec3(.3, 1., .86), vec3(.86, .5, 1.15), smoothstep(.35, .75, vI.x)), c; 
  if (vK.x < .5) { float ray = pow(abs(fract(vK.z * 16.) - .5) * 2., 7.) * smoothstep(.12, .5, vK.y), spot = smoothstep(.62, .75, mN(vec2(vK.z * 60., vK.y * 16.))) * smoothstep(.9, .3, vK.y), edge = smoothstep(.88, 1., vK.y);
    c = a * (.35 + .7 * rim + .55 * ray + .45 * spot + .9 * edge) + vec3(.5, .4, .55) * thru * .6; al = .2 + .5 * rim + .24 * ray + .2 * spot + .45 * edge; }
  else if (vK.x < 1.5) { float four = pow(abs(sin(vK.z * 12.566)), .7); c = mix(a, vec3(1.1, .75, 1.1), .4) * (.5 + .9 * four * smoothstep(.9, .3, vK.y)); al = .16 + .5 * four * smoothstep(.95, .35, vK.y); }
  else if (vK.x < 2.5) { float f = mN(vec2(vK.y * 22., vK.z * 40.)); c = mix(a, vec3(1.), .25) * (.45 + .5 * f); al = (.5 * (1. - vK.y) + .1) * (.5 + .7 * f); }
  else { c = a * (.6 + .9 * smoothstep(.8, 1., sin(vK.y * 9. - uW * 2.2 + vK.z * 20.))); al = .6 * (1. - vK.y); }
  c *= 1. + 1.7 * fl; al = min(1., al * (1. + .8 * fl)) * smoothstep(.4, 1.8, dist) * (1. - smoothstep(330., 430., dist)); if (al < .006) discard;
  gl_FragColor = vec4(c, al);
  #include <fog_fragment>
}`;
export const DRIFT_SHADERS = { whale: [WHALE_V, WHALE_F], dust: [DUST_V, DUST_F], jelly: [JELLY_V, JELLY_F] };

/* ---------- the isle ---------- */
/** 1 from middle to edge, its top at 0, its lowest point at −DEEP. v: which; fine 0..2 */
export function isleShape(v, fine) {
  const A = [26, 52, 104][fine], R = [4, 9, 18][fine], D = [2, 4, 7][fine], pos = [], ix = [];
  const sheet = (B, at) => { const o = pos.length / 3; for (let j = 0; j <= B; j++) for (let i = 0; i < A; i++) pos.push(...at(i / A, j / B)); for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = o + j * A + i, b = o + j * A + ((i + 1) % A); ix.push(a, a + A, b, b, a + A, b + A); } };
  sheet(R, (i, j) => { const a = -i * TAU, d = j * isleEdge(v, a), x = Math.cos(a) * d, z = Math.sin(a) * d; return [x, isleTop(v, x, z) - 0.05 * j ** 9, z]; });
  sheet(D, (i, j) => { const a = -i * TAU, k = 1 + 0.04 * Math.sin(j * Math.PI) + 0.07 * hash2(Math.floor(i * 26) % 26, Math.floor(j * 3.99) + v) * Math.sin(j * Math.PI) - 0.42 * j ** 2.6, d = isleEdge(v, a) * k, e = isleEdge(v, a), y0 = isleTop(v, Math.cos(a) * e, Math.sin(a) * e) - 0.05; return [Math.cos(a) * d, y0 - (0.4 + 0.1 * Math.sin(a * 3 + v)) * j, Math.sin(a) * d]; });
  const top = new THREE.BufferGeometry(); top.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); top.setIndex(ix); top.computeVertexNormals();
  // hung under it: one great spire, point down, and lesser ones crowded round
  const parts = [top], hang = (w, x, z, r, l, y, f) => { const deep = spireShape(w, f), p = deep.attributes.position, q = deep.index.array; for (let i = 0; i < p.count; i++) p.setXYZ(i, x + p.getX(i) * r, y - p.getY(i) * l, z + p.getZ(i) * r); for (let i = 0; i < q.length; i += 3) { const t = q[i]; q[i] = q[i + 1]; q[i + 1] = t; } deep.computeVertexNormals(); parts.push(deep); };
  hang(v + 1, 0.05, -0.04, 0.98, DEEP - 0.12, -0.12, fine); for (let k = 0; k < 5; k++) { const a = k * 1.257 + v + hash2(k, v), d = 0.5 + 0.12 * hash2(k, v + 5); hang((k + v) % 4, Math.cos(a) * d, Math.sin(a) * d, 0.42 + 0.1 * hash2(k, 9), 0.55 + 0.4 * hash2(k, v + 3), -0.14, Math.max(0, fine - 1)); }
  for (const g of parts) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const g = mergeGeometries(parts); g.computeBoundingSphere(); return g;
}
/** the threads let down from its edge, by its breadth; aT as a tuft's (mushrooms.js) */
function threads(v) {
  const p = [], t = [], ix = []; for (let k = 0; k < 46; k++) { const a = hash2(k, v + 2) * TAU, d = isleEdge(v, a) * (0.62 + 0.37 * Math.sqrt(hash2(k, 7))), l = 0.25 + 0.75 * hash2(k, 11) ** 1.5, w = 0.0028 + 0.003 * hash2(k, 13), s = hash2(k, 17), y0 = d > 0.8 ? -0.05 : -0.4; let last = null;
    for (let j = 0; j <= 7; j++) { const u = j / 7, x = Math.cos(a) * d + Math.sin(u * 6 + s * 9) * 0.012 * u, z = Math.sin(a) * d + Math.cos(u * 5 + s * 7) * 0.012 * u, q = w * (1.1 - u * 0.7), b = []; for (const e of [-1, 1]) { p.push(x - Math.sin(a) * q * e, y0 - u * l, z + Math.cos(a) * q * e); t.push(0.25 + 0.75 * Math.abs(Math.sin(u * 9 + s * 20)) * (0.4 + 0.6 * u), s); b.push(p.length / 3 - 1); } if (last) ix.push(last[0], last[1], b[0], last[1], b[1], b[0]); last = b; } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(t), 2)); g.setIndex(ix); return g;
}
const MOSS = /* glsl */ `
{ float lie = smoothstep(.6, .85, normalize(vWN).y); vec2 p = vWP.xz; float near = 1. - smoothstep(14., 60., vDist), far_ = 1. - smoothstep(40., 160., vDist);
  float tuft = mN(p * 5.3) * .55 + mN(p * 13.) * .45; vec3 mc = mix(vec3(.03, .15, .165), vec3(.2, .085, .32), smoothstep(.35, .65, mN(p * .11 + 4.) * .7 + mN(p * .6) * .3)) * (.55 + .95 * mix(.5, tuft, near)) * (.6 + .85 * mN(p * 1.1)); diffuseColor.rgb = mix(diffuseColor.rgb, mc, lie * .92); gRockW *= 1. - lie;
  gN = normalize(gN + vec3(mN(p * 1.1 + 1.) - .5, 0., mN(p.yx * 1.1 + 6.) - .5) * .8 * lie * far_);
  vec2 q = p * 1.7, i = floor(q), f = fract(q) - .5; float h = fract(sin(dot(mod(i, 289.), vec2(127.1, 311.7))) * 43758.5453), k = fract(h * 57.31); float dd = length(f - (vec2(k, fract(h * 13.7)) - .5) * .6);
  gGlow += mix(vec3(.3, 1., .8), vec3(.8, .45, 1.2), step(.5, k)) * step(.66, h) * smoothstep(.1, .03, dd) * lie * (.65 + .35 * sin(uT * 1.2 + h * 40.)) * (1. - smoothstep(30., 95., vDist)) * .9; gGlow += vec3(.012, .035, .045) * (1. - lie) * smoothstep(.2, -.9, normalize(vWN).y); }`;

export const isleSheet = (v, g = isleShape(v, 2)) => { SHEETS.isle[v] = bakeSheet(g.attributes.position.array, g.index.array, 96, true, -1); };
export const whaleSheet = (pos, idx) => { SHEETS.whale[0] = bakeSheet(pos, idx, 150, true, -1); };

export function createDrift(scene, sky) {
  const group = new THREE.Group(); group.name = 'other-drift'; scene.add(group);
  const mat = ([v, f], U, more = {}) => new THREE.ShaderMaterial({ uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), OU, { uStill: sky.uniforms.uStill }, U), vertexShader: v, fragmentShader: f, fog: true, ...more });
  const air = { transparent: true, depthWrite: false }, jobs = [], uW = { value: 0 }, uPx = { value: 900 }; let done = false, t = 0;

  /* the isles */
  const rock = rockMaterial(false, MOSS), vine = tuftMaterial(OU), isles = [], lines = [];
  for (let v = 0; v < ISLES; v++) { isles[v] = []; for (const f of [0, 1, 2]) jobs.push(() => { const g = isleShape(v, f), max = [16, 5, 2][f]; if (f === 2) isleSheet(v, g); g.setAttribute('aFoot', new THREE.InstancedBufferAttribute(new Float32Array(max).fill(-1e4), 1)); g.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(max).fill(-1e4), 1)); const m = new THREE.InstancedMesh(g, rock, max); m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = f === 2; m.castShadow = f === 2; group.add(m); isles[v][f] = m; });
    jobs.push(() => { const g = threads(v), put = new THREE.InstancedBufferAttribute(new Float32Array(8 * 4), 4), how = new THREE.InstancedBufferAttribute(new Float32Array(8 * 3), 3); g.setAttribute('aPut', put); g.setAttribute('aHow', how); g.instanceCount = 0; const m = new THREE.Mesh(g, vine); m.frustumCulled = false; m.visible = false; group.add(m); lines[v] = { m, g, put, how }; }); }

  /* the whales */
  const pool = [], W = {}, dust = new Float32Array(110 * 4); for (let i = 0; i < dust.length; i++) dust[i] = hash2(i * 3.1, 7.7 - i); let body = null;
  const stub = new THREE.BufferGeometry(); stub.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); stub.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3)); // (till it is in: so that its shaders can be made with the rest)
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(110 * 3), 3)); dg.setAttribute('aS', new THREE.BufferAttribute(dust, 4));
  for (let i = 0; i < WHALES; i++) { const U = { uW, uPx, uSeed: { value: 0 }, uCall: { value: 0 }, uLen: { value: 100 } }, m = new THREE.Mesh(stub, mat(DRIFT_SHADERS.whale, U)), p = new THREE.Points(dg, mat(DRIFT_SHADERS.dust, U, { ...air, blending: THREE.AdditiveBlending })); m.add(p); p.renderOrder = 7; m.frustumCulled = p.frustumCulled = false; m.visible = false; group.add(m); pool.push({ m, U, w: null, sing: 12 + i * 17, solid: { kind: 'whale', v: 0, x: 0, y: 0, z: 0, sx: 1, sy: 1, sz: 1, leans: false, m: new Float32Array(9), yaw: 0 } }); }
  if (typeof window !== 'undefined' && typeof fetch !== 'undefined') gltfLoader().load('assets/models/echo-whale.glb', (g) => { let m = null; g.scene.traverse((o) => { if (o.isMesh) m = o; }); if (!m) return; m.updateWorldMatrix(true, false); body = m.geometry.clone().applyMatrix4(m.matrixWorld); const b = body.attributes.position, f = new Float32Array(b.count * 3); for (let i = 0; i < b.count; i++) f.set([b.getX(i), b.getY(i), b.getZ(i)], i * 3); /* (it comes packed in whole numbers) */ whaleSheet(f, body.index ? body.index.array : null); for (const q of pool) q.m.geometry = body; }, undefined, () => {});

  /* the jellies */
  const jg = new THREE.InstancedBufferGeometry(), js = jellyShape(); for (const k of ['position', 'normal', 'aK']) jg.setAttribute(k, js.attributes[k]); jg.setIndex(js.index); const iP = new THREE.InstancedBufferAttribute(new Float32Array(JELLIES * 4), 4).setUsage(THREE.DynamicDrawUsage), iQ = new THREE.InstancedBufferAttribute(new Float32Array(JELLIES * 4), 4).setUsage(THREE.DynamicDrawUsage); jg.setAttribute('iP', iP); jg.setAttribute('iQ', iQ); jg.instanceCount = 0;
  const jm = new THREE.Mesh(jg, mat(DRIFT_SHADERS.jelly, { uW }, { ...air, side: THREE.DoubleSide, forceSinglePass: true })); jm.frustumCulled = false; jm.visible = false; jm.renderOrder = 6; group.add(jm);
  let here = [], seen = null; const live = new WeakMap(), state = (j) => { let s = live.get(j); if (!s) live.set(j, (s = { x: j.x, y: j.y, z: j.z, ox: 0, oy: 0, oz: 0, vx: 0, vy: 0, vz: 0, fl: 0, sq: 0, due: 0, at: 0 })); return s; };

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), Sc = new THREE.Vector3(), found = [], gs = []; let ax = 1e9, az = 1e9, on = null;
  const turned = (s) => { const c = Math.cos(s.yaw), q = Math.sin(s.yaw); s.m.set([c, 0, q, 0, 1, 0, -q, 0, c]); };
  return {
    group, get whales() { return pool.filter((q) => q.w); }, get jellies() { return here; }, get on() { return on; }, live: state,
    make(ms = 6) { const t0 = performance.now(); while (jobs.length) { jobs.shift()(); if (performance.now() - t0 > ms) break; } return (done = !jobs.length); },
    /** which isles, whales and groves are about: looked at anew every so many metres */
    place(x, z) {
      if (!done || Math.hypot(x - ax, z - az) < 40) return; ax = x; az = z;
      for (const l of isles) for (const m of l) m.count = 0; for (const l of lines) l.g.instanceCount = 0;
      islesNear(x, z, ISLE_FAR, found).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
      for (const q of found) { const d = Math.hypot(q.x - x, q.z - z); let f = d < 420 ? 2 : d < 1500 ? 1 : 0; const l = isles[q.v]; while (f > 0 && l[f].count >= l[f].instanceMatrix.count) f--; if (l[f].count >= l[f].instanceMatrix.count) continue; M.compose(V.set(q.x, q.y, q.z), Q.setFromAxisAngle(UP, q.yaw), Sc.setScalar(q.r)); l[f].setMatrixAt(l[f].count++, M);
        const n = lines[q.v], k = n.g.instanceCount; if (d < 1700 && k < 8) { n.put.array.set([q.x, q.y, q.z, q.r], k * 4); n.how.array.set([-q.yaw, q.seed % 2 ? 0.2 : 0.5, 1e6], k * 3); n.g.instanceCount = k + 1; } }
      for (const l of isles) for (const m of l) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; } for (const l of lines) { l.m.visible = l.g.instanceCount > 0; l.put.needsUpdate = l.how.needsUpdate = true; }
      const g = grovesNear(x, z, 420, gs).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 2), key = g.map((q) => q.seed).join(); if (key !== seen) { seen = key; here = g.flatMap(jelliesOf).slice(0, JELLIES); }
    },
    /** once a frame, before one moves. P: the player; push: 0..1, how hard what one rides beats the air; → { sprung } the jelly just come down on, or null.
     *  ear: false: no sound */
    update(dt, P, camera, px, push = 0, ear = true) {
      t = now_(); uW.value = t % 20000; uPx.value = px; let hit = null;
      // the whales: the nearest few; whoever stands on one goes with it
      const list = whalesNear(P.x, P.z, SEEN, found).map((w) => ({ w, p: whaleAt(w, t) })); for (const q of list) q.d = Math.hypot(q.p.x - P.x, q.p.z - P.z); list.sort((a, b) => a.d - b.d); MOVING.length = 0;
      for (const o of pool) if (o.w && !list.slice(0, WHALES).some((q) => q.w === o.w)) { o.w = null; o.m.visible = false; if (on === o) on = null; }
      for (const q of list.slice(0, WHALES)) {
        const o = pool.find((e) => e.w === q.w) || pool.find((e) => !e.w), fresh = o.w !== q.w; o.w = q.w; const s = o.solid, yaw = q.p.yaw + Math.PI / 2; // (its nose is at −x)
        if (on === o && !fresh && body) { const c = Math.cos(yaw - s.yaw), e = Math.sin(yaw - s.yaw), dx = P.x - s.x, dz = P.z - s.z; P.x = q.p.x + dx * c + dz * e; P.z = q.p.z - dx * e + dz * c; P.y += q.p.y - s.y; P.face += yaw - s.yaw; }
        s.x = q.p.x; s.y = q.p.y; s.z = q.p.z; s.yaw = yaw; s.sx = s.sy = s.sz = q.w.len; turned(s); if (body && q.d < 260) MOVING.push(s);
        o.m.visible = !!body && q.d < SEEN; o.m.position.set(s.x, s.y, s.z); o.m.rotation.y = yaw; o.m.scale.setScalar(q.w.len); o.U.uSeed.value = q.w.seed % 50; o.U.uCall.value = Math.max(0, o.U.uCall.value - dt / 7);
        if ((o.sing -= dt) <= 0) { o.sing = 34 + Math.random() * 40; if (ear && body && q.d < 1500) { o.U.uCall.value = 1; const h = carried(q.d); whaleSong({ gain: 1.3 * h.gain, cut: h.cut }); } }
      }
      // the jellies
      let n = 0; const c = camera.position, px_ = P.x, py = P.y, pz = P.z;
      for (const j of here) {
        const s = state(j), p = jellyAt(j, t, W); let dx = p.x + s.ox - px_, dy = p.y + s.oy - py, dz = p.z + s.oz - pz, d = Math.hypot(dx, dy, dz) || 1;
        if (push > 0.02 && d < 22) { const f = push * (1 - d / 22) * 160 * dt; s.vx += (dx / d) * f + P.vx * 0.05 * (1 - d / 22); s.vy += (dy / d) * f * 0.6 + f * 0.3; s.vz += (dz / d) * f + P.vz * 0.05 * (1 - d / 22); s.fl = Math.max(s.fl, 0.9); }
        for (const [o, v] of [['ox', 'vx'], ['oy', 'vy'], ['oz', 'vz']]) { s[v] += (-s[o] * 1.1 - s[v] * 1.5) * dt; s[o] = clamp(s[o] + s[v] * dt, -30, 30); }
        s.x = p.x + s.ox; s.y = p.y + s.oy; s.z = p.z + s.oz; if (s.due > 0 && (s.due -= dt) <= 0) s.fl = 1;
        s.fl = Math.max(d < 16 ? 0.35 * (1 - d / 16) : 0, s.fl - dt * 0.8); s.sq = Math.max(0, s.sq - dt * 2.6);
        // come down on it: its bell gives, and throws one
        const top = s.y + j.r * 0.72, was = P.lastY === undefined ? py : P.lastY; if (!hit && !push && P.vy <= 0 && !P.grounded && !P.swim && Math.hypot(s.x - px_, s.z - pz) < j.r + 0.9 && was >= top - 1 && py <= top + 0.25 && py > top - 4 - Math.abs(P.vy) * dt) { hit = j; P.y = top + 0.05; s.sq = 1; s.fl = 1; for (const o of here) if (o !== j) { const e = Math.hypot(o.x - j.x, o.y - j.y, o.z - j.z); if (e < 46) state(o).due = 0.05 + e / 34; } }
        if (Math.hypot(s.x - c.x, s.z - c.z) < 440) { iP.array.set([s.x, s.y, s.z, j.r], n * 4); iQ.array.set([j.ph, j.tint, s.fl, Math.sin(s.sq * Math.PI) * s.sq], n * 4); n++; }
      }
      P.lastY = P.y; jg.instanceCount = n; jm.visible = n > 0; if (n) iP.needsUpdate = iQ.needsUpdate = true;
      if (hit && ear) bell({ f: 261.6 * 2 ** (SCALE[hit.ring < 0 ? Math.floor(hit.ph * 3) % 10 : Math.min(15, hit.ring)] / 12), gain: 0.42, wet: 0.9 }); // (the ring climbs a scale)
      return hit;
    },
    /** after one has moved: is it a whale one stands on now */
    stood(P, world) { const s = P.grounded ? world.riding(P.x, P.z, P.y) : null; on = s ? pool.find((o) => o.solid === s) || null : null; return on; },
    SPRING, dispose() { scene.remove(group); MOVING.length = 0; },
  };
}
