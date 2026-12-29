// The wood on the land overhead (?curl, a trial). The real trees (../chunks.js) stand only some hundred metres round you on a
// phone, and past them the land is a coarse sheet with woods mottled onto it: right for a horizon, bare as a wall and a
// ceiling. So while the land is curled up the same trees' crowns stand on that sheet: the very places the real ones will
// stand (the same cells, the same chances), one in a few of them and wider for it, plain lumps and cones in the colour of their
// wood. Laid a little at a time, square by square; where the real ground stands they are not (as the far land's sheet isn't).
import * as THREE from 'three';
import { sample, biome } from '../world.js';
import { hash2, vnoise } from '../noise.js';
import { pickVegetation, TALL } from '../vegetation.js';
import { autumnAt } from '../world.js';
import { winterAt } from '../world.js';
import { groveAt } from '../blossom.js';
import { woodTone } from '../farland.js';
import { CHUNK } from '../reach.js';
import { noiseTexture } from '../airlight.js';

const CELL = 4, BLOCK = 4, SIZE = BLOCK * CHUNK, KEEP = 0.42, WIDER = 1.42; // BLOCK: squares to a side drawn as one; KEEP: this share of the trees, WIDER by so much
const CONE = new Set(['pine', 'snowpine']);
const LOOK = { pine: [0.13, 0.25, 0.15], snowpine: [0.62, 0.7, 0.74], broad: [0.24, 0.38, 0.13], birch: [0.4, 0.5, 0.18], jungle: [0.16, 0.36, 0.12], willow: [0.36, 0.47, 0.2], palm: [0.3, 0.45, 0.2] };

/** a crown: one lump, or (near) one great one with smaller ones heaped about it */
function lump(near) {
  let s = 77; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, pos = [], nor = [], col = [], ix = [], balls = near ? [[0, 4.5, 0, 2.2], [1.5, 3.6, 0.5, 1.45], [-1.2, 3.7, 1.1, 1.5], [-0.4, 3.5, -1.6, 1.45], [0.5, 5.9, -0.3, 1.35]] : [[0, 4.3, 0, 2.75]];
  balls.forEach(([bx, by, bz, r], b) => {
    const g = new THREE.IcosahedronGeometry(1, b === 0 && near ? 1 : 0), p = g.attributes.position, at = new Map(), n = pos.length / 3, id = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = [x, y, z].map((v) => v.toFixed(3)).join(); if (!at.has(key)) { at.set(key, at.size); const j = 1 + (rnd() - 0.5) * 0.36, X = bx + x * j * r, Y = by + y * j * r * 0.92, Z = bz + z * j * r, l = Math.hypot(X, (Y - 3.6) * 1.1, Z) || 1, nx = x * 0.6 + X / l * 0.5, ny = y * 0.6 + (Y - 3.6) / l * 0.55, nz = z * 0.6 + Z / l * 0.5, m = Math.hypot(nx, ny, nz) || 1; pos.push(X, Y, Z); nor.push(nx / m, ny / m, nz / m); const ao = 0.34 + 0.72 * Math.min(1, Math.max(0, (Y - 1.8) / 4.6)); col.push(ao, ao, ao); } id.push(n + at.get(key)); }
    for (let i = 0; i < id.length; i += 3) if (Math.max(pos[id[i] * 3 + 1], pos[id[i + 1] * 3 + 1], pos[id[i + 2] * 3 + 1]) > by - r * 0.35) ix.push(id[i], id[i + 1], id[i + 2]);
  });
  return made(pos, nor, col, ix);
}
function cone(tiers) {
  const pos = [], nor = [], col = [], ix = [], N = 6;
  for (let t = 0; t < tiers; t++) { const y0 = 1 + t * (6.4 / tiers), top = y0 + 4.6 * (1 - t * 0.12) * (tiers === 1 ? 1.75 : 1), r = 2.35 * (1 - t / (tiers + 0.6)), n = pos.length / 3; for (let i = 0; i < N; i++) { const a = ((i + t * 0.5) / N) * 6.2832, q = r * (i % 2 ? 0.86 : 1.08); pos.push(Math.cos(a) * q, y0, Math.sin(a) * q); nor.push(Math.cos(a) * 0.86, 0.5, Math.sin(a) * 0.86); col.push(0.55, 0.55, 0.55); } pos.push(0, top, 0); nor.push(0, 1, 0); col.push(1.12, 1.12, 1.12); for (let i = 0; i < N; i++) ix.push(n + i, n + N, n + ((i + 1) % N)); }
  return made(pos, nor, col, ix);
}
function made(pos, nor, col, ix) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); return g; }

/** the trees of one square of the ground: [x, y, z, size, yaw, cone?, r, g, b] … (as chunks.js picks them, the tall ones only) */
export function treesOf(cx, cz, out) {
  const gn = CHUNK / CELL;
  for (let gj = 0; gj < gn; gj++) for (let gi = 0; gi < gn; gi++) {
    const wi = cx * gn + gi, wj = cz * gn + gj, r = hash2(wi * 3 + 1, wj * 7 + 2); if (r > 0.57 || hash2(wi * 19 - 3, wj * 23 + 5) > KEEP) continue;
    const x = (wi + hash2(wi, wj * 5 + 9)) * CELL, z = (wj + hash2(wi * 11 + 3, wj)) * CELL, s = sample(x, z), b = biome(s); if (b === 'sea' || b === 'river' || b === 'desert' || b === 'volcano' || s.wet || s.h < 0.4) continue;
    const stand = vnoise(x * 0.0035 + 61, z * 0.0035 - 14), rr = hash2(wi + 77, wj - 31); let t = pickVegetation(b, r, s.h, stand, 0), c;
    if (s.bloom > 0.4) { if (groveAt(x, z) < 0.35) continue; t = 'broad'; c = [0.86, 0.62, 0.7]; } else if (!t || !TALL.has(t)) continue;
    else if (autumnAt(x, z) > hash2(wi * 5 + 1, wj * 3 - 7)) { const q = hash2(wi * 7, wj * 3 + 1); t = 'broad'; c = q < 0.45 ? [0.62, 0.24, 0.1] : q < 0.75 ? [0.72, 0.4, 0.12] : [0.74, 0.56, 0.18]; }
    else { if (winterAt(x, z) > 0.3) t = 'snowpine'; c = LOOK[t] || LOOK.broad; }
    const m = (b === 'forest' && !CONE.has(t) ? woodTone(x, z)[1] : 1) * (0.8 + 0.4 * hash2(wi * 3, wj * 5)), warm = (hash2(wi + 9, wj * 3) - 0.5) * 0.16;
    out.push(x, s.h - 0.4, z, (0.75 + rr * 0.6) * WIDER * (t === 'jungle' ? 1.35 : CONE.has(t) ? 1.1 : 1), rr * 6.283, CONE.has(t) ? 1 : 0, c[0] * m * (1 + warm), c[1] * m, c[2] * m * (1 - warm));
  }
  return out;
}

export function createCrowns(scene, farland, reach) {
  const group = new THREE.Group(); group.name = 'curl-crowns'; scene.add(group);
  const U = { uGrow: { value: 0 }, tReady: { value: null }, uLeafN: { value: noiseTexture() } };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGrow; uniform sampler2D tReady; varying vec3 vLf;').replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec2 at = instanceMatrix[3].xz; ivec2 ch = ivec2(floor(at / ${CHUNK}.)); float real = step(.5, texelFetch(tReady, ch & 15, 0).r) * step(max(abs(at.x - cameraPosition.x), abs(at.y - cameraPosition.z)), ${CHUNK * 7}.); transformed *= uGrow * (1. - real);
    if (cuO.w > 0.) transformed *= 1. - smoothstep(.84, .9, abs(dot((viewMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz - cuO.xyz, cuS.xyz)) / cuU.w);
    vLf = (instanceMatrix * vec4(position, 0.)).xyz + at.xyx * .37; }`);
    // (foliage: light and dark clumps, ragged at the rim)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLf; uniform sampler2D uLeafN;
float lfN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uLeafN, (i + f + .5) / 256., 0.).r; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { float a = lfN(vLf.xy * 1.5 + vLf.z * .7) * .55 + lfN(vLf.zy * 3.1 - vLf.x) * .45, rim = abs(dot(normalize(vNormal), normalize(vViewPosition))); if (a * .8 + rim * 1.7 < .62) discard; diffuseColor.rgb *= .42 + 1.05 * a * a + .28 * a; }`);
  };
  const G = [[lump(true), lump(false)], [cone(3), cone(1)]], blocks = new Map(); let want = [], job = null, planned = null;
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), C = new THREE.Color();
  const off = (b, x, z) => Math.hypot(Math.max(0, Math.abs((b.i + 0.5) * SIZE - x) - SIZE / 2), Math.max(0, Math.abs((b.j + 0.5) * SIZE - z) - SIZE / 2));
  function plan(x, z) {
    want = []; const n = Math.ceil(reach / SIZE), ci = Math.floor(x / SIZE), cj = Math.floor(z / SIZE);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const b = { i: ci + i, j: cj + j }, d = off(b, x, z); if (d < reach && !blocks.has(b.i + ',' + b.j)) want.push({ ...b, d }); }
    want.sort((a, b) => b.d - a.d);
    for (const [k, b] of blocks) if (off(b, x, z) > reach + SIZE) { for (const m of b.ms) { group.remove(m); m.dispose(); } blocks.delete(k); }
  }
  function* lay(b) {
    const out = []; for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) { treesOf(b.i * BLOCK + i, b.j * BLOCK + j, out); yield; }
    const ms = [];
    for (const kind of [0, 1]) {
      let n = 0, lo = 1e9, hi = -1e9; for (let i = 0; i < out.length; i += 9) if (out[i + 5] === kind) { n++; lo = Math.min(lo, out[i + 1]); hi = Math.max(hi, out[i + 1]); } if (!n) continue;
      const im = new THREE.InstancedMesh(G[kind][0], mat, n); let o = 0; im.name = 'curl-crowns'; im.matrixAutoUpdate = false; im.userData.kind = kind;
      for (let i = 0; i < out.length; i += 9) if (out[i + 5] === kind) { im.setMatrixAt(o, M.compose(v.set(out[i], out[i + 1], out[i + 2]), q.setFromAxisAngle(up, out[i + 4]), sc.setScalar(out[i + 3]))); im.setColorAt(o++, C.setRGB(out[i + 6], out[i + 7], out[i + 8])); }
      im.boundingSphere = new THREE.Sphere(new THREE.Vector3((b.i + 0.5) * SIZE, (lo + hi) / 2 + 5, (b.j + 0.5) * SIZE), Math.hypot(SIZE * 0.72, (hi - lo) / 2 + 8)); ms.push(im); group.add(im);
    }
    blocks.set(b.i + ',' + b.j, { i: b.i, j: b.j, ms });
  }
  return {
    group, sheet: null, // (the far land's own uniforms: its haze goes by these)
    get waiting() { return want.length + (job ? 1 : 0); },
    update(x, z, grow, ms) {
      if (!U.tReady.value) { const m = farland.group.children[0]; if (!m) return; U.tReady.value = m.material.uniforms.tReady.value; this.sheet = m.material.uniforms; }
      U.uGrow.value = grow; group.visible = grow > 0.001;
      if (!planned || Math.hypot(x - planned[0], z - planned[1]) > SIZE / 2) { planned = [x, z]; plan(x, z); }
      const t0 = performance.now(); while (performance.now() - t0 < ms) { if (!job) { const b = want.pop(); if (!b) break; job = lay(b); } if (job.next().done) job = null; }
      for (const b of blocks.values()) { const far = off(b, x, z) > 210 ? 1 : 0; for (const m of b.ms) m.geometry = G[m.userData.kind][far]; }
    },
  };
}
