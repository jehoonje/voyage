// The mist standing at the end of the walk, at home (안개): a bank of it, soft pieces turned to the eye, so one sees from down the
// avenue that something is there. Only drawn from near by; the mist one is in is the air's own (side.js haze).
import * as THREE from 'three';
import { noiseTexture } from '../airlight.js';
import { sample } from '../world.js';
import { fromGate } from './gate.js';

const V = `#include <common>
#include <fog_pars_vertex>
attribute vec4 aAt; varying vec2 vQ; varying float vS, vA; uniform float uT;
void main(){ vQ = position.xy; vS = aAt.x * .37 + aAt.z; vec4 c = viewMatrix * vec4(aAt.xyz + vec3(sin(uT * .11 + aAt.w) * 1.4, sin(uT * .17 + aAt.x) * .3, 0.), 1.); vA = smoothstep(4., 17., -c.z); c.xy += position.xy * aAt.w * vec2(1.35, .72); vec4 mvPosition = c; gl_Position = projectionMatrix * c;
#include <fog_vertex>
}`;
const F = `#include <common>
#include <fog_pars_fragment>
varying vec2 vQ; varying float vS, vA; uniform float uT, uK; uniform vec3 uC; uniform sampler2D uAirNoise;
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
void main(){ float r = dot(vQ, vQ); if (r > 1.) discard; vec2 q = vQ * 1.7 + vS; float m = n(q + uT * .05) * .55 + n(q * 2.3 - uT * .07) * .3 + n(q * 5.1) * .15; float a = (1. - r) * (1. - r) * smoothstep(.2, .7, m + .25 * (1. - r)) * uK * vA; if (a < .004) discard; gl_FragColor = vec4(uC * (.96 + .1 * m), a * .62);
#include <fog_fragment>
}`;
export function createGateView(scene) {
  let mesh = null; const U = { uT: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Color() }, uAirNoise: { value: noiseTexture() } };
  function make() {
    const at = []; let s = 5; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) { const p = fromGate(4 + rnd() * 26, (rnd() - 0.5) * 52), w = 6 + rnd() * 6; at.push(p.x, sample(p.x, p.z).h + w * 0.34 + rnd() * 3.2, p.z, w); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.instanceCount = at.length / 4;
    mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F, transparent: true, depthWrite: false, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U } })); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.name = 'roll-gate'; scene.add(mesh);
  }
  return {
    /** d: how far off the eye is */
    update(d, now) { const on = d < 330; if (on && !mesh) make(); if (!mesh) return; mesh.visible = on; if (!on) return; U.uT.value = (now / 1000) % 5000; U.uK.value = Math.min(1, (330 - d) / 80); U.uC.value.copy(scene.fog.color).multiplyScalar(1.06); },
  };
}
