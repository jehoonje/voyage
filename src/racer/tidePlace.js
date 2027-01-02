// TIDEFALL as it is seen (폭포와 바다): noon on the coast, the great falls coming down beside the way (wondersView.js), and the open sea. No three's own grass here:
// what stands by the way are the coast's trees.
import * as THREE from 'three';
import { landscape, seeded } from './landscape.js';
import { earthMaterial } from './earth.js';
import * as LAND from './tideLand.js';
import { TYPES } from '../vegetation.js';
import { makeFalls } from '../wondersView.js';
import { FALLS } from '../wonders.js';

const CLIFFS = [[1790, -330, -2.95, 220, 104], [-380, 575, -0.3, 160, 82], [385, 1440, -2.02, 170, 88], [-1010, 760, 0.5, 170, 92]];
const FALL_V = `#include <common>
#include <fog_pars_vertex>
attribute vec3 aF; varying vec3 vF; void main(){ vF = aF; vec4 mvPosition = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`, FALL_F = `#include <common>
#include <fog_pars_fragment>
uniform float uT; uniform vec3 uSky, uSun; uniform sampler2D uAirNoise; varying vec3 vF; float gN(vec2 p){ vec2 i = mod(floor(p), 256.), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
void main(){ float v = sqrt(vF.y) * 9., a = gN(vec2(vF.x * .55, v * .5 - uT * 1.9)), b = gN(vec2(vF.x * 1.9 + 7., v * 1.1 - uT * 3.1)), c = gN(vec2(vF.x * .16, 2.)), s = a * .5 + b * .35 + c * .35, e = smoothstep(.0, .22, vF.z + (a - .5) * .25); vec3 col = mix(vec3(.5, .66, .7), vec3(1.02), smoothstep(.42, .8, s)) * (uSky * .7 + uSun * .5); gl_FragColor = vec4(col, e * mix(.72, 1., smoothstep(.35, .6, s)) * smoothstep(0., .03, vF.y));
#include <fog_fragment>
}`, PUFF_V = 'attribute vec4 aS; uniform float uT; varying float vA; void main(){ float k = fract(uT * (.12 + .1 * aS.x) + aS.y); vec3 p = position + vec3((aS.z - .5) * 14. * k, k * (8. + 16. * aS.x), (aS.x - .5) * 14. * k); vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = min(260., projectionMatrix[1][1] * 420. * aS.w * (.5 + k) / max(1., -mv.z)); vA = sin(k * 3.14) * smoothstep(6., 40., -mv.z); }', PUFF_F = 'varying float vA; uniform vec3 uSky, uSun; void main(){ float d = length(gl_PointCoord * 2. - 1.); if (d > 1.) discard; gl_FragColor = vec4((uSky * .7 + uSun * .45) * .95, vA * .2 * (1. - d) * (1. - d * .4)); }';

export function createTidePlace({ renderer, C, Q }) {
  const P = landscape({ renderer, C, Q, LAND, time: 0.46, cover: 0.4, ground: (way) => earthMaterial({ kind: 'shore', way, U: P0.U }), sea: { deep: [0.006, 0.11, 0.17], pale: [0.16, 0.52, 0.47] },
    sky(x, z, o) { o.meadow = 0; o.near = 260; o.far = 2900; o.clear = 2600; o.end = 2100; } }), P0 = P, rnd = seeded(31); let falls = null;
  P.stones(0x5f5c55, 1.9);
  P.add(function* () { // the great falls themselves, as they stand out there
    falls = makeFalls(P.env, FALLS); falls.group.position.set(-LAND.at.x, 0, -LAND.at.z); falls.group.updateMatrixWorld(true); falls.group.traverse((m) => { if (m.isMesh) m.frustumCulled = true; }); const M = falls.group.userData.mistU; M.uC.value.x -= LAND.at.x; M.uC.value.z -= LAND.at.z; M.uPx.value = Math.min(devicePixelRatio, 2) * 0.8; const W = {}; for (const m of falls.group.children) { // (where the way has been cut through the land, their rock and their river have gone with it)
      if (!m.isMesh || !m.geometry.index) continue; const a = m.geometry.attributes.position, ix = m.geometry.index.array, keep = [], river = m.name === 'falls-river', near = (i) => { const x = a.getX(i), z = a.getZ(i), w = P.lay().way(x - LAND.at.x, z - LAND.at.z, W); return !!w && w.d < 40 || river && Math.hypot(x - FALLS.x, z - FALLS.z) > 120; }; // (and of the river above them only what comes over the lip: the land it ran in has been smoothed out)
      for (let i = 0; i < ix.length; i += 3) if (!near(ix[i]) && !near(ix[i + 1]) && !near(ix[i + 2])) keep.push(ix[i], ix[i + 1], ix[i + 2]); m.geometry.setIndex(keep); } P.scene.add(falls.group); yield;
  }, 0.6);
  /* and cliffs of our own out in the sea, each with a fall of its own, where a bend looks straight at it: [x, z, which way it looks (rad), how wide, how high] */
  P.add(function* () {
    const N = (x, y) => Math.sin(x * 1.7 + 0.4) * Math.sin(y * 2.1 + 1.3) + 0.5 * Math.sin(x * 4.3 - y * 1.9 + 2) + 0.25 * Math.sin(x * 9.1 + y * 7.3), rock = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), water = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...P.AIR, uT: P.U.uT, uSky: P.U.uSky, uSun: P.U.uSun }, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, vertexShader: FALL_V, fragmentShader: FALL_F }), puff = new THREE.ShaderMaterial({ uniforms: { uT: P.U.uT, uSky: P.U.uSky, uSun: P.U.uSun }, transparent: true, depthWrite: false, vertexShader: PUFF_V, fragmentShader: PUFF_F }), trees = [];
    for (const [cx, cz, face, W, H] of CLIFFS) {
      const pos = [], col = [], ix = [], A = 72, R = 16, c = Math.cos(face), s = Math.sin(face), out = (a, v) => { const u = a * Math.PI * 2, mid = Math.max(0, Math.cos(u)), notch = Math.exp(-((((a > 0.5 ? a - 1 : a) * 10.7)) ** 2)); return [u, W * (0.56 + 0.05 * N(u * 3 + cx, v * 4) + 0.03 * N(u * 11, v * 13)) * (1.06 - 0.16 * v) * (1 - 0.1 * notch), mid, notch]; };
      for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) { const v = j / R, [u, r, , notch] = out((i % A) / A, v), top = j === R, y = top ? H + 2 : -4 + (H + 4) * v + (v > 0.9 ? 2.5 * N(u * 4 + 9, 1) * (1 - notch) : 0), k = top ? 0.0 : 1, lx = Math.cos(u) * r * k, lz = Math.sin(u) * r * 1.25 * k; pos.push(cx + lx * c - lz * s, y, cz + lx * s + lz * c); const g = top || v > 0.93 ? [0.24, 0.4, 0.12] : [0.52 + 0.1 * N(u * 5, v * 7), 0.49 + 0.1 * N(u * 5, v * 7), 0.41 + 0.09 * N(u * 5, v * 7)], m = Math.max(0, Math.min(1, N(u * 5 + 3, v * 6) * 0.6)) * (v > 0.25 ? 1 : 0), w = v < 0.12 ? 0.6 : 1; col.push((g[0] + (0.24 - g[0]) * m) * w, (g[1] + (0.36 - g[1]) * m) * w, (g[2] + (0.13 - g[2]) * m) * w); }
      for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); P.put(g, rock, 'cliff');
      const fp = [], fu = [], fi = [], FW = W * 0.52, X = 28, Y = 20, front = W * 0.56 * 0.9 * 1.0; for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) { const a = i / X - 0.5, v = j / Y, lx = front + 1.5 + 9 * Math.sqrt(v) - 7 * a * a * 4 * 0.4, lz = a * FW * (1 + 0.1 * v), y = H - 0.5 - (H - 0.3) * v ** 1.35; fp.push(cx + lx * c - lz * s, y, cz + lx * s + lz * c); fu.push(a * FW, v, 1 - Math.abs(a) * 2); } for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const a = j * (X + 1) + i, b = a + X + 1; fi.push(a, b, a + 1, a + 1, b, b + 1); }
      const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); f.setAttribute('aF', new THREE.Float32BufferAttribute(fu, 3)); f.setIndex(fi); P.put(f, water, 'fall', { renderOrder: 3 });
      const M = 46, pp = new Float32Array(M * 3), ps = new Float32Array(M * 4); for (let i = 0; i < M; i++) { const a = rnd() - 0.5, lx = front + 12 + rnd() * 14, lz = a * FW * 1.3; pp.set([cx + lx * c - lz * s, 1, cz + lx * s + lz * c], i * 3); ps.set([rnd(), rnd(), rnd(), 9 + rnd() * 12], i * 4); } const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pp, 3)); m.setAttribute('aS', new THREE.BufferAttribute(ps, 4)); const o = new THREE.Points(m, puff); o.frustumCulled = false; o.renderOrder = 5; o.name = 'spray'; P.scene.add(o);
      for (let i = 0; i < 16; i++) { const u = rnd() * 6.28, r = W * 0.5 * Math.sqrt(rnd()), lx = Math.cos(u) * r * 0.85, lz = Math.sin(u) * r; if (lx > W * 0.2 && Math.abs(lz) < FW * 0.6) continue; const k = 1.5 + rnd(); trees.push({ x: cx + lx * c - lz * s, y: H + 1, z: cz + lx * s + lz * c, a: rnd() * 6, sx: k, sy: k * 1.1, c: [0.85, 0.95, 0.78] }); } yield;
    }
    yield* P.plant(TYPES.broad, trees);
  }, 1);
  P.add(function* () { // the trees along it: palms low by the water, the wood above
    const wood = [], palm = [], low = [], flax = [], W = {}; for (let q = 0; q < 5200; q++) {
      const i = Math.floor(rnd() * C.n), sd = rnd() < 0.5 ? 1 : -1, out = 5 + 130 * rnd() ** 1.7, w = sd * ((sd > 0 ? C.L[i] : C.R[i]) + out), x = C.x[i] + C.nx[i] * w + (rnd() - 0.5) * 8, z = C.z[i] + C.nz[i] * w + (rnd() - 0.5) * 8; if ((q & 63) === 63) yield; const way = P.lay().way(x, z, W); if (way && way.d < 4.5) continue;
      const o = P.lay().lay(x, z), h = o.h; if (h < 1.1) continue; const e = 3, sl = Math.hypot(P.lay().lay(x + e, z).h - h, P.lay().lay(x, z + e).h - h) / e; if (sl > 0.75) continue; const r = rnd(), lit = 0.55 + 0.45 * P.lay().sunAt(x, z), v = (0.8 + 0.35 * rnd()) * lit;
      if (r < 0.34) { const k = 1.25 + rnd() * 0.8; low.push({ x, y: h - 0.15, z, a: rnd() * 6.28, sx: k * 1.1, sy: k, c: [v * 0.95, v, v * 0.85] }); } else if (r < 0.46) flax.push({ x, y: h - 0.1, z, a: rnd() * 6.28, sx: 1.5 + rnd(), sy: 1.5 + rnd() * 0.7, c: [v, v, v * 0.9] });
      else if (h < 7.5) { const k = 1.5 + rnd() * 0.7; palm.push({ x, y: h - 0.2, z, a: rnd() * 6.28, sx: k, sy: k * (1 + rnd() * 0.4), lean: (rnd() - 0.5) * 0.24, tilt: (rnd() - 0.5) * 0.24, c: [v, v, v * 0.92] }); } else if (wood.length < 1500) { const k = 1.3 + rnd() * 0.8; wood.push({ x, y: h - 0.2, z, a: rnd() * 6.28, sx: k, sy: k * (1 + rnd() * 0.3), c: [v * (0.9 + rnd() * 0.15), v, v * 0.86] }); }
    }
    yield* P.plant(TYPES.broad, wood, { see: 620 }); yield* P.plant(TYPES.palm, palm, { see: 620 }); yield* P.plant(TYPES.bush, low, { see: 260 }); yield* P.plant(TYPES.flax, flax, { see: 260 });
  }, 2);
  P.ticked = () => { if (!falls) return; const U = falls.U, L = P.light, f = P.scene.fog; U.uT.value = P.U.uT.value; U.uLit.value.copy(L.amb).add(L.sun).multiplyScalar(0.8); U.uAmb.value.copy(L.amb); U.uSunC.value.copy(L.sun); U.uLDir.value.copy(P.sun); U.uFog.value.copy(f.color); U.uNear.value = 700; U.uFar.value = 2300; };
  P.leave(); return P;
}
