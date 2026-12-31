// Specks of light that rise out of the tree (나무에서 피어오르는 빛): a few by themselves now and then, so that whoever stands before it may wonder; many
// when it has been called to. The same in the basin at home and in the whorled meadow. All worked out in the shader from the time alone.
import * as THREE from 'three';
const N = 110;
const V = /* glsl */ `
attribute vec4 aSeed; uniform float uT, uK, uPx; uniform vec3 uAt; varying float vA;
void main(){
  float life = 5. + 4. * aSeed.w, t = fract(uT / life + aSeed.x), a = aSeed.y * 6.2832 + t * (aSeed.z - .5) * 2.4, r = (1.2 + 4.8 * sqrt(aSeed.z)) * (1. + .25 * t), n = fract(aSeed.w * 57.3 + aSeed.x * 13.1);
  vec3 p = uAt + vec3(cos(a) * r, 1.6 + aSeed.w * 4.5 + t * (2.6 + 2.6 * aSeed.x), sin(a) * r); p.xz += vec2(sin(uT * .7 + aSeed.x * 40.), cos(uT * .6 + aSeed.y * 40.)) * .3;
  vA = step(n, uK) * smoothstep(0., .18, t) * smoothstep(1., .55, t) * (.6 + .4 * sin(uT * (1. + aSeed.y) + aSeed.z * 30.));
  vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * (.045 + .04 * aSeed.z) / max(-mv.z, .5), 1.5, 26.);
}`;
const F = 'uniform vec3 uC; varying float vA; void main(){ float r = length(gl_PointCoord - .5) * 2., a = exp(-r * r * 5.) * vA; if (a < .01) discard; gl_FragColor = vec4(uC * a, 1.); }';
export function createMotes(scene, colour) {
  const g = new THREE.BufferGeometry(), s = new Float32Array(N * 4); let q = 31; for (let i = 0; i < N * 4; i++) s[i] = (q = (q * 48271) % 2147483647) / 2147483647;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(s, 4));
  const u = { uT: { value: 0 }, uK: { value: 0 }, uPx: { value: 900 }, uAt: { value: new THREE.Vector3() }, uC: { value: colour } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.frustumCulled = false; m.visible = false; m.name = 'tree-motes'; scene.add(m);
  /** k: 0 none .. 1 all of them; at (x, y, z) the tree's foot; high: the picture's height, px; t: s */
  return { mesh: m, update(t, k, x, y, z, high, fov) { m.visible = k > 0.004; if (!m.visible) return; u.uT.value = t % 10000; u.uK.value = k; u.uAt.value.set(x, y, z); u.uPx.value = high / (2 * Math.tan((fov * Math.PI) / 360)); } };
}
