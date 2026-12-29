// The rolled land's wood (단풍 숲), three ways by how far off a tree stands:
//   close by      the game's own autumn trees (assets/models/autumn.glb: maples, ginkgos; the avenue's metasequoias)
//   further       a crown heaped of lumps, solid, wearing the picture of fallen leaves for its foliage: nothing see-through
//                 to draw over and over
//   further yet   a simpler one; and past WOOD_OUT the ground itself (groundView.js), with these crowns seen from above on it
// Which trees are drawn is chosen anew when one has gone a few metres or turned a little, from the tiles in view.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { foliage, vegShader } from '../vegetation.js';
import { leafCluster, natureTextures } from '../textures.js';
import { windTime } from '../wind.js';
import { bends, rolled, BEND, BEND_GLSL } from './bend.js';
import { hash2 } from '../noise.js';
import { drawn, woodAt, paleAt, avenueAt, pathAt, lakeAt, around, treesIn, TREE, TILE, C, Z0, KINDS, PATTERN, near as nearU } from './land.js';
import { GU, WOOD_IN, WOOD_OUT, CROWN_TONE } from './groundView.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const REAL = touch ? 54 : 72, EASE = 9, MID = touch ? 132 : 180, SHADE = touch ? 44 : 60, SLIM = 0.72; // m: real trees within REAL; the lumpier crowns to MID
const TINT = [new THREE.Color(0.8, 0.86, 0.9), new THREE.Color(0.62, 0.7, 0.8), new THREE.Color(0.86, 1.05, 0.95), new THREE.Color(0.8, 1.25, 1.1), new THREE.Color(0.7, 0.78, 0.8)];

/** straw leaning in the wind, lit the same from both sides */
function swaying(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  { vec3 ip = instanceMatrix[3].xyz; float hy = max(transformed.y, 0.), wv = sin(uTime * 1.7 + ip.x * .18 + ip.z * .11) * .6 + sin(uTime * 2.9 + ip.x * .5 - ip.z * .3) * .25; transformed.xz += vec2(.8, .6) * (wv * .35 + .2) * hy * hy * .3; }
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;\n#endif').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vec3(.86, .74, .62);');
  };
  mat.customProgramCacheKey = () => 'roll:straw'; return mat;
}
/** a crown of lumps: detail 1 for the near ones; its foot at 0, about 8 m high at size 1. aAo: how much light gets in there */
function crown(seed, lumps, detail) {
  let s = seed; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, balls = [[0, 5.0, 0, 3.0]];
  for (let k = 0; k < lumps; k++) { const a = k * 2.39996 + rnd() * 0.6, up = 1 - (k + 0.5) / lumps * 1.35, r = Math.sqrt(Math.max(0, 1 - up * up)), q = (lumps > 12 ? 1.0 : 1.35) + rnd() * 0.7; balls.push([Math.cos(a) * r * 2.75, 4.9 + up * 2.35, Math.sin(a) * r * 2.75, q]); }
  const pos = [], nor = [], ao = [], ix = [];
  for (const [bx, by, bz, r] of balls) {
    
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, b = new Map(), n = pos.length / 3; let c = 0; const at = [];
    for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); if (!b.has(k)) { b.set(k, n + c++); const j = 1 + (rnd() - 0.5) * 0.7, x = p.getX(i), y = p.getY(i), z = p.getZ(i); const X = bx + x * r * j, Y = by + y * r * j * 0.92, Z = bz + z * r * j; pos.push(X, Y, Z);
      const ox = X, oy = (Y - 4.4) * 1.05, oz = Z, l = Math.hypot(ox, oy, oz) || 1, m = Math.hypot(x * 0.62 + (ox / l) * 0.5, y * 0.62 + (oy / l) * 0.5, z * 0.62 + (oz / l) * 0.5) || 1; nor.push((x * 0.62 + (ox / l) * 0.5) / m, (y * 0.62 + (oy / l) * 0.5) / m, (z * 0.62 + (oz / l) * 0.5) / m);
      ao.push(Math.min(1, Math.max(0.12, 0.16 + 0.24 * Math.max(0, (Y - 2) / 5) + 0.6 * Math.max(0, Math.min(1, (l - 2.1) / 1.9)) * (0.45 + 0.55 * Math.max(0, (Y - 1.8) / 5.4))))); } at.push(b.get(k)); }
    for (let i = 0; i < at.length; i += 3) { const y = Math.max(pos[at[i] * 3 + 1], pos[at[i + 1] * 3 + 1], pos[at[i + 2] * 3 + 1]); if (y > 2.6) ix.push(at[i], at[i + 1], at[i + 2]); }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aAo', new THREE.Float32BufferAttribute(ao, 1)); g.setIndex(ix);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g;
}
/** what the crowns wear. cut: ragged at their rims (the nearer ones) */
function crownMaterial(cut, lo, hi) {
  const mat = new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: windTime, uLitter: GU.uLitter, uLitterN: GU.uLitterN, uAirNoise: GU.uAirNoise, uAt: GU.uAt });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aAt, aHow; attribute float aAo; varying float vAo, vTone, vSeen; varying vec3 vCP, vCN, vSpot; uniform float uTime; uniform vec2 uAt;
#define BEND_AT aAt.x`)
      .replace('#include <beginnormal_vertex>', 'float yc = cos(aHow.x), ys = sin(aHow.x); vec3 objectNormal = vec3(normal.x * yc + normal.z * ys, normal.y, normal.z * yc - normal.x * ys);')
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * yc + position.z * ys, position.y * aHow.w, position.z * yc - position.x * ys) * aAt.w;
  { vec2 sway = vec2(sin(uTime * 1.1 + aAt.x * .13 + aAt.z * .07), cos(uTime * .9 + aAt.x * .05 - aAt.z * .11)); transformed.xz += sway * transformed.y * transformed.y * .0026; }
  vCP = transformed / 2.3 + aHow.x; vCN = objectNormal; transformed += aAt.xyz; vAo = aAo; vTone = aHow.z; vSpot = aAt.xyz;
  { float d = distance(aAt.xz, uAt); vSeen = step(${lo.toFixed(1)}${cut ? ` * (aHow.y > 2.5 ? ${SLIM.toFixed(2)} : 1.)` : ''}, d) * (1. - smoothstep(${(hi - EASE * (cut ? 1 : 4)).toFixed(1)}, ${hi.toFixed(1)}, d)); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vAo, vTone, vSeen; varying vec3 vCP, vCN, vSpot; uniform sampler2D uLitter, uLitterN, uAirNoise;
float cN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
${CROWN_TONE}`)
      .replace('#include <color_fragment>', `
  if (vSeen < .999) { float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (n > vSeen) discard; }
  { vec3 w = abs(vCN); w /= w.x + w.y + w.z; vec3 l = texture2D(uLitter, vCP.zy).rgb * w.x + texture2D(uLitter, vCP.xz).rgb * w.y + texture2D(uLitter, vCP.xy).rgb * w.z;
    float g = dot(l, vec3(.42, .42, .16)) * 3.3; ${cut ? 'float rim = abs(dot(normalize(vNormal), normalize(vViewPosition))); if (g * .55 + rim * 2.2 < .95) discard;' : ''}
    diffuseColor.rgb = crownTone(vTone, cN(vSpot.xz * .013 + 7.), cN(vSpot.xz * .031)) * mix(vec3(1.), l / vec3(.41, .235, .13), .45) * (.12 + 1.02 * g) * vAo * .8; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec2 b = (texture2D(uLitterN, vCP.xz + vCP.y * .7).rg - .5) * 1.7; normal = normalize(normal + vec3(b, 0.)); }`);
  };
  mat.customProgramCacheKey = () => 'roll:crown' + (cut ? 1 : 0) + lo + ',' + hi;
  return bends(mat);
}

export function createTrees(scene, renderer) {
  const group = new THREE.Group(); group.name = 'roll-trees'; scene.add(group);
  /* ---------- further off ---------- */
  const far = [
    { cap: touch ? 1500 : 2200, geo: crown(11, 14, 0), mat: crownMaterial(true, REAL - EASE, MID) },
    { cap: 6000, geo: crown(5, 5, 0), mat: crownMaterial(false, MID - EASE, WOOD_OUT) },
  ].map((q) => {
    q.at = new Float32Array(q.cap * 4); q.how = new Float32Array(q.cap * 4); q.n = 0;
    for (const [k, a] of [['aAt', q.at], ['aHow', q.how]]) { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); q.geo.setAttribute(k, b); }
    q.geo.instanceCount = 0; q.mesh = new THREE.Mesh(q.geo, q.mat); q.mesh.frustumCulled = false; q.mesh.matrixAutoUpdate = false; group.add(q.mesh); return q;
  });
  /* ---------- close by ---------- */
  const leaf = bends(foliage(leafCluster({ id: 41, count: 300, len: [12, 19], width: 0.42, hue: [30, 44], sat: [18, 30], light: [56, 78], twig: 2 }), { snow: 0 }));
  const seq = bends(foliage(leafCluster({ id: 43, count: 1500, len: [8, 13], width: 0.24, hue: [24, 36], sat: [8, 18], light: [62, 84], twig: 1.6 }), { snow: 0 }));
  const T = natureTextures(), bark = bends(vegShader(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: T.barkBrown, bumpMap: T.barkBrown, bumpScale: 3 }), { bark: 1 }));
  const plainDepth = bends(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
  for (const m of [leaf, seq]) bends(m.userData.depth);
  const real = KINDS.map((_, k) => ({ cap: k > 2 ? 190 : 170, ims: [], n: 0, shade: 0, list: [], fade: new Float32Array(200) })); let fetching = false, loaded = false;
  // straw and heaps of leaves about one's feet, on a grid that slides along
  const straw = bends(swaying(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))), heap = bends(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const low = { grassA: { cap: 420, mat: straw }, grassB: { cap: 90, mat: straw }, leafpileA: { cap: 26, mat: heap } }; let lowAt = '';
  function choose2(x, z) {
    const G = 1.5, N = touch ? 24 : 30, ci = Math.floor(x / G), cj = Math.floor(z / G), key = ci + ',' + cj; if (key === lowAt || !loaded) return; lowAt = key; for (const k in low) low[k].n = 0;
    const reach = (N / 2) * G;
    for (let j = -N / 2; j < N / 2; j++) for (let i = -N / 2; i < N / 2; i++) {
      const a = ci + i, b = cj + j, wa = Math.round(((a * G) - Math.floor((a * G) / C) * C) / G), h0 = hash2(wa * 7 + 3, b * 11 - 5), h1 = hash2(wa * 13 - 1, b * 3 + 17), h2 = hash2(wa + 51, b - 29), u = (a + h1) * G, w = (b + h2) * G, d = Math.hypot(u - x, w - z); if ((d - reach * 0.6) / (reach * 0.4) > h1) continue;
      const av = avenueAt(u, w), pale = paleAt(u, w), drift = around(u, w, 24, 31) * 0.6 + around(u, w, 12, 32) * 0.5, much = Math.max(av * 0.8, pale * (drift > 0.12 ? 0.75 : drift > -0.1 ? 0.16 : 0.03), 0.07); if (h0 > much || pathAt(u, w) > 0.15 || lakeAt(u, w) > -0.06) continue;
      const kind = h0 < 0.012 ? 'leafpileA' : h2 > 0.86 ? 'grassB' : 'grassA', q = low[kind]; if (!q.im || q.n >= q.cap) continue; const s = (0.75 + h2 * 0.65) * (kind === 'leafpileA' ? 1.2 : 1);
      m4.compose(v.set(u, drawn(u, w) - 0.03, w), q4.setFromAxisAngle(up, h1 * 6.283), sc.set(s, s, s)).toArray(q.im.instanceMatrix.array, q.n++ * 16);
    }
    for (const k in low) { const q = low[k]; if (q.im) { q.im.count = q.n; q.im.instanceMatrix.needsUpdate = true; } }
  }
  function fetch() {
    if (fetching) return; fetching = true;
    new GLTFLoader().load('assets/models/autumn.glb', (gltf) => {
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return; const [kind, part] = o.name.split('_'), k = KINDS.indexOf(kind);
        if (low[o.name]) { const q = low[o.name], im = (q.im = new THREE.InstancedMesh(o.geometry.clone().applyMatrix4(o.matrixWorld), q.mat, q.cap)); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.matrixAutoUpdate = false; im.receiveShadow = true; im.name = 'roll-' + o.name; group.add(im); }
        if (k < 0) return;
        const g = o.geometry.clone().applyMatrix4(o.matrixWorld), q = real[k]; g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(q.cap).fill(1), 1)); g.attributes.aFade.setUsage(THREE.DynamicDrawUsage);
        const im = new THREE.InstancedMesh(g, part === 'trunk' ? bark : k > 2 ? seq : leaf, q.cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.matrixAutoUpdate = false; im.castShadow = im.receiveShadow = true;
        im.customDepthMaterial = part === 'trunk' ? plainDepth : im.material.userData.depth; if (part !== 'trunk') im.setColorAt(0, TINT[0]);
        im.onBeforeShadow = () => { im.count = q.shade; }; im.onAfterShadow = () => { im.count = q.n; };
        q.ims.push(im); group.add(im);
      });
      loaded = true; at.x = 1e9;
    }, undefined, () => { fetching = false; });
  }

  /* ---------- the crowns from above, for the ground far off ---------- */
  function picture() {
    const N = 1024, rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; rt.texture.anisotropy = touch ? 2 : 4;
    const list = []; for (const t of PATTERN) if (t.keep < 1) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const x = t.x + a * TILE, z = t.z + b * TILE; if (x > -9 && x < TILE + 9 && z > -9 && z < TILE + 9) list.push([x, z, t.s, t.yaw, t.tone]); }
    const g = crown(11, 11, 2), A = new Float32Array(list.length * 4), B = new Float32Array(list.length * 4); list.forEach(([x, z, s, y, t], i) => { A.set([x, 0, z, s], i * 4); B.set([y, 0, t, 1], i * 4); });
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aHow', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = list.length;
    const m = new THREE.ShaderMaterial({ uniforms: { uLitter: GU.uLitter }, blending: THREE.NoBlending, side: THREE.DoubleSide, vertexShader: `attribute vec4 aAt, aHow; attribute float aAo; varying vec3 vN, vP; varying float vAo, vT;
      void main(){ float c = cos(aHow.x), s = sin(aHow.x); vec3 p = vec3(position.x * c + position.z * s, position.y, position.z * c - position.x * s) * aAt.w; vN = vec3(normal.x * c + normal.z * s, normal.y, normal.z * c - normal.x * s); vP = p / 3.1 + aHow.x; vAo = aAo; vT = aHow.z; p += aAt.xyz; gl_Position = vec4(p.x / ${(TILE / 2).toFixed(1)} - 1., p.z / ${(TILE / 2).toFixed(1)} - 1., 1. - p.y / 8., 1.); }`,
      fragmentShader: `varying vec3 vN, vP; varying float vAo, vT; uniform sampler2D uLitter; void main(){ vec3 l = texture2D(uLitter, vP.xz).rgb; float g = dot(l, vec3(.42, .42, .16)) * 3.3; vec3 n = normalize(vN + vec3(g - .8, 0., .8 - g) * .25); gl_FragColor = vec4(n.x * .5 + .5, n.z * .5 + .5, clamp((vAo * .8 + .2) * (.45 + .6 * g), .2, 1.), vT); }` });
    const sc = new THREE.Scene(), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; sc.add(mesh); const was = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(cc);
    renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color(0.5, 0.5, 0), 0.5); renderer.clear(); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(was); renderer.setClearColor(cc, ca);
    g.dispose(); m.dispose(); GU.uCrowns.value = rt.texture; return rt;
  }

  /* ---------- which are drawn ---------- */
  const at = { x: 1e9, z: 0, fx: 0, fy: 0, fz: 0, k: -1 }, F = new THREE.Frustum(), M = new THREE.Matrix4(), S = new THREE.Sphere(new THREE.Vector3(), 78), dir = new THREE.Vector3(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), m4 = new THREE.Matrix4(), wide = new THREE.PerspectiveCamera();
  const solids = [];
  /** the crowns the eye would look through from right by it stand thin */
  function seeThrough(x, z, camera) {
    if (!loaded) return; const e = camera.position, me = v.set(x, 0, z);
    for (const r of real) {
      if (!r.n || !r.ims.length) continue; const m = r.ims[0].instanceMatrix.array; let any = false;
      for (let i = 0; i < r.n; i++) {
        const tx = m[i * 16 + 12], tz = m[i * 16 + 14], dx = tx - e.x, dz = tz - e.z; let want = r.fade[i]; if (dx * dx + dz * dz < 400) { const lx = me.x - e.x, lz = me.z - e.z, l2 = lx * lx + lz * lz || 1, t = Math.max(0, Math.min(1, (dx * lx + dz * lz) / l2)), d = Math.hypot(dx - lx * t, dz - lz * t); if (d < 2.6 && t < 0.93) want = 0.2; }
        const was = r.ims[0].geometry.attributes.aFade.array[i]; if (Math.abs(was - want) > 0.01) { const f = was + (want - was) * 0.2; for (const im of r.ims) im.geometry.attributes.aFade.array[i] = f; any = true; }
      }
      if (any) for (const im of r.ims) im.geometry.attributes.aFade.needsUpdate = true;
    }
  }
  function choose(x, z, camera) {
    // (a view a little wider than the one there is, so a turn of the head finds them there)
    wide.fov = Math.min(150, camera.fov / (camera.zoom || 1) + 26); wide.aspect = camera.aspect * 1.18; wide.near = 0.1; wide.far = 3000; wide.updateProjectionMatrix(); F.setFromProjectionMatrix(M.multiplyMatrices(wide.projectionMatrix, camera.matrixWorldInverse));
    for (const q of far) q.n = 0; for (const q of real) q.list.length = 0; solids.length = 0;
    const reach = WOOD_OUT, i0 = Math.floor((x - reach) / TILE), i1 = Math.floor((x + reach) / TILE), j0 = Math.floor((z - Z0 - reach) / TILE), j1 = Math.floor((z - Z0 + reach) / TILE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cx = (i + 0.5) * TILE, cz = Z0 + (j + 0.5) * TILE, dx = Math.max(0, Math.abs(cx - x) - TILE / 2), dz = Math.max(0, Math.abs(cz - z) - TILE / 2), d0 = Math.hypot(dx, dz); if (d0 > reach) continue;
      rolled(cx, 12, cz, S.center); if (d0 > 30 && !F.intersectsSphere(S)) continue;
      const l = treesIn(i, j), off = Math.floor(i / (C / TILE)) * C;
      for (let k = 0; k < l.length; k += TREE) {
        const u = l[k] + off, w = l[k + 2], d = Math.hypot(u - x, w - z); if (d > reach) continue;
        const kind = l[k + 5];
        const own = kind > 2 ? SLIM : 1; if (d < REAL * own && loaded) {
          real[kind].list.push([d, u, l, k]);
          if (d < 24) solids.push(u, w, l[k + 3] * [0.42, 0.4, 0.34, 0.52, 0.47][kind], l[k + 1]);
        }
        for (const q of far) { // (each shader lets a tree fade in and out by itself, by how far off it is)
          if (d < q.lo * (q === far[0] ? own : 1) || d > q.hi || q.n >= q.cap) continue; const o = q.n++ * 4; q.at[o] = u; q.at[o + 1] = l[k + 1]; q.at[o + 2] = w; q.at[o + 3] = l[k + 3] * (kind > 2 ? 0.8 : 1); q.how[o] = l[k + 4]; q.how[o + 1] = kind; q.how[o + 2] = l[k + 6]; q.how[o + 3] = l[k + 7] * (kind > 2 ? 2 : kind === 2 ? 1.2 : 1);
        }
      }
    }
    // (the nearest first: only those near enough to throw a shadow into its box are drawn into it, onBeforeShadow below)
    for (const r of real) {
      r.list.sort((a, b) => a[0] - b[0]); r.n = Math.min(r.cap, r.list.length); r.shade = 0;
      for (let i = 0; i < r.n; i++) {
        const [d, u, l, k] = r.list[i], R0 = REAL * (l[k + 5] > 2 ? SLIM : 1), fade = 1 - Math.min(1, Math.max(0, (d - (R0 - EASE)) / EASE)); if (d < SHADE) r.shade = i + 1; r.fade[i] = fade;
        m4.compose(v.set(u, l[k + 1], l[k + 2]), q4.setFromAxisAngle(up, l[k + 4]), sc.set(l[k + 3], l[k + 3] * l[k + 7], l[k + 3]));
        for (const im of r.ims) { m4.toArray(im.instanceMatrix.array, i * 16); im.geometry.attributes.aFade.array[i] = fade; if (im.instanceColor) { const a = TINT[Math.floor(l[k + 6] * 4.99)]; im.instanceColor.array.set([a.r, a.g, a.b], i * 3); } }
      }
    }
    for (const q of far) { q.geo.instanceCount = q.n; for (const [k, n] of [['aAt', 4], ['aHow', 4]]) { const b = q.geo.attributes[k]; b.clearUpdateRanges(); b.addUpdateRange(0, q.n * n); b.needsUpdate = true; } }
    for (const r of real) for (const im of r.ims) { im.count = r.n; im.instanceMatrix.needsUpdate = true; im.geometry.attributes.aFade.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
  far[0].lo = REAL - EASE - 5; far[0].hi = MID + 5; far[1].lo = MID - EASE - 5; far[1].hi = WOOD_OUT;
  return {
    group, fetch, picture, solids, far, real,
    get ready() { return loaded; },
    /** (moved a whole way round: choose anew) */
    again() { at.x = 1e9; },
    update(x, z, camera) {
      seeThrough(x, z, camera); choose2(x, z); camera.getWorldDirection(dir); const k = BEND.uBend.value.y;
      if (Math.hypot(x - at.x, z - at.z) < 4 && dir.x * at.fx + dir.y * at.fy + dir.z * at.fz > 0.985 && Math.abs(k - at.k) < 1e-4) return false;
      at.x = x; at.z = z; at.fx = dir.x; at.fy = dir.y; at.fz = dir.z; at.k = k; choose(x, z, camera); return true;
    },
  };
}
