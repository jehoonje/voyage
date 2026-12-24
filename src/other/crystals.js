// The crystals (수정): clusters of six-sided prisms, violet and mint, grown out of the sand at all angles from one root.
// growth.js says where. They stand in no light of their own making here but the picture the sky keeps of itself (sky.js):
// what each face throws back of it, and what is seen of it, bent, through the stone; and in the stone veils, and a
// slow glow that is strongest at the root. A face's edges are bright, as an edge of glass is.
import * as THREE from 'three';
import { hash2 } from '../noise.js';
import { dress } from './ground.js';

/** a cluster, its tallest crystal 1 tall, standing on the origin. v: which; fine: 1 all of it, 0 the greatest few */
export function clusterShape(v, fine) {
  const pos = [], nor = [], att = [], r = (k) => hash2(v * 29 + k, v * 13 + 7), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const N = fine ? 13 + v : 5;
  for (let k = 0; k < N; k++) {
    // the first stands nearly upright; the rest lean out all round it, the later the lower and the thinner
    const q = k / (13 + v), out = k === 0 ? 0.07 : 0.24 + 0.85 * Math.min(1, q * 1.15) + 0.2 * (r(k) - 0.5), way = k * 2.4 + r(k + 20) * 0.9, tall = k === 0 ? 1 : (0.86 - 0.62 * q) * (0.72 + 0.42 * r(k + 40)), w = tall * (0.105 + 0.055 * r(k + 60)) + 0.012, foot = k === 0 ? 0 : 0.07 + 0.16 * q, spin = r(k + 80) * 1.05, tip = w * (1.7 + 1.5 * r(k + 100)), flat = 0.72 + 0.28 * r(k + 120), id = r(k + 140);
    Y.set(Math.sin(out) * Math.cos(way), Math.cos(out), Math.sin(out) * Math.sin(way)).normalize(); X.set(Math.cos(way + 1.57), 0, Math.sin(way + 1.57)); Z.crossVectors(X, Y).normalize(); X.crossVectors(Y, Z).normalize();
    const base = [Math.cos(way) * foot, -0.06, Math.sin(way) * foot], at = (s, h, m, o) => { const e = spin + s * Math.PI / 3; return o.set(...base).addScaledVector(X, Math.cos(e) * w * m).addScaledVector(Z, Math.sin(e) * w * m * flat).addScaledVector(Y, h); };
    const body = tall - tip, off = (r(k + 160) - 0.5) * 0.9, peak = (o) => o.set(...base).addScaledVector(Y, tall).addScaledVector(X, w * off * 0.5).addScaledVector(Z, w * off * 0.35);
    const tri = (A, B, C, ea, eb, ec, ta, tb, tc) => { n.copy(B).sub(A).cross(c.copy(C).sub(A)).normalize(); for (const [P, e, t] of [[A, ea, ta], [B, eb, tb], [C, ec, tc]]) { pos.push(P.x, P.y, P.z); nor.push(n.x, n.y, n.z); att.push(e, t, id, 0); } };
    const top = (s) => body * (1 - 0.13 * r(k * 6 + s + 200)); // (the shoulders of its point are never level)
    for (let s = 0; s < 6; s++) {
      const s1 = (s + 1) % 6, A = at(s, 0, 0.86, new THREE.Vector3()), B = at(s1, 0, 0.86, new THREE.Vector3()), C = at(s1, top(s1), 1, new THREE.Vector3()), D = at(s, top(s), 1, new THREE.Vector3()), E = peak(new THREE.Vector3()), t0 = 0, t1 = body / tall;
      tri(A, C, B, -1, 1, 1, t0, t1, t0); tri(A, D, C, -1, -1, 1, t0, t1, t1); tri(D, E, C, -1, 0, 1, t1, 1, t1);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(att), 4)); g.computeBoundingSphere(); return g;
}

const HEAD = /* glsl */ `varying vec3 vWP, vWN, vOP; varying vec4 vP, vI; varying float vDist, vLit, vFoot; uniform samplerCube uStill; vec3 gGlow = vec3(0.); float gMist = 0., gLit = 1.;
uniform float uT; uniform vec3 uMistC, uEye; uniform sampler2D uAirNoise;
float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 rg = textureLod(uAirNoise, ((i.xz + vec2(37., 17.) * i.y) + f.xz + .5) / 256., 0.).gb; return mix(rg.x, rg.y, f.y); }
`;
const STONE = /* glsl */ `
vec3 gN = normalize(vWN), gRockN = gN; float gRockW = 0.;
{
  vec3 V = normalize(vWP - cameraPosition), N = gN; if (dot(N, V) > 0.) N = -N; float t = vP.y, e = abs(vP.x), id = vP.z, tall = vI.z;
  // its hue: violet or mint by cluster, a crystal here and there of the other
  float hue = clamp(vI.x + (id - .5) * .7, 0., 1.); vec3 body = mix(vec3(.46, .3, 1.), vec3(.24, .95, .8), smoothstep(.35, .75, hue)); body = mix(body, vec3(.95, .5, 1.), .5 * smoothstep(.86, 1., id));
  vec3 r = reflect(V, N), rf = refract(V, N, .68); float fr = .05 + .95 * pow(1. - max(dot(-V, N), 0.), 4.5);
  vec3 sky = textureLod(uStill, normalize(vec3(r.x, abs(r.y) + .02, r.z)), 1.).rgb, far = textureLod(uStill, normalize(vec3(rf.x, abs(rf.y) * .8 + .04, rf.z)), 2.5).rgb;
  // in the stone, sliding against its faces as one goes by: veils
  vec3 q = vOP * (3.2 + tall * .12) + rf * .55 + id * 17.; float veil = n3(q * vec3(1.6, .7, 1.6)) * .6 + n3(q * vec3(4.3, 1.5, 4.3)) * .4;
  float heart = exp(-e * e * 3.2), beat = .8 + .2 * sin(uT * .7 + vI.y + id * 9.);
  vec3 c = far * mix(vec3(.7), body, .5) * (.5 + .9 * veil); float plane_ = smoothstep(.5, .56, n3(q * vec3(1.1, .35, 1.1) + 9.)); c *= .78 + .4 * plane_; // (and planes in it where it has once been cracked)
  c += body * (.1 + .85 * pow(1. - t, 2.4) * (.45 + .9 * veil) + .3 * heart * smoothstep(.1, .8, t) * (.5 + .7 * veil)) * beat;
  c = mix(c, sky * 1.15, clamp(fr, 0., .85));
  // its edges, and its point
  float fw = fwidth(vP.x), line = smoothstep(.84 - fw * 1.5, 1., e) * (1. - .75 * smoothstep(.08, .4, fw)); c += mix(body, vec3(1.), .5) * line * (.3 + .35 * t) + body * smoothstep(.86, 1., t) * .4;
  vec3 h = normalize(${'L_'} - V); c += vec3(1., .9, 1.1) * (pow(max(dot(N, h), 0.), 90.) * 1.1 + pow(max(dot(N, h), 0.), 12.) * .1);
  gLit = 1.; float dp = -vWP.y; if (dp > 0.) c = mix(c, c * vec3(.45, .95, .95) + vec3(0., .05, .05), smoothstep(0., 3., dp)); // (standing in the sea)
  vec2 mq = vWP.xz * .011 + vec2(uT * .012, uT * .007); float m = mN(mq) * .5 + mN(mq * 2.7 + 5. - uT * .011) * .32 + mN(mq * 6.1 - 2. + uT * .02) * .18;
  gMist = (1. - smoothstep(0., 2. + 9. * m, vFoot)) * (.2 + .7 * m) * smoothstep(24., 200., vDist) * .55 * smoothstep(-1., 1., vWP.y);
  diffuseColor.rgb = body * .07; gGlow = c;
}`;
export function crystalMaterial(sky, light) {
  return dress(new THREE.MeshLambertMaterial(), {
    head: HEAD, frag: STONE.replace('L_', light), uniforms: { uStill: sky.uniforms.uStill }, vhead: 'attribute vec4 aP, aI; attribute float aFoot, aLit; varying vec3 vWP, vWN, vOP; varying vec4 vP, vI; varying float vDist, vLit, vFoot;',
    vert: `{ mat4 im = modelMatrix;
#ifdef USE_INSTANCING
im = modelMatrix * instanceMatrix;
#endif
vWP = (im * vec4(position, 1.)).xyz; mat3 q = mat3(im); vWN = normalize(q * (normal / vec3(dot(q[0], q[0]), dot(q[1], q[1]), dot(q[2], q[2])))); }
vOP = position; vP = aP; vI = aI; vFoot = vWP.y - aFoot; vDist = -mvPosition.z; vLit = aLit;`,
  });
}
