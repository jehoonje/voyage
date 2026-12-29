// The wood on the land overhead (index.js). The real trees (../chunks.js) stand only some hundred metres round you on a
// phone, and past them the land is a coarse sheet with woods mottled onto it: right for a horizon, bare as a wall and a
// ceiling. So while the land is curled up the same trees' crowns stand on that sheet: the very places the real ones will
// stand (the same cells, the same chances), one in a few of them and wider for it, plain lumps and cones in the colour of their
// wood. Laid a little at a time, square by square; where the real ground stands they are not (as the far land's sheet isn't).
import * as THREE from 'three';
import { CHUNK } from '../reach.js';
import { noiseTexture } from '../airlight.js';
import { seesLand, CURL_SKY } from './bend.js';

/** m: how far the hills' real trees stand while the land is up. Further off their light make is thin and grey, meant for the haze: these take over */
export const NEAR = 125;
const BLOCK = 4, SIZE = BLOCK * CHUNK; // squares of ground to a side drawn as one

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

/** bake: the land's picture, and the trees it picked (bake.js) */
export function createCrowns(scene, farland, bake) {
  const group = new THREE.Group(); group.name = 'curl-crowns'; scene.add(group);
  const F = farland.materials[0].uniforms, U = { uGrow: { value: 0 }, uNear: { value: 1e3 }, tReady: F.tReady, uAirNoise: { value: noiseTexture() }, uTop: F.uTop, uHorizon: F.uHorizon, uCloudMap: F.uCloudMap, uTime: F.uTime };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGrow, uNear; uniform sampler2D tReady; varying vec3 vLf; varying float vSe;').replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec2 at = instanceMatrix[3].xz; ivec2 ch = ivec2(floor(at / ${CHUNK}.)); float real = step(.5, texelFetch(tReady, ch & 15, 0).r) * step(max(abs(at.x - cameraPosition.x), abs(at.y - cameraPosition.z)), ${CHUNK * 7}.); transformed *= uGrow * (1. - real);
#ifdef BLOOM
    transformed = position * uGrow * smoothstep(uNear - 34., uNear - 8., distance(at, cameraPosition.xz));
#endif
    vSe = abs(dot((viewMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz - cuO.xyz, cuS.xyz)) / cuU.w; if (cuO.w > 0.) transformed *= 1. - smoothstep(.86, .94, vSe);
    vLf = (instanceMatrix * vec4(position, 0.)).xyz + at.xyx * .37; }`);
    // (foliage: light and dark clumps, ragged at the rim)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLf; varying float vSe; uniform sampler2D uAirNoise; uniform vec3 uTop, uHorizon; uniform float uTime;
#ifdef BLOOM
#define LEAST .4
#else
#define LEAST .62
#endif
float lfN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
${CURL_SKY}`)
      // (the haze before them, and the sky they go up into, as the land they stand on has it)
      .replace('#include <fog_fragment>', `{ float dC = length(vFogPos), yC = uAirUp.w + dot(vFogPos, uAirUp.xyz); vec3 vv = vFogPos / max(dC, 1e-3);
    vec3 far = mix(fogColor, uHorizon * vec3(.9, .95, 1.), .85 * smoothstep(110., 900., dC)); far = mix(far, mix(uHorizon, uTop, pow(smoothstep(-.02, .65, dot(vv, uAirUp.xyz)), .75)), smoothstep(.0, .12, dot(vv, uAirUp.xyz)));
    gl_FragColor.rgb = curlSky(airOver(gl_FragColor.rgb, vv, dC, yC, far, fogNear, fogFar), transpose(mat3(viewMatrix)) * vv, vSe, yC, (transpose(mat3(viewMatrix)) * vFogPos + cameraPosition).xz); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { float a = lfN(vLf.xy * 1.5 + vLf.z * .7) * .55 + lfN(vLf.zy * 3.1 - vLf.x) * .45, rim = abs(dot(normalize(vNormal), normalize(vViewPosition))); if (a * .8 + rim * 1.7 < LEAST) discard; 
#ifdef BLOOM
    diffuseColor.rgb *= .58 + .78 * a; totalEmissiveRadiance += diffuseColor.rgb * .2;
#else
    diffuseColor.rgb *= .42 + 1.05 * a * a + .28 * a;
#endif
  }`);
  };
  // (the hills' own in bloom: fuller, a little light of their own in the shade, as the real ones have: ../wonderFlora.js; those stand NEAR m round one while the land is up)
  const pink = mat.clone(); pink.onBeforeCompile = mat.onBeforeCompile; pink.defines = { BLOOM: 1 }; pink.customProgramCacheKey = () => 'curl-bloom';
  const G = [[lump(true), lump(false)], [cone(3), cone(1)], [lump(true), lump(true)]], mats = [mat, mat, pink], blocks = new Map();
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), C = new THREE.Color(); let seen = -1;
  const off = (b, x, z) => Math.hypot(Math.max(0, Math.abs((b.i + 0.5) * SIZE - x) - SIZE / 2), Math.max(0, Math.abs((b.j + 0.5) * SIZE - z) - SIZE / 2));
  /** one block, once all its squares are there */
  function lay(i, j) {
    const out = []; for (let b = 0; b < BLOCK; b++) for (let a = 0; a < BLOCK; a++) { const t = bake.trees.get((i * BLOCK + a) + ',' + (j * BLOCK + b)); if (!t) return false; for (const f of t) out.push(f); }
    const ms = []; let y0 = 1e9, y1 = -1e9;
    for (const kind of [0, 1, 2]) {
      let n = 0; for (let o = 0; o < out.length; o += 9) if (out[o + 5] === kind) { n++; y0 = Math.min(y0, out[o + 1]); y1 = Math.max(y1, out[o + 1] + 9); } if (!n) continue;
      const im = new THREE.InstancedMesh(G[kind][0], mats[kind], n); let k = 0; im.name = 'curl-crowns'; im.matrixAutoUpdate = false; im.frustumCulled = false; im.userData.kind = kind;
      for (let o = 0; o < out.length; o += 9) if (out[o + 5] === kind) { im.setMatrixAt(k, M.compose(v.set(out[o], out[o + 1], out[o + 2]), q.setFromAxisAngle(up, out[o + 4]), kind === 2 ? sc.set(out[o + 3] * 1.7, out[o + 3] * 1.15, out[o + 3] * 1.7) : sc.setScalar(out[o + 3]))); im.setColorAt(k++, C.setRGB(out[o + 6], out[o + 7], out[o + 8])); }
      ms.push(im); group.add(im);
    }
    blocks.set(i + ',' + j, { i, j, ms, y0, y1 }); return true;
  }
  return {
    group, samples: () => [0, 2].map((k) => { const m = new THREE.InstancedMesh(G[k][0], mats[k], 1); m.setColorAt(0, C); return m; }), sheet: null, // (the far land's own uniforms: its haze goes by these)
    /** grow: how far they have come up (0 … 1); frustum: the camera's (nothing out of view, or folded away past the top, is drawn) */
    set near(m) { U.uNear.value = m; },
    update(x, z, grow, frustum) {
      if (!this.sheet) { this.sheet = F; }
      U.uGrow.value = grow; group.visible = grow > 0.001;
      if (bake.trees.size !== seen || !bake.waiting) { // (a block or two a frame, as their squares come)
        seen = bake.trees.size; const ci = Math.floor(x / SIZE), cj = Math.floor(z / SIZE); let n = 0;
        for (let r = 0; r <= 4 && n < 2; r++) for (let j = cj - r; j <= cj + r && n < 2; j++) for (let i = ci - r; i <= ci + r && n < 2; i++) if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) === r && !blocks.has(i + ',' + j) && lay(i, j)) n++;
        for (const [k, b] of blocks) if (off(b, x, z) > SIZE * 5) { for (const m of b.ms) { group.remove(m); m.dispose(); } blocks.delete(k); }
      }
      if (!group.visible) return;
      for (const b of blocks.values()) { const see = seesLand(frustum, b.i * SIZE, b.j * SIZE, SIZE, 2, b.y0, b.y1, 0.9), far = off(b, x, z) > 210 ? 1 : 0; for (const m of b.ms) { m.visible = see; m.geometry = G[m.userData.kind][far]; } }
    },
  };
}
