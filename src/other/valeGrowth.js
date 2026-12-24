// What grows in the violet vale (vale.js), and its air: broad-leaved glowing flowers, violet with mint at their tips, and
// low heather, over its ledges, along the path and the banks; mist lying on the river; and at its far end, over
// everything, the light it runs toward.
//
// Laid out in slices along it, each drawn only when one is near.
import * as THREE from 'three';
import { VALE, TERRACE, GROTTO_MID, valePoint, valeMid, valeHalf, valeGround, riverMid, riverHalf, pathLevel } from './vale.js';
import { heightAt } from './land.js';
import { hash2, vnoise, sstep } from '../noise.js';

const SLICE = 110, NOISE = 'uniform sampler2D uAirNoise; float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }\n';

/* ---------- the shapes ---------- */
/** a flower: leaves arching out all round, and over them open bells on stalks. aP: across (−1..1), along (0..1), what (0 leaf, 1 petal, 2 stalk), its own number */
function flower(seed) {
  const pos = [], att = [], ix = [], h = (k) => hash2(seed * 31 + k, k * 7 - seed), V = (x, y, z, a) => { pos.push(x, y, z); att.push(...a); return pos.length / 3 - 1; };
  const blade = (x, y, z, dir, long, wide, rise, droop, what, id, n = 4) => { let b = -1; for (let i = 0; i <= n; i++) { const t = i / n, r = long * t * Math.cos(rise * (1 - t * 0.35)), up = long * (Math.sin(rise) * t - droop * t * t), w = wide * Math.sin(Math.PI * (0.12 + 0.88 * t) ** 0.8) * (i === n ? 0 : 1), cx = x + Math.sin(dir) * r, cz = z + Math.cos(dir) * r, l = V(cx + Math.cos(dir) * w, y + up + w * 0.25, cz - Math.sin(dir) * w, [-1, t, what, id]), q = V(cx - Math.cos(dir) * w, y + up + w * 0.25, cz + Math.sin(dir) * w, [1, t, what, id]); if (i) ix.push(b, l, b + 1, b + 1, l, q); b = l; } };
  for (let i = 0; i < 8; i++) blade(0, 0, 0, i * 0.785 + 0.5 * h(i), 0.55 + 0.4 * h(i + 9), 0.09 + 0.05 * h(i + 20), 0.7 + 0.6 * h(i + 30), 0.35 + 0.3 * h(i + 40), 0, h(i + 50));
  for (let f = 0; f < 4; f++) { const d = f * 1.57 + h(f + 60) * 1.2, r = 0.12 + 0.3 * h(f + 70), y = 0.5 + 0.55 * h(f + 80), x = Math.sin(d) * r, z = Math.cos(d) * r, id = h(f + 90);
    const a = V(-0.012, 0, 0, [-1, 0, 2, id]), b = V(0.012, 0, 0, [1, 0, 2, id]), c = V(x - 0.01, y, z, [-1, 1, 2, id]), e = V(x + 0.01, y, z, [1, 1, 2, id]); ix.push(a, b, c, c, b, e); for (let i = 0; i < 6; i++) blade(x, y, z, i * 1.047 + id * 3, 0.2 + 0.09 * h(f * 7 + i), 0.052, 0.75, 0.25, 1, id, 3); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(att, 4)); g.setIndex(ix); return g;
}
/** heather: three crossed sheets of sprigs */
function heather() {
  const pos = [], att = [], ix = []; for (let i = 0; i < 3; i++) { const a = i * 1.047, c = Math.cos(a), s = Math.sin(a), b = pos.length / 3; for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(c * u * 0.62, v * 0.46, s * u * 0.62); att.push(u, v, i, 0); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(att, 4)); g.setIndex(ix); return g;
}

/* ---------- how they are drawn ---------- */
/** iA: where, and how large; iB: which way round, its tint, its own time */
const PUT = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aP, iA; attribute vec3 iB; varying vec4 vP; varying vec3 vI; varying float vSh; uniform float uT;
vec3 put(){ float c = cos(iB.x), s = sin(iB.x); vec3 p = position * iA.w; p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x); float up = position.y * position.y; p.xz += vec2(sin(uT * .9 + iB.z * 40. + iA.x * .2), cos(uT * .7 + iB.z * 31.)) * .045 * up * iA.w; vP = aP; vI = iB; return p + iA.xyz; }
`;
const FLOWER_V = PUT + /* glsl */ `void main(){ vec3 p = put(); vSh = clamp(position.y * 1.5, 0., 1.); vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FLOWER_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec4 vP; varying vec3 vI; varying float vSh; uniform float uT; ${NOISE}
void main(){
  float t = vP.y, rib = smoothstep(.16, .0, abs(vP.x)), n = mN(vec2(vP.x * 2. + vP.w * 50., t * 7.)), pulse = .75 + .25 * sin(uT * .8 + vI.z * 40. + t * 2.); vec3 c;
  vec3 vio = mix(vec3(.3, .16, .95), vec3(.62, .3, 1.1), vI.y), mint = vec3(.28, 1.05, .9);
  if (vP.z < .5) { c = mix(vec3(.05, .06, .2), vio * .5, .15 + t * (.6 + .5 * n)); c = mix(c, mint * .62, smoothstep(.62, 1., t + (n - .5) * .35) * step(.35, vP.w) * .85) + vio * rib * .22 * t; }
  else if (vP.z < 1.5) { vec3 hot = vP.w > .55 ? mint : vio * 1.15; c = mix(vec3(1.1, .95, 1.2), hot, smoothstep(0., .5, t)) * (.62 + .4 * n) + rib * hot * .3; c *= pulse; }
  else c = mix(vec3(.03, .06, .12), mint * .55, t * t);
  c *= .35 + .65 * vSh + .2; gl_FragColor = vec4(c, 1.);
  #include <fog_fragment>
}`;
const HEATHER_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec4 vP; varying vec3 vI; varying float vSh; uniform float uT; float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  // sprigs side by side, each leaning its own way, set with little bells up its length
  float x = (vP.x + 1.) * 13., a = 0.; vec3 c = vec3(0.); for (int i = -1; i <= 1; i++) { float k = floor(x) + float(i), h = hh(vec2(k, vP.z + floor(vI.z * 97.))), tall = .5 + .5 * h, lean = (h - .5) * 2.8, m = k + .5 + lean * vP.y, d = x - m, y = vP.y / tall; if (y > 1.) continue; float stalk = step(abs(d), .13), q = y * 21. * tall, row = floor(q), hb = hh(vec2(row + k * 7., 3.)), bx = (hb - .5) * .7 * (1.15 - y); float bell = step(.2, y) * step(length(vec2(d - bx, (fract(q) - .5) * .8)), .3 + .2 * hb * (1.1 - y));
    if (bell > .5) { a = 1.; c = mix(vec3(.26, .15, .72), vec3(.72, .42, 1.25), hb * .8 + .25 * y) * (.5 + .75 * y); c = mix(c, vec3(.35, 1.1, .98), step(.96, hb)); } else if (stalk > .5 && a < .5) { a = 1.; c = vec3(.045, .05, .13) + vec3(.03, .06, .09) * y; } }
  if (a < .5) discard; c *= .55 + .6 * vI.y; gl_FragColor = vec4(c, 1.);
  #include <fog_fragment>
}`;
const MIST_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec2 aQ; attribute vec4 iA; attribute float iB; varying vec2 vQ; varying float vK, vN; uniform float uT;
void main(){ vec3 c = iA.xyz + vec3(sin(uT * .05 + iB * 40.) * 9., sin(uT * .11 + iB * 70.) * .8, cos(uT * .043 + iB * 55.) * 9.); vec4 mvPosition = viewMatrix * vec4(c, 1.); mvPosition.xy += aQ * vec2(iA.w, iA.w * .2); gl_Position = projectionMatrix * mvPosition; vQ = aQ; vN = iB * 80.; vK = smoothstep(14., 60., -mvPosition.z) * smoothstep(900., 420., -mvPosition.z);
  #include <fog_vertex>
}`;
const MIST_F = /* glsl */ `
varying vec2 vQ; varying float vK, vN; uniform float uT; ${NOISE}
void main(){ float n = mN(vQ * vec2(2.6, 1.3) + vN + uT * .02) * .6 + mN(vQ * vec2(6., 2.6) - vN - uT * .03) * .4, a = smoothstep(1., .05, length(vQ) + (n - .5) * .9) * .3 * vK; if (a < .004) discard; gl_FragColor = vec4(mix(vec3(.42, .3, .88), vec3(.86, .62, 1.02), n * .8 + vQ.y * .3), a); }`;
const FAR_V = 'varying vec2 vQ; void main(){ vQ = position.xy; vec4 c = viewMatrix * modelMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy * vec2(1050., 520.); gl_Position = projectionMatrix * c; gl_Position.z = min(gl_Position.z, gl_Position.w * .99999); }';
const FAR_F = 'varying vec2 vQ; uniform float uK; void main(){ float r = length(vQ * vec2(1., 1. + .5 * step(vQ.y, 0.))), a = pow(max(1. - r, 0.), 1.7); vec3 c = mix(vec3(.55, .25, .85), vec3(1.15, .8, .92), a); gl_FragColor = vec4(c, a * uK); }';
export const GROWTH_SHADERS = { flower: [FLOWER_V, FLOWER_F], heather: [FLOWER_V, HEATHER_F], 'vale-mist': [MIST_V, MIST_F], 'vale-end': [FAR_V, FAR_F] };

/** U: the uniforms all of it shares (uT, uAirNoise). → { jobs (to be done one after another), update(x, z, camera) } */
export function growVale(group, U, { low, touch }) {
  const mat = ([v, f], o = {}, fog = true) => new THREE.ShaderMaterial({ uniforms: Object.assign(fog ? THREE.UniformsUtils.merge([THREE.UniformsLib.fog]) : {}, U), vertexShader: v, fragmentShader: f, fog, side: THREE.DoubleSide, ...o });
  const slices = [], G = { h: 0, rock: 0, k: 0, green: 0 }, far = touch ? 230 : 330, uK = { value: 0 }; let mist = null, end = null;
  const n = Math.ceil((VALE.len - 60) / SLICE), kinds = []; let mats = null;
  /** what grows in slice i: flowers and heather, thick about the cave and along the path, scattered on the ledges and the banks */
  const grow = (i) => () => {
    if (!mats) { mats = [mat(GROWTH_SHADERS.flower), mat(GROWTH_SHADERS.heather)]; kinds.push(flower(1), flower(5), flower(9), heather()); }
    const u0 = 30 + i * SLICE, by = [[], [], [], []], cave = Math.abs(u0 + SLICE / 2 - TERRACE.u) < 170, tries = (low ? 340 : touch ? 760 : 1250) * (cave ? 2.3 : 1);
    for (let k = 0; k < tries; k++) {
      const h = (s) => hash2(k * 7 + i * 1301 + s, s * 37 - k * 3 + i), u = u0 + SLICE * h(1), m = valeMid(u), half = valeHalf(u), s = h(2) < (cave ? 0.78 : 0.5) ? -1 : 1, d = h(3); let a; // (a: metres into the wall from its foot)
      if (s < 0 && Math.abs(u - TERRACE.u) < TERRACE.half) a = -9 + 120 * d ** 1.25; else if (s < 0 && pathLevel(u) > 0 && d < 0.45) a = 2.5 + (h(4) - 0.5) * 9; else a = d < 0.42 ? -half * 0.72 * h(4) : 66 * h(5);
      const p = valePoint(u, m + s * (half + a)), patch = vnoise(p.x / 11 + 3, p.z / 11) * 0.5 + 0.5; if (h(6) > patch * 1.5 - 0.1) continue; if (s < 0 && Math.abs(a - 2.5) < 1.7 && pathLevel(u) > 0) continue; // (not on the path)
      if (Math.abs(m + s * (half + a) - riverMid(u)) < riverHalf(u) + 3) continue; const dg = Math.hypot(p.x - GROTTO_MID.x, p.z - GROTTO_MID.z); if (dg < 52) continue;
      if (!valeGround(p.x, p.z, 0, 0, G) || G.green < 0.45) continue; const y = heightAt(p.x, p.z); if (y < 0.8 || Math.abs(heightAt(p.x + 0.9, p.z) - y) > 0.6 || Math.abs(heightAt(p.x, p.z + 0.9) - y) > 0.6) continue;
      const bloom = h(7) < (cave ? 0.42 : 0.34), size = bloom ? 0.8 + 1.5 * h(8) ** 2 : 1.1 + 1.3 * h(8); by[bloom ? Math.floor(h(9) * 3) : 3].push([p.x, y - 0.04, p.z, size, h(10) * 6.28, h(11), h(12)]);
    }
    const g = new THREE.Group(), q = valePoint(u0 + SLICE / 2, valeMid(u0 + SLICE / 2)); by.forEach((l, k) => { if (!l.length) return; const b = kinds[k], e = new THREE.InstancedBufferGeometry(); e.index = b.index; e.setAttribute('position', b.attributes.position); e.setAttribute('aP', b.attributes.aP); const A = new Float32Array(l.length * 4), B = new Float32Array(l.length * 3); l.forEach((o, j) => { A.set(o.slice(0, 4), j * 4); B.set(o.slice(4), j * 3); }); e.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); e.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 3)); e.instanceCount = l.length; e.boundingSphere = new THREE.Sphere(new THREE.Vector3(q.x, 40, q.z), 170); g.add(new THREE.Mesh(e, mats[k === 3 ? 1 : 0])); });
    g.visible = false; group.add(g); slices.push({ g, x: q.x, z: q.z });
  };
  const air = () => {
    const N = low ? 10 : touch ? 20 : 34, g = new THREE.InstancedBufferGeometry(), A = new Float32Array(N * 4), B = new Float32Array(N); for (let i = 0; i < N; i++) { const u = 120 + ((i + hash2(i, 3)) / N) * (VALE.len - 100), p = valePoint(u, riverMid(u) + (hash2(i, 5) - 0.5) * 50); A.set([p.x, 5 + 9 * hash2(i, 6), p.z, 38 + 34 * hash2(i, 7)], i * 4); B[i] = hash2(i, 8); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); g.setAttribute('aQ', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 1)); g.instanceCount = N;
    mist = new THREE.Mesh(g, mat(GROWTH_SHADERS['vale-mist'], { transparent: true, depthWrite: false })); mist.frustumCulled = false; mist.renderOrder = 6; group.add(mist);
    end = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uK }, vertexShader: FAR_V, fragmentShader: FAR_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); const p = valePoint(VALE.len + 260, valeMid(VALE.len) * 0.4); end.position.set(p.x, 46, p.z); end.frustumCulled = false; end.renderOrder = 2; group.add(end);
  };
  return {
    jobs: [...Array.from({ length: n }, (_, i) => grow(i)), air],
    update(x, z, camera) {
      for (const s of slices) s.g.visible = Math.hypot(s.x - x, s.z - z) < far;
      if (!end) return; const c = camera.position, dx = c.x - VALE.x, dz = c.z - VALE.z, u = dx * VALE.ax + dz * VALE.az, w = Math.abs(dz * VALE.ax - dx * VALE.az); uK.value = 0.8 * sstep(-420, 60, u) * (1 - sstep(VALE.len - 700, VALE.len - 60, u)) * (1 - sstep(120, 420, w)); end.visible = uK.value > 0.01;
    },
  };
}
