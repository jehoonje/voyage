// The water the UFO tears up (물보라). It stands on its own air, and low over the sea that air beats down on the water:
//   - standing still, a round of foam blown outward, and a low curtain of spray curling away all round it
//   - going, the curtain is drawn out into two walls of white water, one on either side, that rise behind it, curl over and
//     come apart; they lie along the way it really came (uPath), so they bend in a turn, higher on the outside of it
//   - behind it on the water a lane of churned foam, wider and thinner as it ages
//   - drops flung out of all that, stretched along the way they go, and the fine mist that hangs after them
// All of it is worked out on the card from a few numbers a frame. Over sand the same air raises only dust.
import * as THREE from 'three';
import { OU, swellAt } from './ground.js';
import { LIGHT } from './land.js';
import { sstep, clamp } from '../noise.js';
import { QUALITY } from '../quality.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const N = QUALITY === 'low' ? 220 : touch ? 560 : 900, LANE = 96, LIFE = 4.6, BENDS = 14; // drops at once; points of the lane; s it lasts; points of the way the walls follow
export const HIGHEST = 15; // m over the water: from here up it no longer feels it
const L3 = `vec3(${LIGHT.map((v) => v.toFixed(4)).join(', ')})`;
const rnd = (a, b) => a + Math.random() * (b - a);

const NOISE = /* glsl */ `
uniform sampler2D uAirNoise;
float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
`;
/* ---------- the walls and the curtain ---------- */
const WALL_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aW; // how far along, how high (0..1), which side (−1, 1; 0: the curtain round it), which sheet
varying vec4 vS; varying vec3 vW; varying float vAl, vBack;
uniform vec2 uPath[${BENDS + 1}]; uniform vec3 uAt; uniform vec4 uGo; uniform vec2 uTurn; uniform float uLong;
void main(){
  float u = aW.x, w = aW.y, s = aW.z, l = aW.w, k = uGo.x, n = uGo.y; vec3 p; float al;
  if (s == 0.) { // round it: out along the water, up, over and down
    float a = u * 6.2831853, puff = .62 + .2 * sin(a * 3. + uT_ * 1.9 + l * 2.) * sin(a * 2. - uT_ * 1.1) + .1 * sin(a * 7. - uT_ * 3.1 + l * 4.), r = 1.5 + (1.3 + 2.3 * n + 1.1 * l) * pow(w, .9) * (.8 + .3 * puff);
    float y = (.3 + (.75 + .45 * l) * n) * sin(pow(w, .62) * 3.1416) * (.55 + .6 * puff);
    p = uAt + vec3(cos(a) * r, y - .12, sin(a) * r); al = n * .62 * (1. - smoothstep(.12, .5, k)); vBack = 0.;
  } else {
    float far = pow(u, 1.8), back = far * uLong, f = far * ${BENDS}., i = min(floor(f), ${BENDS - 1}.), g = f - i;
    vec2 a = uPath[int(i)], b = uPath[int(i) + 1], c = mix(a, b, g), d = a - b; float dl = length(d); d = dl > .01 ? d / dl : uGo.zw; vec2 side = vec2(d.y, -d.x) * s;
    float grow = 1. - exp(-back / (1.7 + 1.1 * k)), out_ = uTurn.x * s, high = (2. + 3.6 * k) * n * (1. + .5 * out_) * (l > 1.5 ? .55 : 1. - .24 * l) * (.82 + .3 * sin(back * .55 / (1. + 1.6 * k) + uRun * .11 + s * 1.7 + l * 2.)); // (never the same height twice)
    // up quickly behind it, over at the top, and settling as it falls behind
    float y = high * grow * (1. - .62 * far) * (w - .3 * w * w * w), curl = (.42 + .3 * k) * high * grow * w * w;
    float open = .35 + (1.5 + 1.2 * k) * grow + back * (.045 + .05 * l) + curl * (1. + far) + l * .55;
    p = vec3(c.x, uAt.y, c.y) + vec3(side.x, 0., side.y) * open; p.y += y - .14;
    al = n * smoothstep(.06, .3, k) * smoothstep(0., .07, u) * pow(1. - far, 1.2); vBack = back;
  }
  vS = aW; vW = p; vAl = al * (l > 1.5 ? .5 : 1.); vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`.replace(/uT_/g, 'uT').replace('void main', 'uniform float uT, uRun;\nvoid main');
const WALL_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec4 vS; varying vec3 vW; varying float vAl, vBack; uniform float uT, uRun, uFlash; uniform vec4 uGo;
${NOISE}
void main(){
  float w = vS.y, k = uGo.x, l = vS.w, a, b, c, e;
  if (vS.z == 0.) { float an = vS.x * 6.2831853, o = w * 1.6 - uT * (2.1 + .4 * l); vec2 g = vec2(cos(an), sin(an)); // (blown outward)
    a = mN(g * 7. + vec2(o * .8, l * 7.)); b = mN(g * 23. + vec2(o * 2.2, -o + l * 3.)); c = mN(g * 57. + vec2(o * 3.6, o * 2.)); e = mN(g * 120. - vec2(o * 6., o * 5.)); }
  else { // the water stays where it is: it is the UFO that goes by. Drawn out the longer the faster
    float s = vBack + uRun, f = 1. / (1. + 2.6 * k), h = w * (1.4 + 1.6 * k); // (threads of it lean back as they rise)
    a = mN(vec2((s + h * 2.) * .5 * f + l * 9., h * 1.1 + vS.z * 5.)); b = mN(vec2((s + h * 3.) * 1.5 * f - l * 4., h * 3.4 + vS.z * 3.)); c = mN(vec2((s + h * 3.8) * 4.2 * f, h * 9. + l * 5.)); e = mN(vec2((s + h * 4.4) * 9.5 * f, h * 21. - l * 3.)); }
  float d = a * .38 + b * .3 + c * .2 + e * .12, cut = mix(.12, .5, pow(w, .9)) + .05 * l;
  float foam = smoothstep(cut - .05, cut + .3, d), fine = mix(1., smoothstep(.26, .62, c * .45 + e * .55), smoothstep(.35, 1., w)); // (its top goes to drops)
  float haze = (1. - smoothstep(.1, 1., w)) * (.3 + .42 * a), edge = vS.z == 0. ? smoothstep(0., .22, w) * smoothstep(1., .55, w) : smoothstep(0., .34, 1. - w - .62 * smoothstep(.3, .75, b * .5 + a * .3 + e * .2)) * (.55 + .45 * smoothstep(.0, .16, w + a * .1)); // (its rim torn: here a tongue of it, there none)
  float al = (foam * fine * .92 + haze * (1. - foam * fine)) * vAl * edge, dist = distance(vW, cameraPosition); al *= smoothstep(1., 4.6, dist);
  if (al < .006) discard;
  // white where it is thick, blue in its hollows, mint where it is still thin water, and lit through from behind
  vec3 v = normalize(vW - cameraPosition); float thru = pow(max(dot(v, ${L3}), 0.), 3.), lit = smoothstep(.28, .7, b * .4 + c * .35 + e * .25);
  vec3 col = mix(vec3(.4, .86, .86), mix(vec3(.6, .72, .95), vec3(1.16, 1.14, 1.24), lit), clamp(foam * 1.5 + w * .5, 0., 1.)); col += vec3(.42, .32, .48) * thru * (1. - .5 * foam) + uFlash * .3;
  gl_FragColor = vec4(col, min(al, .96));
  #include <fog_fragment>
}`;
/* ---------- the foam on the water ---------- */
const LANE_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec3 aF; varying vec3 vF; varying vec3 vW; uniform float uT, uClock;
void main(){
  vF = vec3(aF.x, (uClock - aF.y) / ${LIFE.toFixed(1)}, aF.z); vec3 p = position;
  p.y = (sin(p.x * .11 + uT * .9) * .5 + sin(p.z * .16 - uT * 1.1 + p.x * .05) * .35 + sin((p.x + p.z) * .29 + uT * 1.7) * .15) * .3 + .05;
  vW = p; vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition; gl_Position.z -= .0016 * gl_Position.w;
  #include <fog_vertex>
}`;
const LANE_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec3 vF; varying vec3 vW; uniform sampler2D uFoam; uniform float uT;
${NOISE}
void main(){
  float s = abs(vF.x), age = clamp(vF.y, 0., 1.), n = mN(vW.xz * .32) * .55 + mN(vW.xz * 1.1) * .45, m = mN(vW.xz * 3.7) * .55 + mN(vW.xz * 8.3) * .45; if (vF.z < .01 || age >= 1.) discard;
  vec3 f1 = texture2D(uFoam, vW.xz * .43 + n * .05).rgb, f2 = texture2D(uFoam, vW.xz * .16 + .3 + n * .08).rgb; float froth = f1.r * .3 + f1.g * .16 + f1.b * .3 + f2.b * .34 + f2.r * .2;
  float rag = s + (n - .5) * .55 + (m - .5) * .12, crest = exp(-pow((rag - .78) * 5., 2.)), mid = 1. - smoothstep(0., .66, rag), young = 1. - age;
  float want = crest * (.5 + .4 * young) + mid * (.3 + .5 * young * young); // (thick at both edges, where the walls come down, and churned between them)
  float foam = smoothstep(.8 - want * .56, 1.14 - want * .5, froth * .8 + n * .3 + m * .42) * (1. - smoothstep(.86, 1.05, rag));
  float milk = (1. - smoothstep(.2, 1., rag)) * .3 * young, al = (foam * .9 + milk * (1. - foam)) * pow(young, 1.2) * smoothstep(0., .004, age) * vF.z;
  if (al < .005) discard;
  gl_FragColor = vec4(mix(vec3(.46, .92, .88), vec3(.98, 1., 1.12) * (.8 + .34 * m), clamp(foam * 1.4, 0., 1.)), al);
  #include <fog_fragment>
}`;
const RING_V = /* glsl */ `
#include <fog_pars_vertex>
varying vec2 vP; varying vec3 vW; uniform vec3 uAt; uniform float uT;
void main(){
  vP = position.xz; vec3 p = vec3(uAt.x, 0., uAt.z) + position * 9.;
  p.y = (sin(p.x * .11 + uT * .9) * .5 + sin(p.z * .16 - uT * 1.1 + p.x * .05) * .35 + sin((p.x + p.z) * .29 + uT * 1.7) * .15) * .3 + .05;
  vW = p; vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition; gl_Position.z -= .0012 * gl_Position.w;
  #include <fog_vertex>
}`;
const RING_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec2 vP; varying vec3 vW; uniform vec4 uGo; uniform float uT; uniform sampler2D uFoam;
${NOISE}
void main(){
  float r = length(vP) * 9.; if (r > 9.) discard; vec2 o = vP / max(length(vP), .001);
  float st = mN(o * 17. + vec2(r * .5 - uT * 2.6, r * .3)) * .4 + mN(o * 43. + vec2(r * 1.1 - uT * 5.2, 3.)) * .34 + mN(o * 90. + vec2(r * 2.4 - uT * 9., 7.)) * .26; // threads of foam run straight out
  float wave = sin(r * 2.7 - uT * 11. + st * 3.) * .5 + .5, f = texture2D(uFoam, vW.xz * .3).b;
  float band = smoothstep(.5, 2.2, r) * (1. - smoothstep(3.2, 8.8, r)), al = band * (smoothstep(.46, .92, st + f * .3) * .85 + wave * .16 * (1. - smoothstep(4., 9., r))) + (1. - smoothstep(.4, 2.2, r)) * .1;
  al *= uGo.y * (1. - smoothstep(.1, .45, uGo.x)); if (al < .005) discard;
  gl_FragColor = vec4(mix(vec3(.45, .92, .88), vec3(1., 1.02, 1.14), smoothstep(.1, .5, al)), al);
  #include <fog_fragment>
}`;
/* ---------- the drops and the mist ---------- */
const DROP_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 iA, iB, iC; // where and when; which way and how long; its size, what it is (0 a drop, 1 mist, 2 dust), a number of its own, how the air holds it
varying vec2 vQ; varying vec3 vC, vW; varying float vA; uniform float uClock; uniform vec3 uVel;
void main(){
  float t = uClock - iA.w, life = iB.w; vQ = position.xy; vC = iC.xyz; vA = 0.; gl_Position = vec4(2., 2., 2., 1.);
  if (t < 0. || t > life) return;
  float q = t / life, c = iC.w, e = exp(-c * t); vec3 p = iA.xyz + iB.xyz * (1. - e) / c, v = iB.xyz * e; float fall = iC.y < .5 ? 9.8 : iC.y < 1.5 ? .8 : -.4; p.y -= fall * t * t * .5; v.y -= fall * t;
  if (iC.y < 1.5 && p.y < uSeaY - .1) return; // (back in the sea)
  vW = p; vec4 mvPosition = viewMatrix * vec4(p, 1.); float near = -mvPosition.z;
  if (iC.y < .5) { vec2 g = (viewMatrix * vec4(v - uVel, 0.)).xy; float gl = length(g), s = iC.x * (1. - .4 * q); vec2 d = gl > .01 ? g / gl : vec2(0., 1.); mvPosition.xy += d * position.y * (s + min(gl * .016, .55)) + vec2(-d.y, d.x) * position.x * s * .62; vA = .95 * smoothstep(0., .06, q) * smoothstep(1., .7, q); }
  else { float s = iC.x * (.45 + 1.9 * sqrt(q)), a = iC.z * 6.28 + q * (iC.z - .5) * 2., ca = cos(a), sa = sin(a); mvPosition.xy += mat2(ca, sa, -sa, ca) * position.xy * s; vA = (iC.y < 1.5 ? .46 : .4) * smoothstep(0., .12, q) * pow(1. - q, 1.4); }
  vA *= smoothstep(iC.y < .5 ? .5 : 1.2, iC.y < .5 ? 1.4 : 4.5, near); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`.replace('uniform vec3 uVel;', 'uniform vec3 uVel; uniform float uSeaY;');
const DROP_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec2 vQ; varying vec3 vC, vW; varying float vA; uniform vec3 uMistC;
${NOISE}
void main(){
  float r = length(vQ); if (r > 1. || vA < .004) discard; vec3 v = normalize(vW - cameraPosition), c; float thru = pow(max(dot(v, ${L3}), 0.), 3.), a;
  if (vC.y < .5) { a = smoothstep(1., .25, r) * vA; c = mix(vec3(.72, .95, 1.), vec3(1.15, 1.12, 1.25), smoothstep(.6, .1, length(vQ - vec2(-.15, .2)))) + thru * .3; }
  else { float n = mN(vQ * 2.2 + vC.z * 60.) * .6 + mN(vQ * 5.1 + vC.z * 90.) * .4; a = smoothstep(1., .1, r + (n - .5) * .9) * (.35 + .9 * n) * vA;
    c = vC.y < 1.5 ? vec3(.8, .92, 1.03) * (.8 + .3 * n) + vec3(.34, .26, .4) * thru : uMistC * .62 * (.7 + .5 * n) + vec3(.2, .13, .2) * thru; }
  if (a < .004) discard; gl_FragColor = vec4(c, min(a, .95));
  #include <fog_fragment>
}`;
export const SPRAY_SHADERS = { wall: [WALL_V, WALL_F], lane: [LANE_V, LANE_F], ring: [RING_V, RING_F], drop: [DROP_V, DROP_F] };

let GEO = null, FOAM = null;
function shapes() {
  if (GEO) return GEO;
  const p = [], ix = [], add = (A, B, s, l) => { const o = p.length / 4; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) p.push(i / A, j / B, s, l); for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = o + j * (A + 1) + i, b = a + A + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } };
  for (const l of QUALITY === 'low' ? [0] : touch ? [1, 0] : [2, 1, 0]) for (const s of [-1, 1]) add(44, 7, s, l); add(56, 7, 0, 1); add(56, 7, 0, 0);
  const wall = new THREE.BufferGeometry(); wall.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(p), 4)); wall.setAttribute('position', new THREE.BufferAttribute(new Float32Array((p.length / 4) * 3), 3)); wall.setIndex(ix);
  GEO = { wall, ring: new THREE.RingGeometry(0.03, 1, 40, 9).rotateX(-Math.PI / 2) }; return GEO;
}

/** few: only what lies on the water and stands up from it (another player's) */
export function createSpray(scene, few = false) {
  const geo = shapes(); if (!FOAM) { FOAM = typeof document !== 'undefined' && document.createElementNS ? new THREE.TextureLoader().load('assets/textures/sea/foam.png') : new THREE.Texture(); FOAM.wrapS = FOAM.wrapT = THREE.RepeatWrapping; FOAM.colorSpace = THREE.NoColorSpace; }
  const U = { uPath: { value: Array.from({ length: BENDS + 1 }, () => new THREE.Vector2()) }, uAt: { value: new THREE.Vector3() }, uGo: { value: new THREE.Vector4(0, 0, 0, 1) }, uTurn: { value: new THREE.Vector2() }, uLong: { value: 10 }, uRun: { value: 0 }, uClock: { value: 0 }, uVel: { value: new THREE.Vector3() }, uSeaY: { value: 0 }, uFoam: { value: FOAM } };
  const mat = ([v, f]) => new THREE.ShaderMaterial({ uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), OU, U), vertexShader: v, fragmentShader: f, transparent: true, fog: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const group = new THREE.Group(); group.name = 'ufo-spray'; scene.add(group); const all = [], add = (g, s, order) => { const m = new THREE.Mesh(g, mat(s)); m.frustumCulled = false; m.renderOrder = order; m.visible = false; group.add(m); all.push(m); return m; };
  const wall = add(geo.wall, SPRAY_SHADERS.wall, 7), ring = add(geo.ring, SPRAY_SHADERS.ring, 3);
  // the lane: pairs of points laid down as it goes, the last always under it
  const lp = new Float32Array(LANE * 2 * 3), lf = new Float32Array(LANE * 2 * 3), lix = []; for (let i = 0; i < LANE - 1; i++) lix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage)); lg.setAttribute('aF', new THREE.BufferAttribute(lf, 3).setUsage(THREE.DynamicDrawUsage)); lg.setIndex(lix); const lane = add(lg, SPRAY_SHADERS.lane, 3);
  const way = []; // [{ x, z, t, w (how wide it was laid), s (how strong) }], oldest first
  // the drops
  let drops = null, A, B, C, next = 0, owedD = 0, owedM = 0, last = -9; const lo = { a: 1e9, b: -1 };
  if (!few) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = N;
    [A, B, C] = ['iA', 'iB', 'iC'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); for (let i = 0; i < N; i++) A.array[i * 4 + 3] = -99; drops = add(g, SPRAY_SHADERS.drop, 8);
  }
  function drop(kind, x, y, z, vx, vy, vz, life, size, hold, born) {
    const i = next * 4; A.array.set([x, y, z, born], i); B.array.set([vx, vy, vz, life], i); C.array.set([size, kind, Math.random(), hold], i); lo.a = Math.min(lo.a, next); lo.b = Math.max(lo.b, next); next = (next + 1) % N; last = Math.max(last, born + life);
  }
  let clock = 0, near = 0, over = 0, turn = 0, face = null;
  return {
    group, get wet() { return near; }, get living() { return all.some((m) => m.visible); },
    /** once a frame. on: is it here at all; x, y, z: the rider's feet; vx, vz: its way; k: how fast, 0..1; alt: m off the lowest
     *  it goes; deep: m of water under it (≤ 0: land); → how loud the water is, 0..1 */
    update(dt, on, x = 0, y = 0, z = 0, vx = 0, vz = 0, k = 0, alt = 99, deep = 0) {
      clock += dt; U.uClock.value = clock; const wet = on && deep > 0.35, want = wet ? 1 - sstep(2.5, HIGHEST, alt) : 0; near += (want - near) * Math.min(1, dt * (want > near ? 9 : 5)); if (near < 0.004 && !want) near = 0;
      const dusty = on && !wet ? 1 - sstep(1, 8, alt) : 0; over += (dusty - over) * Math.min(1, dt * 6);
      const v = Math.hypot(vx, vz), sea = wet ? swellAt(x, z, deep) : 0, fx = v > 1 ? vx / v : U.uGo.value.z, fz = v > 1 ? vz / v : U.uGo.value.w;
      { const a = Math.atan2(fx, fz); let q = face === null ? 0 : a - face; q = Math.atan2(Math.sin(q), Math.cos(q)) / Math.max(dt, 1e-3); face = a; turn += (clamp(q / 1.6, -1, 1) - turn) * Math.min(1, dt * 5); }
      if (on) { U.uAt.value.set(x, sea, z); U.uSeaY.value = sea; U.uVel.value.set(vx, 0, vz); } U.uGo.value.set(k, near, fx, fz); U.uTurn.value.set(turn, 0); U.uRun.value = (U.uRun.value + v * dt) % 6400;
      U.uLong.value = 7 + v * 0.42;
      // the lane
      while (way.length && clock - way[0].t > LIFE) way.shift();
      if (near > 0.01 && on) { const p = way[way.length - 1], step = Math.max(0.9, v * (LIFE / (LANE - 6))); if (!p || Math.hypot(p.x - x, p.z - z) > step) { if (p && Math.hypot(p.x - x, p.z - z) > step * 6 + 40) way.length = 0; way.push({ x, z, t: clock, w: 1.1 + 1.5 * k, s: near * sstep(0.02, 0.2, k) * (wet ? 1 : 0) }); if (way.length > LANE - 1) way.shift(); } }
      const pts = way.length, head = near > 0.01 && on; let n = 0, px = x, pz = z;
      for (let i = pts - 1 + (head ? 1 : 0); i >= 0; i--) { // (from under it, back)
        const p = i === pts ? { x, z, t: clock, w: 0.8 + k, s: near * sstep(0.02, 0.2, k) } : way[i], a = i > 0 ? way[i - 1] : p, dx = px - a.x, dz = pz - a.z, l = Math.hypot(dx, dz) || 1, age = clock - p.t, half = p.w + age * (1.5 + 1.2 * p.w) * 0.8, sx = (dz / l) * half, sz = (-dx / l) * half, q = n * 6;
        lp[q] = p.x - sx; lp[q + 2] = p.z - sz; lp[q + 3] = p.x + sx; lp[q + 5] = p.z + sz; lf[q] = -1; lf[q + 1] = lf[q + 4] = p.t; lf[q + 2] = lf[q + 5] = p.s; lf[q + 3] = 1; n++; px = p.x; pz = p.z;
      }
      lane.visible = n > 2; if (lane.visible) { lg.setDrawRange(0, (n - 1) * 6); lg.attributes.position.needsUpdate = lg.attributes.aF.needsUpdate = true; }
      // the way it came, for the walls: BENDS stretches of uLong / BENDS metres each
      { const P = U.uPath.value, each = U.uLong.value / BENDS; let i = pts - 1, ax = x, az = z, gx = -fx, gz = -fz; ax += fx * 2.1; az += fz * 2.1; P[0].set(ax, az);
        for (let b = 1; b <= BENDS; b++) { let left = each; for (let g = 0; g < 40 && left > 1e-4; g++) { const w = i >= 0 ? way[i] : null; if (!w) { ax += gx * left; az += gz * left; break; } const l = Math.hypot(w.x - ax, w.z - az); if (l > left) { gx = (w.x - ax) / l; gz = (w.z - az) / l; ax += gx * left; az += gz * left; left = 0; } else { ax = w.x; az = w.z; left -= l; i--; } } P[b].set(ax, az); } }
      wall.visible = near > 0.01; ring.visible = near > 0.01 && k < 0.45;
      if (drops) {
        const rate = (few ? 0 : 1) * N; owedD += near * (0.3 + 1.2 * k) * rate * dt; owedM += (near * (0.07 + 0.17 * k) + over * (0.02 + 0.09 * k)) * rate * dt; owedD = Math.min(owedD, N * 0.3); owedM = Math.min(owedM, N * 0.12); if (near < 0.02) owedD = 0; if (near < 0.02 && over < 0.02) owedM = 0;
        while (owedD >= 1) { owedD--; const back = Math.random() * dt, s = Math.random() < 0.5 + 0.28 * turn ? 1 : -1, still = Math.random() > k * 3; // (s: 1 is its right, as the walls' side)
          if (still) { const a = Math.random() * 6.283, o = rnd(4, 10) * (0.6 + 0.5 * near), r = rnd(1.1, 2.6); drop(0, x + Math.cos(a) * r - vx * back, sea + 0.05, z + Math.sin(a) * r - vz * back, Math.cos(a) * o + vx * 0.7, rnd(2, 6.5) * near, Math.sin(a) * o + vz * 0.7, rnd(0.45, 1), rnd(0.016, 0.05), 0.7, clock - back); }
          else { const b = rnd(0.2, 7) * (0.5 + k), o = rnd(3, 9 + 9 * k), r = 0.9 + b * 0.28, carry = rnd(0.8, 0.97); drop(0, x - fx * b + fz * s * r - vx * back, sea + rnd(0.1, 1.4 + 2.2 * k) * near, z - fz * b - fx * s * r - vz * back, vx * carry + fz * s * o, rnd(2.5, 6 + 6 * k) * near, vz * carry - fx * s * o, rnd(0.4, 1.05), rnd(0.018, 0.06), 0.55, clock - back); } }
        while (owedM >= 1) { owedM--; const back = Math.random() * dt, a = Math.random() * 6.283, sand = near < over, b = rnd(-1, 8) * k, s = Math.random() < 0.5 ? 1 : -1, r = rnd(0.8, 2.4), o = rnd(1.5, 4.5), base = sand ? y - alt - 1.5 : sea, carry = sand ? 0.5 : rnd(0.84, 0.985);
          drop(sand ? 2 : 1, x - fx * b + Math.cos(a) * r + fz * s * k * (1.6 + b * 0.3) - vx * back, base + rnd(0.2, 0.9 + 1.5 * k), z - fz * b + Math.sin(a) * r - fx * s * k * (1.6 + b * 0.3) - vz * back, vx * carry + Math.cos(a) * o, rnd(0.6, 2.4), vz * carry + Math.sin(a) * o, rnd(0.8, 1.7), rnd(0.8, 1.6) * (1 + 1.1 * k), 1.1, clock - back); }
        if (lo.b >= 0) { for (const a of [A, B, C]) { a.clearUpdateRanges(); a.addUpdateRange(lo.a * 4, (lo.b - lo.a + 1) * 4); a.needsUpdate = true; } lo.a = 1e9; lo.b = -1; }
        drops.visible = last > clock;
      }
      return near * (0.3 + 0.7 * Math.min(1, k * 1.8));
    },
    /** it comes down hard on the water: a burst of it */
    burst(x, y, z, power = 1) { if (!drops) return; for (let i = 0; i < 70 * power; i++) { const a = Math.random() * 6.283, o = rnd(3, 12) * power; drop(0, x + Math.cos(a) * 1.4, y + 0.1, z + Math.sin(a) * 1.4, Math.cos(a) * o, rnd(4, 11) * power, Math.sin(a) * o, rnd(0.6, 1.3), rnd(0.03, 0.08), 0.6, clock); } for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283; drop(1, x + Math.cos(a), y + 0.4, z + Math.sin(a), Math.cos(a) * 4, 2.4, Math.sin(a) * 4, 1.5, 1.6, 1.2, clock); } },
    /** gone at once */
    clear() { way.length = 0; near = over = 0; for (const m of all) m.visible = false; if (drops) { for (let i = 0; i < N; i++) A.array[i * 4 + 3] = -99; A.clearUpdateRanges(); A.needsUpdate = true; last = -9; } },
    dispose() { scene.remove(group); lg.dispose(); if (drops) drops.geometry.dispose(); for (const m of all) m.material.dispose(); },
  };
}
