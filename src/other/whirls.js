// The turning mists (소용돌이): over a shallow bowl of sand, or on the sea, the low mist goes round on itself in long
// bright arcs, drawn in toward the middle and climbing a little there. The great one lies under the lens.
//
// Each is a round of ground laid over the land's own shape, three thin sheets of it; its arcs are a noise read in
// spiral measure (how far round, against the logarithm of how far out), so they wind in at the same slant all the way.
// With them, wisps: big soft puffs of the mist going by on the wind, and in the whirls a few motes going up.
import * as THREE from 'three';
import { GRIP } from './fling.js';
import { whirlsNear, land, LIGHT, heightAt } from './land.js';
import { OU } from './ground.js';
import { QUALITY } from '../quality.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const SHEETS = QUALITY === 'low' ? 2 : 3, REACH_W = 900, MAX = 10;
const L3 = `vec3(${LIGHT.map((v) => v.toFixed(4)).join(', ')})`;

const V = /* glsl */ `
#include <fog_pars_vertex>
attribute float aSheet; varying vec2 vP; varying float vK; varying vec3 vW; uniform float uR;
void main(){
  vP = position.xz / uR; vK = aSheet; float r = length(vP);
  vec4 wp = modelMatrix * vec4(position, 1.); wp.y += .22 + aSheet * (1.1 + uR * .035) * (.35 + exp(-r * r * 5.) * 1.6 + smoothstep(.5, .85, r) * .4);
  vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const Fg = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec2 vP; varying float vK; varying vec3 vW; uniform float uT, uSpin, uPh, uGreat, uR, uFlash; uniform vec3 uMistC;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float pn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = mod(i.x, per), b = mod(i.x + 1., per); // (comes round on itself every per)
  return mix(mix(h(vec2(a, i.y)), h(vec2(b, i.y)), f.x), mix(h(vec2(a, i.y + 1.)), h(vec2(b, i.y + 1.)), f.x), f.y); }
void main(){
  float r = length(vP); if (r > 1.) discard;
  float an = atan(vP.y * uSpin, vP.x) / 6.2831853 + .5, lr = log(max(r, .02)), t = uT;
  // the arcs: long along the turn, narrow across it; the inner ones overtaking the outer
  float tw = an + lr * .34; vec2 q = vec2(tw, lr);
  float a = pn(vec2(q.x * 5. - t * .05, lr * 9. + uPh), 5.), b = pn(vec2(q.x * 9. - t * .11, lr * 21. - uPh), 9.), c = pn(vec2(q.x * 17. - t * .2, lr * 46.), 17.);
  float arcs = smoothstep(.5, .92, a * .55 + b * .4 + c * .2), silk = a * .5 + b * .3 + c * .2;
  // two bright rims, as of a pool's ripples, and the mist thick between them
  float ring = exp(-pow((r - .78) * 9., 2.)) + .75 * exp(-pow((r - .5 + .05 * (a - .5)) * 8., 2.)) + .4 * exp(-pow((r - .22) * 9., 2.));
  float body = smoothstep(1., .72, r) * (.24 + .5 * silk);
  float al = body * .5 + ring * arcs * .95 + arcs * smoothstep(1., .8, r) * .22;
  al *= mix(1., .5, vK) * smoothstep(1., .9, r);
  float back = pow(max(dot(normalize(vW - cameraPosition), ${L3}), 0.), 2.);
  vec3 col = uMistC * 1.05 + vec3(.42, .36, .46) * (ring * arcs) * (1.3 + back) + vec3(.3, .22, .34) * back * silk;
  col += vec3(.75, .6, 1.) * uFlash * (.4 + ring);
  float ed = smoothstep(.8, 5., distance(vW, cameraPosition));
  gl_FragColor = vec4(col, min(al, 1.) * ${(1.7 / SHEETS).toFixed(3)} * ed);
  #include <fog_fragment>
}`;

const PV = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aPuff; attribute vec2 aGo; varying vec2 vQ; varying float vA, vS; uniform float uT; uniform vec3 uEye;
void main(){
  // each goes by on the wind within a square about you, coming round again at its edge (where it has faded out)
  float span = 150.; vec2 c = aPuff.xz * span + vec2(.83, .56) * uT * aGo.x; c = mod(c - uEye.xz + span * .5, span) - span * .5 + uEye.xz;
  vec2 e = abs(c - uEye.xz) / (span * .5); vA = smoothstep(1., .74, max(e.x, e.y)); vS = aGo.y;
  float s = aPuff.w; vec3 w = vec3(c.x, aPuff.y, c.y);
  vec4 mvPosition = viewMatrix * vec4(w, 1.); mvPosition.xy += position.xy * vec2(s, s * .34); vQ = position.xy;
  vA *= smoothstep(s * .9, s * 2.6, -mvPosition.z); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const PF = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec2 vQ; varying float vA, vS; uniform float uT; uniform vec3 uMistC; uniform sampler2D uAirNoise;
float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
void main(){
  float d = dot(vQ, vQ); if (d > 1.) discard;
  float n = mN(vQ * vec2(2.2, 1.3) + vS * 31. + vec2(-uT * .06, uT * .02)) * .6 + mN(vQ * vec2(5., 3.) - vS * 17. - uT * .07) * .4;
  float a = smoothstep(.34, .85, n * (1. - d)) * vA * smoothstep(-1., -.35, vQ.y);
  gl_FragColor = vec4(uMistC * (.9 + .35 * n), a * .52); if (gl_FragColor.a < .004) discard;
  #include <fog_fragment>
}`;
const MV = /* glsl */ `
attribute vec4 aM; uniform float uT, uPx; uniform vec4 uW[${MAX}]; varying float vA;
void main(){ // motes drawn in along a whirl, and up out of its middle
  vec4 w = uW[int(aM.x)]; float t = fract(aM.y + uT * (.03 + .035 * aM.z)), r = w.w * mix(.95, .06, pow(t, .7)), a = aM.w * 6.283 + t * 11. + uT * .1;
  vec3 p = vec3(w.x + cos(a) * r, w.y + .3 + t * t * w.w * (.12 + .2 * aM.z), w.z + sin(a) * r);
  vA = sin(t * 3.1416) * step(.1, w.w); vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * (.06 + .1 * aM.z) / -mv.z, 1., 9.);
}`;
const MF = 'varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.95, .85, 1.15), smoothstep(.5, .1, d) * vA * .8); }';
export const WHIRL_SHADERS = { whirl: [V, Fg], puff: [PV, PF], mote: [MV, MF] };

export function createWhirls(scene) {
  const group = new THREE.Group(); group.name = 'other-whirls'; scene.add(group);
  const sheets = new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: SHEETS }, (_, i) => i / Math.max(1, SHEETS - 1))), 1);
  const live = new Map(), found = [];
  const base = () => Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), OU);
  const proto = new THREE.ShaderMaterial({ uniforms: base(), vertexShader: V, fragmentShader: Fg, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide });
  function make(w) {
    const RN = w.great ? 26 : 12, AN = w.great ? 72 : 40, pos = [0, land(w.x, w.z, {}).h, 0], idx = [], y0 = (x, z) => (w.sea ? 0.1 : Math.max(0, heightAt(x, z)));
    pos[1] = y0(w.x, w.z);
    for (let j = 1; j <= RN; j++) for (let i = 0; i < AN; i++) { const r = (j / RN) * w.r, a = (i / AN) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, y0(w.x + x, w.z + z), z); }
    for (let i = 0; i < AN; i++) idx.push(0, 1 + ((i + 1) % AN), 1 + i);
    for (let j = 1; j < RN; j++) for (let i = 0; i < AN; i++) { const a = 1 + (j - 1) * AN + i, b = 1 + (j - 1) * AN + ((i + 1) % AN), c = a + AN, d = b + AN; idx.push(a, b, c, b, d, c); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.setAttribute('aSheet', sheets); g.instanceCount = SHEETS; g.computeBoundingSphere();
    const m = new THREE.ShaderMaterial({ uniforms: Object.assign(base(), { uSpin: { value: w.spin }, uPh: { value: w.ph }, uGreat: { value: w.great ? 1 : 0 }, uR: { value: w.r } }), vertexShader: V, fragmentShader: Fg, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide });
    const o = new THREE.Mesh(g, m); o.position.set(w.x, 0, w.z); o.renderOrder = 5; group.add(o);
    return o;
  }
  // the wisps going by
  const PN = QUALITY === 'low' ? 14 : touch ? 26 : 46, pg = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
  pg.setAttribute('position', quad.attributes.position); pg.setIndex(quad.index); pg.instanceCount = PN;
  const pa = new Float32Array(PN * 4), go = new Float32Array(PN * 2);
  for (let i = 0; i < PN; i++) { pa.set([Math.random(), 0, Math.random(), 9 + Math.random() * 15], i * 4); go.set([0.5 + Math.random() * 1.1, Math.random()], i * 2); }
  const puffs = new THREE.InstancedBufferAttribute(pa, 4); puffs.setUsage(THREE.DynamicDrawUsage);
  pg.setAttribute('aPuff', puffs); pg.setAttribute('aGo', new THREE.InstancedBufferAttribute(go, 2));
  const puff = new THREE.Mesh(pg, new THREE.ShaderMaterial({ uniforms: Object.assign(base(), {}), vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, fog: true }));
  puff.frustumCulled = false; puff.renderOrder = 6; group.add(puff);
  // the motes
  const MN = touch ? 220 : 420, mg = new THREE.BufferGeometry(), ma = new Float32Array(MN * 4), W = Array.from({ length: MAX }, () => new THREE.Vector4());
  for (let i = 0; i < MN; i++) ma.set([i % 3 ? i % MAX : 0, Math.random(), Math.random(), Math.random()], i * 4);
  mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MN * 3), 3)); mg.setAttribute('aM', new THREE.BufferAttribute(ma, 4));
  const mu = { uT: OU.uT, uPx: { value: 700 }, uW: { value: W } };
  const motes = new THREE.Points(mg, new THREE.ShaderMaterial({ uniforms: mu, vertexShader: MV, fragmentShader: MF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  motes.frustumCulled = false; motes.renderOrder = 7; group.add(motes);

  let ax = 1e9, az = 1e9, pt = 0;
  return {
    group, materials: [proto, puff.material, motes.material], list: found,
    update(dt, x, z, px) {
      mu.uPx.value = px;
      if (Math.hypot(x - ax, z - az) > 40) {
        ax = x; az = z; whirlsNear(x, z, REACH_W, found).sort((a, b) => Math.hypot(a.x - x, a.z - z) - a.r - Math.hypot(b.x - x, b.z - z) + b.r);
        const want = new Set(found.slice(0, MAX));
        for (const [w, o] of live) if (!want.has(w)) { group.remove(o); o.geometry.dispose(); o.material.dispose(); live.delete(w); }
        for (const w of want) if (!live.has(w)) live.set(w, make(w));
        for (let i = 0; i < MAX; i++) { const w = found[i]; if (w) W[i].set(w.x, w.sea ? 0 : w.y - 0.9, w.z, w.r); else W[i].set(0, 0, 0, 0); }
      }
      // where each wisp has got to, so it lies on the land there (a few a frame: they go slowly)
      for (let k = 0; k < 4; k++) { const i = pt = (pt + 1) % PN, sp = 150, t = OU.uT.value; const wrap = (c, e) => { const m = c - e + sp / 2; return m - Math.floor(m / sp) * sp - sp / 2 + e; };
        const wx = wrap(pa[i * 4] * sp + 0.83 * t * go[i * 2], x), wz = wrap(pa[i * 4 + 2] * sp + 0.56 * t * go[i * 2], z), y = Math.max(0, heightAt(wx, wz)) + pa[i * 4 + 3] * 0.12; pa[i * 4 + 1] += (y - pa[i * 4 + 1]) * (Math.abs(y - pa[i * 4 + 1]) > 9 ? 1 : 0.3); }
      puffs.needsUpdate = true;
    },
    /** the whirl you stand in: how it pushes you, { x, z } m/s, or null */
    push(x, z, out) {
      for (let i = 0; i < Math.min(MAX, found.length); i++) {
        const w = found[i], dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz); if (d > w.r || d < 0.5) continue;
        const k = Math.sin((d / w.r) * Math.PI) * (w.great ? 0.55 : 2.6), into = w.great ? 0.25 : 0.7; out.x = ((-dz * w.spin - dx * into) / d) * k; out.z = ((dx * w.spin - dz * into) / d) * k; return out; // (the lesser ones draw you in: fling.js)
      }
      return null;
    },
    /** the whirl that has hold of whoever stands at (x, z), or null (the great one under the lens lets everyone by) */
    holds: (x, z) => found.find((w) => !w.great && Math.hypot(x - w.x, z - w.z) < w.r * GRIP) || null,
    dispose() { for (const [, o] of live) { o.geometry.dispose(); o.material.dispose(); } live.clear(); scene.remove(group); },
  };
}
