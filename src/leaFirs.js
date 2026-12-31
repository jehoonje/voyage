// The great meadows' firs too far off for the chunks to have them (멀리 선 전나무): the same trees at the same places, each its own size,
// girth, turn and green (chunks.js 'spire'), cut to the same spire (treeModels.js SPIRE) out of a few skirts of solid triangles,
// nothing see-through; far off, and in the thick of a wood, of fewer still. Where the real ground stands they step back for the real ones.
import * as THREE from 'three';
import { firsBy, greatMeadowAt, makeLea } from './greatMeadows.js';
import { sample } from './world.js';
import { SPIRE } from './treeModels.js';
import { TINT, LEAF_LIGHT } from './vegetation.js';
import { treeGirth, treeStretch } from './forestry.js';
import { beaconClear, CLEAR } from './beacons.js';
import { CHUNK } from './reach.js';

const TILE = 256, REACH = 1120, NEAR = 400; // m
const FIR = [0.086, 0.188, 0.09]; // (what the near firs' sprays come to from here)

/** a spire of n skirts, each m points round, ragged at its hem, on a bare foot of trunk of t sides, as the real ones stand (reaching a little into the ground: far off that lies lower than it is, farland.js) */
export function spireShape(n, m, seed = 5, t = 4) {
  let s = seed; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, pos = [], nor = [], col = [], ix = [];
  const at = (a, r, y, ny, k) => { const l = Math.hypot(1, ny); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); nor.push(Math.cos(a) / l, ny / l, Math.sin(a) / l); col.push(FIR[0] * k, FIR[1] * k, FIR[2] * k); return pos.length / 3 - 1; };
  const H = SPIRE.top + 0.2 - SPIRE.foot;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = Math.min(1, (i + 1.55) / n), last = i === n - 1, y0 = SPIRE.foot + H * t0, y1 = last ? SPIRE.top + 0.2 : SPIRE.foot + H * t1, r0 = SPIRE.wide(t0 + 0.02), r1 = last ? 0 : SPIRE.wide(t1) * 0.62, turn = i * 2.4, lit = 0.86 + 0.34 * t0, low = [], high = [];
    for (let k = 0; k < m; k++) { const a = turn + (k / m) * 6.2832; low.push(at(a, r0 * (0.94 + rnd() * 0.26), y0 - (i ? rnd() * 0.22 : 0.12), 0.34, lit * (0.9 + 0.3 * rnd()))); if (!last) high.push(at(a, r1, y1, 0.5, lit * 0.5)); }
    const tip = last ? at(0, 0, y1, 1, 1.15) : 0;
    for (let k = 0; k < m; k++) { const j = (k + 1) % m; if (last) ix.push(low[k], tip, low[j]); else ix.push(low[k], high[k], low[j], low[j], high[k], high[j]); }
  }
  { const low = [], high = []; for (let k = 0; k < t; k++) { const a = (k / t) * 6.2832; low.push(at(a, 0.21, -0.45, 0, 1)); high.push(at(a, 0.17, SPIRE.foot + 0.5, 0, 0.7)); } for (const k of [...low, ...high]) { col[k * 3] = 0.085; col[k * 3 + 1] = 0.07; col[k * 3 + 2] = 0.05; }
    for (let k = 0; k < t; k++) { const j = (k + 1) % t; ix.push(low[k], high[k], low[j], low[j], high[k], high[j]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); return g;
}

export function createLeaFirs(scene, tReady) {
  const make = (cut) => {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.tReady = tReady;
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_lambert_pars_fragment>', LEAF_LIGHT); // (light comes through its sprays as through the near ones': vegetation.js)
    if (cut) { // not too far off its sprays still show: whorl over whorl, dark between them, and their ends stand out against the sky
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFir;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFir = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vFir;
float fN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.99, 78.23)), dot(i + vec2(1., 0.), vec2(12.99, 78.23)), dot(i + vec2(0., 1.), vec2(12.99, 78.23)), dot(i + 1., vec2(12.99, 78.23)))) * 437.585); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  if (vFir.y > ${(SPIRE.foot + 0.05).toFixed(2)}) {
    float fr = length(vFir.xz), fy = vFir.y * 2.7 + fr * 1.6, px = fwidth(vFir.y) * 2.7, seen = 1. - smoothstep(.35, 1.1, px); // (its sprays hang a little)
    vec2 fd = vFir.xz / max(fr, .02); float row = fract(fy), side = fN(vec2(atan(fd.y, fd.x) * 5.5, floor(fy) * 7.3)), n = side * .6 + fN(vec2(atan(fd.y, fd.x) * 15., fy * 2.6)) * .4;
    diffuseColor.rgb *= mix(1., (.45 + 1.7 * n * n) * (1.75 - 1.25 * row), seen);
    float edge = abs(dot(normalize(vNormal), normalize(vViewPosition)));
    if (edge < (n * .75 + .5 * row - .22) * mix(.5, 1., seen)) discard;
  }`);
    }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tReady;').replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec2 at = instanceMatrix[3].xz; ivec2 ch = ivec2(floor(at / ${CHUNK}.)); // (the real one stands: farland.js, the same table)
    if (texelFetch(tReady, ch & 15, 0).r > .5 && all(lessThan(abs(at - cameraPosition.xz), vec2(${CHUNK * 7}.)))) transformed = vec3(0., -400., 0.); }`);
  };
  mat.customProgramCacheKey = () => (cut ? 'lea-firs-near' : 'lea-firs'); return mat;
  };
  const mat = make(false), fine = make(true);
  // three makings of a fir, finer to plainer: a tile wears one or another by how far it is and how many stand on it
  const shapes = [spireShape(10, 8, 5, 5), spireShape(6, 6, 9), spireShape(4, 5, 4, 3)];
  const tiles = new Map(), o = new THREE.Object3D(), c = new THREE.Color(); let on = false, job = null;
  /** a tile's firs, a little at a time: one mesh that stays as it is */
  function* tile(i, j) {
    const x0 = i * TILE, z0 = j * TILE, l = [], M = makeLea();
    yield* firsBy(x0, z0, x0 + TILE, z0 + TILE, l);
    const put = []; let q = 0, lo = 1e9, hi = -1e9;
    for (const [x, z, rr] of l) {
      if ((++q & 31) === 0) yield;
      greatMeadowAt(x, z, 0, M); let h = M.h; if (M.k < 1) { const s = sample(x, z); if (s.lea <= 0.3) continue; h = s.h; }
      if (beaconClear(x, z) < CLEAR) continue;
      put.push(x, h - 0.15, z, rr); lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    const n = put.length / 4; if (!n) return null;
    const m = new THREE.InstancedMesh(shapes[1], mat, n);
    for (let k = 0; k < n; k++) {
      if ((k & 63) === 63) yield;
      const rr = put[k * 4 + 3], sc = (0.75 + rr * 0.6) * SPIRE.size, w = sc * treeGirth(rr, 'spire'), v = 0.82 + rr * 0.36, hue = ((rr * 13.37) % 1) - 0.5, b = TINT.spire;
      o.position.set(put[k * 4], put[k * 4 + 1], put[k * 4 + 2]); o.rotation.set(0, rr * 6.283, 0); o.scale.set(w, sc * treeStretch(rr, 'spire'), w); o.updateMatrix(); m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, c.setRGB(b[0] * v * (1 + 0.16 * hue), b[1] * (0.9 + rr * 0.2), b[2] * v * (1 - 0.22 * hue)));
    }
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + TILE / 2, (lo + hi) / 2 + 20, z0 + TILE / 2), TILE * 0.72 + (hi - lo) / 2 + 10);
    m.receiveShadow = true; m.name = 'lea-firs'; m.matrixAutoUpdate = false; return m;
  }
  const away = (T) => { if (T.m) { scene.remove(T.m); T.m.dispose(); } };
  return {
    material: mat, fine, shapes, tiles,
    /** near: 0..1 in the meadows (or about to be); all: every tile now (behind the travel screen) */
    update(px, pz, near, all = false, ms = 0.7) {
      if (near <= 0) { if (on) { on = false; job = null; for (const T of tiles.values()) away(T); tiles.clear(); } return; }
      on = true;
      const ci = Math.floor(px / TILE), cj = Math.floor(pz / TILE), r = Math.ceil(REACH / TILE), t0 = performance.now();
      for (const [key, T] of tiles) {
        const d = Math.hypot(T.x - px, T.z - pz); if (d > REACH + TILE * 1.6) { away(T); tiles.delete(key); continue; }
        if (T.m) { const many = T.m.count > 260, g = shapes[many ? (d < 270 ? 1 : 2) : d < NEAR ? 0 : 1]; if (T.m.geometry !== g) T.m.geometry = g; const w = d < NEAR + TILE * 0.5 ? fine : mat; if (T.m.material !== w) T.m.material = w; T.m.visible = d < REACH + TILE * 0.7; }
      }
      do {
        if (!job) {
          let bd = 1e9;
          for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
            const x = (i + 0.5) * TILE, z = (j + 0.5) * TILE, d = Math.hypot(x - px, z - pz); if (d > REACH + TILE * 0.7 || d >= bd || tiles.has(i + ',' + j)) continue;
            bd = d; job = { key: i + ',' + j, x, z, it: null, i, j };
          }
          if (!job) break; job.it = tile(job.i, job.j);
        }
        const q = job.it.next(); if (q.done) { tiles.set(job.key, { x: job.x, z: job.z, m: q.value }); if (q.value) scene.add(q.value); job = null; }
      } while (all || performance.now() - t0 < ms);
    },
  };
}
