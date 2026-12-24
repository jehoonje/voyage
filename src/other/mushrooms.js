// The great mushrooms (거대 버섯): how they are shaped and what they are made of. growth.js says where they stand.
//
// A stalk that wanders as it climbs, flared into roots at its foot and into the cap at its head; round it a few cords wound
// one over another, light going up in them; a wide thin cap, its underside all fine gills that catch the light coming
// through. Three shapes of it, each in three finenesses, set about at their own size, turn and colour. What is seen through
// the caps is the sky itself (sky.js keeps a picture of it), so nothing here has to be drawn twice.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash2, sstep, mix } from '../noise.js';
import { dress } from './ground.js';
import { LIGHT } from './land.js';

const L3 = `vec3(${LIGHT.map((v) => v.toFixed(4)).join(', ')})`;
const STALK = 0, CAP = 1, GILL = 2, CORD = 3;

/** a sheet of A × B squares: at(i / A, j / B) → [x, y, z, aP's four]; round: its two sides meet (one normal there) */
function skin(A, B, at, round = true) {
  const n = (A + 1) * (B + 1), p = new Float32Array(n * 3), a = new Float32Array(n * 4), ix = [];
  for (let j = 0, k = 0; j <= B; j++) for (let i = 0; i <= A; i++, k++) { const q = at(i / A, j / B); p.set(q.slice(0, 3), k * 3); a.set(q.slice(3, 7), k * 4); }
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const c = j * (A + 1) + i, d = c + A + 1; ix.push(c, d, c + 1, c + 1, d, d + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aP', new THREE.BufferAttribute(a, 4)); g.setIndex(ix); g.computeVertexNormals();
  if (round) { const m = g.attributes.normal; for (let j = 0; j <= B; j++) { const c = j * (A + 1), d = c + A, x = m.getX(c) + m.getX(d), y = m.getY(c) + m.getY(d), z = m.getZ(c) + m.getZ(d), l = Math.hypot(x, y, z) || 1; m.setXYZ(c, x / l, y / l, z / l); m.setXYZ(d, x / l, y / l, z / l); } }
  return g;
}
/** a cord along a line: line(u) → [x, y, z], thick(u); its aP: CORD, how far along the whole height, across, its number */
function cord(line, thick, n, sides, id) {
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), rows = [];
  for (let j = 0; j <= n; j++) { const u = j / n, a = line(Math.max(0, u - 0.004)), b = line(Math.min(1, u + 0.004)), c = line(u); T.set(b[0] - a[0], (b[1] - a[1]) * 2.4, b[2] - a[2]).normalize(); N.set(T.z, 0, -T.x); if (N.lengthSq() < 1e-6) N.set(1, 0, 0); N.normalize(); B.crossVectors(T, N); rows.push([c, N.clone(), B.clone(), thick(u)]); }
  return skin(sides, n, (s, t) => { const [c, N_, B_, r] = rows[Math.round(t * n)], q = -s * Math.PI * 2, x = Math.cos(q) * r, y = Math.sin(q) * r; return [c[0] + N_.x * x + B_.x * y, c[1] + (N_.y * x + B_.y * y) * 0.42, c[2] + N_.z * x + B_.z * y, CORD, c[1], s, id]; });
}

/** 1 tall, its cap 1 from middle to edge, its foot at the origin. v: which; fine 0..2 */
export function shroomShape(v, fine) {
  const r = (k) => hash2(v * 41 + k, v * 17 + 3), parts = [], TAU = Math.PI * 2;
  const lean = [0.34, 0.2, 0.12][v % 3], way = r(1) * TAU, cx = Math.cos(way) * lean, cz = Math.sin(way) * lean, bow = [0.2, -0.3, 0.1][v % 3], bw = way + 1.3;
  /** the middle of the stalk at t, foot to head */
  const mid = (t) => { const e = sstep(0, 1, t), s = Math.sin(t * Math.PI * 1.15 + 0.1) * (1 - t) ** 0.6 * bow, w = Math.sin(t * 7 + v) * 0.018 * Math.sin(t * Math.PI); return [cx * e + Math.cos(bw) * s + w, t * 0.932, cz * e + Math.sin(bw) * s - w]; };
  const girth = (t) => 0.082 + 0.17 * Math.exp(-t * 15) + 0.05 * Math.exp(-t * 3.2) + 0.2 * sstep(0.78, 1.03, t) ** 2;
  // the cap: high in the middle, its edge a little lower and never quite round
  const waveR = (a) => 1 + 0.03 * Math.sin(a * 3 + v * 2) + 0.018 * Math.sin(a * 7 - v) + 0.01 * Math.sin(a * 17 + v), tilt = [0.035, 0.05, 0.02][v % 3];
  const over = (d, a) => 1 - (0.1 + 0.03 * r(5)) * d ** 2.3 + 0.014 * Math.exp(-d * d * 16) + (0.016 * Math.sin(a * 2 + v) + 0.007 * Math.sin(a * 5 + v * 3)) * d * d + tilt * d * Math.cos(a - way), deep = (d) => 0.007 + 0.1 * (1 - d) ** 1.5;
  const A = [18, 38, 72][fine], IN = [3, 5, 8][fine], UN = [3, 6, 9][fine];
  parts.push(skin(A, IN, (i, j) => { const a = -i * TAU, d = j ** 0.8, R = d * mix(1, waveR(a), d); return [cx + Math.cos(a) * R, over(d, a), cz + Math.sin(a) * R, CAP, i, d, 0]; }));
  parts.push(skin(A, UN, (i, j) => { const a = i * TAU, d = mix(0.12, 1, j ** 0.85), R = d * mix(1, waveR(a), d) * 0.998; return [cx + Math.cos(a) * R, over(d, a) - deep(d), cz + Math.sin(a) * R, GILL, i, d, 0]; }));
  // the stalk: not round either, but fluted like something grown
  const SA = [6, 12, 20][fine], SB = [7, 18, 32][fine];
  parts.push(skin(SA, SB, (i, j) => { const t = j ** 1.15, a = i * TAU, m = mid(t), k = 1 + 0.1 * Math.sin(a * 3 + t * 6 + v) + 0.06 * Math.sin(a * 5 - t * 9) + 0.3 * Math.exp(-t * 16) * Math.sin(a * 5 + v), R = girth(t) * k, y = mix(m[1], over(R, a) - deep(R) + 0.004, sstep(0.86, 1, t)); return [m[0] + Math.cos(a) * R, y - (j === 0 ? 0.03 : 0), m[2] + Math.sin(a) * R, STALK, i, t, 0]; }));
  parts.push(skin(SA, 1, (i, j) => { const q = i * TAU, R = girth(0) * 0.96 * (1 - j); return [Math.cos(q) * R, -0.028, Math.sin(q) * R, STALK, i, 0, 0]; })); // (closed underneath: stand.js looks for where it is solid)
  // the cords: out of the ground as roots, up round it, and away into the gills
  const K = [0, 5, 9][fine];
  for (let k = 0; k < K; k++) {
    const a0 = (k / K) * TAU + r(k + 10) * 0.7, turn = (0.7 + 0.75 * r(k + 20)) * (k % 3 === 2 ? -1 : 1) * TAU * 0.8, out = 0.34 + 0.3 * r(k + 30), a1 = r(k + 40) * 6, top = 0.42 + 0.3 * r(k + 50);
    const line = (u) => {
      if (u < 0.2) { const q = u / 0.2, d = mix(out, girth(0.03) * 1.04, sstep(0, 1, q) ** 0.8), m = mid(0.03 * q), a = a0 - (1 - q) * 0.5 + Math.sin(q * 5 + a1) * 0.08; return [m[0] + Math.cos(a) * d, -0.012 + 0.04 * q * q + 0.012 * Math.sin(q * Math.PI), m[2] + Math.sin(a) * d]; }
      if (u > 0.9) { const q = (u - 0.9) / 0.1, a = a0 + turn, d0 = girth(1) * 0.98, d = mix(d0, top, q), m = mid(1); return [m[0] + Math.cos(a) * d, mix(mid(1)[1] - 0.022, over(d, a) - deep(d) - 0.004, sstep(0, 0.5, q)), m[2] + Math.sin(a) * d]; }
      const t = mix(0.03, 1, (u - 0.2) / 0.7), m = mid(t), a = a0 + turn * ((t - 0.03) / 0.97) + Math.sin(t * 9 + a1) * 0.12, d = girth(t) * (1.02 + 0.1 * Math.max(0, Math.sin(t * 11 + a1 * 3))); return [m[0] + Math.cos(a) * d, m[1], m[2] + Math.sin(a) * d];
    };
    const w = (0.0054 + 0.006 * r(k + 60) ** 1.8) * (fine === 2 ? 1 : 1.35); parts.push(cord(line, (u) => w * (u < 0.2 ? mix(0.5, 1.7, u / 0.2) : u > 0.9 ? mix(0.9, 0.3, (u - 0.9) / 0.1) : 1.7 - 0.8 * sstep(0.2, 0.5, u)), [0, 22, 44][fine], [0, 3, 4][fine], k + 1));
  }
  // and a few threads let down from under the cap
  if (fine === 2) for (let k = 0; k < 5; k++) { const a = r(k + 70) * TAU, d = 0.34 + 0.5 * r(k + 80), y = over(d, a) - deep(d), l = 0.16 + 0.34 * r(k + 90), s = r(k + 95) * 6; parts.push(cord((u) => [cx + Math.cos(a) * d + Math.sin(u * 5 + s) * 0.03 * u, y + 0.004 - u * l, cz + Math.sin(a) * d + Math.cos(u * 4 + s) * 0.03 * u], (u) => 0.0045 * (1.2 - 0.7 * u), 14, 3, 20 + k)); }
  const g = mergeGeometries(parts); g.computeBoundingSphere(); return g;
}

const HEAD = /* glsl */ `varying vec3 vWP, vWN; varying vec4 vP, vI; varying float vDist, vLit, vFoot; uniform samplerCube uStill; vec3 gGlow = vec3(0.); float gMist = 0., gLit = 1.;
uniform float uT; uniform vec3 uMistC, uEye; uniform sampler2D uAirNoise;
float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
`;
const FLESH = /* glsl */ `
vec3 gN = normalize(vWN), gRockN = gN; float gRockW = 0.;
{
  vec3 V = normalize(vWP - cameraPosition); float a = vP.y, d = vP.z, ph = vI.y, tall = vI.z, warm = vI.x, thru = pow(max(dot(V, ${L3}), 0.), 2.), near = 1. - smoothstep(tall * 4. + 30., tall * 11. + 90., vDist);
  // mint light in violet flesh; the warm ones amber
  vec3 light = mix(vec3(.36, 1., .84), vec3(1.05, .52, .3), smoothstep(.4, .9, warm)), rose = mix(vec3(.72, .52, 1.02), vec3(1., .6, .62), smoothstep(.4, .9, warm)), flesh = mix(vec3(.27, .215, .46), vec3(.42, .26, .36), smoothstep(.4, .9, warm)), c = flesh;
  float beat = .5 + .5 * sin(uT * .55 + ph), up = 0.;
  if (vP.x < .5) { // the stalk: long fibres turning round it, some of them lit
    c = mix(flesh, vec3(.42, .35, .68), .4) * .82; float t = d, q = a * 13. + t * 6.; q += (mN(vec2(a * 9., t * 6. + ph)) - .5) * 1.6; float fw = fwidth(q), f = abs(fract(q) - .5) * 2., fib = mN(vec2(q * 2.3, t * 9.));
    c *= .55 + .75 * mix(.5, f, 1. - smoothstep(.3, .9, fw)) * (.6 + .8 * fib); vec3 tg = normalize(cross(vec3(0., 1., 0.), gN) + 1e-4); gN = normalize(gN + tg * (fract(q) - .5) * .9 * (1. - smoothstep(.2, .7, fw)));
    float vein = smoothstep(.86, 1., f) * step(.45, mN(vec2(floor(q + .5) * 3.7, 2. + ph))) * (1. - smoothstep(.3, .8, fw)) + .12 * smoothstep(.3, .8, fw); up = smoothstep(.55, 1., sin(t * 11. - uT * .8 + ph + floor(q + .5)) * .5 + .5);
    float side = pow(1. - clamp(dot(-V, gN), 0., 1.), 2.); // (its flesh lets some light by, most at its sides)
    gGlow = light * (vein * (.3 + .8 * up) + .16 * exp(-t * 7.) + .12 * smoothstep(.78, 1., t)) + rose * (.07 + .26 * side + .16 * thru) * (.6 + .8 * fib);
  } else if (vP.x < 1.5) { // the cap from above: thin, streaked from middle to edge, the sky showing in it
    float s1 = mN(vec2(a * 128., d * 2.5)), s2 = mN(vec2(a * 256., d * 5. + 3.)), st = mix(.5, s1 * .6 + s2 * .4, 1. - smoothstep(.2, .7, fwidth(a * 128.))), ring = mN(vec2(d * 9. + mN(vec2(a * 8., 1.)) * 1.4, ph));
    c = mix(flesh, vec3(.36, .28, .56), smoothstep(.2, 1., d)) * (.46 + .62 * st) * (.84 + .3 * ring);
    vec3 sky = textureLod(uStill, normalize(vec3(V.x, abs(V.y) + .05, V.z)), 3.).rgb; gGlow = sky * (.16 + .24 * d) * (.6 + .6 * st) + rose * (.05 + .22 * thru) + light * (smoothstep(.955, 1., d) * .42 + .05 * (1. - d)) * (.75 + .4 * beat);
    vec2 g = vec2(a * 64., d * 11.), i = floor(g), o = fract(g) - .5; float h = fract(sin(dot(i, vec2(12.9898, 78.233)) + ph) * 43758.5453); o.x *= 6.283 * max(d, .05) / 64. * 11.; // (a few lights scattered over it)
    gGlow += light * step(.86, h) * smoothstep(.16, .02, length(o)) * (.35 + .65 * sin(uT * .9 + h * 50.)) * near * 1.1;
  } else if (vP.x < 2.5) { // its underside: gills, twice as many from halfway out, the light of the place coming through them
    float n = 132., q = a * n, fw = fwidth(q), f1 = abs(fract(q) - .5) * 2., f2 = abs(fract(q * 2.) - .5) * 2., k2 = smoothstep(.34, .5, d) * (1. - smoothstep(.18, .5, fw)), f = mix(f1, max(f1, f2 * .8), k2), clear_ = 1. - smoothstep(.3, .95, fw), broad = abs(fract(a * 22. + (mN(vec2(a * 22., 4.)) - .5) * .5) - .5) * 2.;
    f = mix(.52, f, clear_); vec3 tg = normalize(cross(vec3(0., 1., 0.), vec3(cos(a * 6.2832), 0., sin(a * 6.2832)))); gN = normalize(gN + tg * (fract(q) - .5) * 1.7 * clear_);
    c = flesh * (.34 + 1.15 * f * f) * (.8 + .4 * broad) * (.75 + .35 * d);
    vec3 sky = textureLod(uStill, normalize(vec3(V.x, abs(V.y) + .05, V.z)), 3.).rgb;
    up = smoothstep(.72, 1., sin(d * 9. - uT * .7 + ph + broad * 1.5) * .5 + .5);
    gGlow = sky * (.2 + .34 * d) * (.45 + .75 * f) + rose * (.06 + .34 * thru) * f * (.5 + .5 * d) + light * (f * f * (.12 + .46 * exp(-(d - .12) * 4.6)) * (.7 + .5 * beat) + up * f * f * .1 + smoothstep(.96, 1., d) * .4);
    vec2 g = vec2(a * 90., d * 16.), i = floor(g), o = fract(g) - .5; float h = fract(sin(dot(i, vec2(39.3468, 11.135)) + ph) * 24634.6345); o.x *= 6.283 * d / 90. * 16.;
    gGlow += light * step(.9, h) * smoothstep(.2, .03, length(o)) * (.4 + .6 * sin(uT * 1.1 + h * 70.)) * near * 1.3;
  } else { // the cords: glass with a light going up in it
    float id = vP.w, t = d_; up = smoothstep(.45, 1., sin(t * 13. - uT * 1.15 + id * 2.1 + ph) * .5 + .5); float face = clamp(dot(-V, gN), 0., 1.);
    c = flesh * .7; gGlow = (mix(rose, light, .6) * (.14 + .28 * face * face) + light * up * (.5 + .7 * face)) * (id > 15. ? 1.2 : 1.) * (.8 + .3 * beat);
  }
  gLit = 1. - smoothstep(-5., 5., vLit - vWP.y);
  // what stands far off keeps only its glow; the mist about its foot
  vec2 q = vWP.xz * .011 + vec2(uT * .012, uT * .007); float m = mN(q) * .5 + mN(q * 2.7 + 5. - uT * .011) * .32 + mN(q * 6.1 - 2. + uT * .02) * .18;
  gMist = (1. - smoothstep(0., 4. + 16. * m, vFoot)) * (.25 + .75 * m) * smoothstep(40., 260., vDist) * .6;
  diffuseColor.rgb = c;
}`.replace('t = d_;', 't = vP.y;');
export function shroomMaterial(sky) {
  return dress(new THREE.MeshLambertMaterial(), {
    head: HEAD, frag: FLESH, uniforms: { uStill: sky.uniforms.uStill }, vhead: 'attribute vec4 aP, aI; attribute float aFoot, aLit; varying vec3 vWP, vWN; varying vec4 vP, vI; varying float vDist, vLit, vFoot;',
    vert: `{ mat4 im = modelMatrix;
#ifdef USE_INSTANCING
im = modelMatrix * instanceMatrix;
#endif
vWP = (im * vec4(position, 1.)).xyz; mat3 q = mat3(im); vWN = normalize(q * (normal / vec3(dot(q[0], q[0]), dot(q[1], q[1]), dot(q[2], q[2])))); }
vP = aP; vI = aI; vFoot = vWP.y - aFoot; vDist = -mvPosition.z; vLit = aLit;`,
  });
}

/* ---------- the little shining plants, and what drifts in the air of a grove ---------- */
/** a tuft, 1 tall: v 0: long blades bending out from one root; 1: stems, each with a bead of light on it */
export function tuftShape(v) {
  const p = [], t = [], ix = [], r = (k) => hash2(k * 7 + v * 31, k + 5), n = v ? 9 : 13, add = (x, y, z, k, s) => { p.push(x, y, z); t.push(k, s); return p.length / 3 - 1; };
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + r(k), h = (v ? 0.45 + 0.55 * r(k + 20) : 0.4 + 0.6 * r(k + 20)), out = (v ? 0.3 : 0.52) * (0.35 + r(k + 40)), w = v ? 0.008 : 0.03 + 0.016 * r(k + 60), s = r(k + 80), N = v ? 2 : 3, sx = -Math.sin(a), sz = Math.cos(a); let last = null;
    for (let j = 0; j <= N; j++) { const u = j / N, d = out * u ** 1.8 + 0.03, y = h * (u - (v ? 0 : 0.16) * u * u * u), q = w * (v ? 1 : 1 - u ** 1.6), x = Math.cos(a) * d, z = Math.sin(a) * d, b = [add(x - sx * q, y, z - sz * q, u * (v ? 0.5 : 1), s), add(x + sx * q, y, z + sz * q, u * (v ? 0.5 : 1), s)]; if (last) ix.push(last[0], last[1], b[0], last[1], b[1], b[0]); last = b; }
    if (v) { const x = Math.cos(a) * (out + 0.03), z = Math.sin(a) * (out + 0.03), q = 0.016 + 0.017 * r(k + 100), o = [[0, 1.25, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1.25, 0]].map((e) => add(x + e[0] * q, h + e[1] * q, z + e[2] * q, 1.25, s)); for (const f of [0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1]) ix.push(o[f]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(t), 2)); g.setIndex(ix); return g;
}
const TUFT_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec2 aT; attribute vec4 aPut; attribute vec3 aHow; varying vec2 vT; varying vec3 vC; varying float vNear; uniform float uT; uniform vec3 uEye;
void main(){
  float c = cos(aHow.x), s = sin(aHow.x), h = aPut.w; vec3 p = position * h; p.xz = mat2(c, s, -s, c) * p.xz; p += aPut.xyz; float d = distance(aPut.xz, uEye.xz), k = 1. - smoothstep(aHow.z * .7, aHow.z, d);
  p = mix(aPut.xyz, p, k); p.xz += vec2(.83, .56) * (sin(uT * 1.3 + aPut.x * .4 + aPut.z * .3) * .5 + sin(uT * 2.9 + aPut.x) * .2 + .3) * .09 * h * aT.x * aT.x; // (the wind in it)
  vT = aT; float q = aHow.y; vC = q < .42 ? vec3(.3, 1., .82) : q < .78 ? vec3(.62, .42, 1.1) : q < .92 ? vec3(1., .5, .92) : vec3(1.1, .62, .34); vNear = k;
  vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const TUFT_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec2 vT; varying vec3 vC; varying float vNear; uniform float uT;
void main(){
  float t = vT.x, beat = .75 + .25 * sin(uT * 1.1 + vT.y * 40.); vec3 c = mix(vec3(.035, .05, .13), vC * .62, smoothstep(0., .95, t)); c += vC * (smoothstep(.62, 1., t) * .55 + step(1.1, t) * .75) * beat;
  gl_FragColor = vec4(c, 1.);
  #include <fog_fragment>
}`;
export const tuftMaterial = (OU) => new THREE.ShaderMaterial({ uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), OU), vertexShader: TUFT_V, fragmentShader: TUFT_F, fog: true, side: THREE.DoubleSide });

const MOTE_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aM; varying float vA; varying vec3 vC; uniform float uT, uPx; uniform vec3 uEye; uniform vec4 uGrove[4];
void main(){
  float span = 76., t = uT * (.5 + aM.w); vec3 p = vec3(aM.x * span, 0., aM.z * span) + vec3(sin(t * .31 + aM.w * 40.) * 2.2 + uT * .42, 0., cos(t * .27 + aM.w * 70.) * 2.2 + uT * .28);
  p.xz = mod(p.xz - uEye.xz + span * .5, span) - span * .5 + uEye.xz; float up = fract(aM.y + uT * .016 * (.5 + aM.w)); p.y = uEye.y - 9. + up * 24.; float g = 0.;
  for (int i = 0; i < 4; i++) if (uGrove[i].z > 0.) g = max(g, 1. - smoothstep(.3, 1., distance(p.xz, uGrove[i].xy) / uGrove[i].z));
  vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition; float z = max(-mvPosition.z, .1); gl_PointSize = clamp(uPx * (.03 + .05 * aM.w) / z, 1.5, 22.);
  vA = g * smoothstep(0., .12, up) * smoothstep(1., .8, up) * smoothstep(38., 24., length(p.xz - uEye.xz)) * smoothstep(.6, 2.5, z) * (.45 + .55 * sin(uT * (1. + aM.w) + aM.w * 90.)); vC = aM.w < .62 ? vec3(.45, 1., .86) : aM.w < .9 ? vec3(.85, .62, 1.15) : vec3(1.1, .7, .45);
  #include <fog_vertex>
}`;
const MOTE_F = 'varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1. || vA < .01) discard; gl_FragColor = vec4(vC * 1.25, (pow(1. - d, 2.) * .8 + smoothstep(.36, .1, d) * .7) * vA); }';
export const MUSHROOM_SHADERS = { tuft: [TUFT_V, TUFT_F], mote: [MOTE_V, MOTE_F] };
export function motes(OU, n) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aM', new THREE.BufferAttribute(a, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), OU, { uPx: { value: 900 } }), vertexShader: MOTE_V, fragmentShader: MOTE_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.frustumCulled = false; m.renderOrder = 6; return m;
}
