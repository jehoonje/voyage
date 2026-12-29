// The rolled land's water (말린 땅의 호수): the very water of home's lakes and rivers (../sky.js WATER_FRAG: its ripples, its glitter, how
// much of the light it throws back and how clear it is), laid on ground that curls up. It is worked out as it lies flat, so it is the same
// overhead as at one's feet. Only what it mirrors is its own: a look back from the water goes to the other side of the tube, to the wood, the
// road's pale strip and the ridge that lie there, and to the great clouds between.
import * as THREE from 'three';
import { WATER_SHADERS } from '../sky.js';
import { CROWN_TONE } from './tone.js';
import { C, NU, NZ, Z0, Z1, MOUTH0, MOUTH1 } from './land.js';

export const MIRRORED = 5; // how many of the clouds it knows of at a time
const VERT = (heights, bend) => /* glsl */ `
#include <common>
#include <fog_pars_vertex>
${heights}${bend}
attribute float aMid; varying vec3 vWorld, vSeen; 
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.); wp.x += floor((uBend.x - aMid) / ${C.toFixed(1)} + .5) * ${C.toFixed(1)}; vWorld = wp.xyz; wp.y += min(distance(wp.xz, uAt) * .004, 1.4); vSeen = rollP(wp.xyz); // (far off the ground's corners stand far apart: over them)
  vec4 mvPosition = viewMatrix * vec4(vSeen, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const HEAD = (heights, lookUv) => /* glsl */ `
uniform float uT; uniform vec3 uSunW, uSunCol, uOver, uUnder_; uniform vec4 uBend, uPuffs[${MIRRORED}]; uniform sampler2D uLook; varying vec3 vSeen;
${heights}
#define uTime uT
const float uDay = 1., uRain = 0., uGold = 0., uBrine = 0.;
${lookUv}
${CROWN_TONE}
/** a direction out there, as it is where the water lies level */
vec3 level(vec3 d){ float a = (vWorld.x - uBend.x) * uBend.y, c = cos(a), s = sin(a); return vec3(d.x * c + d.y * s, d.y * c - d.x * s, d.z); }
float puffN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
/** what lies that way from here (r: level) */
vec3 skyBack(vec3 r){
  float k = max(uBend.y, 1e-6), shut = smoothstep(.15, .7, k * ${(C / 6.2831853).toFixed(2)}), x2 = r.x * r.x + r.y * r.y, t = 2. * r.y / (k * max(x2, 1e-4)); // (how far to the other side: straight across a round)
  vec3 air = mix(uUnder_, uOver, smoothstep(.0, .55, r.y)); float z = vWorld.z + r.z * t; vec3 c = air;
  if (shut > .01 && z > ${(MOUTH0 - 120).toFixed(1)} && z < ${(MOUTH1 + 120).toFixed(1)}) {
    vec2 q = vec2(vWorld.x + atan(r.x * t, 1. / k - r.y * t) / k, z); vec4 l = textureLod(uLook, lookUv(q), 1.5); float n = puffN(q * .09), m = puffN(q * .021 + 7.);
    vec3 w = mix(mix(vec3(.5, .33, .19), vec3(.62, .46, .28), l.a), crownTone(fract(n * 3.1), m, n) * (.55 + .7 * n), smoothstep(.2, .55, l.b)) * .82; c = mix(air, w, exp(-t * .0011) * shut);
  }
  // the clouds: round heads of light, where they stand
  float a = (vWorld.x - uBend.x) * uBend.y, ca = cos(a), sa = sin(a); vec3 d = vec3(r.x * ca - r.y * sa, r.x * sa + r.y * ca, r.z);
  for (int i = 0; i < ${MIRRORED}; i++) {
    vec4 b = uPuffs[i]; if (b.w <= 0.) continue; vec3 o = b.xyz - vSeen; float along = dot(o, d); if (along <= 0.) continue; vec3 e = d * along - o; float far = length(e) / b.w; if (far > 1.15) continue;
    float n = puffN(d.xz * 9. + float(i) * 3.) * .6 + puffN(d.zy * 21.) * .4, k2 = smoothstep(1.02, .62, far + (.5 - n) * .55); vec3 face = normalize(e / b.w - d * sqrt(max(0., 1. - far * far))); c = mix(c, mix(vec3(.5, .54, .62), vec3(.98, .95, .88), smoothstep(-.35, .7, dot(face, uSunW)) * (.7 + .4 * n)), k2 * .95);
  }
  return c;
}
`;
export function lakeMaterial(GU, BEND, heights, bend, lookUv) {
  const frag = WATER_SHADERS.frag().replace('uniform sampler2D uAirNoise;\n// the water', 'uniform sampler2D uAirNoise;\n' + HEAD(heights, lookUv) + '// the water')
    .replace('void main(){', `void main(){
  float vDeep = -hAt(vWorld.xz); if (vDeep < -1.) discard; // (only where there is a hollow for it: past the land's own edge, still open, there is nothing to lie on)`)
    // thin water is clear, as at home's shores: it meets the ground softly
    .replace('mix(.4, .95, fres));', 'mix(.4, .95, fres) * smoothstep(-.02, .35, vDeep));');
  const puffs = Array.from({ length: MIRRORED }, () => new THREE.Vector4());
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT(heights, bend), fragmentShader: frag, defines: { ROLLED: '' }, transparent: true, depthWrite: true, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...GU, ...BEND, uSunCol: { value: new THREE.Color(1.1, 0.9, 0.66) }, uOver: { value: new THREE.Color(0.42, 0.52, 0.66) }, uUnder_: { value: new THREE.Color(0.35, 0.35, 0.37) }, uPuffs: { value: puffs } } });
  return { mat, puffs };
}
