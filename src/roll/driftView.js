// Leaves coming down (낙엽): a few hundred of them in the air round whoever walks here, each turning as it falls, all of it
// worked out in the shader from the time alone.
import * as THREE from 'three';
import { GU } from './groundView.js';
import { BEND, BEND_GLSL } from './bend.js';
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, N = touch ? 240 : 380, BOX = 44;
const V = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
${BEND_GLSL}
attribute vec4 aSeed; uniform float uT; uniform vec3 uMe; varying vec3 vC; varying vec2 vQ;
void main(){
  float t = uT * (.55 + aSeed.w * .5) + aSeed.y * 90., B = ${BOX.toFixed(1)}; vec3 p = vec3(aSeed.x * B + uT * .5, -t, aSeed.z * B - uT * .24);
  p.x += sin(t * 1.3 + aSeed.x * 40.) * .9; p.z += cos(t * 1.05 + aSeed.z * 40.) * .9;
  p.xz = uMe.xz + mod(p.xz - uMe.xz + B * .5, B) - B * .5; p.y = uMe.y - 3. + mod(p.y, 16.);
  float a = t * 2.1 + aSeed.x * 20., b = t * 1.4 + aSeed.z * 20.; vec3 e1 = vec3(cos(a), sin(b) * .5, sin(a)), e2 = normalize(cross(e1, vec3(sin(b), cos(a * .7), cos(b))));
  vec3 q = p + (e1 * position.x + e2 * position.y) * (.055 + .05 * aSeed.w); vQ = position.xy;
  float h = fract(aSeed.x * 91.7); vC = (h < .4 ? vec3(.6, .22, .09) : h < .7 ? vec3(.72, .4, .14) : h < .85 ? vec3(.75, .58, .27) : vec3(.38, .13, .08)) * (.62 + .6 * abs(dot(normalize(cross(e1, e2)), vec3(.7, .5, .2))));
  vec4 mvPosition = viewMatrix * vec4(rollP(q), 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const F = '#include <common>\n#include <fog_pars_fragment>\nvarying vec3 vC; varying vec2 vQ; void main(){ gl_FragColor = vec4(vC * (1. - .25 * smoothstep(.12, 0., abs(vQ.x))), 1.);\n#include <fog_fragment>\n}';
export function createDrift(scene) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0.62, -0.1, 0, 0, 1.1, 0, -0.62, -0.1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const s = new Float32Array(N * 4); let q = 99; for (let i = 0; i < N * 4; i++) s[i] = (q = (q * 48271) % 2147483647) / 2147483647; g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = N;
  const me = { value: new THREE.Vector3() }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F, side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...BEND, uT: GU.uT, uMe: me } })); m.frustumCulled = false; m.name = 'roll-leaves'; scene.add(m);
  return { mesh: m, me, update(dt, x, z, camera) { me.value.set(x, camera.position.y, z); } };
}
