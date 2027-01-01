// The great meadows' flowers (greatMeadows.js): white daisies with yellow hearts on thin stems over a whole hillside, and among the firs'
// golden grass small yellow ones. Round the eye they stand one by one, each its own height and tilt, bowing to the same gusts as the
// grass; from some 13 m on they thin out one by one, and the ground's own specks take their place (leaGround.js), the same share of
// it white, so there is no line. A head is one small square with its petals cut in the shader, a stem two thin triangles.
import { SUN_SHADOW_W } from './sunShadow.js';
import * as THREE from 'three';
import { ATMOS } from './atmos.js';
import { windTime } from './wind.js';
import { sample } from './world.js';
import { leaDaisy, leaYellow } from './greatMeadows.js';
import { trampled } from './turf.js';
import { groundVersion } from './homeGround.js';
import { LOOP } from './curl/loop.js';
import { GUST_GLSL, Cull } from './meadowBlades.js';

const CELL = 1, REACH = 27, SLOTS = 12; // m; how many may stand to a cell (and so to the square metre: leaGround.js counts on it)

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
attribute vec3 aOff;   // the cell's middle
attribute vec4 aHow;   // how thick the daisies stand here (0..1), the yellow ones; the ground's rise per metre, x and z
attribute vec4 aF;     // the flower: its place in the cell (x, z), two numbers of its own (the first: is it here at all)
uniform float uTime, uPart; uniform vec3 uPlayer, uEyeFix;
varying vec3 vWorld; varying vec4 vQ; varying float vUp;
${GUST_GLSL}
void main(){
  float h0 = gustH(aOff.xz * 5.1 + 3.), a = h0 * 6.2831, c = cos(a), s = sin(a), r1 = fract(aF.z + h0 * 7.7), r2 = fract(aF.w + h0 * 3.1), r3 = fract(r2 * 17.3 + r1 * 5.1);
  float white = step(r1, aHow.x), gold = (1. - white) * step(1. - r1, aHow.y * .58);
  vec2 at = mat2(c, -s, s, c) * aF.xy;
  vec3 near = aOff - cameraPosition - uEyeFix + vec3(at.x, dot(at, aHow.zw), at.y), root = aOff + vec3(at.x, 0., at.y);
  float d = length(near), gone = mix(mix(9., 19., r3), mix(13., 26., r3), white);
  float show = (white + gold) * (1. - smoothstep(gone * .86, gone, d));
  float tall = mix(.2 + .1 * r2, .29 + .19 * r2, white), size = mix(.016 + .005 * r3, .031 + .01 * r3, white) * (1. + .035 * max(0., d - 4.)) * show;
  float gust = gustAt(root.xz, uTime), shake = sin(uTime * (2.8 + 2. * r3) + r2 * 6.28 + dot(root.xz, vec2(.9, .7))) * (.03 + .07 * gust);
  vec2 b = vec2(cos(r3 * 6.28), sin(r3 * 6.28)) * (.1 + .24 * r2) + WIND * (gust * .42 + .06 + shake) + vec2(-WIND.y, WIND.x) * shake;
  vec2 away = root.xz - uPlayer.xz; float ad = length(away), push = 1. - smoothstep(.2, max(.8, uPart * 1.7), ad);
  b += (ad > .001 ? away / ad : vec2(0.)) * push * 1.1; if (uPart > 0.) tall *= .15 + .85 * smoothstep(uPart * .5, uPart, ad);
  vec3 head = vec3(b.x, 1. - .5 * dot(b, b), b.y) * tall, q; // (from its foot)
  vec3 n = normalize(vec3(b.x * 1.5 + (r2 - .5) * .7, 1., b.y * 1.5 + (r3 - .5) * .7)); // where it looks: up, somewhat its own way
  vec3 toEye = normalize(-near - head);
  if (position.z > .5) { // its head
    n = normalize(n + toEye * .35); vec3 sx = normalize(cross(n, vec3(.3, .1, 1.))), sz = cross(sx, n);
    q = head + (sx * position.x + sz * position.y) * size * 1.42;
  } else { float t = position.y; q = vec3(b.x * t * t, t - .5 * dot(b, b) * t * t, b.y * t * t) * tall + normalize(cross(vec3(0., 1., 0.), toEye)) * position.x * .0021 * (1. + .22 * d) * show; if (show <= 0.) q = vec3(0.); }
  vQ = vec4(position.xy, position.z > .5 ? 1. + white : 0., r2); vUp = position.z > .5 ? max(n.y, .3) : position.y * .8;
  q += near; vWorld = cameraPosition + q;
  vec4 mvPosition = vec4(mat3(viewMatrix) * q, 1.); gl_Position = projectionMatrix * mvPosition;
  vec4 worldPosition = vec4(vWorld, 1.); vec3 transformedNormal = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`;
const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${SUN_SHADOW_W}
uniform vec3 uAmb, uSun, uSunWay; uniform float uDew, uFrost;
varying vec3 vWorld; varying vec4 vQ; varying float vUp;
void main(){
  vec3 c = vec3(.2, .34, .11); float thin = .3;
  if (vQ.z > .5) {
    vec2 p = vQ.xy * 1.42; float r = length(p), a = atan(p.y, p.x), petals = vQ.z > 1.5 ? 14. : 5., px = fwidth(r);
    float edge = vQ.z > 1.5 ? .8 + .2 * smoothstep(-.55, .5, cos(a * petals + vQ.w * 9.) + .35 * cos(a * 5. + vQ.w * 40.)) : .72 + .28 * cos(a * petals + vQ.w * 9.);
    if (r > mix(edge, .94, smoothstep(.1, .5, px))) discard;
    float heart = 1. - smoothstep(.27 - px * .5, .31 + px * .5, r);
    c = vQ.z > 1.5 ? mix(vec3(.86, .92, .95) * (.8 + .2 * smoothstep(.25, .7, r)) * (.93 + .07 * cos(a * petals + vQ.w * 9.)), vec3(.93, .66, .07) * (.82 + .3 * smoothstep(.3, 0., r)), heart) : mix(vec3(.96, .77, .09), vec3(.86, .54, .05), heart);
    thin = .5;
  }
  c = mix(c, vec3(.84, .89, .95), uFrost * uDew * .5);
  float sunLit = sunShadowW();
  vec3 lit = uAmb * (.9 + .45 * vUp) + uSun * sunLit * (.62 + .35 * vUp + .4 * max(uSunWay.y, 0.));
#ifdef USE_FOG
  lit += uSun * sunLit * pow(max(dot(normalize(vFogPos), uAirSun.xyz), 0.), 3.) * thin * vec3(.95, .9, .6);
#endif
  gl_FragColor = vec4(c * lit * 1.24, 1.);
  #include <fog_fragment>
}`;
export const FLOWER_SHADERS = { 'lea-flowers': [VERT, FRAG] };

function geometry() {
  let s = 911; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, pos = [], af = [], ix = [];
  for (let i = 0; i < SLOTS; i++) {
    const own = [((i % 4) + rnd()) / 4 - 0.5, (((i >> 2) % 3) + rnd()) / 3 - 0.5, (i + rnd()) / SLOTS, rnd()], b = pos.length / 3;
    for (const p of [[-1, 0, 0], [1, 0, 0], [0.7, 1, 0], [-0.7, 1, 0], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) { pos.push(...p); af.push(...own); }
    ix.push(b, b + 1, b + 2, b, b + 2, b + 3, b + 4, b + 5, b + 6, b + 4, b + 6, b + 7);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(af, 4)); g.setIndex(ix); return g;
}

/** part: how far round you a ride parts the grass (grass.js PART) */
export function createLeaFlowers(scene, part) {
  const grid = Math.ceil(REACH + 1) * 2, N = grid * grid, D = new Float32Array(N * 7), cx = new Int32Array(N).fill(1 << 30), cz = new Int32Array(N).fill(1 << 30), geo = geometry(), MAX = 1700;
  const off = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), how = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); off.setUsage(THREE.DynamicDrawUsage); how.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aOff', off); geo.setAttribute('aHow', how); geo.instanceCount = 0;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights, { uAmb: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uPlayer: { value: new THREE.Vector3() }, uEyeFix: { value: new THREE.Vector3() } }]);
  uniforms.uTime = windTime; uniforms.uSunWay = ATMOS.sunDir; uniforms.uDew = ATMOS.dew; uniforms.uFrost = ATMOS.frost; uniforms.uPart = part; uniforms.uPet = { value: new THREE.Vector4() };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, fog: true, lights: true, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'lea-flowers'; mesh.visible = false; scene.add(mesh);
  const cull = new Cull(); let key = NaN, dirty = false, home = groundVersion(), loopV = LOOP.v;
  return {
    mesh,
    /** the cells round the eye, then those of them in view */
    update(camera, px, pz, light, near) {
      if (near <= 0.01) { mesh.visible = false; key = NaN; return; }
      const moved = cull.look(camera), ex = cull.x, ez = cull.z, k0 = Math.floor(ex * 2) * 65536 + Math.floor(ez * 2);
      if (home !== groundVersion() || loopV !== LOOP.v) { home = groundVersion(); loopV = LOOP.v; cx.fill(1 << 30); key = NaN; }
      if (k0 !== key) {
        key = k0;
        for (let i = 0; i < N; i++) {
          const gx = i % grid, gz = (i / grid) | 0, x = gx + grid * Math.round((ex - gx) / grid), z = gz + grid * Math.round((ez - gz) / grid);
          if (x === cx[i] && z === cz[i]) continue;
          cx[i] = x; cz[i] = z; dirty = true; const q = i * 7, s = sample(x, z); D[q + 3] = D[q + 4] = 0;
          if (s.lea < 0.5) continue;
          const w = leaDaisy(x, z, s), g = leaYellow(x, z, s); if (w + g < 0.02) continue;
          const t = trampled(x, z); if (t < 0.2) continue;
          D[q] = x; D[q + 1] = s.h; D[q + 2] = z; D[q + 5] = sample(x + 1, z).h - sample(x - 1, z).h; D[q + 6] = sample(x, z + 1).h - sample(x, z - 1).h; D[q + 5] /= 2; D[q + 6] /= 2; D[q + 1] = s.h; D[q + 3] = w * t; D[q + 4] = g * t;
        }
      }
      uniforms.uAmb.value.copy(light.amb); uniforms.uSun.value.copy(light.sun); uniforms.uPlayer.value.set(px, 0, pz);
      uniforms.uEyeFix.value.set(cull.x - Math.fround(cull.x), cull.y - Math.fround(cull.y), cull.z - Math.fround(cull.z));
      if (!moved && !dirty) return;
      dirty = false; let n = 0;
      for (let i = 0; i < N && n < MAX; i++) {
        const q = i * 7; if (D[q + 3] + D[q + 4] <= 0) continue;
        const x = D[q], y = D[q + 1], z = D[q + 2], dx = x - ex, dy = y - cull.y, dz = z - ez;
        if (dx * dx + dy * dy + dz * dz > REACH * REACH || !cull.sees(x, y + 0.25, z, 0.95)) continue;
        off.array[n * 3] = x; off.array[n * 3 + 1] = y; off.array[n * 3 + 2] = z; how.array.set(D.subarray(q + 3, q + 7), n * 4); n++;
      }
      geo.instanceCount = n; mesh.visible = n > 0;
      if (n) for (const a of [off, how]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    },
  };
}
