// The violet vale, drawn: all of it that is not ground (vale.js has where everything is, land.js the ground itself).
//
//   falls     water down its walls from ledge to ledge into the river, and the spray where it strikes
//   roots     bundles of shining strands hanging out of every ledge and over the cave: light runs down them
//   the cave  the hill it is in (cave.js, the second of the two), a curtain of violet light in its mouth, and within it
//             crystal everywhere, from the floor, the walls and the roof; motes of light in its air; the chest
//
// Built the first time one comes within sight of it, a piece at a time.
import * as THREE from 'three';
import { OU } from './ground.js';
import { rockMaterial } from './rocks.js';
import { clusterShape, crystalMaterial } from './crystals.js';
import { caveGeometry, makeChest } from './caveView.js';
import { grottoGems, grotto, CHEST2, ROOM2, roof, back, way } from './cave.js';
import { VALE, GROTTO, GROTTO_MID, FALLS, ROOTS, downWall, valePoint } from './vale.js';
import { gemSheet, gemTurn } from './gemSheets.js';
import { heightAt, LIGHT } from './land.js';
import { growVale, GROWTH_SHADERS } from './valeGrowth.js';
import { noiseTexture } from '../airlight.js';
import { hash2, vnoise } from '../noise.js';
import { QUALITY } from '../quality.js';

const low = QUALITY === 'low', touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const NEAR_BY = 700, SEEN = 3400; // m from its middle line
const L3 = `vec3(${LIGHT.map((v) => v.toFixed(4)).join(', ')})`;
const NOISE = 'uniform sampler2D uAirNoise; float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }\n';

/* ---------- the roots: ribbons that always face the eye ---------- */
/** aN: the way it runs; aS: side (−1, 1), m along it, half its width, how it shines */
const ROOT_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec3 aN; attribute vec4 aS; varying vec4 vS; varying float vD; uniform float uT;
void main(){
  vec3 p = position, e = normalize(cameraPosition - p); float d = distance(cameraPosition, p); vec3 side = normalize(cross(aN, e) + 1e-5); float w = max(aS.z, d * .00085); // (never thinner than a line)
  p += side * aS.x * w * 2.6; p += e * .06; vS = vec4(aS.xy, aS.z / w, aS.w); vD = d;
  vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition; gl_Position.z -= .6 * (.1 + d * .05) / max(d, 2.); // (a metre or so nearer than it is, further off more: the rock it hangs down is drawn more roughly there)
  #include <fog_vertex>
}`;
const ROOT_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec4 vS; varying float vD; uniform float uT; ${NOISE}
void main(){ // (close by: a root with a vein of light in it, and no blur of light about it)
  float x = abs(vS.x), off = smoothstep(6., 34., vD), core = smoothstep(.42, .16, x), halo = exp(-x * x * 5.) * .34 * off; float run = pow(.5 + .5 * sin(vS.y * .24 - uT * 1.5 + vS.w * 40.), 6.), n = mN(vec2(vS.y * .3, vS.w * 90.));
  vec3 c = mix(vec3(.1, .62, .52), vec3(.5, 1.25, 1.02), clamp(n * .8 + run * .6, 0., 1.)); c = mix(c, vec3(.5, .5, 1.25), smoothstep(.72, .9, fract(vS.w * 7.7)) * .7);
  float a = (core * mix(.95, .5 + .5 * n, off) + halo) * mix(.42, 1., vS.z) * mix(1., .72 + .5 * run, off) * smoothstep(1.6, 5., vD); c = mix(mix(vec3(.05, .09, .15), c, smoothstep(.22, .02, x) * (.45 + .55 * run)), c, off); if (a < .01) discard; gl_FragColor = vec4(c * (.75 + .55 * run), a);
  #include <fog_fragment>
}`;
/** made a few bundles at a time: → jobs, the last of which hands over the shape */
export function rootJobs(ground, done) {
  const pos = [], dir = [], att = [], ix = [];
  const strand = (pts, w, glow) => {
    let run = 0; const b = pos.length / 3;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], t = i / (pts.length - 1); if (i) run += Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z); let dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); dir.push(dx, dy, dz); att.push(s, run, w * (1 - 0.72 * t), glow); } }
    for (let i = 0; i < pts.length - 1; i++) { const q = b + i * 2; ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  };
  const step = low ? 3.4 : touch ? 2.5 : 1.5, A0 = valePoint(0, 0), AU = valePoint(1, 0), ux = AU.x - A0.x, uz = AU.z - A0.z; // (ux, uz: along the wall)
  /** they hang: out over the lip of a ledge and down its face, swaying more the lower, and end there, each at its own height. Along the flat of a
   *  ledge, or over the path, nothing runs */
  const bundles = (from, to) => { for (const r of ROOTS.slice(from, to)) {
    const N = low ? Math.ceil(r.n / 2) : r.n, o = valePoint(0, -r.s), ox = o.x - A0.x, oz = o.z - A0.z; // (ox, oz: out from the wall)
    for (let q = 0; q < N; q++) {
      const h = (s) => hash2(r.k * 41 + q * 7 + s, s * 17 - q * 3), side = q / Math.max(1, N - 1) - 0.5, face = downWall(ground, r.u + (side + (h(1) - 0.5) * 0.35) * r.wide * 0.8, r.s, r.from + 3, r.to, 0.8); let i = 0;
      while (i < face.length - 1) {
        const sheer = (k) => face[k].y - face[k + 1].y > 1.5 * Math.hypot(face[k].x - face[k + 1].x, face[k].z - face[k + 1].z); if (!sheer(i)) { i++; continue; }
        let e = i; while (e < face.length - 1 && (sheer(e) || (e < face.length - 2 && sheer(e + 1)))) e++; const top = face[i].y, drop = top - face[e].y, b = i; i = e + 1; if (drop < 7) continue;
        const long = drop * Math.min(0.97, 0.42 + 0.62 * h(2 + (b % 5))), wob = 0.5 + 1.1 * h(3), fan = side * (0.05 + 0.13 * h(4)), sd = r.k * 3.1 + q * 1.7 + b, at = (m, more = 0) => { // m down from the lip
          const y = top - m; let k = b; while (k < e - 1 && face[k + 1].y > y) k++; const p = face[k], n = face[k + 1], t = Math.max(0, Math.min(1, (p.y - y) / (p.y - n.y + 1e-6))), low_ = m / long, away = 0.35 + 0.35 * Math.abs(vnoise(m / 6 + sd, 1.7)) + 0.5 * Math.sin(Math.min(1, m / 3) * 1.57) * (1 - low_) , w = (vnoise(m / 7.5 + sd, 4.4) * wob + vnoise(m / 2.3 + sd, 8.1) * 0.2) * Math.min(1, m / 4) + fan * m + more;
          return { x: p.x + (n.x - p.x) * t + ux * w + ox * away, y, z: p.z + (n.z - p.z) * t + uz * w + oz * away }; };
        const pts = []; { const p = at(0); for (const [back_, up] of [[0.7, 0], [0.35, 0.08], [0.05, 0.06]]) pts.push({ x: p.x - ox * (back_ + 0.35), y: Math.max(top + up, ground(p.x - ox * (back_ + 0.35), p.z - oz * (back_ + 0.35)) + up), z: p.z - oz * (back_ + 0.35) }); } // (from the turf at its edge, over)
        for (let m = 0.5; m < long; m += step) pts.push(at(m)); pts.push(at(long)); if (pts.length < 6) continue; const thick = 0.028 + 0.055 * h(6) ** 1.5; strand(pts, thick, h(7));
        // it forks toward its foot, as roots do
        if (!low) for (let f = 0; f < 3; f++) { if (h(12 + f) < 0.25) continue; const m0 = long * (0.3 + 0.5 * h(8 + f)), l = [], way_ = (h(14 + f) < 0.5 ? -1 : 1) * (0.25 + 0.45 * h(16 + f)), end = Math.min(drop * 0.98, m0 + 4 + 9 * h(18 + f)); for (let m = m0; m < end; m += step * 0.8) l.push(at(m, way_ * (m - m0) ** 0.8)); if (l.length > 3) strand(l, thick * 0.6, h(20 + f)); }
      }
    }
  }
  };
  // over the cave: they come down off the hill's back and hang across its brow
  const brow = (from, to) => { for (let k = from; k < Math.min(to, low ? 40 : 120); k++) {
    const h = (s) => hash2(k * 13 + s, s * 29 + k), l = [], turn = (h(4) - 0.5) * 0.9; let a = (k / 120) * 6.283 * (low ? 3 : 1) + h(1) * 0.3, u = 25 + Math.cos(a) * (3 + 15 * h(2)), v = Math.sin(a) * (3 + 15 * h(2)), px = 0, py = 0;
    for (let i = 0; i < 90; i++) { // (each goes the way water would, not quite straight, and off the brow it hangs)
      const top = backAt(u, v); if (top < 0.35) break; const gu = (backAt(u + 0.5, v) - backAt(u - 0.5, v)), gv = (backAt(u, v + 0.5) - backAt(u, v - 0.5)), g = Math.hypot(gu, gv), n = Math.hypot(1, gu, gv), out = 0.17 / n, p = grotto.toWorld(u - gu * out, v - gv * out), y = GROTTO.y + top * GROTTO.k + 0.25 / n, w = l[l.length - 1];
      if (w && w.y - y > 1.2) { const m = Math.floor((w.y - y) / 0.8); for (let q = 1; q < m; q++) { const f = q / m; l.push({ x: w.x + (p.x - w.x) * Math.min(1, f * 1.6), y: w.y + (y - w.y) * f, z: w.z + (p.z - w.z) * Math.min(1, f * 1.6) }); } }
      l.push({ x: p.x, y, z: p.z }); let dx = Math.cos(a) * 0.75 + (g > 0.05 ? (-gu / g) * 0.25 : 0), dy = Math.sin(a) * 0.75 + (g > 0.05 ? (-gv / g) * 0.25 : 0); dx = dx * 0.5 + px * 0.5; dy = dy * 0.5 + py * 0.5; const e = turn * 0.4 + vnoise(i / 6 + k * 3.7, 1.3) * 0.8, c = Math.cos(e * 0.5), q = Math.sin(e * 0.5), t = Math.hypot(dx, dy) || 1; px = dx / t; py = dy / t; u += (px * c - py * q) * 0.55; v += (px * q + py * c) * 0.55;
      if (u < 1 && roof(u, v, 1) > 0 && backAt(u, v) < roof(u, v, 1) + 0.2) { const b = l[l.length - 1], long = Math.min(7, 1 + 7 * h(7) ** 1.5); for (let y = 0.5; y < long; y += 0.6) l.push({ x: b.x + Math.sin(y * 1.3 + k) * 0.12, y: b.y - y, z: b.z }); break; }
    }
    if (l.length < 6) continue;
    strand(l, 0.03 + 0.055 * h(5) ** 1.5, h(6));
  }
  };
  const all = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aN', new THREE.Float32BufferAttribute(dir, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(att, 4)); g.setIndex(ix); g.computeBoundingSphere(); done(g); }, jobs = [];
  for (let k = 0; k < ROOTS.length; k += 9) jobs.push(() => bundles(k, k + 9)); for (let k = 0; k < 120; k += 40) jobs.push(() => brow(k, k + 40)); jobs.push(all); return jobs;
}
let sheets = null; // (the hill's back, as it is drawn: cave.js back, asked at a point)
const backAt = (u, v) => { sheets = sheets || new Map(); const k = Math.round(u * 5) * 4096 + Math.round(v * 5); let h = sheets.get(k); if (h === undefined) sheets.set(k, (h = back(u, v, 1))); return h; };

/* ---------- the falls ---------- */
/** aF: across (−1..1), m down it, how steeply it falls there (0..1), which */
const FALL_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aF; varying vec4 vF; varying vec3 vW;
void main(){ vF = aF; vW = position; vec4 mvPosition = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition; { float d = max(-mvPosition.z, 2.); gl_Position.z -= .6 * (1.2 + d * .035) / d; }
  #include <fog_vertex>
}`;
const FALL_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec4 vF; varying vec3 vW; uniform float uT; ${NOISE}
void main(){
  float x = vF.x, y = vF.y, st = vF.z, s = vF.w * 37.; vec2 q = vec2(x * 2.6 + s, y * .055 - uT * mix(.35, 1.05, st));
  float n = mN(q * vec2(2.2, 1.)) * .45 + mN(q * vec2(6.5, 2.3) + 5.) * .33 + mN(q * vec2(17., 5.) - 3.) * .22, gap = smoothstep(.2, .62, mN(vec2(x * 3.1 + s * 2., y * .013 + 4.)) + .18);
  float e = 1. - smoothstep(.55, 1., abs(x) + (n - .5) * .7), a = e * mix(.34, clamp(.2 + 1.25 * n * gap, 0., 1.), st) * smoothstep(0., 4., y);
  vec3 c = mix(vec3(.3, .28, .72), vec3(.95, .92, 1.25), n * n * 1.35 * mix(.6, 1., st)); c += vec3(.5, .34, .5) * pow(max(dot(normalize(vW - cameraPosition), ${L3}), 0.), 3.); if (a < .01) discard; gl_FragColor = vec4(c, a);
  #include <fog_fragment>
}`;
function fallShape(ground) {
  const pos = [], att = [], ix = [], feet = [];
  for (const f of FALLS) {
    const mid = downWall(ground, f.u, f.s, f.from, -9, 2.2), N = 4, a = valePoint(0, 0), b = valePoint(1, 0), o = valePoint(0, -f.s), ux = b.x - a.x, uz = b.z - a.z, ox = o.x - a.x, oz = o.z - a.z, base = pos.length / 3; let run = 0, was = null;
    // (off a lip it goes on out a little before it falls: never through the rock beneath)
    mid.forEach((p, i) => {
      if (was) run += Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z); const n = mid[Math.min(mid.length - 1, i + 1)], w0 = mid[Math.max(0, i - 1)], fall = Math.min(1, Math.max(0, (w0.y - n.y) / (Math.hypot(w0.x - n.x, w0.z - n.z) + 1e-3) - 0.4)); was = p;
      const wide = f.wide * (0.72 + 0.5 * (i / mid.length)) * (1 + 0.16 * vnoise(run / 9, f.i * 3.3)) * 0.5, out = 0.5 + 1.1 * fall;
      for (let k = 0; k <= N; k++) { const s = (k / N) * 2 - 1, x = p.x + ux * wide * s + ox * out, z = p.z + uz * wide * s + oz * out, y = Math.max(p.y + 0.3, fall > 0.5 ? -9 : ground(x, z) + 0.3); pos.push(x, y, z); att.push(s, run, fall, f.i / FALLS.length); }
      if (i) for (let k = 0; k < N; k++) { const q = base + i * (N + 1) + k, r = q - N - 1; ix.push(r, q, r + 1, r + 1, q, q + 1); }
      if (i > 2 && fall < 0.2 && (mid[i - 1].y - p.y) < 1 && (mid[i - 3].y - mid[i - 2].y) > 1.5) feet.push({ x: p.x + ox * 2, y: p.y, z: p.z + oz * 2, r: f.wide });
    });
    const e = mid[mid.length - 1]; feet.push({ x: e.x, y: Math.max(0, e.y), z: e.z, r: f.wide * 1.7 });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(att, 4)); g.setIndex(ix); g.computeBoundingSphere(); return { g, feet };
}
const SPRAY_V = /* glsl */ `
#include <fog_pars_vertex>
attribute vec2 aQ; attribute vec4 iA; attribute float iB; varying vec2 vQ; varying float vT, vS_; uniform float uT;
void main(){ float t = fract(uT * (.09 + .04 * fract(iB * 7.)) + iB), r = iA.w * (.45 + .95 * t); vec3 c = iA.xyz + vec3((fract(iB * 13.) - .5) * iA.w * 1.2, r * .32 + t * iA.w * .28, (fract(iB * 29.) - .5) * iA.w * 1.2); vec4 mvPosition = viewMatrix * vec4(c, 1.); mvPosition.xy += aQ * r; gl_Position = projectionMatrix * mvPosition; vQ = aQ; vT = t; vS_ = iB * 90.;
  #include <fog_vertex>
}`;
const SPRAY_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec2 vQ; varying float vT, vS_; uniform float uT; ${NOISE}
void main(){ float n = mN(vQ * 1.9 + vS_) * .6 + mN(vQ * 4.7 - vS_ + uT * .1) * .4, a = smoothstep(1., .15, length(vQ) + (n - .5) * 1.1) * smoothstep(0., .2, vT) * smoothstep(1., .45, vT) * .3; if (a < .004) discard; gl_FragColor = vec4(mix(vec3(.62, .5, .98), vec3(.95, .85, 1.15), n), a);
  #include <fog_fragment>
}`;

/* ---------- the curtain in the cave's mouth ---------- */
const VEIL_V = /* glsl */ `
attribute vec3 aV; varying vec3 vV, vW; uniform float uT; void main(){ vV = aV; vec3 p = position; p += normal * (sin(aV.x * 9. + uT * .7) * .16 + sin(aV.x * 23. - uT * 1.1) * .05) * (1. - aV.y * .85); vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const VEIL_F = /* glsl */ `
varying vec3 vV, vW; uniform float uT; ${NOISE}
void main(){
  float x = vV.x, y = vV.y, s = 0.; // strands of light, thick and thin, each with something running down it
  for (int i = 0; i < 3; i++) { float f = i == 0 ? 26. : i == 1 ? 61. : 143., k = floor(x * f + float(i) * 7.), h = fract(sin(k * 12.9898 + float(i) * 4.1) * 43758.5453), q = abs(fract(x * f + float(i) * 7.) - .5) * 2.; float run = pow(.5 + .5 * sin(y * (7. + 9. * h) + uT * (1.1 + 1.7 * h) + h * 40.), 4.); s += smoothstep(.75 - .4 * h, .0, q) * (.22 + .5 * h * h + .55 * run) * smoothstep(h * .24 - .04, h * .24 + .1, y) * (i == 0 ? .8 : i == 1 ? .6 : .42); }
  float n = mN(vec2(x * 11., y * 3. + uT * .22)), low_ = smoothstep(.5, 0., y), d = distance(cameraPosition, vW), near = smoothstep(.5, 4.5, d);
  vec3 c = mix(vec3(.34, .14, .95), vec3(.8, .55, 1.4), clamp(s * .75 + low_ * .35, 0., 1.)) * (.42 + s) + vec3(.55, .4, 1.) * low_ * low_ * .5; float a = clamp((.3 + .75 * s + .25 * low_ + (n - .5) * .3) * smoothstep(1., .86, y + (1. - vV.z)) , 0., .96) * mix(.12, 1., near) * smoothstep(0., .06, vV.z);
  gl_FragColor = vec4(c, a);
}`;
const MOTE_V = `attribute vec4 aM; uniform float uT, uPx; varying float vA, vH; void main(){ vec3 p = position + vec3(sin(uT * .31 + aM.x * 40.), sin(uT * .43 + aM.y * 40.) * .7, cos(uT * .27 + aM.z * 40.)) * .8; vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * (.03 + .05 * aM.w) / max(-mv.z, .4), 1., 16.); vA = (.35 + .65 * pow(.5 + .5 * sin(uT * (.6 + aM.x) + aM.y * 60.), 2.)) * smoothstep(110., 50., -mv.z); vH = aM.z; }`;
const MOTE_F = 'varying float vA, vH; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; gl_FragColor = vec4(mix(vec3(.75, .5, 1.3), vec3(.4, 1.2, 1.), step(.55, vH)), (1. - r) * (1. - r) * vA); }';
export const VALE_SHADERS = { root: [ROOT_V, ROOT_F], fall: [FALL_V, FALL_F], spray2: [SPRAY_V, SPRAY_F], veil: [VEIL_V, VEIL_F], 'cave-mote': [MOTE_V, MOTE_F], ...GROWTH_SHADERS };

/** gift(): what is to lie in the chest (wingsuit.js) */
export function createVale(scene, sky, { light, gift, warm = null }) {
  const group = new THREE.Group(); group.name = 'other-vale'; group.visible = false; scene.add(group);
  const cave = new THREE.Group(); cave.position.set(GROTTO.x, GROTTO.y, GROTTO.z); cave.scale.setScalar(GROTTO.k); group.add(cave);
  const fogU = () => THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), U = { uT: OU.uT, uAirNoise: { value: noiseTexture() }, uPx: { value: 900 } };
  const mat = ([v, f], o = {}, fog = true) => new THREE.ShaderMaterial({ uniforms: Object.assign(fog ? fogU() : {}, U), vertexShader: v, fragmentShader: f, transparent: true, depthWrite: false, fog, ...o });
  const near = new Map(), ground = (x, z) => { const k = Math.round(x * 2) * 131072 + Math.round(z * 2); let h = near.get(k); if (h === undefined) near.set(k, (h = heightAt(x, z))); return h; };
  let beat = 0, ready_ = true;
  let chest = null, open = 0, want = 0, inner = null, t = 0, stone = null, motes = null; const growth = growVale(group, U, { low, touch });
  const jobs = [
    () => { const f = fallShape(ground), m = new THREE.Mesh(f.g, mat(VALE_SHADERS.fall, { side: THREE.DoubleSide })); m.renderOrder = 3; m.frustumCulled = false; group.add(m);
      const per = low ? 2 : 4, n = f.feet.length * per, g = new THREE.InstancedBufferGeometry(), A = new Float32Array(n * 4), B = new Float32Array(n); f.feet.forEach((p, i) => { for (let k = 0; k < per; k++) { A.set([p.x, p.y + 0.5, p.z, p.r * (0.8 + 0.4 * hash2(i, k))], (i * per + k) * 4); B[i * per + k] = hash2(i * 3 + 1, k * 7); } });
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); g.setAttribute('aQ', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 1)); g.instanceCount = n;
      const s = new THREE.Mesh(g, mat(VALE_SHADERS.spray2)); s.renderOrder = 5; s.frustumCulled = false; group.add(s); },
    () => gemSheet(0), () => gemSheet(1), // (first of all: nobody is to walk through them)
    ...rootJobs(ground, (g) => { const m = new THREE.Mesh(g, mat(VALE_SHADERS.root, { side: THREE.DoubleSide })); m.renderOrder = 4; m.frustumCulled = false; group.add(m); near.clear(); }),
    ...growth.jobs,
    () => { stone = rockMaterial(true); const m = new THREE.Mesh(caveGeometry(GROTTO), stone); m.castShadow = m.receiveShadow = true; cave.add(m); },
    () => { // the curtain: as wide and as high as the way in is there
      const N = 40, M = 12, u = 0.4, pos = [], nor = [], att = [], ix = []; let a = 0, b = 0; while (roof(u, a, 1) > 0.05 && a > -9) a -= 0.1; while (roof(u, b, 1) > 0.05 && b < 9) b += 0.1; const S = Math.sin(GROTTO.yaw), C = Math.cos(GROTTO.yaw);
      for (let i = 0; i <= N; i++) { const x = i / N, v = a + (b - a) * x, h = Math.max(0, roof(u, v, 1)) + 0.35, bow = Math.sin(x * Math.PI) * 0.7; for (let j = 0; j <= M; j++) { const y = j / M; pos.push(S * (u + bow) + C * v, h * y, C * (u + bow) - S * v); nor.push(S, 0, C); att.push(x, y, Math.min(1, Math.min(x, 1 - x) * 14)); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * (M + 1) + j, r = q + M + 1; ix.push(q, r, q + 1, q + 1, r, r + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aV', new THREE.Float32BufferAttribute(att, 3)); g.setIndex(ix); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat(VALE_SHADERS.veil, { side: THREE.DoubleSide }, false)); m.renderOrder = 7; cave.add(m); },
    () => { // the crystals: each cluster on its own foot, leaning as it grew
      inner = new THREE.Group(); group.add(inner); const by = [[], [], [], []], glass = crystalMaterial(sky, L3); for (const q of grottoGems()) by[q.v].push(q);
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
      by.forEach((l, v) => { if (!l.length) return; const g = clusterShape(v, low ? 0 : 1), at = (k, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(l.length * n), n); g.setAttribute(k, a); return a; }, foot = at('aFoot', 1), lit = at('aLit', 1), kin = at('aI', 4), m = new THREE.InstancedMesh(g, glass, l.length);
        l.forEach((q, i) => { gemTurn(q, Q); m.setMatrixAt(i, M.compose(P.set(q.x, q.y, q.z), Q, Sc.setScalar(q.s))); foot.array[i] = -1e3; lit.array[i] = -1e3; kin.array.set([q.tint, q.ph, q.s, 0], i * 4); });
        m.frustumCulled = false; inner.add(m); });
      const n = low ? 60 : 170, p = new Float32Array(n * 3), a = new Float32Array(n * 4), mg = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const d = hash2(i, 3) < 0.7, w = hash2(i, 4) * 6.283, r = Math.sqrt(hash2(i, 5)) * ROOM2.r * 0.8, u = d ? ROOM2.u + Math.cos(w) * r : 4 + 26 * hash2(i, 6), v = d ? ROOM2.v + Math.sin(w) * r : way(u, 1) + (hash2(i, 7) - 0.5) * 3, c = Math.max(0.6, roof(u, v, 1)), q = grotto.toWorld(u, v); p.set([q.x, GROTTO.y + (0.3 + hash2(i, 8) * (c - 0.5)) * GROTTO.k, q.z], i * 3); a.set([hash2(i, 9), hash2(i, 10), hash2(i, 11), hash2(i, 12)], i * 4); }
      mg.setAttribute('position', new THREE.BufferAttribute(p, 3)); mg.setAttribute('aM', new THREE.BufferAttribute(a, 4)); motes = new THREE.Points(mg, mat(VALE_SHADERS['cave-mote'], { blending: THREE.AdditiveBlending }, false)); motes.frustumCulled = false; motes.renderOrder = 6; inner.add(motes); },
    () => { chest = makeChest(sky.uniforms.uStill.value, gift ? gift() : null); chest.g.position.set(CHEST2.x, CHEST2.y, CHEST2.z); chest.g.rotation.y = CHEST2.yaw; chest.g.scale.setScalar(1.15); inner.add(chest.g); chest.set(open); },
  ];
  /** m from it, along its whole length */
  const off = (x, z) => { const dx = x - VALE.x, dz = z - VALE.z, u = Math.max(0, Math.min(VALE.len, dx * VALE.ax + dz * VALE.az)); return Math.hypot(dx - VALE.ax * u, dz - VALE.az * u); };
  return {
    group, get chest() { return chest; }, within: grotto.within,
    get built() { return !jobs.length; },
    /** made while one waits (behind the light): ms milliseconds of it at a time. True once it is all there, or too far to matter */
    make(x, z, ms = 6) { if (off(x, z) > NEAR_BY) return true; // (further off it is made in play, a piece every few frames)
      const t0 = performance.now(); while (jobs.length) { jobs.shift()(); if (performance.now() - t0 > ms) break; } return !jobs.length; },
    setOpen(on, now = false) { want = on ? 1 : 0; if (now) { open = want; if (chest) chest.set(open); } },
    update(dt, x, z, camera, px) {
      const d = off(x, z); group.visible = d < SEEN; if (!group.visible) return; if (jobs.length) { if (d < NEAR_BY || ++beat % 4 === 0) jobs.shift()(); group.visible = false; if (!jobs.length) { if (warm) { ready_ = false; const on = () => { ready_ = true; }; warm(group).then(on, on); } } else return; }
      if (!ready_) { group.visible = false; return; } // (its shaders first, off to the side: no halt when it comes into view)
      growth.update(x, z, camera); t += dt; U.uPx.value = px; const c = Math.hypot(x - GROTTO_MID.x, z - GROTTO_MID.z); cave.visible = c < 2600; inner.visible = c < 170;
      if (chest && open !== want) { open += Math.sign(want - open) * Math.min(Math.abs(want - open), dt / 1.3); chest.set(open * open * (3 - 2 * open)); }
      if (c < 130 && light) { const p = grotto.toWorld(ROOM2.u - 2, ROOM2.v); light.position.set(p.x, GROTTO.y + 8.5, p.z); light.color.setRGB(0.72, 0.5, 1); light.distance = 78; light.intensity = 62 + 5 * Math.sin(t * 0.9) + 8 * Math.sin(open * Math.PI); if (chest) chest.lamp.color.setRGB(0.7, 0.5 + 0.13 * Math.sin(t * 2.2), 1); }
    },
    dispose() { group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); scene.remove(group); },
  };
}
