// The land beyond (먼 땅): the horizon, and everything on the way to it.
//
// The ground you walk on streams in only a little way round you (chunks.js), and the haze used to close just where it
// ended: whatever stood further off was not there. But this is a game about going far, and one goes far toward
// something. So the land out to three kilometres and more is laid down again, coarse, from the same function the
// ground itself is made of: the ridge on the horizon is the ridge you will stand on, that notch is a pass, that gleam
// a real sea. Nothing is painted on. The air decides how much of it you see (airlight.js): mist lies in the lowlands
// and the mountains stand out of it, one behind the other, paler and bluer.
//
//   · tiles on a fixed grid, so a far ridge never changes shape as you walk (a point is always asked at the same
//     place): 24 m between corners out to ~900 m, 64 m to ~3.4 km
//   · worked out a little at a time, nearest first (a millisecond or so a frame), and kept while they are in reach
//   · woods are lifted to the height of their crowns and mottled, seas laid flat and given the sky to mirror
//   · it steps back where the real ground stands, square by square (so where that is still being made, coming over a
//     ridge at speed, there is land and not a hole), and the coarse sheet where the finer one is
import * as THREE from 'three';
import { sample, biome, groundColor } from './world.js';
import { hash2 } from './noise.js';
import { AIR_GLSL, AIR, CLOUD_FIELD } from './airlight.js';
import { CLOUD_LOOKUP } from './cloudSea.js';
import { CHUNK } from './reach.js';
import { QUALITY } from './quality.js';

const LOW = QUALITY === 'low';
/** the two sheets: m between corners, corners to a tile's side, how far they reach (m), how much lower they lie than the ground */
export const SHEETS = [{ step: 24, n: 16, reach: LOW ? 640 : 960, sink: 0.7 }, { step: 64, n: 24, reach: LOW ? 2100 : 3500, sink: 3 }];
/** how high the crowns stand over the ground, and their colour from afar */
const WOOD = { forest: [7, 0.25, 0.37, 0.16], jungle: [9, 0.2, 0.36, 0.14], swamp: [4, 0.27, 0.31, 0.16] };

const VERT = /* glsl */ `
attribute vec4 aLand; // rgb: the ground's colour; a: 1 sea, .5 wood, 0 open
varying vec3 vW, vN; varying vec4 vL; varying float vSh;
uniform vec4 uCloudA, uCloudB; uniform sampler2D uAirNoise;
${CLOUD_FIELD}
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.);
  vW = wp.xyz; vN = normal; vL = aLand;
  vSh = 1. - uCloudA.w * smoothstep(0., .13, cloudField(wp.xz + uCloudB.xy * (uCloudB.z - wp.y)) - uCloudA.z - .02);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAG = /* glsl */ `
uniform vec4 uInner; uniform vec3 uAmb, uSunC, uLDir, fogColor, uTop, uHorizon, uDir, uSunCol, uSnow; uniform float fogNear, fogFar, uDay, uTime;
uniform sampler2D uAirNoise, tReady;
varying vec3 vW, vN; varying vec4 vL; varying float vSh;
${AIR_GLSL}
${CLOUD_LOOKUP}
float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
void main(){
  if (vW.x > uInner.x && vW.x < uInner.z && vW.z > uInner.y && vW.z < uInner.w) discard; // the finer sheet is there
  ivec2 ch = ivec2(floor(vW.xz / ${CHUNK}.));
  if (texelFetch(tReady, ch & 15, 0).r > .5 && all(lessThan(abs(vW.xz - cameraPosition.xz), vec2(${CHUNK * 7}.)))) discard; // the ground itself is
  vec3 v = vW - cameraPosition; float d = length(v); v /= d;
  vec3 n = normalize(vN), col;
  float sea = smoothstep(.75, .95, vL.a), wood = (1. - smoothstep(.2, .3, abs(vL.a - .5))) * (1. - sea);
  float fine = 1. - smoothstep(500., 1800., d);
  // crowns: lumps of light and dark a tree or so across, each lit on its sunny side
  float a = tn(vW.xz * .13), b = tn(vW.xz * .13 + uLDir.xz * .35), m = tn(vW.xz * .021);
  vec3 g = vL.rgb * mix(.88 + .24 * m, (.78 + .3 * m) * (1. + (a - b) * 1.5 * fine), wood);
  g *= 1. - (1. - tn(vW.xz * .05 + 7.)) * .14 * (1. - wood);
  // where it is steep, bare rock in its beds (the near ground does the same: terrainMaterial.js)
  float rock = smoothstep(.92, .74, n.y) * (1. - sea) * (1. - smoothstep(.72, .86, min(g.r, min(g.g, g.b)))); // (not under snow)
  g = mix(g, mix(vec3(.45, .43, .39), g, .35) * (.8 + .25 * m + .18 * sin(vW.y * .9 + a * 4.) * fine), rock);
  float nl = max(dot(n, uLDir), 0.);
  col = g * (uAmb * 1.25 + uSunC * nl * 1.35 * vSh);
  if (sea > .01) {
    // the open water: the sky low down thrown back, and the sun's road over it
    vec3 r = normalize(vec3(v.x, abs(v.y) + .03 + (tn(vW.xz * .06 + uTime * .1) - .5) * .05, v.z));
    float fres = .02 + .98 * pow(1. - clamp(-v.y, 0., 1.), 4.) * .72;
    vec4 k = cloudsAt(r);
    vec3 sky = airGlow(vec3(0.), mix(uHorizon, uTop, pow(smoothstep(-.02, .65, r.y), .75)));
    float s = max(dot(normalize(vec3(v.x, 0., v.z)), normalize(vec3(uDir.x, 0., uDir.z) + 1e-4)), 0.);
    float road = pow(s, 160.) * (.35 + tn(vW.xz * .11 + uTime * .5) * tn(vW.xz * .23 - uTime * .4) * 2.6) * smoothstep(.75, .1, uDir.y);
    vec3 w = mix(mix(vec3(.012, .035, .085), vec3(.05, .3, .36), uDay), mix(sky * (1. - k.a) + k.rgb, sky, .3), .1 + .8 * fres) + uSunCol * road * .8;
    col = mix(col, w, sea);
  }
  vec3 vv = (viewMatrix * vec4(v, 0.)).xyz;
  col += soundShell(vv * d, uPulseV, uPulseC) + soundShell(vv * d, uPulseV2, uPulseC2);
  // (its haze: the land's own near by, and with distance the sky's at the horizon)
  vec3 far = mix(fogColor, uHorizon * vec3(.9, .95, 1.), .85 * smoothstep(110., 900., d));
  col = airOver(col, normalize(vv), d, vW.y, far, fogNear, fogFar);
  gl_FragColor = vec4(col, 1.);
}`;

/** one tile of a sheet, as a generator: a few corners at a time (yields so the caller can stop between them) */
export function* tileOf(sheet, ti, tj) {
  const { step, n, sink } = sheet, N = n + 3, W = n + 1; // (a corner more all round, for the slopes at its edges)
  const x0 = ti * n * step, z0 = tj * n * step, h = new Float32Array(N * N), land = new Float32Array(W * W * 4), c = [0, 0, 0];
  let hi = -Infinity;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = x0 + (i - 1) * step, z = z0 + (j - 1) * step, s = sample(x, z), b = biome(s), wd = WOOD[b];
      const sea = s.h < 0.1 && !s.salt;
      const y = sea ? -0.4 : s.h + (wd ? wd[0] * (0.75 + 0.5 * hash2(x, z)) - sink : -sink);
      h[j * N + i] = y; if (y > hi) hi = y;
      if (i > 0 && j > 0 && i <= W && j <= W) {
        const k = ((j - 1) * W + i - 1) * 4;
        if (sea) { land[k] = 0.05; land[k + 1] = 0.3; land[k + 2] = 0.36; land[k + 3] = 1; }
        else {
          groundColor(s, x, z, c);
          for (let q = 0; q < 3; q++) land[k + q] = wd ? c[q] * 0.25 + wd[q + 1] * 0.8 : c[q] * 0.92;
          land[k + 3] = wd ? 0.5 : 0;
        }
      }
    }
    yield;
  }
  const pos = new Float32Array(W * W * 3), nrm = new Float32Array(W * W * 3);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = (j * W + i) * 3, q = (j + 1) * N + i + 1;
    pos[k] = i * step; pos[k + 1] = h[q]; pos[k + 2] = j * step;
    const nx = h[q - 1] - h[q + 1], nz = h[q - N] - h[q + N], l = Math.hypot(nx, 2 * step, nz);
    nrm[k] = nx / l; nrm[k + 1] = 2 * step / l; nrm[k + 2] = nz / l;
  }
  return { x0, z0, pos, nrm, land, hi };
}

const INDEX = new Map();
function indexOf(n) {
  if (INDEX.has(n)) return INDEX.get(n);
  const W = n + 1, a = new Uint16Array(n * n * 6); let o = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = j * W + i; a[o++] = p; a[o++] = p + W; a[o++] = p + 1; a[o++] = p + 1; a[o++] = p + W; a[o++] = p + W + 1; }
  const at = new THREE.BufferAttribute(a, 1); INDEX.set(n, at); return at;
}

export function createFarland(scene, env, world) {
  const S = env.skyUniforms;
  const group = new THREE.Group(); group.name = 'far-land'; scene.add(group);
  // which squares of real ground stand just now (chunks.js streams them), sixteen by sixteen, wrapped round
  const ready = new Uint8Array(256), tReady = new THREE.DataTexture(ready, 16, 16, THREE.RedFormat, THREE.UnsignedByteType); tReady.needsUpdate = true;
  let readySig = -1, readyT = 0;
  function markReady() {
    let sig = world.chunks.size; for (const c of world.chunks.values()) if (!c.ahead) sig = (Math.imul(sig, 31) + c.cx * 7919 + c.cz) | 0;
    if (sig === readySig) return;
    readySig = sig; ready.fill(0);
    for (const c of world.chunks.values()) if (!c.ahead) ready[(c.cz & 15) * 16 + (c.cx & 15)] = 255;
    tReady.needsUpdate = true;
  }
  const shared = {
    tReady: { value: tReady },
    uAmb: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uLDir: { value: new THREE.Vector3(0, 1, 0) },
    fogColor: { value: new THREE.Color() }, fogNear: { value: 60 }, fogFar: { value: 190 }, uSunCol: env.waterUniforms.uSunCol, uTime: S.uTime,
    uTop: S.uTop, uHorizon: S.uHorizon, uDir: S.uDir, uDay: S.uDay, uCloudMap: S.uCloudMap, ...AIR,
  };
  const sheets = SHEETS.map((sh) => {
    const inner = { value: new THREE.Vector4() };
    const mat = new THREE.ShaderMaterial({ uniforms: { ...shared, uInner: inner }, vertexShader: VERT, fragmentShader: FRAG });
    return { ...sh, size: sh.step * sh.n, inner, mat, tiles: new Map(), at: null };
  });
  let job = null, want = [], budget = 1.1, on = true;

  function plan(px, pz) {
    want = [];
    for (const sh of sheets) {
      const T = sh.size, ci = Math.floor(px / T), cj = Math.floor(pz / T), r = Math.ceil(sh.reach / T);
      const near = (i, j) => Math.hypot(Math.max(0, i * T - px, px - (i + 1) * T), Math.max(0, j * T - pz, pz - (j + 1) * T)); // m to the tile's nearest edge
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const ti = ci + i, tj = cj + j, d = near(ti, tj);
        if (d < sh.reach && !sh.tiles.has(ti + ',' + tj)) want.push({ sh, ti, tj, d: d + (sh === sheets[0] ? 0 : 200) });
      }
      for (const [key, t] of sh.tiles) if (near(t.ti, t.tj) > sh.reach + T * 0.75) { group.remove(t.mesh); t.mesh.geometry.dispose(); sh.tiles.delete(key); }
    }
    want.sort((a, b) => b.d - a.d); // (taken from the end: the nearest first)
  }
  function finish(q, r) {
    const { sh, ti, tj } = q, key = ti + ',' + tj;
    if (sh.tiles.has(key)) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(r.nrm, 3)); geo.setAttribute('aLand', new THREE.BufferAttribute(r.land, 4));
    geo.setIndex(indexOf(sh.n));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(sh.size / 2, r.hi / 2, sh.size / 2), sh.size * 0.72 + Math.max(0, r.hi));
    const mesh = new THREE.Mesh(geo, sh.mat);
    mesh.position.set(r.x0, 0, r.z0); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.renderOrder = 850; // (after the near world: most of it is hidden behind that)
    group.add(mesh); sh.tiles.set(key, { ti, tj, mesh });
  }
  /** is every tile the finer sheet wants within r metres there? (the coarse one only steps back once it is) */
  function covered(px, pz, r) {
    const sh = sheets[0], T = sh.size;
    for (let j = Math.floor((pz - r) / T); j <= Math.floor((pz + r) / T); j++) for (let i = Math.floor((px - r) / T); i <= Math.floor((px + r) / T); i++) if (!sh.tiles.has(i + ',' + j)) return false;
    return true;
  }
  let planAt = null;
  return {
    group,
    /** testing aid: tiles laid, tiles still to come */
    get state() { return { near: sheets[0].tiles.size, far: sheets[1].tiles.size, waiting: want.length + (job ? 1 : 0) }; },
    setOn(v) { on = v; group.visible = v; },
    /** call every frame, after the sky is set. L: env.light; ms: how long it may work on new tiles this frame */
    update(px, pz, L, ms = budget) {
      if (!on) return;
      if (!planAt || Math.hypot(px - planAt[0], pz - planAt[1]) > 90) { planAt = [px, pz]; plan(px, pz); }
      const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        if (!job) { const q = want.pop(); if (!q) break; job = { q, it: tileOf(q.sh, q.ti, q.tj) }; }
        const r = job.it.next();
        if (r.done) { finish(job.q, r.value); job = null; }
      }
      const f = scene.fog;
      if (f) { shared.fogColor.value.copy(f.color); shared.fogNear.value = f.near; shared.fogFar.value = f.far; }
      shared.uAmb.value.copy(L.amb); shared.uSunC.value.copy(L.sun); shared.uLDir.value.copy(S.uDir.value);
      if (world && (readyT ^= 1)) markReady();
      // the coarse sheet steps back where the finer one is, once it is all there
      const r = sheets[0].reach * 0.86;
      if (covered(px, pz, r)) sheets[1].inner.value.set(px - r, pz - r, px + r, pz + r); else sheets[1].inner.value.set(0, 0, 0, 0);
    },
  };
}
