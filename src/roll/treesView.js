// The rolled land's wood (단풍 숲), three ways by how far off a tree stands:
//   close by      the game's own autumn trees (assets/models/autumn.glb: maples, ginkgos; the avenue's metasequoias)
//   further       a stand-in made from the same tree (standIn.js): its own outline, trunk and colour, solid, wearing the picture
//                 of fallen leaves for its foliage: nothing see-through to draw over and over
//   further yet   a simpler one; and past WOOD_OUT the ground itself (groundView.js), with crowns seen from above on it
// A stand-in is all there before the tree itself begins to go, and the other way about: neither is ever missing.
// Which trees are drawn is chosen anew when one has gone a few metres or turned a little, from the tiles in view.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { foliage, vegShader } from '../vegetation.js';
import { leafCluster, natureTextures } from '../textures.js';
import { windTime } from '../wind.js';
import { bends, rolled, BEND, BEND_GLSL } from './bend.js';
import { standIn, lighter, toneOf } from './standIn.js';
import { hash2 } from '../noise.js';
import { drawn, paleAt, avenueAt, lakeAt, around, treesIn, decor, TREE, TILE, C, Z0, KINDS, PATTERN, near as nearU } from './land.js';
import { GU, WOOD_OUT } from './groundView.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const REAL = touch ? 54 : 72, EASE = 10, MID = touch ? 132 : 180, SHADE = touch ? 44 : 60, FULL = 26; // m: real trees within REAL; the finer stand-ins to MID; whole trunks within FULL
/** (looked at from outside: how far off the real ones go, and the finer stand-ins) */
export const LOD = { uLod: { value: new THREE.Vector2(REAL, MID) } };
const GINKGO = [[1.02, 1.2, 0.8], [1.1, 0.95, 0.8]]; // its leaves are yellower than a maple's, whose stand-ins' look it shares; and further off their shape and paint too
const LEAF = [[1.62, 5.3, 10.5], [1.55, 4.5, 9.4], [1.3, 1.95, 4.6], [1.5, 3.7, 8.6], [1.36, 3.0, 7.6]]; // what a tree's colour (standIn.js toneOf) is multiplied by for its real leaves, by kind: their own picture and paint taken out
const LOOK = [[1.42, 1.29, 0.77, 0.3], [1.85, 1.85, 1.6, 0.3]]; // how a stand-in's colour is brought to its tree's: broad, slim; w: how dark it is between the leaves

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
function crownMaterial(cut, leaf, look, airy) {
  const mat = new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: windTime, uLitter: GU.uLitter, uLitterN: GU.uLitterN, uAt: GU.uAt, uLod: LOD.uLod, uLeaf: { value: leaf }, uLook: { value: new THREE.Vector4(...look) }, uAiry: { value: airy } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aAt; attribute vec2 aHow; attribute vec3 aCol, aPaint; attribute float aAo; varying float vAo, vSeen; varying vec3 vCP, vCN, vCol; uniform float uTime; uniform vec2 uAt, uLod;
#define BEND_AT aAt.x`)
      .replace('#include <beginnormal_vertex>', 'float yc = cos(aHow.x), ys = sin(aHow.x); vec3 objectNormal = vec3(normal.x * yc + normal.z * ys, normal.y, normal.z * yc - normal.x * ys);')
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * yc + position.z * ys, position.y * aHow.y, position.z * yc - position.x * ys) * aAt.w;
  { vec2 sway = vec2(sin(uTime * 1.1 + aAt.x * .13 + aAt.z * .07), cos(uTime * .9 + aAt.x * .05 - aAt.z * .11)); transformed.xz += sway * transformed.y * transformed.y * .0026; }
  vCP = transformed / 2.3 + aHow.x; vCN = objectNormal; transformed += aAt.xyz; vAo = aAo; vCol = aCol * aPaint * 2.;
  { float d = distance(aAt.xz, uAt); vSeen = ${cut ? `smoothstep(uLod.x - ${(EASE * 2.2).toFixed(1)}, uLod.x - ${EASE.toFixed(1)}, d) * (1. - smoothstep(uLod.y - ${EASE.toFixed(1)}, uLod.y, d))` : `smoothstep(uLod.y - ${(EASE * 2.2).toFixed(1)}, uLod.y - ${EASE.toFixed(1)}, d) * (1. - smoothstep(${(WOOD_OUT - EASE * 4).toFixed(1)}, ${WOOD_OUT.toFixed(1)}, d))`}; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vAo, vSeen; varying vec3 vCP, vCN, vCol; uniform sampler2D uLitter, uLitterN, uLeaf; uniform vec4 uLook; uniform float uAiry;`)
      .replace('#include <color_fragment>', `
  if (vSeen < .999) { float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (n > vSeen) discard; }
  { vec3 w = abs(vCN); vec3 l = texture2D(uLitter, vCP.xz + vCP.y * .7).rgb; w.x += (l.g - .25) * .5; vec2 q = w.y > max(w.x, w.z) ? vCP.xz : w.x > w.z ? vCP.zy : vCP.xy; float g = dot(l, vec3(.42, .42, .16)) * 3.3;
    if (vAo < 0.) diffuseColor.rgb = mix(vec3(.3, .21, .15), vec3(.13, .2, .06), smoothstep(.6, 1.5, g) * .6) * (.5 + .5 * g) * -vAo;
    else { // (the real leaves' own picture over it, twice, so that it has the same tufts and the same dark between them)
      vec4 a = texture2D(uLeaf, q * 1.15 + .13), b = texture2D(uLeaf, q * 1.15 + .63); float k = max(a.a, b.a * .8);
      ${cut ? 'float rim = abs(dot(normalize(vNormal), normalize(vViewPosition))); if (k * .75 + min(rim * 2.4, uAiry) < 1.) discard;' : ''}
      diffuseColor.rgb = vCol * uLook.rgb * mix(uLook.w, ${cut ? '1.' : '1.2'}, k) * (.86 + .16 * g) * vAo; } }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if (vAo > 0.) totalEmissiveRadiance += diffuseColor.rgb * vec3(.42, .34, .24); // (leaves are thin: light comes through them on the far side too)')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec2 b = (texture2D(uLitterN, (abs(vCN.x) > abs(vCN.z) ? vCP.zy : vCP.xy) * .6).rg - .5) * 1.5; normal = normalize(normal + vec3(b, 0.)); }`);
  };
  mat.customProgramCacheKey = () => 'roll:crown' + (cut ? 1 : 0);
  return bends(mat);
}

export function createTrees(scene, renderer) {
  const group = new THREE.Group(); group.name = 'roll-trees'; scene.add(group);
  /* ---------- further off ---------- */
  // (which kinds share one: far off a maple is a maple. Their shapes are made once the trees themselves are here)
  const far = [
    { of: [0], cap: touch ? 700 : 1100 }, { of: [1], cap: touch ? 700 : 1100 }, { of: [2], cap: touch ? 220 : 320 }, { of: [3], cap: 320 }, { of: [4], cap: 180 },
    { of: [0, 1, 2], cap: 6000, plain: true }, { of: [3, 4], cap: 460, plain: true },
  ].map((q) => { q.at = new Float32Array(q.cap * 4); q.how = new Float32Array(q.cap * 2); q.col = new Float32Array(q.cap * 3); q.n = 0; q.geo = null; return q; });
  const finer = [], plainer = []; for (const q of far) for (const k of q.of) (q.plain ? plainer : finer)[k] = q;
  function standIns(parts) {
    for (const q of far) {
      const k = q.of[0]; q.geo = q.plain ? standIn(parts[k].crown, parts[k].trunk, k > 2 ? 7 : 5, 7, 5 + k) : standIn(parts[k].crown, parts[k].trunk, k > 2 ? 12 : 8, k > 2 ? 9 : 12, 11 + k);
      for (const [n, a, w] of [['aAt', q.at, 4], ['aHow', q.how, 2], ['aCol', q.col, 3]]) { const b = new THREE.InstancedBufferAttribute(a, w); b.setUsage(THREE.DynamicDrawUsage); q.geo.setAttribute(n, b); }
      q.geo.instanceCount = 0; q.mesh = new THREE.Mesh(q.geo, mats[(q.of[0] > 2 ? 2 : 0) + (q.plain ? 1 : 0)]); q.mesh.frustumCulled = false; q.mesh.matrixAutoUpdate = false; group.add(q.mesh);
    }
  }
  /** the colours of a tile's trees, three numbers each, worked out once */
  const colours = new WeakMap(); function coloursOf(l) { let c = colours.get(l); if (!c) { c = new Float32Array((l.length / TREE) * 3); for (let k = 0, n = 0; k < l.length; k += TREE, n += 3) c.set(toneOf(l[k + 6], l[k], l[k + 2], l[k + 5]), n); colours.set(l, c); } return c; }
  /* ---------- close by ---------- */
  const leaf = bends(foliage(leafCluster({ id: 41, count: 300, len: [12, 19], width: 0.42, hue: [30, 44], sat: [18, 30], light: [56, 78], twig: 2 }), { snow: 0 }));
  const seq = bends(foliage(leafCluster({ id: 43, count: 1500, len: [8, 13], width: 0.24, hue: [24, 36], sat: [8, 18], light: [62, 84], twig: 1.6 }), { snow: 0 }));
  const T = natureTextures(), bark = bends(vegShader(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: T.barkBrown, bumpMap: T.barkBrown, bumpScale: 3 }), { bark: 1 }));
  const plainDepth = bends(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
  for (const m of [leaf, seq]) bends(m.userData.depth);
  const mats = [leaf, seq].flatMap((m, i) => { m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; return [true, false].map((cut) => crownMaterial(cut, m.map, LOOK[i], i ? 1.2 : 0.87)); });
  const real = KINDS.map((_, k) => ({ cap: k > 2 ? 190 : 170, ims: [], n: 0, full: 0, shade: 0, list: [], fade: new Float32Array(200) })); let fetching = false, loaded = false;
  // straw and heaps of leaves about one's feet, on a grid that slides along
  const straw = bends(swaying(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))), heap = bends(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const low = { grassA: { cap: 420, mat: straw }, grassB: { cap: 90, mat: straw }, leafpileA: { cap: 26, mat: heap } }; let lowAt = '';
  function choose2(x, z) {
    const G = 1.5, N = touch ? 24 : 30, ci = Math.floor(x / G), cj = Math.floor(z / G), key = ci + ',' + cj; if (key === lowAt || !loaded) return; lowAt = key; for (const k in low) low[k].n = 0;
    const reach = (N / 2) * G;
    for (let j = -N / 2; j < N / 2; j++) for (let i = -N / 2; i < N / 2; i++) {
      const a = ci + i, b = cj + j, wa = Math.round(((a * G) - Math.floor((a * G) / C) * C) / G), h0 = hash2(wa * 7 + 3, b * 11 - 5), h1 = hash2(wa * 13 - 1, b * 3 + 17), h2 = hash2(wa + 51, b - 29), u = (a + h1) * G, w = (b + h2) * G, d = Math.hypot(u - x, w - z); if ((d - reach * 0.6) / (reach * 0.4) > h1) continue;
      if (avenueAt(u, w) > 0.05) continue; const pale = paleAt(u, w), drift = around(u, w, 24, 31) * 0.6 + around(u, w, 12, 32) * 0.5, much = Math.max(pale * (drift > 0.12 ? 0.75 : drift > -0.1 ? 0.16 : 0.03), 0.07); if (h0 > much || lakeAt(u, w) > -0.06) continue;
      const kind = h0 < 0.012 ? 'leafpileA' : h2 > 0.86 ? 'grassB' : 'grassA', q = low[kind]; if (!q.im || q.n >= q.cap) continue; const s = (0.75 + h2 * 0.65) * (kind === 'leafpileA' ? 1.2 : 1);
      m4.compose(v.set(u, drawn(u, w) - 0.03, w), q4.setFromAxisAngle(up, h1 * 6.283), sc.set(s, s, s)).toArray(q.im.instanceMatrix.array, q.n++ * 16);
    }
    for (const k in low) { const q = low[k]; if (q.im) { q.im.count = q.n; q.im.instanceMatrix.needsUpdate = true; } }
  }
  // the road's benches and lamp posts, as they stand along the avenue at home
  const posts = {}, postMat = bends(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x1c1712 })), glowMat = bends(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  function setPosts(x) {
    for (const k in posts) posts[k].count = 0;
    for (const t of decor()) { const u = x + nearU(t.u - x), d = Math.abs(u - x); if (d > 190) continue; const y = drawn(u, t.z) - 0.03; m4.compose(v.set(u, y, t.z), q4.setFromAxisAngle(up, t.yaw), sc.set(1, 1, 1)); for (const k in posts) if (k.startsWith(t.kind)) posts[k].setMatrixAt(posts[k].count++, m4); if (d < 24) solids.push(u, t.z, t.kind === 'bench' ? 0.6 : 0.15, y); }
    for (const k in posts) posts[k].instanceMatrix.needsUpdate = true;
  }
  function fetch() {
    if (fetching) return; fetching = true;
    new GLTFLoader().load('assets/models/autumn.glb', (gltf) => {
      gltf.scene.updateMatrixWorld(true); const parts = KINDS.map(() => ({}));
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return; const [kind, part] = o.name.split('_'), k = KINDS.indexOf(kind);
        if (low[o.name]) { const q = low[o.name], im = (q.im = new THREE.InstancedMesh(o.geometry.clone().applyMatrix4(o.matrixWorld), q.mat, q.cap)); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.matrixAutoUpdate = false; im.receiveShadow = true; im.name = 'roll-' + o.name; group.add(im); }
        if (/^(bench|lamppost)/.test(o.name)) { const im = (posts[o.name] = new THREE.InstancedMesh(o.geometry.clone().applyMatrix4(o.matrixWorld), /glow$/.test(o.name) ? glowMat : postMat, 24)); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.matrixAutoUpdate = false; im.castShadow = im.receiveShadow = !/glow$/.test(o.name); im.customDepthMaterial = plainDepth; group.add(im); }
        if (k < 0) return;
        const whole = o.geometry.clone().applyMatrix4(o.matrixWorld), q = real[k]; parts[k][part] = whole;
        // (a metasequoia's trunk has two thousand corners of boughs: whole close by, and past that only the longest)
        for (const [g, which] of part === 'trunk' && k > 2 ? [[whole.clone(), 'full'], [lighter(whole), 'rest']] : [[whole.clone(), '']]) {
        g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(q.cap).fill(1), 1)); g.attributes.aFade.setUsage(THREE.DynamicDrawUsage);
        const im = new THREE.InstancedMesh(g, part === 'trunk' ? bark : k > 2 ? seq : leaf, q.cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.matrixAutoUpdate = false; im.castShadow = im.receiveShadow = true;
        im.customDepthMaterial = part === 'trunk' ? plainDepth : im.material.userData.depth; if (part !== 'trunk') im.setColorAt(0, new THREE.Color(1, 1, 1));
        im.userData.count = (n) => (which === 'full' ? Math.min(n, q.full) : which === 'rest' ? Math.max(0, n - q.full) : n); im.userData.from = () => (which === 'rest' ? q.full : 0);
        im.onBeforeShadow = () => { im.count = im.userData.count(q.shade); }; im.onAfterShadow = () => { im.count = im.userData.count(q.n); };
        if (part === 'trunk') q.ims.push(im); else q.ims.unshift(im); group.add(im); }
      });
      standIns(parts); loaded = true; at.x = 1e9;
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
        const was = r.ims[0].geometry.attributes.aFade.array[i]; if (Math.abs(was - want) > 0.01) { const f = was + (want - was) * 0.2; for (const im of r.ims) { const j = i - im.userData.from(); if (j >= 0) im.geometry.attributes.aFade.array[j] = f; } any = true; }
      }
      if (any) for (const im of r.ims) im.geometry.attributes.aFade.needsUpdate = true; // (the crown's come first: ims[0])
    }
  }
  function choose(x, z, camera) {
    // (a view a little wider than the one there is, so a turn of the head finds them there)
    wide.fov = Math.min(150, camera.fov / (camera.zoom || 1) + 26); wide.aspect = camera.aspect * 1.18; wide.near = 0.1; wide.far = 3000; wide.updateProjectionMatrix(); F.setFromProjectionMatrix(M.multiplyMatrices(wide.projectionMatrix, camera.matrixWorldInverse));
    for (const q of far) q.n = 0; for (const q of real) q.list.length = 0; solids.length = 0;
    const lod = LOD.uLod.value, reach = WOOD_OUT, i0 = Math.floor((x - reach) / TILE), i1 = Math.floor((x + reach) / TILE), j0 = Math.floor((z - Z0 - reach) / TILE), j1 = Math.floor((z - Z0 + reach) / TILE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cx = (i + 0.5) * TILE, cz = Z0 + (j + 0.5) * TILE, dx = Math.max(0, Math.abs(cx - x) - TILE / 2), dz = Math.max(0, Math.abs(cz - z) - TILE / 2), d0 = Math.hypot(dx, dz); if (d0 > reach) continue;
      rolled(cx, 12, cz, S.center); if (d0 > 30 && !F.intersectsSphere(S)) continue;
      const l = treesIn(i, j), cl = coloursOf(l), off = Math.floor(i / (C / TILE)) * C;
      for (let k = 0; k < l.length; k += TREE) {
        const u = l[k] + off, w = l[k + 2], d = Math.hypot(u - x, w - z); if (d > reach) continue;
        const kind = l[k + 5];
        const c = (k / TREE) * 3; if (d < lod.x && loaded) {
          real[kind].list.push([d, u, l, k, cl, c]);
          if (d < 24) solids.push(u, w, l[k + 3] * [0.42, 0.4, 0.34, 0.52, 0.47][kind], l[k + 1]);
        }
        for (let e = 0; e < 2; e++) { // (each shader lets a tree fade in and out by itself, by how far off it is; a few metres to spare, as they are chosen now and then)
          if (e ? d < lod.y - EASE * 2.2 - 5 : d < lod.x - EASE * 2.2 - 5 || d > lod.y + 5) continue; const q = (e ? plainer : finer)[kind]; if (q.n >= q.cap) continue;
          const n = q.n++; q.at[n * 4] = u; q.at[n * 4 + 1] = l[k + 1]; q.at[n * 4 + 2] = w; q.at[n * 4 + 3] = l[k + 3]; q.how[n * 2] = l[k + 4]; q.how[n * 2 + 1] = l[k + 7] * (e && kind === 2 ? 1.25 : 1); for (let a = 0; a < 3; a++) q.col[n * 3 + a] = cl[c + a] * (kind === 2 ? GINKGO[e][a] : 1);
        }
      }
    }
    if (loaded) setPosts(x);
    // (the nearest first: only those near enough to throw a shadow into its box are drawn into it, onBeforeShadow below)
    for (const r of real) {
      r.list.sort((a, b) => a[0] - b[0]); r.n = Math.min(r.cap, r.list.length); r.shade = r.full = 0; while (r.full < r.n && r.list[r.full][0] < FULL) r.full++;
      for (let i = 0; i < r.n; i++) {
        const [d, u, l, k, cl, c] = r.list[i], fade = 1 - Math.min(1, Math.max(0, (d - (lod.x - EASE)) / EASE)), pt = LEAF[l[k + 5]]; if (d < SHADE) r.shade = i + 1; r.fade[i] = fade;
        m4.compose(v.set(u, l[k + 1], l[k + 2]), q4.setFromAxisAngle(up, l[k + 4]), sc.set(l[k + 3], l[k + 3] * l[k + 7], l[k + 3]));
        for (const im of r.ims) { const j = i - im.userData.from(); if (j < 0) continue; m4.toArray(im.instanceMatrix.array, j * 16); im.geometry.attributes.aFade.array[j] = fade; if (im.instanceColor) for (let a = 0; a < 3; a++) im.instanceColor.array[j * 3 + a] = cl[c + a] * pt[a]; }
      }
    }
    if (loaded) for (const q of far) { q.geo.instanceCount = q.n; for (const [k, n] of [['aAt', 4], ['aHow', 2], ['aCol', 3]]) { const b = q.geo.attributes[k]; b.clearUpdateRanges(); b.addUpdateRange(0, q.n * n); b.needsUpdate = true; } }
    for (const r of real) for (const im of r.ims) { im.count = im.userData.count(r.n); im.instanceMatrix.needsUpdate = true; im.geometry.attributes.aFade.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
  return {
    group, fetch, picture, solids, far, real, lod: LOD.uLod.value,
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
