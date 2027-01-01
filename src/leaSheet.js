// A small picture of the great meadows' land about you (greatMeadows.js), for the far grass to stand on (sheetBlades.js): how high the ground is
// every 4 m, and every 8 m what colour the grass is, how long, and how thick the daisies stand in it. A kilometre across, wrapped round, so
// that as you go only the strip that newly comes within reach is worked out, a little a frame; asleep everywhere else.
import * as THREE from 'three';
import { AIR } from './airlight.js';
import { sample, groundColor } from './world.js';
import { leaDaisy } from './greatMeadows.js';
import { layAt } from './leaLight.js';
import { trampled } from './turf.js';
import { groundVersion } from './homeGround.js';
import { CHUNK, LEA_SINK, LEA_LIFT, LEA_STEP } from './reach.js';

export const CELL = 4, N = 256, WIDE = 8, M = N * CELL / WIDE; // m between heights, how many; and of the rest
const LEA_BLADE = [0.36, 0.46, 0.2]; // (the blades' own middling colour, which a tint is laid over: grass.js)

/** near: farland.js NEAR */
export const leaSheetGlsl = (near) => /* glsl */ `
uniform highp sampler2D uLsH; uniform sampler2D uLsT, uLsI, tReady;
float lsH(ivec2 i){ return texelFetch(uLsH, i & ${N - 1}, 0).r; }
void sheetAt(vec2 p, out float h, out vec2 rise, out vec3 tint, out float size, out float tall, out float bloom){
  vec2 q = p / ${CELL}., i = floor(q), f = q - i; ivec2 k = ivec2(i); float a = lsH(k), b = lsH(k + ivec2(1, 0)), c = lsH(k + ivec2(0, 1)), d = lsH(k + ivec2(1, 1));
  h = mix(mix(a, b, f.x), mix(c, d, f.x), f.y); rise = clamp(vec2(mix(b - a, d - c, f.y), mix(c - a, d - b, f.x)) / ${CELL}., -1.6, 1.6);
  vec2 uv = p / ${N * CELL}. + ${0.5 / M}; vec4 T = textureLod(uLsT, uv, 0.), I = textureLod(uLsI, uv, 0.);
  tint = T.rgb / vec3(${LEA_BLADE.join(', ')}); float wind = I.r; tall = wind * 1.7 - .2; bloom = I.g * .13;
  vec2 off = abs(p - cameraPosition.xz); float o = max(off.x, off.y);
  size = T.a < .02 || o > 486. ? 0. : (tall > .5 ? (1.28 + .44 * smoothstep(.55, .9, wind)) * (.5 + .5 * wind) : T.a * 1.1) * smoothstep(.35, 1.1, h);
  // on what is drawn there: the real ground, or the land beyond it, which lies a little lower
  ivec2 ch = ivec2(floor(p / ${CHUNK}.)); bool real = texelFetch(tReady, ch & 15, 0).r > .5 && o < ${CHUNK * 7}.;
  if (real) h -= .05; else { // (flat between its corners, as it is drawn: a blade a hand's breadth off would stand in the air, or under it)
    q = p / ${LEA_STEP}.; i = floor(q); f = q - i; k = ivec2(i) * ${LEA_STEP / CELL}; b = lsH(k + ivec2(${LEA_STEP / CELL}, 0)); c = lsH(k + ivec2(0, ${LEA_STEP / CELL}));
    h = f.x + f.y < 1. ? lsH(k) * (1. - f.x - f.y) + b * f.x + c * f.y : lsH(k + ${LEA_STEP / CELL}) * (f.x + f.y - 1.) + c * (1. - f.x) + b * (1. - f.y);
    h -= ${LEA_SINK} + ${LEA_LIFT} * (1. - smoothstep(${near}, ${2 * near}.0, o));
  }
}`;

export function createLeaSheet() {
  const H = new Float32Array(N * N), at = new Int32Array(N * N).fill(1 << 30), T = new Uint8Array(M * M * 4), I = new Uint8Array(M * M * 4), on = new Int32Array(M * M).fill(1 << 30), c = [0, 0, 0];
  const tex = (d, n, format, type, filter) => { const t = new THREE.DataTexture(d, n, n, format, type); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = filter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  const tH = tex(H, N, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter), tT = tex(T, M, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter), tI = tex(I, M, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
  const uniforms = { uLsH: { value: tH }, uLsT: { value: tT }, uLsI: { value: tI } }, w = (i, n) => ((i % n) + n) % n;
  let ci = 1e9, cj = 1e9, holes = false, row = 0, version = 0, sent = 0, homes = -1, k = 0;
  /** a row of heights and, every other, one of the rest; those nearest first. False: nothing was wanting in it */
  function fillRow(r) {
    const j = cj + ((r & 1) ? -((r + 1) >> 1) : r >> 1), y = w(j, N) * N; let did = false;
    for (let i = ci - N / 2; i < ci + N / 2; i++) { const q = y + w(i, N), key = (i * 7919 + j) | 0; if (at[q] !== key) { at[q] = key; H[q] = layAt(i * CELL, j * CELL); did = true; } }
    if (j & 1) return did;
    const b = j >> 1, v = w(b, M) * M;
    for (let a = (ci - N / 2) >> 1; a < (ci + N / 2) >> 1; a++) {
      const q = v + w(a, M), key = (a * 7919 + b) | 0; if (on[q] === key) continue; on[q] = key; did = true;
      const x = a * WIDE, z = b * WIDE, s = sample(x, z), o = q * 4;
      if (s.lea < 0.3 || s.wood > 0.9) { T[o + 3] = 0; if (s.lea < 0.3 && T[o] + T[o + 1] > 0) continue; } // (its colour stays something like: the next one's is mixed with it)
      groundColor(s, x, z, c, 1); for (let n = 0; n < 3; n++) T[o + n] = Math.min(255, c[n] * 255);
      if (s.lea >= 0.3 && s.wood <= 0.9) T[o + 3] = Math.max(0, Math.min(1, 0.36 + s.fir * 0.24 + s.daisy * 0.3)) * Math.min(1, trampled(x, z)) * 255;
      I[o] = s.wind * 255; I[o + 1] = leaDaisy(x, z, s) * 255;
    }
    return did;
  }
  const known = (i, j) => { const q = w(j, N) * N + w(i, N); return at[q] === ((i * 7919 + j) | 0) ? H[q] : -1e9; };
  return {
    /** how high the ground is at (x, z), between the heights it has; -1e9: not known (yet) */
    land(x, z) { const u = x / CELL, v = z / CELL, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return (known(i, j) * (1 - f) + known(i + 1, j) * f) * (1 - g) + (known(i, j + 1) * (1 - f) + known(i + 1, j + 1) * f) * g; },
    uniforms, get version() { return version; }, get state() { return { holes, row, k }; }, get ready() { return k; },
    /** the square of side s about (x, z): is there grass in it; its height and how far that goes up and down */
    stand(x, z, s, out) {
      let lo = 1e9, hi = -1e9, some = false; const n = s > 20 ? 4 : 2;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const px = x + (i / n - 0.5) * s, pz = z + (j / n - 0.5) * s, h = H[w(Math.round(pz / CELL), N) * N + w(Math.round(px / CELL), N)]; if (h < lo) lo = h; if (h > hi) hi = h;
        if (!some && h > 0.3 && T[(w(Math.round(pz / WIDE), M) * M + w(Math.round(px / WIDE), M)) * 4 + 3] > 4) some = true;
      }
      out[0] = (lo + hi) / 2; out[1] = (hi - lo) / 2 + 1.5 + s * 0.05; return some;
    },
    /** x, z: where the eye is; near: 0..1 how much of a meadow is about; ms: how long it may work */
    update(dt, x, z, near, ms = 0.8) {
      if (near <= 0.001) { k = 0; AIR.uLeaB.value = 0; return; }
      const i = Math.round(x / CELL / 2) * 2, j = Math.round(z / CELL / 2) * 2, far = Math.max(Math.abs(i - ci), Math.abs(j - cj));
      if (homes !== groundVersion()) { homes = groundVersion(); on.fill(1 << 30); holes = true; row = 0; }
      if (far > 60) { T.fill(0); on.fill(1 << 30); k = 0; } // (somewhere else altogether)
      if (far > 2) { ci = i; cj = j; holes = true; row = 0; }
      if (holes) {
        const t0 = performance.now(); let did = false; do { did = fillRow(row) || did; if (++row >= N) { holes = false; row = 0; } } while (holes && performance.now() - t0 < ms);
        if (did) sent++; if (sent && (!holes || sent > 12)) { sent = 0; version++; tH.needsUpdate = tT.needsUpdate = tI.needsUpdate = true; }
      } else if (k < 1) k = Math.min(1, k + dt * 1.5);
      AIR.uLeaB.value = k * Math.min(1, near * 3);
    },
  };
}
