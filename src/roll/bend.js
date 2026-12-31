// The bend (말기): what makes flat land into the inside of a great tube, in the vertex shader of everything that stands on it.
//
// All of this land is laid out flat (land.js), in metres round (x), up (y) and along (z). Each vertex, once it is where it
// belongs on the flat, is turned about an axis 1/k metres above whoever is walking: what lies d metres ahead or behind goes
// d·k radians round. k = 0 leaves it flat; k = 1/R closes it. The one who walks is always at the very bottom, upright: no
// gravity to turn, no camera to tip, and walking on brings round what was overhead. (Its road goes round: x is ahead and behind.)
// Toward its two ends the tube draws in and wanders off its line, past where anyone can go.
//
// The same sum in JS (rolled, unrolled) for whatever is placed whole: the clouds, the camera's floor, what is in view.
import * as THREE from 'three';
import { R, MOUTH0, MOUTH1, Z0, Z1 } from './land.js';

export const BEND = {
  uBend: { value: new THREE.Vector4(0, 1 / R, 0, 0) },   // x: where the walker is (m round); y: k; z, w: sin and cos of how far round they are, for the far end's wander
};
/** GLSL: vec3 rollP(vec3 p) a place on the flat to where it is drawn; vec3 rollN(vec3 n, float x) a direction there. For a land R m from
 *  its ground to its middle, that draws together past MOUTH0 and MOUTH1 toward its ends Z0 and Z1, by d0 and d1 of its width, and wanders `aside` m off its line */
export const bendGlsl = ({ R, MOUTH0, MOUTH1, Z0, Z1, d0 = 0.8, d1 = 0.8, aside = 90 }) => /* glsl */ `
uniform vec4 uBend;
vec3 rollP(vec3 p){
  float d = p.x - uBend.x, a = d * uBend.y, h = a * .5, sh = sin(h), ch = cos(h), sc = abs(h) < 1e-3 ? 1. : sh / h, c = 1. - 2. * sh * sh, s = 2. * sh * ch;
  vec2 q = vec2(d * ch * sc - p.y * s, d * sh * sc + p.y * c);
  float m = max(p.z - (${MOUTH1.toFixed(1)}), 0.) / ${(Z1 - MOUTH1).toFixed(1)} + max(${MOUTH0.toFixed(1)} - p.z, 0.) / ${(MOUTH0 - Z0).toFixed(1)};
  if (m > 0. && uBend.y > 0.) { // (it draws in toward its openings, and turns aside)
    float ax = 1. / uBend.y, k = smoothstep(0., 1., uBend.y * ${R.toFixed(3)}); m = min(m, 1.); float w = 1. - (p.z > ${((MOUTH0 + MOUTH1) / 2).toFixed(1)} ? ${d1.toFixed(3)} : ${d0.toFixed(3)}) * k * m * m * (3. - 2. * m);
    q = vec2(0., ax) + (q - vec2(0., ax)) * w + vec2(uBend.w * .55 - uBend.z * .25, uBend.z * .55 + uBend.w * .25) * (m * m * ${aside.toFixed(1)} * k);
  }
  return vec3(uBend.x + q.x, q.y, p.z);
}
vec3 rollN(vec3 n, float x){ float a = (x - uBend.x) * uBend.y, c = cos(a), s = sin(a); return vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z); }
`;
export const BEND_GLSL = bendGlsl({ R, MOUTH0, MOUTH1, Z0, Z1 });
/** set once a frame: the walker at x, k (per metre); r: the land's own R */
export function setBend(x, k, r = R) { const a = -x / r; BEND.uBend.value.set(x, k, Math.sin(a), Math.cos(a)); }

/** where (x, y, z) on the flat is drawn: into out; returns how far round it is turned (rad) */
export function rolled(x, y, z, out) {
  const { x: px, y: k } = BEND.uBend.value, d = x - px, a = d * k, h = a / 2, sh = Math.sin(h), ch = Math.cos(h), sc = Math.abs(h) < 1e-4 ? 1 : sh / h;
  out.set(px + d * ch * sc - y * Math.sin(a), d * sh * sc + y * Math.cos(a), z); return a;
}
/** and back: the flat place of something drawn at (X, Y): { x, y } into out */
export function unrolled(X, Y, out) {
  const { x: px, y: k } = BEND.uBend.value, d = X - px;
  if (k < 1e-6) { out.x = X; out.y = Y; return out; }
  const r = 1 / k, a = Math.atan2(d, r - Y); out.x = px + a * r; out.y = r - Math.hypot(d, r - Y); return out;
}

const PV = `
  { vec4 bw = vec4(transformed, 1.);
#ifdef USE_INSTANCING
    bw = instanceMatrix * bw;
#endif
    bw = modelMatrix * bw; bw.xyz = rollP(bw.xyz); mvPosition = viewMatrix * bw; gl_Position = projectionMatrix * mvPosition; }`;
/** any of three's own materials (and the game's, built on them) made to bend with the land; glsl, tag: another land's own bend */
export function bends(mat, glsl = BEND_GLSL, tag = '') {
  if (mat.userData.bends) return mat; mat.userData.bends = true;
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.onBeforeCompile = (sh, r) => {
    if (was) was.call(mat, sh, r);
    Object.assign(sh.uniforms, BEND);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + glsl)
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + PV)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
  { mat3 bv = mat3(viewMatrix);
#ifdef BEND_AT
    float bx = BEND_AT;
#else
    vec4 bo = vec4(0., 0., 0., 1.);
#ifdef USE_INSTANCING
    bo = instanceMatrix * bo;
#endif
    float bx = (modelMatrix * bo).x;
#endif
    transformedNormal = bv * rollN(transpose(bv) * transformedNormal, bx); }`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  worldPosition.xyz = rollP(worldPosition.xyz);
#endif`);
  };
  mat.customProgramCacheKey = () => key() + '|bends' + tag;
  return mat;
}
