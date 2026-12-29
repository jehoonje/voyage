// The great clouds standing in the rolled land (뭉게구름). Each is one solid shape (assets/roll-clouds.bin, grown and lit by
// tools/roll-cloud.py): at every corner it carries how much light reaches it from each side through the rest of the cloud,
// so however it is turned, it is lit rightly for nothing. They stand whole, turned about the axis with the land under them.
import * as THREE from 'three';
import { noiseTexture } from '../airlight.js';
import { rolled, BEND } from './bend.js';
import { C, near } from './land.js';
import { GU } from './groundView.js';

/** where they stand: u, z, up (m), size, turn, which shape. None on the road (z about 906) or low over it */
export const CLOUDS = [
  [262, 1136, -26, 172, 0.5, 0], [430, 1236, -20, 120, 2.2, 1], [120, 1240, -18, 92, 4, 1], [-250, 1170, -22, 128, 2.6, 0], [-420, 610, 16, 74, 1.1, 1], [640, 480, 34, 58, 3.3, 2],
  [560, 1370, -20, 150, 1.7, 0], [40, 1500, 60, 84, 5.2, 1], [-560, 1560, -18, 140, 0.2, 0], [330, 1890, -10, 150, 2, 0], [-140, 2050, 20, 130, 3.4, 1], [-640, 1030, 70, 46, 0.7, 2],
  [90, 640, 150, 34, 2.4, 2], [-90, 786, 196, 44, 0.9, 2], [240, 430, 128, 24, 1.9, 2], [700, 1820, 10, 110, 4.4, 1],
  [-170, 660, -18, 118, 3, 1], [500, 700, -20, 104, 5.1, 0], [40, 420, -16, 140, 1.4, 0], [720, 930, 118, 62, 0.6, 1], [-300, 240, 20, 120, 2.2, 0],
];

const V = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aLight; varying vec3 vN, vP, vW; varying float vSun, vOpen; uniform vec3 uSunO, uHalf, uMid;
void main(){
  vP = position; vN = normalize(mat3(modelMatrix) * normal); vec3 l = (aLight.xyz * 255. - 128.) / 127. * 2.; vOpen = aLight.w; vSun = max(0., aLight.w + dot(l, uSunO));
  vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec3 vN, vP, vW; varying float vSun, vOpen; uniform vec3 uSunW, uSunC, uShade, uBounce; uniform float uT, uSize; uniform sampler2D uAirNoise;
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 rg = textureLod(uAirNoise, ((i.xz + vec2(37., 17.) * i.y) + f.xz + .5) / 256., 0.).gb; return mix(rg.x, rg.y, f.y); }
float puff(vec3 p){ return 1. - abs(n3(p) * 2. - 1.); }
void main(){
  vec3 V = normalize(vW - cameraPosition), N = normalize(vN); float d = distance(vW, cameraPosition);
  // the curls too small for its shape: rounded noise, finer the nearer one is, as a relief and as light and shade
  vec3 q = vP * 15. + vec3(0., -uT * .02, 0.); float px = d / uSize, f2 = 1. - smoothstep(1.2, 3.4, px), f3 = 1. - smoothstep(.4, 1.6, px);
  float a = puff(q), b = puff(q * 2.6 + 3.), e = f3 > .01 ? puff(q * 6.3 - 2.) : .5, h = (a * .55 + b * .3 * f2 + .15 * (1. - f2) + e * .15 * f3 + .075 * (1. - f3));
  vec3 dx = dFdx(vW), dy = dFdy(vW), r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1); vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * uSize * .015 * (1. - .6 * f3); N = normalize(max(abs(det), 1e-7) * N - gr);
  float l = dot(N, uSunW), sun = vSun * mix(.7, 1.2, smoothstep(-.3, .8, l)) * (.8 + .34 * h);
  float open = pow(max(vOpen, 0.), .8) * (.74 + .4 * h), up = dot(N, vec3(0., 1., 0.)) * .5 + .5;
  vec3 c = uSunC * sun + mix(uBounce, uShade, up) * open;
  // light coming through its thin edges, most toward the sun
  float rim = pow(max(1. - abs(dot(N, V)), 0.), 2.5); c += uSunC * rim * (.1 + .35 * pow(max(dot(V, uSunW), 0.), 3.)) * vOpen;
  gl_FragColor = vec4(c, 1.);
  #include <fog_fragment>
}`;

export function createClouds(scene) {
  const group = new THREE.Group(), shapes = [], list = []; group.name = 'roll-clouds'; scene.add(group); let ready = false, fetching = false;
  const base = { uSunW: GU.uSunW, uSunC: { value: new THREE.Color(1.5, 1.42, 1.3) }, uShade: { value: new THREE.Color(0.8, 0.88, 0.98) }, uBounce: { value: new THREE.Color(0.62, 0.52, 0.48) }, uT: GU.uT, uAirNoise: { value: noiseTexture() } };
  const made = (own) => { const m = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...base, ...own } }); return m; };
  function read(buf) {
    const d = new DataView(buf); let o = 0;
    while (o + 32 < buf.byteLength) {
      const n = d.getUint32(o, true), m = d.getUint32(o + 4, true), lo = [0, 1, 2].map((i) => d.getFloat32(o + 8 + i * 4, true)), hi = [0, 1, 2].map((i) => d.getFloat32(o + 20 + i * 4, true)); o += 32;
      const q = new Uint16Array(buf, o, n * 3), p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = lo[i % 3] + (q[i] / 65535) * (hi[i % 3] - lo[i % 3]); o += n * 6; o += (4 - (o % 4)) % 4;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, o, n * 4), 4, true)); o += n * 4; g.setAttribute('aLight', new THREE.BufferAttribute(new Uint8Array(buf, o, n * 4), 4, true)); o += n * 4;
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, m), 1)); o += m * 2; o += (4 - (o % 4)) % 4; g.computeBoundingSphere(); shapes.push(g);
    }
    for (const [u, z, up, size, turn, k] of CLOUDS) { const own = { uSunO: { value: new THREE.Vector3() }, uSize: { value: size } }, mesh = new THREE.Mesh(shapes[k * 2 + 1], made(own)); mesh.matrixAutoUpdate = false; group.add(mesh); list.push({ u, z, up, size, turn, mesh, own, k }); }
    ready = true;
  }
  const e = new THREE.Euler(0, 0, 0, 'ZYX'), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), i4 = new THREE.Matrix4();
  return {
    group, list, base, get ready() { return ready; },
    fetch() { if (fetching) return; fetching = true; fetch('assets/roll-clouds.bin').then((r) => r.arrayBuffer()).then(read).catch(() => { fetching = false; }); },
    /** turned with the land to where they are for one at x; returns how much one is in the midst of one (0..1). k: how far it has curled up:
     *  they gather as it does, and over the flat land there are none */
    update(x, eye, k = 1) {
      let inside = 0; const g = Math.min(1, Math.max(0, (k - 0.08) / 0.6)), grown = g * g * (3 - 2 * g); group.visible = grown > 0.01; if (!group.visible) return 0;
      for (const c of list) {
        const a = rolled(x + near(c.u - x), c.up, c.z, v); e.set(0, c.turn, a); q.setFromEuler(e); c.mesh.matrix.compose(v, q, s.setScalar(c.size * grown)); c.mesh.matrixWorldNeedsUpdate = true;
        c.own.uSunO.value.copy(GU.uSunW.value).applyQuaternion(q.invert());
        const d = eye.distanceTo(v.addScaledVector(s.set(-Math.sin(a), Math.cos(a), 0), c.size * 0.42)); const w = d / c.size, fine = c.fine ? w < 5.6 : w < 5; if (fine !== c.fine) { c.fine = fine; c.mesh.geometry = shapes[c.k * 2 + (fine ? 0 : 1)]; } inside = Math.max(inside, 1 - Math.min(1, Math.max(0, (d - c.size * 0.3) / (c.size * 0.45))));
      }
      return inside;
    },
  };
}
