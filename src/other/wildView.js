// The sand rays, the flowers that open where one walks and the singing stones (wild.js), drawn, and what they do.
//   - a ray lies in the sand with its wings out of it, dust running off behind; it leaps clear and is lit from beneath as it
//     goes. The UFO low over the dunes draws five of them up beside it, to race it as long as it stays there
//   - a flower knows where feet have been (uFoot: the last steps, and when): it opens as they pass, and some while after
//     folds up again. Each step among them is a small note
//   - a stone called to sings, and lights as it sings; the tune played back to them opens the ring: a pillar of light one
//     can stand in and be carried up by
import * as THREE from 'three';
import { bell } from '../echoVoice.js';
import { sfx } from '../sfx.js';
import { OU } from './ground.js';
import { land, LIGHT } from './land.js';
import { SHEETS, bakeSheet } from './stand.js';
import { rockMaterial } from './rocks.js';
import { shoalsNear, rayAt, leap, SPAN, fieldsNear, flowersIn, BLOOM_CELL, choirsNear, stonesOf, createTune, NOTES } from './wild.js';
import { hash2, vnoise, clamp, sstep } from '../noise.js';
import { QUALITY } from '../quality.js';
import { serverNow } from '../clock.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, low = QUALITY === 'low', TAU = Math.PI * 2;
const L3 = `vec3(${LIGHT.map((v) => v.toFixed(4)).join(', ')})`, RAYS = 16, FEET = 24, RACE = 5, FLOWERS = low ? 420 : touch ? 950 : 1900, FLOWER_R = low ? 26 : touch ? 36 : 54;
export const OPEN_SECS = 80, LIFT = 17, LIFT_TOP = 95; // s the ring stays open; m/s up in its light; m up to where
const NOISE = 'uniform sampler2D uAirNoise; float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }\n';

/* ---------- a ray ---------- */
/** nose to +z, 1 from middle to wing tip, its tail trailing. aK: how far out (−1..1), how far back (0..1), above or below (1, −1; 0 the tail) */
export function rayShape() {
  const p = [], k = [], ix = [], N = 22, M = 9; const back = (x) => { const a = Math.abs(x); const f = 0.52 - 0.74 * a ** 1.6, b = -0.42 + 0.12 * a; return [f, b + (f - b) * a ** 3.4]; };
  for (const s of [1, -1]) { const o = p.length / 3; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const x = (i / N) * 2 - 1, a = Math.abs(x), v = j / M, [f, b] = back(x), th = (0.15 * (1 - a) ** 1.5 + 0.018 * (1 - a)) * Math.sin(Math.PI * Math.min(1, v * 0.96 + 0.03)) ** 0.7; p.push(x, s > 0 ? th : -th * 0.55, f + (Math.min(b, f - 0.02) - f) * v); k.push(x, v, s); } for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = o + j * (N + 1) + i, b = a + N + 1; if (s > 0) ix.push(a, a + 1, b, a + 1, b + 1, b); else ix.push(a, b, a + 1, a + 1, b, b + 1); } }
  for (const s of [-1, 1]) { const o = p.length / 3; for (let j = 0; j <= 4; j++) for (const e of [-1, 1]) { const u = j / 4; p.push(s * (0.13 + 0.03 * Math.sin(u * 3)) + e * 0.028 * (1 - 0.5 * u), 0.03 + 0.05 * u, 0.44 + 0.26 * u); k.push(s * 0.13, 0.05, 1); } for (let j = 0; j < 4; j++) { const a = o + j * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); } } // (the two horns before its mouth)
  { const o = p.length / 3; for (let j = 0; j <= 12; j++) for (const e of [-1, 1]) { const u = j / 12; p.push(e * 0.022 * (1 - 0.85 * u), 0.03, -0.36 - 1.5 * u); k.push(e * 0.02, 1 + u, 0); } for (let j = 0; j < 12; j++) { const a = o + j * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(k), 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const TURN = /* glsl */ `
mat3 turnOf(vec4 b){ float cy = cos(b.x), sy = sin(b.x), cp = cos(b.y), sp = sin(b.y), cr = cos(b.z), sr = sin(b.z); return mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy) * mat3(1., 0., 0., 0., cp, -sp, 0., sp, cp) * mat3(cr, sr, 0., -sr, cr, 0., 0., 0., 1.); }
`;
const RAY_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec3 aK; attribute vec4 iA, iB; varying vec3 vN, vW, vK, vP; varying float vHigh; uniform float uW;
${TURN}
void main(){
  vec3 p = position; float a = abs(p.x), t = uW * 3.1 + iB.w * 9., beat = sin(t - a * 1.7 - max(0., -p.z) * .5), lift = a * a * .34 * beat + a * .05;
  if (aK.z == 0.) { float u = aK.y - 1.; p.x += sin(t * .8 - u * 4.) * .13 * u; p.y += cos(t * .6 - u * 3.) * .07 * u; } else p.y += lift;
  vec3 n = normal; n.x -= sign(p.x) * a * .62 * beat * step(.5, abs(aK.z)); mat3 m = turnOf(iB); vN = normalize(m * n); vK = aK; vP = position; vW = m * p * iA.w + iA.xyz; vHigh = iA.y;
  vec4 mvPosition = viewMatrix * vec4(vW, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const RAY_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec3 vN, vW, vK, vP; uniform float uW; uniform samplerCube uStill;
${NOISE}
void main(){
  vec3 v = normalize(vW - cameraPosition), n = normalize(vN); if (!gl_FrontFacing) n = -n; float face = max(dot(-v, n), 0.), rim = pow(1. - face, 3.), a = abs(vK.x), up = step(0., vK.z), dist = distance(vW, cameraPosition);
  float skin = mN(vP.xz * 14.) * .6 + mN(vP.xz * 41.) * .4; vec3 c = mix(vec3(.3, .27, .5), mix(vec3(.05, .055, .17), vec3(.12, .09, .27), skin), up); c *= .55 + 1.5 * max(dot(n, ${L3}), 0.);
  c += textureLod(uStill, reflect(v, n) * vec3(1., .9, 1.) + vec3(0., .1, 0.), 3.).rgb * (.1 + .4 * rim) * up;
  // lines of light running out along its wings, and rows of spots down its back
  float q = vK.y * 5. + a * 1.6, line = pow(abs(fract(q) - .5) * 2., 14.) * smoothstep(.08, .3, a) * smoothstep(1., .75, a), run = .35 + .65 * smoothstep(.2, 1., sin(a * 7. - uW * 2.4 + vK.y * 3.) * .5 + .5);
  vec2 g = vec2(vP.x * 9., vP.z * 11.), o = fract(g) - .5; float sp = smoothstep(.3, .14, length(o) + (mN(floor(g) * 3.7) - .4) * .35) * smoothstep(.7, .1, a);
  c += vec3(.28, 1., .84) * line * run * (up > .5 ? .85 : .5) + vec3(.62, .5, 1.05) * sp * .34 * up + vec3(.4, 1., .9) * smoothstep(.9, 1., a) * .5;
  if (vK.z == 0.) c = mix(vec3(.08, .07, .2), vec3(.3, 1., .85), smoothstep(1.4, 2., vK.y) * (.5 + .5 * sin(uW * 2. + vK.y * 6.)));
  c += vec3(.5, .42, .7) * rim * .5; gl_FragColor = vec4(c, 1.);
  #include <fog_fragment>
}`;
/** the dust off one: from its wings back. aW: along (0..1), across (−1..1), which sheet */
const WAKE_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec3 aW; attribute vec4 iA, iB; varying vec3 vA, vW; varying float vK_, vS_; uniform float uW;
void main(){
  float u = aW.x, s = iA.w, c = cos(iB.x), q = sin(iB.x), w = aW.z; vec3 p; float len = 4.6;
  if (w < .5) p = vec3(aW.y * (.72 + 1.1 * u), .05 + .12 * u, .1 - u * len); else { float k = w < 1.5 ? -1. : 1., h = (aW.y * .5 + .5); p = vec3(k * (.6 + .95 * u + h * .35 * (.3 + u)), h * (.1 + .75 * sqrt(u)) * (1. - .45 * u), .15 - u * len); }
  p *= s; p = vec3(p.x * c + p.z * q, p.y, -p.x * q + p.z * c); vA = aW; vS_ = iB.w; vK_ = iB.z; vW = p + vec3(iA.x, iA.y, iA.z);
  vec4 mvPosition = viewMatrix * vec4(vW, 1.); gl_Position = projectionMatrix * mvPosition; gl_Position.z -= .0012 * gl_Position.w;
  #include <fog_vertex>
}`;
const WAKE_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec3 vA, vW; varying float vK_, vS_; uniform vec3 uMistC; uniform float uW;
${NOISE}
void main(){
  float u = vA.x, e = vA.z < .5 ? 1. - smoothstep(.55, 1., abs(vA.y)) : smoothstep(1., .1, vA.y * .5 + .5) * smoothstep(-.02, .2, vA.y * .5 + .5), n = mN(vW.xz * .9 + vS_ * 7.) * .5 + mN(vW.xz * 2.3 + vW.y * 1.7 - uW * .4) * .3 + mN(vW.xz * 6. + vW.y * 5.) * .2;
  float al = smoothstep(.34 + .3 * u, .72 + .2 * u, n + .12) * e * smoothstep(0., .06, u) * pow(1. - u, 1.3) * vK_ * (vA.z < .5 ? .62 : .8) * smoothstep(1., 5., distance(vW, cameraPosition)); if (al < .006) discard;
  gl_FragColor = vec4(uMistC * (.62 + .55 * n) + vec3(.18, .12, .18) * pow(max(dot(normalize(vW - cameraPosition), ${L3}), 0.), 3.), al);
  #include <fog_fragment>
}`;
function wakeShape() { const w = [], ix = []; for (const s of [0, 1, 2]) { const o = w.length / 3; for (let j = 0; j <= 10; j++) for (let i = 0; i <= 4; i++) w.push(j / 10, (i / 4) * 2 - 1, s); for (let j = 0; j < 10; j++) for (let i = 0; i < 4; i++) { const a = o + j * 5 + i, b = a + 5; ix.push(a, b, a + 1, a + 1, b, b + 1); } } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(w), 3)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(w.length), 3)); g.setIndex(ix); return g; }

/* ---------- a flower ---------- */
/** aK: what (0 its stem, 1 a petal, 2 its heart, 3 a leaf), how far along, which side (−1..1), which way round */
export function flowerShape() {
  const k = [], ix = []; const strip = (kind, n, w, a) => { const o = k.length / 4; for (let j = 0; j <= n; j++) for (let i = 0; i <= w; i++) k.push(kind, j / n, (i / w) * 2 - 1, a); for (let j = 0; j < n; j++) for (let i = 0; i < w; i++) { const e = o + j * (w + 1) + i, f = e + w + 1; ix.push(e, e + 1, f, e + 1, f + 1, f); } };
  strip(0, 3, 1, 0); for (let q = 0; q < 6; q++) strip(1, 4, 2, (q / 6) * TAU); for (let q = 0; q < 3; q++) strip(2, 1, 1, (q / 3) * Math.PI); for (let q = 0; q < 3; q++) strip(3, 3, 1, (q / 3) * TAU + 0.5);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(k), 4)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((k.length / 4) * 3), 3)); g.setIndex(ix); return g;
}
const FLOWER_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aK, iA; attribute vec2 iB; varying vec4 vK; varying vec3 vC, vW; varying float vO; uniform float uT, uClock; uniform vec3 uEye; uniform vec4 uFoot[${FEET}];
void main(){
  float o = 0.; for (int i = 0; i < ${FEET}; i++) { vec4 f = uFoot[i]; float t = uClock - f.z, d = distance(iA.xz, f.xy); if (f.w <= 0. || d > 5.5) continue; t -= d * .13; o = max(o, f.w * (1. - smoothstep(2.4, 5.2, d)) * smoothstep(0., .75, t) * (1. - smoothstep(11., 17., t))); }
  o = max(o, .13 * pow(.5 + .5 * sin(uT * .5 - (iA.x * .6 + iA.z * .4) * .12), 3.)); o *= 1. + .12 * sin(min(1., o) * 3.1416); // (they stir in their sleep: a slow breath going over all of them)
  float h = iA.w, near = 1. - smoothstep(${(FLOWER_R * 0.68).toFixed(1)}, ${FLOWER_R.toFixed(1)}, distance(iA.xz, uEye.xz)), top = .7, t = aK.y, s = aK.z; vec3 p; float q = aK.w + iB.x;
  vec2 dir = vec2(cos(q), sin(q)), across = vec2(-dir.y, dir.x);
  if (aK.x < .5) { vec3 e = normalize(uEye - iA.xyz); p = vec3(normalize(vec2(-e.z, e.x)) * s * .011, 0.).xzy + vec3(0., t * top, 0.); }
  else if (aK.x < 1.5) { float a = mix(.1, 1.02, o), b = a + t * mix(-.24, .52, o), r = .36 * t * sin(b) + .022, y = .36 * t * cos(b), w = .105 * sin(3.1416 * pow(t, .72)) * mix(.62, 1.12, o) + .006; p = vec3(dir.x * r, top + y, dir.y * r); p.xz += across * s * w; p.y += abs(s) * w * mix(.1, .34, o); p.xz -= dir * abs(s) * abs(s) * w * mix(.45, .1, o); }
  else if (aK.x < 2.5) { p = vec3(dir.x * s * .032 * (1. - .55 * t), top + .01 + t * .13 * (.3 + .7 * o), dir.y * s * .032 * (1. - .55 * t)); }
  else { float r = .24 * t; p = vec3(dir.x * r, .1 + .22 * t - .2 * t * t, dir.y * r); p.xz += across * s * .03 * sin(3.1416 * min(1., t * .9 + .1)); }
  near *= smoothstep(.45, 1.7, distance(uEye, iA.xyz + vec3(0., top * h, 0.))); // (none across the eye)
  p *= h * near; p.xz += vec2(.83, .56) * (sin(uT * 1.4 + iA.x * .5 + iA.z * .3) * .5 + sin(uT * 3.1 + iA.x) * .15 + .25) * .1 * p.y; p += iA.xyz; vK = aK; vO = min(1., o); vW = p; float c = iB.y; vC = c < .5 ? mix(vec3(.3, 1., .84), vec3(.5, .62, 1.15), c * 2.) : mix(vec3(.5, .62, 1.15), vec3(1.1, .5, .95), c * 2. - 1.);
  vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FLOWER_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec4 vK; varying vec3 vC, vW; varying float vO;
void main(){
  float t = vK.y, s = abs(vK.z), o = vO; vec3 c; float thru = pow(max(dot(normalize(vW - cameraPosition), ${L3}), 0.), 2.);
  if (vK.x < .5) c = mix(vec3(.03, .06, .13), vC * .3, t * (.3 + .7 * o));
  else if (vK.x < 1.5) { float vein = smoothstep(.16, .0, s) + .5 * pow(abs(fract(t * 5. - s * 1.2) - .5) * 2., 8.) * (1. - s); c = mix(vec3(.13, .1, .3), vC * .5, .25 + .75 * o) * (.5 + .6 * t) + vC * (vein * (.12 + .5 * o) + smoothstep(.72, 1., t) * (.22 + .45 * o) + smoothstep(.7, 1., s) * .2 * o) + mix(vC, vec3(1.), .5) * exp(-t * 5.) * o * .8 + vC * thru * .25; }
  else if (vK.x < 2.5) { c = mix(vC, vec3(1.15, 1.1, .9), .6) * (.18 + .72 * o) * (.45 + .75 * t); }
  else c = mix(vec3(.03, .07, .13), vC * .26, t);
  gl_FragColor = vec4(c, 1.);
  #include <fog_fragment>
}`;

/* ---------- a stone, and the light of the ring ---------- */
/** 1 tall, about 1 from its middle to its side: a worn slab, broken off at a slant. grow: a skin that much outside it */
export function pillarShape(v, grow = 0) {
  const A = 20, B = 14, p = [], a_ = [], ix = [], r = (k) => hash2(v * 19 + k, v * 7 + 2), at = (i, t) => { const a = -(i / A) * TAU, c = Math.cos(a), s = Math.sin(a), q = (Math.abs(c) ** 3.2 + Math.abs(s / 0.62) ** 3.2) ** (-1 / 3.2), k = q * (1 - 0.26 * t - 0.1 * t * t + 0.16 * Math.exp(-t * 9)) * (1 + 0.05 * vnoise(c * 2 + v * 5, t * 7 + s * 2) + 0.03 * vnoise(c * 6, t * 19 + s * 6 + v)) + grow; return [c * k, t * (1 - 0.09 * (0.5 + 0.5 * Math.cos(a + r(1) * 6)) * sstep(0.7, 1, t)) - (t ? 0 : 0.03), s * k]; };
  for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { p.push(...at(i, j / B)); a_.push(i / A, j / B); } for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  if (!grow) { const o = p.length / 3; let y = 0; for (let i = 0; i < A; i++) { const q = at(i, 1); p.push(...q); a_.push(0, 1); y += q[1] / A; } p.push(0, y + 0.012, 0); a_.push(0, 1); for (let i = 0; i < A; i++) ix.push(o + i, o + ((i + 1) % A), o + A); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(a_), 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export const pillarSheet = (v, g = pillarShape(v)) => { SHEETS.pillar[v] = bakeSheet(g.attributes.position.array, g.index.array, 34); };
const RUNE_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec2 aU; attribute vec4 iS; varying vec2 vU; varying vec4 vS; varying vec3 vW;
void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vU = aU; vS = iS; vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition; gl_Position.z -= .0006 * gl_Position.w;
  #include <fog_vertex>
}`;
const RUNE_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec2 vU; varying vec4 vS; varying vec3 vW; uniform float uT; // vS: how brightly it sings, its note, how tall it is, a number of its own
void main(){
  // rings cut round it, as many as its note is high; above them one round sign; light runs up through them as it sings
  float H = vS.z, y = vU.y * H, n = vS.y + 1., lit = vS.x, k = 0., turn = fract(vU.x * 2.) - .5, side = turn * 3.6; // (metres across either broad face)
  float base = H * .34; for (float i = 0.; i < 5.; i++) if (i < n) { float d = abs(y - base - i * .5); k = max(k, smoothstep(.1, .055, d) * step(.09, abs(fract(vU.x * (9. + i * 4.) + i * .37) - .5)) + .55 * smoothstep(.17, .15, d) * smoothstep(.12, .14, d)); }
  vec2 q = vec2(side, y - H * .34 - n * .5 - 1.05); float r = length(q), a_ = atan(q.y, q.x), sign_ = smoothstep(.06, .03, abs(r - .78)) + smoothstep(.05, .025, abs(r - .6)) * step(.25, fract(a_ * 1.9099 + n * .2)) + smoothstep(.2, .15, r) + smoothstep(.06, .03, abs(r - .36)) * step(1.5, n);
  sign_ += smoothstep(.05, .02, abs(sin(a_ * n * .5 + .4)) * r) * step(.36, r) * step(r, .6); k = max(k, sign_); k += .5 * smoothstep(.07, .03, abs(y - .75)) + .35 * smoothstep(.05, .02, abs(y - .95));
  float edge = exp(-pow((vU.y - fract(uT * .5 + vS.w)) * 6., 2.)); vec3 c = mix(vec3(.3, 1., .84), vec3(.85, .6, 1.2), vS.y / 4.);
  float a = k * (.34 + .1 * sin(uT * .8 + vS.w * 20.) + 1.4 * lit) + lit * (.12 + .35 * edge); if (a < .004) discard; gl_FragColor = vec4(c * a * exp(-distance(vW, cameraPosition) / 900.), 1.);
}`;
const BEAM_V = /* glsl */ `varying vec2 vU; varying vec3 vW, vN; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const BEAM_F = /* glsl */ `varying vec2 vU; varying vec3 vW, vN; uniform float uT, uK;
${NOISE}
void main(){ vec3 v = normalize(vW - cameraPosition); float face = abs(dot(normalize(vN.xz + 1e-4), normalize(v.xz + 1e-4))), body = pow(face, 1.6), n = mN(vec2(vU.x * 26., vU.y * 9. - uT * 1.1)) * .55 + mN(vec2(vU.x * 60., vU.y * 34. - uT * 3.2)) * .45, rise = smoothstep(uK * 1.15, uK * 1.15 - .15, vU.y);
  float a = body * (.1 + .5 * smoothstep(.45, .85, n)) * rise * pow(1. - vU.y, 1.2) * uK * smoothstep(.5, 4., distance(vW, cameraPosition)); if (a < .003) discard; gl_FragColor = vec4(mix(vec3(.35, 1., .86), vec3(.8, .62, 1.2), vU.y) * a * 1.25, 1.); }`;
const DISC_V = `varying vec2 vP; void main(){ vP = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_Position.z -= .003 * gl_Position.w; }`;
const DISC_F = /* glsl */ `varying vec2 vP; uniform float uT, uK, uSing;
void main(){ float r = length(vP), a = atan(vP.y, vP.x) / 6.2831853 + .5, w = fwidth(r) + .004; float ring = smoothstep(.012 + w, .004, abs(r - .93)) + smoothstep(.008 + w, .002, abs(r - .5)) + smoothstep(.008 + w, .002, abs(r - .3)) + smoothstep(.01 + w, .003, abs(r - .72)) * step(.25, fract(a * 20. + uT * .03));
  float star = smoothstep(.02, .0, abs(fract(a * 5.) - .5) * r) * step(.3, r) * step(r, .93), run = smoothstep(.12, 0., abs(r - fract(uT * .35))) * (.3 + uSing); float g = (ring + star * .7) * (.1 + .35 * uSing + .8 * uK) + run * ring + uK * .5 * exp(-r * r * 9.); if (r > 1. || g < .004) discard; gl_FragColor = vec4(mix(vec3(.35, 1., .86), vec3(.8, .6, 1.2), r) * g, 1.); }`;
export const WILD_SHADERS = { ray: [RAY_V, RAY_F], wake: [WAKE_V, WAKE_F], flower: [FLOWER_V, FLOWER_F], rune: [RUNE_V, RUNE_F], beam: [BEAM_V, BEAM_F], disc: [DISC_V, DISC_F] };

export function createWild(scene, sky) {
  const group = new THREE.Group(); group.name = 'other-wild'; scene.add(group); const uW = { value: 0 }, uClock = { value: 0 }, uK = { value: 0 }, uSing = { value: 0 }, jobs = []; let done = false, clock = 0;
  const mat = ([v, f], U, fog, more = {}) => new THREE.ShaderMaterial({ uniforms: Object.assign(fog ? THREE.UniformsUtils.merge([THREE.UniformsLib.fog]) : {}, OU, { uStill: sky.uniforms.uStill }, U), vertexShader: v, fragmentShader: f, fog, ...more }), light = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const add = (g, m, order = 0) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = order; group.add(o); return o; }, inst = (g, k, n, max) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
  /* rays */
  const rg = new THREE.InstancedBufferGeometry(), rs = rayShape(); for (const k of ['position', 'normal', 'aK']) rg.setAttribute(k, rs.attributes[k]); rg.setIndex(rs.index); const rA = inst(rg, 'iA', 4, RAYS), rB = inst(rg, 'iB', 4, RAYS), rays = add(rg, mat(WILD_SHADERS.ray, { uW }, true, { side: THREE.DoubleSide }));
  const wg = wakeShape(), wA = inst(wg, 'iA', 4, RAYS), wB = inst(wg, 'iB', 4, RAYS), wake = add(wg, mat(WILD_SHADERS.wake, { uW }, true, { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), 5);
  const race = Array.from({ length: RACE }, (_, i) => ({ k: 0, side: i % 2 ? 1 : -1, out: [4.6, 5.4, 8.5, 9.5, 2][i], back: [5, 10, 17, 23, 34][i], /* (ahead of it, where a tall narrow screen sees them) */ x: 0, z: 0, yaw: 0, ph: hash2(i, 9) * 20, bank: 0, was: 0 })); let racing = 0;
  /* flowers */
  const feet = Array.from({ length: FEET }, () => new THREE.Vector4(0, 0, -99, 0)), fg = flowerShape(), fA = inst(fg, 'iA', 4, FLOWERS), fB = inst(fg, 'iB', 2, FLOWERS); fg.instanceCount = 0; const flowers = add(fg, mat(WILD_SHADERS.flower, { uFoot: { value: feet }, uClock }, true, { side: THREE.DoubleSide })); let foot = 0, fx = 1e9, fz = 1e9, inField = false, step = 0;
  /* stones */
  const rock = rockMaterial(), pill = [], rune = [], state = new Map(); let choir = null, near = [], voices = [], last = -1, ax = 1e9, az = 1e9;
  for (let v = 0; v < 2; v++) jobs.push(() => { const g = pillarShape(v); pillarSheet(v, g); g.setAttribute('aFoot', new THREE.InstancedBufferAttribute(new Float32Array(24), 1)); g.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(24).fill(-1e4), 1)); const m = new THREE.InstancedMesh(g, rock, 24); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; group.add(m); pill[v] = m;
    const q = pillarShape(v, 0.012); q.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(24 * 4), 4)); const n = new THREE.InstancedMesh(q, mat(WILD_SHADERS.rune, {}, true, light), 24); n.count = 0; n.visible = false; n.frustumCulled = false; n.renderOrder = 6; group.add(n); rune[v] = n; });
  const beam = add(new THREE.CylinderGeometry(4.6, 3.1, LIFT_TOP + 30, 36, 1, true).translate(0, (LIFT_TOP + 30) / 2, 0), mat(WILD_SHADERS.beam, { uK }, false, { ...light, side: THREE.DoubleSide, forceSinglePass: true }), 7), disc = add(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2).scale(12, 1, 12), mat(WILD_SHADERS.disc, { uK, uSing }, false, light), 3);
  const know = (q) => { const k = q.seed + ':' + Math.round(q.x); let s = state.get(k); if (!s) { stonesOf(q); state.set(k, (s = { q, tune: createTune(q.tune), lit: [0, 0, 0, 0, 0], hold: [0, 0, 0, 0, 0], open: 0 })); } return s; };
  const sound = (s, k, gain, x, z) => { const p = stonesOf(s.q)[k], d = Math.hypot(p.x - x, p.z - z), f = 196 * 2 ** (NOTES[p.note] / 12); bell({ f, gain: gain / (1 + d / 60), wet: 1 }); bell({ f: f * 2, gain: (gain * 0.25) / (1 + d / 60), wet: 1 }); };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), Sc = new THREE.Vector3(), R = {}, S = {}, sh = [], ev = { lift: false, said: null };
  const high = (x, z) => land(x, z, S).h;
  let ears = [0, 0];
  return {
    group, race, feet, get choir() { return choir; }, get shoals() { return sh; }, get singing() { return voices.length > 0; }, know,
    make(ms = 6) { const t0 = performance.now(); while (jobs.length) { jobs.shift()(); if (performance.now() - t0 > ms) break; } return (done = !jobs.length); },
    /** what is about, looked at anew every so many metres */
    place(x, z) {
      if (!done) return; if (Math.hypot(x - ax, z - az) > 40) { ax = x; az = z;
        choirsNear(x, z, touch ? 1500 : 2200, near).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); near.length = Math.min(near.length, 8);
        for (const m of [...pill, ...rune]) m.count = 0; for (const q of near) for (const p of stonesOf(q)) { const m = pill[p.v], n = rune[p.v], i = m.count++; n.count = m.count; M.compose(V.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.yaw), Sc.set(p.w, p.h, p.w)); m.setMatrixAt(i, M); n.setMatrixAt(i, M); m.geometry.attributes.aFoot.array[i] = p.y + 0.4; n.geometry.attributes.iS.array.set([0, p.note, p.h, hash2(p.x, p.z)], i * 4); p.at = i; }
        for (const m of [...pill, ...rune]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; } for (const m of pill) m.geometry.attributes.aFoot.needsUpdate = true; }
      if (Math.hypot(x - fx, z - fz) > 8) { fx = x; fz = z; let n = 0; if (fieldsNear(x, z, FLOWER_R, sh).length) { const c = BLOOM_CELL, r = Math.ceil(FLOWER_R / c), i0 = Math.floor(x / c), j0 = Math.floor(z / c), cs = []; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1) cs.push([i, j]); cs.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2); for (const [i, j] of cs) for (const q of flowersIn(i0 + i, j0 + j)) { if (n >= FLOWERS) break; fA.array.set([q.x, q.y, q.z, q.s], n * 4); fB.array.set([q.yaw, q.tint], n * 2); n++; } } fg.instanceCount = n; flowers.visible = n > 0; if (n) fA.needsUpdate = fB.needsUpdate = true; }
    },
    /** once a frame, before one moves. fly: up on the UFO. → { lift: in the light of an open ring, said: 'wrong' | 'open' | 'heard' | null, at: which ring } */
    update(dt, P, camera, fly = false, ear = true) {
      clock += dt; uClock.value = clock; const t = (serverNow() / 1000) % 1e6; uW.value = t % 20000; ev.lift = false; ev.said = null; ears = [P.x, P.z]; if (!done) return ev; let n = 0; const put = (x, y, z, s, yaw, pitch, bank, ph, up, sand) => { if (n >= RAYS) return; rA.array.set([x, y, z, s], n * 4); rB.array.set([yaw, pitch, bank, ph], n * 4); wA.array.set([x, sand, z, s], n * 4); wB.array.set([yaw, 0, clamp(1 - up / 1.6, 0, 1), ph], n * 4); n++; };
      // the shoals, by the clock
      for (const q of shoalsNear(P.x, P.z, touch ? 460 : 640, sh)) for (let i = 0; i < q.n; i++) { rayAt(q, i, t, R); const h0 = high(R.x, R.z), h1 = high(R.x + Math.sin(R.yaw) * 3, R.z + Math.cos(R.yaw) * 3); put(R.x, h0 + 0.35 + R.up, R.z, SPAN * (0.8 + 0.45 * hash2(q.seed, i)), R.yaw, Math.atan((h1 - h0) / 3) * (1 - Math.min(1, Math.max(0, R.up))) + R.climb * 0.55, R.bank, i + q.seed % 7, R.up, h0); }
      // the ones that race the UFO: up out of the sand beside it, and with it while it stays low
      const sp = Math.hypot(P.vx, P.vz), gd = high(P.x, P.z), want = fly && sp > 26 && P.y - gd < 11 && gd > 1.2 && S.rock < 0.35 ? 1 : 0; racing += (want - racing) * Math.min(1, dt * (want ? 0.9 : 1.6)); if (racing < 0.02 && !want) racing = 0;
      if (racing > 0) { const dx = sp > 1 ? P.vx / sp : Math.sin(P.face), dz = sp > 1 ? P.vz / sp : Math.cos(P.face), yaw = Math.atan2(dx, dz); race.forEach((r, i) => {
        const in_ = clamp(racing * 1.5 - i * 0.1, 0, 1), x = P.x + dz * r.side * (r.out + Math.sin(clock * 0.9 + i) * 1.3) + dx * (r.back + Math.sin(clock * 0.6 + i * 2) * 2.5), z = P.z - dx * r.side * (r.out + Math.sin(clock * 0.9 + i) * 1.3) + dz * (r.back + Math.sin(clock * 0.6 + i * 2) * 2.5); if (in_ <= 0) return; let q = yaw - r.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); r.yaw += q * Math.min(1, dt * 7); r.bank += (clamp(-q * 2.2, -0.7, 0.7) - r.bank) * Math.min(1, dt * 6);
        leap(clock, 2.9 + i * 0.5, r.ph, R); const h0 = high(x, z); if (h0 < 0.8) return; const y = Math.max(h0, high(x + dx * 4, z + dz * 4) - 1.2) + 0.35 + R.up - (1 - in_) * 2.5; if (r.was > 1 && R.up <= 1 && ear && sp > 20) sfx.play('jump', { vol: 0.22, rate: 0.55, jitter: 0.2 }); r.was = R.up; put(x, y, z, SPAN * (0.85 + 0.3 * hash2(i, 5)), r.yaw, R.climb * 0.5, r.bank, i * 1.7, R.up + (1 - in_) * 2, h0); }); }
      rg.instanceCount = wg.instanceCount = n; rays.visible = wake.visible = n > 0; if (n) for (const a of [rA, rB, wA, wB]) a.needsUpdate = true;
      // feet among the flowers
      const f0 = flowers.visible, off = P.y - gd; if (f0 && off < (fly ? 9 : 2.2)) { const l = feet[(foot + FEET - 1) % FEET]; if (Math.hypot(l.x - P.x, l.y - P.z) > (fly ? 3 : 1.15) || clock - l.z > 6) { feet[foot].set(P.x, P.z, clock, 1); foot = (foot + 1) % FEET; inField = fieldsNear(P.x, P.z, 0, sh).some((f) => Math.hypot(f.x - P.x, f.z - P.z) < f.r); if (ear && inField && clock - step > 0.24) { step = clock; bell({ f: 523.3 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.floor(hash2(Math.floor(P.x / 2), Math.floor(P.z / 2)) * 8)] / 12), gain: 0.075, wet: 1.2, long: 3 }); } } }
      // the stones
      choir = near.length ? near[0] : null; const s = choir && Math.hypot(choir.x - P.x, choir.z - P.z) < 420 ? know(choir) : null;
      voices = voices.filter((v) => { if ((v.t -= dt) > 0) return true; v.s.lit[v.k] = 1; if (ear) sound(v.s, v.k, 1.1, P.x, P.z); return false; });
      for (const [, e] of state) { let sing = 0; for (let k = 0; k < 5; k++) { e.lit[k] = Math.max(e.hold[k], e.lit[k] - dt * 1.1); sing = Math.max(sing, e.lit[k]); const p = e.q.stones[k]; if (near.includes(e.q)) { const a = rune[p.v].geometry.attributes.iS; a.array[p.at * 4] = e.lit[k]; a.needsUpdate = true; } } e.sing = sing; if (e.open > 0 && (e.open -= dt) <= 0) { e.tune.shut(); e.hold.fill(0); } }
      disc.visible = !!s; beam.visible = !!s && s.open > 0; if (!s) return ev;
      const d = Math.hypot(choir.x - P.x, choir.z - P.z); if (s.y === undefined) { s.y = high(choir.x, choir.z); for (let a = 0; a < 12; a++) s.y = Math.max(s.y, high(choir.x + Math.cos(a * 0.524) * 7, choir.z + Math.sin(a * 0.524) * 7)); } disc.position.set(choir.x, s.y + 0.06, choir.z); beam.position.set(choir.x, s.y - 1, choir.z); uK.value = sstep(0, 2.5, OPEN_SECS - s.open) * sstep(0, 3, s.open); uSing.value = s.sing || 0;
      if (!fly && s.tune.mode === 'try' && !voices.length) { let k = -1; s.q.stones.forEach((p, i) => { if (Math.hypot(p.x - P.x, p.z - P.z) < p.w + 1.5) k = i; }); if (k < 0) { if (last >= 0 && Math.hypot(s.q.stones[last].x - P.x, s.q.stones[last].z - P.z) > 4.6) last = -1; } else if (k !== last) { last = k; const r = s.tune.touch(k); if (r === 'wrong') { s.hold.fill(0); s.lit[k] = 0.6; if (ear) bell({ f: 98, gain: 0.7, wet: 1 }); ev.said = 'wrong'; } else if (r) { if (s.tune.at === 1) s.hold.fill(0); s.hold[k] = s.lit[k] = 1; if (ear) sound(s, k, 1.2, P.x, P.z); if (r === 'open') { s.open = OPEN_SECS; s.hold.fill(1); ev.said = 'open'; if (ear) for (let q = 0; q < 5; q++) bell({ f: 196 * 2 ** (NOTES[q] / 12 + 1), gain: 0.5, delay: 0.5 + q * 0.11, wet: 1.2 }); } } } }
      if (s.open > 1 && !fly && d < 3.4 && P.y < s.y + LIFT_TOP) ev.lift = true; ev.at = choir; return ev;
    },
    /** someone has called out at (x, z): the stones within hearing sing. → true if any did */
    called(x, z) { let any = false; for (const q of near) { const d = Math.hypot(q.x - x, q.z - z); if (d > 130) continue; const s = know(q); if (voices.some((v) => v.s === s) || !s.tune.called()) continue; s.hold.fill(0); last = -1; q.tune.forEach((k, i) => voices.push({ s, k, t: 1.5 + d / 343 + i * 0.72 })); any = true; } return any; },
    dispose() { scene.remove(group); },
  };
}
