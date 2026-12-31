// The season previews: open the game with ?autumn or ?winter and two regions are laid out near where you begin —
// an autumn one and a winter one, each a couple of hundred metres across — and you start in the one you asked for.
// The models come from Blender (tools/autumn.blend.py → autumn.glb, tools/winter.blend.py → winter.glb).
//
// Autumn: maples everywhere (a few ginkgos), straw-gold grass with silver grass (억새) gathered in drifts, a thick
// russet carpet of fallen leaves under the trees and heaps of them here and there, leaves now and then drifting
// down, a little wooden scarecrow.
// Winter: snowy meadow (the ground turns to snow and the land counts as snowy there, world.js WINTER), dry grass
// poking out of snow, snowy boulders, snowmen, a Christmas tree with twinkling lights and
// presents — the tree is the game's own snowy fir, dressed — and snow falling.
//
// The trees are built like the game's own (treeModels.js) and wear the forest's own bark and foliage shaders.
// Inside a region the summer trees, flowers and grass give way (chunks.js, grass.js). Detail near the player
// streams on a grid that wraps around them; only trees within sight are drawn.
import * as THREE from 'three';
import { gltfLoader } from './glb.js';
import { dressed, asPainted, barkOf } from './plantModels.js';
import { sample, biome, AUTUMN, WINTER, autumnAt, winterAt, reedDrift, pathAt } from './world.js';
import { walksNear } from './walks.js';
import { winterZone, WINTER_EDGE, nearWinter as besideWinter } from './winter.js';
import { meetingCamps } from './hubs.js';
import { TREE_MAT, TYPES, foliage } from './vegetation.js';
import { leafCluster } from './textures.js';
import { windTime } from './wind.js';
import { hash2, vnoise, sstep } from './noise.js';
import { CHUNK } from './chunks.js';
import { createXmasParty } from './xmasParty.js';
import { plazaSnowAt } from './plazaSnow.js';
import { SHADOW_ONLY } from './layers.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const REGION_R = 115; // each region: all-in to ~70 m from its middle, fading out by 115 m
const TREE_SIGHT = 170;
export const KEEP_ROUND = 70, VIEW_SPARE = 0.7, VIEW_TURN = 0.3; // m round you always drawn (past the sun's shadow box, 40 or 55 m, and a long shadow: sky.js); rad of cone past the view's edge; rad of turn that chooses again
const TREE_INFO = { mapleA: { r: 0.4, crown: [5.0, 2.4] }, mapleB: { r: 0.38, crown: [4.6, 2.1] }, ginkgo: { r: 0.32, crown: [5.6, 1.7] }, seqA: { r: 0.5, crown: [9.5, 2.0] }, seqB: { r: 0.45, crown: [8.2, 1.8] },
  // jehoon asked for these (Dec 31): Japanese maples (two), sugar maples (two) and tamaracks, TreeGen Studio's own trees with
  // their leaves gathered on to cards (tools/flora-bake/crowns.html)
  acerP: { r: 0.3, crown: [3.5, 2.6] }, acerQ: { r: 0.3, crown: [3.2, 2.5] }, acerS: { r: 0.36, crown: [6.4, 3.0] }, acerT: { r: 0.38, crown: [6.8, 3.1] }, larch: { r: 0.32, crown: [6.4, 2.0] } };
const TREE_KINDS = Object.keys(TREE_INFO), FINE_AT = touch ? 24 : 36; // m: the new trees in full this close
const SEQ_LEAVES = [[0.72, 0.3, 0.12], [0.82, 0.42, 0.16], [0.62, 0.24, 0.1]];
const MAPLE_LEAVES = [[0.66, 0.08, 0.05], [0.88, 0.2, 0.07], [0.95, 0.45, 0.1], [0.96, 0.64, 0.17], [0.8, 0.14, 0.06]];
const NEAR_CELL = touch ? 1.6 : 1.35, NEAR_N = touch ? 22 : 30;
const XMAS_SCALE = 0.6; // the game's fir is 9.4 m; a Christmas tree is a little one

function rng(seed) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

/* ---------- material tweaks ---------- */
/** bends with the wind from the root up (instanced: each clump its own phase) */
function swaying(mat, amount) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uTime = windTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 ip = instanceMatrix[3].xyz;
  float hy = max(transformed.y, 0.);
  float wave = sin(uTime * 1.7 + ip.x * .18 + ip.z * .11) * .6 + sin(uTime * 2.9 + ip.x * .5 - ip.z * .3) * .25;
  float gust = smoothstep(.2, 1., sin(uTime * .35 + ip.x * .03 + ip.z * .02));
  transformed.xz += vec2(.8, .6) * (wave * .35 + gust * .6) * hy * hy * ${amount.toFixed(3)};
#endif`);
  };
  return mat;
}
/** thin things light the same from either side: the back face keeps the front's normal */
function twoSidedLight(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;\n#endif');
  };
  return mat;
}
/** a share of the surface's own colour as glow: small painted figures stay readable in shade */
function selfLit(mat, k) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};`);
  };
  return mat;
}
/** fairy lights: unlit, each bulb twinkling on its own beat */
function twinkling(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; varying float vTw;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vec3 bulb = floor(position * 6.);
  vTw = .55 + .45 * sin(uTime * (1.5 + fract(sin(dot(bulb, vec3(12.9, 78.2, 37.7))) * 4375.) * 2.5) + dot(bulb, vec3(1.3, 2.1, .7)));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTw;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb *= .5 + vTw * 1.1;');
  };
  return mat;
}

/**
 * start: 'autumn' | 'winter' for the season previews (?autumn / ?winter: place() lays out a region of each near
 * the start), or null: then only the autumn walks out in the world (walks.js) are drawn, as you come near them
 */
/** can season tree t throw a shadow into the sun's shadow box ({ focus, lx, ly, ext }: sky.js shadowBox; null: say yes):
 *  its box (trunk foot to crown top, crown wide) seen from the sun, on the shadow map's two axes, as chunks.js does */
export function shadeIn(box, t) {
  if (!box) return true;
  const I = TREE_INFO[t.kind] || { crown: [8, 3] }, top = (I.crown[0] + I.crown[1]) * t.sc * (t.sy || 1) + 1, w = I.crown[1] * t.sc * 1.6 + 1;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; const f = box.focus, lx = box.lx, ly = box.ly;
  for (let k = 0; k < 8; k++) {
    const x = t.x + (k & 1 ? w : -w) - f.x, y = t.y + (k & 2 ? top : -1) - f.y, z = t.z + (k & 4 ? w : -w) - f.z;
    const u = x * lx.x + y * lx.y + z * lx.z, v = x * ly.x + y * ly.y + z * ly.z;
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  const e = box.ext + 6; // (and a margin: while the sun steps on, the other of its two lights looks from a degree away: sky.js)
  return u1 > -e && u0 < e && v1 > -e && v0 < e;
}
/** is a season tree t (d2: m² from you) drawn, the eye looking as view says ({ on, x, z, fx, fz, cos }: seasons' showTrees) */
export function treeInView(view, t, d2) {
  if (!view.on || d2 < KEEP_ROUND * KEEP_ROUND) return true;
  const dx = t.x - view.x, dz = t.z - view.z, l = Math.hypot(dx, dz);
  return l < 14 || (dx * view.fx + dz * view.fz) / l > view.cos;
}
export function createSeasons(scene, world, start = null) {
  const group = new THREE.Group();
  group.name = 'seasons';
  scene.add(group);
  const parts = {};
  let loaded = 0, sites = null, built = false;

  const leafTex = leafCluster({ id: 41, count: 300, len: [12, 19], width: 0.42, hue: [30, 44], sat: [18, 30], light: [56, 78], twig: 2 });
  const leafMat = foliage(leafTex, { snow: 0 });
  // the metasequoia's feathery sprays: fine pale needles, coloured copper and rust by the model
  const seqTex = leafCluster({ id: 43, count: 1500, len: [8, 13], width: 0.24, hue: [24, 36], sat: [8, 18], light: [62, 84], twig: 1.6 });
  const seqMat = foliage(seqTex, { snow: 0 });
  const plain = (opts) => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...opts });
  const MAT = {
    bark_vc: TREE_MAT.bark,
    autumnleaf_vc: leafMat,
    seqleaf_vc: seqMat,
    furn_vc: selfLit(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.12),
    lampglow_vc: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    agrass_vc: twoSidedLight(swaying(plain(), 0.06)),
    reed_vc: twoSidedLight(swaying(plain(), 0.05)),
    scare_vc: selfLit(plain(), 0.28),
    fleaf_vc: twoSidedLight(plain()),
    snowman_vc: selfLit(plain(), 0.2),
    orn_vc: selfLit(plain(), 0.3),
    glow_vc: twinkling(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
    gift_vc: selfLit(plain(), 0.18),
    snowrock_vc: selfLit(plain(), 0.2),
    snow_vc: selfLit(plain(), 0.16),
    wgrass_vc: twoSidedLight(swaying(plain(), 0.05)),
  };

  // the models are fetched the first time there is autumn (or winter) close by
  const FILES = ['assets/models/autumn.glb', 'assets/models/winter.glb', 'assets/models/fall-trees.glb'];
  let fetching = false;
  const loader = gltfLoader(), OWN = new Map(); // (fall-trees.glb: each kind's leaves its own picture)
  const ownLeaf = (m) => { if (!OWN.has(m.name)) { const mat = foliage(asPainted(m.map), { snow: 0 }); mat.alphaTest = 0.5; OWN.set(m.name, mat); } // (the gaps between the leaves stay open)
    return OWN.get(m.name); };
  const ownWood = (m) => { if (!OWN.has(m.name)) OWN.set(m.name, barkOf(m)); return OWN.get(m.name); };
  const fetchModels = () => { if (fetching) return; fetching = true; for (const file of FILES) loader.load(file, (gltf) => {
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        if (/^(acer|larch)/.test(o.name)) { parts[o.name] = { geo: dressed(o, /_trunk$/.test(o.name)), mat: /_trunk$/.test(o.name) ? ownWood(o.material) : ownLeaf(o.material) }; return; }
        const g = o.geometry.clone();
        g.applyMatrix4(o.matrixWorld); // bake the file's y-up turn into the vertices
        parts[o.name] = { geo: g, mat: MAT[o.material.name] || plain() };
      });
      if (++loaded === FILES.length && !built) build();
    }, undefined, () => { fetching = false; }); };
  // the game's own snowy fir, for the Christmas tree
  const [firTrunk, firLeaves] = TYPES.snowpine;
  parts.fir_trunk = { geo: firTrunk[0], mat: firTrunk[1] };
  parts.fir_leaves = { geo: firLeaves[0], mat: firLeaves[1] };

  /** all the parts of one thing (e.g. 'mapleA' → mapleA_trunk, mapleA_crown), drawn together */
  const partsOf = (kind) => Object.keys(parts).filter((n) => n === kind || n.startsWith(kind + '_'));

  /** an InstancedMesh of one part with room for `cap` copies */
  function pool(name, cap, { shadow = true, receive = true } = {}) {
    const p = parts[name];
    if (!p || !cap) return null;
    const geo = p.geo.clone();
    // the forest's materials fade a tree the camera looks through by a per-tree value: these stay whole
    geo.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1), 1));
    const im = new THREE.InstancedMesh(geo, p.mat, cap);
    im.name = name;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    im.castShadow = shadow;
    im.receiveShadow = receive;
    if (p.mat.userData && p.mat.userData.depth) im.customDepthMaterial = p.mat.userData.depth; // leaf-shaped shadows
    group.add(im);
    return im;
  }
  /** a set of pools, one per part of `kind` */
  const pools = (kind, cap, opts) => partsOf(kind).map((n) => pool(n, cap, opts)).filter(Boolean);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  function put(ims, i, t, sc = t.sc) {
    _e.set(0, t.yaw, 0); _q.setFromEuler(_e);
    _m.compose(_v.set(t.x, t.y, t.z), _q, _s.set(sc, sc * (t.sy || 1), sc));
    for (const im of ims) im.setMatrixAt(i, _m);
  }
  function fixed(kind, list, opts) {
    const ims = pools(kind, list.length, opts);
    list.forEach((t, i) => put(ims, i, t));
    for (const im of ims) { im.count = list.length; im.instanceMatrix.needsUpdate = true; }
    return ims;
  }

  const ground = (x, z) => sample(x, z).h;
  const slope = (x, z, e = 1.5) => Math.hypot(ground(x + e, z) - ground(x - e, z), ground(x, z + e) - ground(x, z - e)) / (2 * e);
  const dry = (x, z) => { const s = sample(x, z); return s.h > 1.0 && !s.riv; };

  /** a stretch of open, gentle, mostly dry ground, searched outward from (x0, z0) between rMin and rMax */
  function findSite(x0, z0, rMin, rMax) {
    let best = null, bestScore = -1;
    for (let r = rMin; r < rMax && bestScore < 0.92; r += 40) {
      for (let a = 0; a < 6.283; a += 40 / Math.max(r, 40)) {
        const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, s = sample(x, z), b = biome(s);
        if ((b !== 'meadow' && b !== 'forest') || s.h < 2.5 || s.h > 24 || slope(x, z, 3) > 0.12) continue;
        let ok = 0, n = 0;
        for (const d of [25, 50, 75, 100]) for (let k = 0; k < 10; k++) {
          const ps = sample(x + Math.cos(k * 0.628 + d) * d, z + Math.sin(k * 0.628 + d) * d);
          n++;
          if (ps.h > 1.0 && ps.h < 34 && !ps.riv) ok++;
        }
        if (ok / n > bestScore) { bestScore = ok / n; best = { x, z }; }
        if (bestScore >= 0.92) break;
      }
    }
    return best || { x: x0 + rMin, z: z0 };
  }

  /* ---------- layout (pure arithmetic: done at once, the models fill in when they arrive) ---------- */
  const trees = [], solids = [], decor = []; // decor: scarecrows and heaps of leaves
  let autumnL = null, winterL = null;
  /** fallen leaves on the ground: thick under the maples, in patches elsewhere */
  let litterGrid = null;
  function litterAt(x, z) {
    let k = sstep(0.2, 0.55, vnoise(x * 0.05 - 7, z * 0.05 + 2)) * 0.6;
    const ci = Math.floor(x / 8), cj = Math.floor(z / 8);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cell = litterGrid.get((ci + i) + ',' + (cj + j));
      if (cell) for (const t of cell) k = Math.max(k, sstep(6 * t.sc, 1.5, Math.hypot(x - t.x, z - t.z)));
    }
    return k;
  }

  function layAutumn(cx, cz) {
    const R = rng(cx * 13 + cz * 7), RR = REGION_R * 0.95;
    for (let gz = -RR; gz < RR; gz += 7.5) for (let gx = -RR; gx < RR; gx += 7.5) {
      const x = cx + gx + R() * 7.5, z = cz + gz + R() * 7.5, a = autumnAt(x, z);
      if (a < 0.05 || (x - cx) ** 2 + (z - cz) ** 2 < 13 * 13) continue; // an open middle round the scarecrow
      const grove = vnoise(x * 0.02 + 5, z * 0.02 - 9);
      if (R() > (grove > 0.1 ? 0.62 : 0.2) * a || !dry(x, z) || slope(x, z) > 0.3) continue;
      const kind = R() < 0.08 ? 'ginkgo' : R() < 0.55 ? 'mapleA' : 'mapleB';
      const t = { kind, x, z, y: ground(x, z) - 0.15, sc: 0.85 + R() * 0.45, yaw: R() * 6.283, sy: 0.92 + R() * 0.18 };
      trees.push(t);
      solids.push({ x, z, r: TREE_INFO[kind].r * t.sc });
    }
    litterGrid = new Map();
    for (const t of trees) {
      const key = Math.floor(t.x / 8) + ',' + Math.floor(t.z / 8);
      (litterGrid.get(key) || litterGrid.set(key, []).get(key)).push(t);
    }
    AUTUMN.litterAt = litterAt;
    const scare = [{ x: cx, z: cz, y: ground(cx, cz) - 0.04, sc: 1.15, yaw: 0.6 }];
    for (let n = 0; n < 40 && scare.length < 3; n++) {
      const a = R() * 6.283, r = 25 + R() * 45, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      if (dry(x, z) && slope(x, z) < 0.2) scare.push({ x, z, y: ground(x, z) - 0.04, sc: 1 + R() * 0.2, yaw: R() * 6.283 });
    }
    for (const s of scare) solids.push({ x: s.x, z: s.z, r: 0.3 });
    // heaps of leaves: at the foot of a tree, or out in the open where someone raked them up
    const heaps = [];
    for (let n = 0; n < 200 && heaps.length < (touch ? 40 : 60); n++) {
      const t = trees[Math.floor(R() * trees.length)], a = R() * 6.283, d = R() < 0.7 ? 1.3 + R() * 2.2 : 6 + R() * 10;
      if (!t) break;
      const x = t.x + Math.sin(a) * d, z = t.z + Math.cos(a) * d;
      if (!dry(x, z) || autumnAt(x, z) < 0.5) continue;
      heaps.push({ kind: R() < 0.5 ? 'leafpileA' : 'leafpileB', x, z, y: ground(x, z) - 0.06, sc: 0.8 + R() * 0.6, yaw: R() * 6.283 });
    }
    autumnL = { cx, cz, scare, heaps };
    for (const q of scare) decor.push({ kind: 'scarecrow', ...q });
    decor.push(...heaps);
  }

  function layWinter(cx, cz) {
    const R = rng(cx * 5 + cz * 11);
    const at = (a, r) => { const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; return { x, z, y: ground(x, z) }; };
    // the Christmas tree a little way off the middle, presents at its foot
    const tp = at(2.6, 9);
    const xmas = { ...tp, y: tp.y - 0.15, sc: XMAS_SCALE, yaw: 0 };
    const gifts = { ...tp, y: tp.y - 0.02, sc: 1, yaw: 0.4 };
    solids.push({ x: tp.x, z: tp.z, r: 0.5 });
    // snowmen: one by the middle looking at you, a few out in the snow
    const men = [{ x: cx, z: cz, y: ground(cx, cz) - 0.06, sc: 1.05, yaw: 0.6 }];
    for (let n = 0; n < 40 && men.length < 4; n++) {
      const p = at(R() * 6.283, 18 + R() * 50);
      if (dry(p.x, p.z) && slope(p.x, p.z) < 0.2) men.push({ ...p, y: p.y - 0.06, sc: 0.8 + R() * 0.35, yaw: R() * 6.283 });
    }
    for (const m of men) solids.push({ x: m.x, z: m.z, r: 0.42 * m.sc });
    // snowy boulders across the meadow
    const rocks = [];
    for (let n = 0; n < 300 && rocks.length < 40; n++) {
      const p = at(R() * 6.283, 10 + Math.sqrt(R()) * (REGION_R - 15));
      if (!dry(p.x, p.z) || winterAt(p.x, p.z) < 0.5) continue;
      const kind = ['snowrockA', 'snowrockB', 'snowrockC'][Math.floor(R() * 3)], sc = 0.7 + R() * 0.8;
      rocks.push({ kind, ...p, y: p.y - 0.12, sc, yaw: R() * 6.283 });
      solids.push({ x: p.x, z: p.z, r: (kind === 'snowrockC' ? 1.3 : kind === 'snowrockA' ? 0.9 : 0.5) * sc });
    }
    winterL = { cx, cz, xmas, gifts, men, rocks };
  }

  function place(x0, z0) {
    const a = findSite(x0, z0, 0, 1500);
    const w = findSite(a.x, a.z, REGION_R * 2.4, REGION_R * 2.4 + 1200);
    Object.assign(AUTUMN, { x: a.x, z: a.z, r: REGION_R });
    Object.assign(WINTER, { x: w.x, z: w.z, r: REGION_R });
    sites = { autumn: a, winter: w };
    layAutumn(a.x, a.z);
    layWinter(w.x, w.z);
    world.dropAll(); // rebuilt with season ground, without the summer trees
    fetchModels();
    // you start a few steps from the scarecrow (or the snowman), facing it
    const c = start === 'winter' ? w : a, px = c.x + Math.sin(0.6) * 6, pz = c.z + Math.cos(0.6) * 6;
    return { x: px, z: pz, face: Math.atan2(c.x - px, c.z - pz) };
  }

  /* ---------- meshes ---------- */
  const finePools = {};
  let treePools = null, near = null, shadePools = null, shadeKey = '', inSight = [];
  /* ---------- December round the plazas (winter.js): a Christmas tree by each plaza's fire, snowmen, snowy rocks ---------- */
  const xmasTrees = [], xmasGifts = [], hideAround = [];
  (function layDecember() {
    const Z = winterZone();
    if (!Z.r) return;
    for (const h of meetingCamps()) {
      // the tree a few steps off the fire, the presents at its foot, a snowman keeping it company
      // (the tree itself, four times the size, dressed, and the party round the fire: xmasParty.js)
      for (let k = 0; k < 8; k++) {
        const a = h.face + 1.1 + k * 0.6;
        const b = h.face - 1.3 - k * 0.25, mx = h.x + Math.sin(b) * 6.5, mz = h.z + Math.cos(b) * 6.5; // (clear of the benches round the fire)
        if (!dry(mx, mz) || slope(mx, mz) > 0.25) continue;
        decor.push({ kind: 'snowman', x: mx, z: mz, y: ground(mx, mz) - 0.06, sc: 1.05, yaw: Math.atan2(h.x - mx, h.z - mz), r: 0.45 }); solids.push({ x: mx, z: mz, r: 0.45 }); hideAround.push([mx, mz, 3]);
        break;
      }
    }
    // out across the snow: now and then a snowman someone built
    const G = 34, n = Math.ceil((Z.r + WINTER_EDGE) / G);
    const camps = meetingCamps();
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const h0 = hash2(i * 17 + 5, j * 23 - 7), h1 = hash2(i * 3 - 11, j * 7 + 13), h2 = hash2(i + 91, j - 37);
      const x = Z.x + (i + h1) * G, z = Z.z + (j + h2) * G;
      if (winterAt(x, z) < 0.6 || !dry(x, z) || biome(sample(x, z)) === 'desert' || slope(x, z) > 0.3) continue;
      if (camps.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < 20 * 20)) continue;
      // (the rocks are the land's own, wearing snow: chunks.js)
      if (h0 > 0.985) {
        decor.push({ kind: 'snowman', x, z, y: ground(x, z) - 0.06, sc: 0.8 + h2 * 0.35, yaw: h1 * 6.283, r: 0.4 }); solids.push({ x, z, r: 0.4 });
      }
    }
  })();
  // the plazas' Christmas party (their trees are drawn there, not in the pools below)
  const party = winterZone().r ? createXmasParty({ group, parts: (n) => (built ? parts[n] || null : null), hubs: meetingCamps }) : null;
  if (party) for (const c of party.clearings()) hideAround.push(c);
  const zoneAt2 = (Z, x, z) => (Z.r ? 1 - sstep(Z.r * 0.62, Z.r, Math.hypot(x - Z.x, z - Z.z)) : 0);
  const winterNear = (px, pz) => besideWinter(px, pz, TREE_SIGHT + 100);

  let decorPools = null;
  function build() {
    built = true;
    const cap = touch ? 170 : 280;
    treePools = {};
    // (the new ones in their full selves close by, FINE_AT, and a plainer make of the same tree beyond; its shadow, from the plainer one)
    for (const k of TREE_KINDS) { const far = partsOf(k + 'Far').length; treePools[k] = pools(far ? k + 'Far' : k, cap); if (far) finePools[k] = pools(k, touch ? 36 : 70, { shadow: false }); }
    // their shadows from twins seen only by the sun's shadow cameras, holding just the trees whose shadow can land
    // in the sun's shadow box (sky.js): every tree in sight was drawn into the shadow map too, most of them outside
    // it (jehoon's phone, Dec 28: the shadow pass 0.5 to 1.2 million triangles on the metasequoia road). The same
    // shadows: three draws nothing into the map from outside the box either.
    shadePools = {};
    for (const k of TREE_KINDS) shadePools[k] = treePools[k].map((im) => {
      if (!im.castShadow) return null;
      const sh = new THREE.InstancedMesh(im.geometry, im.material, cap);
      sh.name = im.name; sh.count = 0; sh.frustumCulled = false; sh.castShadow = true; sh.receiveShadow = false;
      sh.layers.set(SHADOW_ONLY); sh.userData.shadowOnly = true; sh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (im.customDepthMaterial) sh.customDepthMaterial = im.customDepthMaterial;
      im.castShadow = false; group.add(sh); return sh;
    }).filter(Boolean);
    // scarecrows and heaps of leaves (the preview's and the walks'), the nearest ones
    decorPools = {
      scarecrow: pools('scarecrow', 8, { receive: false }), leafpileA: pools('leafpileA', 90, { shadow: false }), leafpileB: pools('leafpileB', 90, { shadow: false }),
      snowman: pools('snowman', 16, { receive: false }), bench: pools('bench', 40), lamppost: pools('lamppost', 30), snowrockA: pools('snowrockA', 50), snowrockB: pools('snowrockB', 50), snowrockC: pools('snowrockC', 40),
    };
    // winter's: the Christmas trees (the plazas', and the preview's)
    const W = winterL;
    const trees = [...xmasTrees, ...(W ? [W.xmas] : [])], gifts = [...xmasGifts, ...(W ? [W.gifts] : [])];
    if (trees.length) {
      fixed('fir', trees);
      fixed('xmas', trees, { shadow: false });
      fixed('gifts', gifts);
    }
    if (W) {
      fixed('snowman', W.men, { receive: false });
      for (const k of ['snowrockA', 'snowrockB', 'snowrockC']) fixed(k, W.rocks.filter((r) => r.kind === k));
    }
    // the grid of detail around you: straw tufts and silver grass in autumn, snowy tufts in winter
    near = {};
    for (const k of ['grassA', 'grassB', 'reedsS', 'wtuftA', 'wtuftB']) near[k] = pools(k, NEAR_N * NEAR_N, { shadow: k === 'reedsS' });
    makeLeaves();
    makeSnow();
  }

  let treesAt = null, nearTrees = [];
  // which way the eye looks: a tree well behind it is left out (they were all drawn, whole, out to 170 m round you,
  // and from over a maple wood a million triangles of them; jehoon's phone, Dec 28). Those near you all stay, for
  // their shadows and for a quick turn; the rest are kept within a wide cone round the view, chosen again whenever the
  // view has turned a little, long before the edge of the cone can come into sight. Looking steeply down, all of them.
  let eyeYaw = null;
  const view = { on: false, x: 0, z: 0, fx: 0, fz: 1, cos: -1 };
  function eyeFrom(cam) {
    if (!cam) { view.on = false; return false; }
    const e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], h = Math.hypot(fx, fz);
    const was = view.on;
    view.on = h > 0.55; // (looking down more steeply than about 57°: the whole round of the ground is in view)
    if (!view.on) return was;
    const half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.max(cam.aspect || 1, 1)); // (the wider of the two half-angles)
    view.x = e[12]; view.z = e[14]; view.fx = fx / h; view.fz = fz / h; view.cos = Math.cos(Math.min(Math.PI, half + VIEW_SPARE));
    const yaw = Math.atan2(view.fx, view.fz), turned = eyeYaw === null || Math.abs(Math.atan2(Math.sin(yaw - eyeYaw), Math.cos(yaw - eyeYaw))) > VIEW_TURN;
    if (turned) eyeYaw = yaw;
    return turned || !was;
  }
  const inView = (t, d2) => treeInView(view, t, d2);
  function showTrees(px, pz, cam = null) {
    const turned = eyeFrom(cam);
    if (!turned && treesAt && (px - treesAt[0]) ** 2 + (pz - treesAt[1]) ** 2 < 36) return;
    treesAt = [px, pz];
    const count = {}, cap = treePools.mapleA[0].instanceMatrix.count;
    for (const k of TREE_KINDS) count[k] = 0;
    const fine = {}; for (const k in finePools) fine[k] = 0;
    nearTrees = [];
    const seen = trees.map((t) => [t, (t.x - px) ** 2 + (t.z - pz) ** 2]).filter((e) => e[1] < TREE_SIGHT * TREE_SIGHT).sort((a, b) => a[1] - b[1]);
    inSight = []; shadeKey = ''; // (the shadows chosen again from these: shadeTrees)
    for (const [t, d2] of seen) {
      if (d2 < 50 * 50) nearTrees.push(t);
      inSight.push(t);
      if (count[t.kind] >= cap || !inView(t, d2)) continue;
      const F = finePools[t.kind]; if (F && F.length && d2 < FINE_AT * FINE_AT && fine[t.kind] < F[0].instanceMatrix.count) { put(F, fine[t.kind]++, t); continue; }
      put(treePools[t.kind], count[t.kind]++, t);
    }
    for (const k in fine) for (const im of finePools[k]) { im.count = fine[k]; im.instanceMatrix.needsUpdate = true; }
    for (const k in count) for (const im of treePools[k]) { im.count = count[k]; im.instanceMatrix.needsUpdate = true; }
    // the scarecrows and heaps nearest you
    const dn = {};
    for (const k in decorPools) dn[k] = 0;
    const dl = decor.map((d) => [d, (d.x - px) ** 2 + (d.z - pz) ** 2]).filter((e) => e[1] < TREE_SIGHT * TREE_SIGHT).sort((a, b) => a[1] - b[1]);
    for (const [d] of dl) {
      const ims = decorPools[d.kind];
      if (!ims || !ims.length || dn[d.kind] >= ims[0].instanceMatrix.count) continue;
      put(ims, dn[d.kind]++, d);
    }
    for (const k in dn) for (const im of decorPools[k]) { im.count = dn[k]; im.instanceMatrix.needsUpdate = true; }
  }

  /** fill the shadow twins with the trees whose shadow can fall in the sun's box (box: sky.js shadowBox, null: all) */
  function shadeTrees(box) {
    if (!shadePools) return;
    const key = box ? [Math.round(box.focus.x / 2), Math.round(box.focus.y / 2), Math.round(box.focus.z / 2), box.lx.x.toFixed(3), box.lx.y.toFixed(3), box.lx.z.toFixed(3), box.ly.x.toFixed(3), box.ly.y.toFixed(3), box.ly.z.toFixed(3), box.ext].join(',') : 'all';
    if (key === shadeKey) return;
    shadeKey = key;
    const count = {}, cap = treePools.mapleA[0].instanceMatrix.count;
    for (const k of TREE_KINDS) count[k] = 0;
    for (const t of inSight) {
      if (count[t.kind] >= cap || !shadeIn(box, t)) continue;
      put(shadePools[t.kind], count[t.kind]++, t);
    }
    for (const k in count) for (const im of shadePools[k]) { im.count = count[k]; im.instanceMatrix.needsUpdate = true; }
  }

  /* ---------- the autumn walks out in the world: their trees and things join in as you come near ---------- */
  const seenWalks = new Set();
  let walkT = 0, nearWalk = false, nearWinter = false;
  function addWalks(px, pz) {
    const list = walksNear(px, pz, TREE_SIGHT + 420);
    nearWalk = list.some((w) => px > w.bx0 - TREE_SIGHT && px < w.bx1 + TREE_SIGHT && pz > w.bz0 - TREE_SIGHT && pz < w.bz1 + TREE_SIGHT);
    if (list.length) fetchModels();
    for (const w of list) {
      if (seenWalks.has(w.id)) continue;
      seenWalks.add(w.id);
      for (const t of w.trees) { trees.push(t); solids.push({ x: t.x, z: t.z, r: t.r }); }
      for (const d of w.decor) { decor.push(d); if (d.r) solids.push({ x: d.x, z: d.z, r: d.r }); }
      treesAt = null; // shown, and solid (tidy), from the next look
    }
  }

  let cellAt = '';
  function showNear(px, pz) {
    const ci = Math.floor(px / NEAR_CELL), cj = Math.floor(pz / NEAR_CELL), key = ci + ',' + cj;
    if (key === cellAt) return;
    cellAt = key;
    const n = {};
    for (const k in near) n[k] = 0;
    const half = NEAR_N / 2, reach = half * NEAR_CELL;
    for (let j = 0; j < NEAR_N; j++) for (let i = 0; i < NEAR_N; i++) {
      const wi = ci + i - half, wj = cj + j - half;
      const h0 = hash2(wi * 7 + 3, wj * 11 - 5), h1 = hash2(wi * 13 - 1, wj * 3 + 17), h2 = hash2(wi + 51, wj - 29), pick = hash2(wi * 3 + 9, wj * 5 - 2);
      const x = (wi + h1) * NEAR_CELL, z = (wj + h2) * NEAR_CELL;
      const fa = autumnAt(x, z), wa = winterAt(x, z);
      if (h0 > Math.max(fa, wa)) continue;
      const s = sample(x, z);
      if (s.h < 1.0 || s.riv) continue;
      // out at the edge of the patch they thin out rather than shrink (a shrinking tuft is what the eye catches)
      const d = Math.hypot(x - px, z - pz), edge = (d - reach * 0.6) / (reach * 0.4);
      if (edge > h1 * 1.0) continue;
      const fade = 1;
      let kind, sc;
      if (fa > wa) {
        if (autumnL && (x - autumnL.cx) ** 2 + (z - autumnL.cz) ** 2 < 2.2) continue;
        if (pathAt(x, z) > 0.2) continue; // a walk's path: trodden bare
        if (pick < reedDrift(x, z) * 0.9) continue; // silver grass: its own field (grass.js) does it, near and far
        kind = pick < 0.8 ? 'grassA' : 'grassB';
        sc = 0.8 + h2 * 0.6;
      } else {
        if (!winterL || zoneAt2(WINTER, x, z) < 0.3) continue; // December's snow lies smooth (only the preview has tufts)
        if (pick > 0.55) continue; // snow lies smooth between the tufts
        kind = pick < 0.35 ? 'wtuftA' : 'wtuftB';
        sc = 0.8 + h2 * 0.7;
      }
      put(near[kind], n[kind]++, { x, z, y: s.h - 0.02, yaw: h1 * 6.283, sc: sc * fade });
    }
    for (const k in near) for (const im of near[k]) { im.count = n[k]; im.instanceMatrix.needsUpdate = true; }
  }

  /* ---------- falling maple leaves, now and then ---------- */
  let leaves = null;
  const L = [], LEAVES = touch ? 45 : 75;
  const _c = new THREE.Color();
  function makeLeaves() {
    const p = parts.leaf;
    if (!p) return;
    leaves = new THREE.InstancedMesh(p.geo, MAT.fleaf_vc, LEAVES);
    leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    leaves.frustumCulled = false;
    for (let i = 0; i < LEAVES; i++) {
      L.push({ x: 0, y: -999, z: 0, vy: 0, ph: Math.random() * 6.283, spin: 0, ax: new THREE.Vector3(), rest: Math.random() * 8, sc: 0, t: 0 });
      leaves.setMatrixAt(i, _m.makeScale(0, 0, 0));
      leaves.setColorAt(i, _c.setRGB(1, 1, 1));
    }
    group.add(leaves);
  }
  function spawn(l, i) {
    const t = nearTrees[Math.floor(Math.random() * nearTrees.length)];
    if (!t) { l.rest = 1 + Math.random() * 2; l.sc = 0; return; }
    const [cy, cr] = TREE_INFO[t.kind].crown, a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * cr * t.sc;
    l.x = t.x + Math.sin(a) * r; l.z = t.z + Math.cos(a) * r;
    l.y = t.y + cy * t.sc * t.sy - Math.random() * 1.4;
    l.vy = 0.45 + Math.random() * 0.4;
    l.spin = (Math.random() - 0.5) * 7;
    l.ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    l.sc = 0.9 + Math.random() * 0.6;
    l.rest = 0; l.t = 0;
    const k = t.kind === 'ginkgo' ? [0.98, 0.82, 0.2] : t.kind === 'larch' ? [0.9, 0.66, 0.2] : t.kind === 'acerP' ? MAPLE_LEAVES[Math.random() < 0.6 ? 0 : 4] : t.kind[0] === 's' ? SEQ_LEAVES[Math.floor(Math.random() * 3)] : MAPLE_LEAVES[Math.floor(Math.random() * MAPLE_LEAVES.length)];
    if (t.kind[0] === 's' || t.kind === 'larch') l.sc *= 0.45; // a metasequoia lets go of small sprays of needles
    leaves.setColorAt(i, _c.setRGB(k[0], k[1], k[2]));
    leaves.instanceColor.needsUpdate = true;
  }
  const _q2 = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
  function updateLeaves(dt, now) {
    if (!leaves) return;
    for (let i = 0; i < LEAVES; i++) {
      const l = L[i];
      if (l.rest > 0) {
        l.rest -= dt; // lying in the grass a while, then gone; another lets go somewhere
        if (l.rest <= 0) spawn(l, i);
      } else {
        l.t += dt;
        const sw = Math.sin(now * 1.6 + l.ph); // swinging like a pendulum as it falls, carried a little downwind
        l.x += (0.35 + Math.cos(now * 0.7 + l.ph) * 0.6) * dt + Math.cos(l.ph) * sw * 0.6 * dt;
        l.z += 0.22 * dt + Math.sin(l.ph) * sw * 0.6 * dt;
        l.y -= l.vy * (0.75 + 0.5 * Math.abs(sw)) * dt;
        const g = ground(l.x, l.z) + 0.05;
        if (l.y <= g) { l.y = g; l.rest = 3 + Math.random() * 6; }
      }
      if (!l.sc) { leaves.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; }
      if (l.rest > 0) _q.setFromAxisAngle(_up, l.ph);
      else {
        _q.setFromAxisAngle(l.ax, l.t * l.spin + l.ph);
        _q2.setFromAxisAngle(_up, Math.sin(now * 1.6 + l.ph) * 0.8);
        _q.premultiply(_q2);
      }
      const fade = l.rest > 0 ? Math.min(1, l.rest / 1.2) : Math.min(1, l.t * 3);
      _m.compose(_v.set(l.x, l.y, l.z), _q, _s.setScalar(l.sc * fade));
      leaves.setMatrixAt(i, _m);
    }
    leaves.instanceMatrix.needsUpdate = true;
  }

  /* ---------- snow falling softly over the winter ground ---------- */
  let snow = null;
  const FLAKES = touch ? 700 : 1300, BOX = 34, TALL = 18;
  function makeSnow() {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d'), grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.5, 'rgba(255,255,255,.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
    const pos = new Float32Array(FLAKES * 3);
    for (let i = 0; i < FLAKES; i++) { pos[i * 3] = Math.random() * BOX; pos[i * 3 + 1] = Math.random() * TALL; pos[i * 3 + 2] = Math.random() * BOX; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    snow = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.12, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0 }));
    snow.frustumCulled = false;
    group.add(snow);
  }
  function updateSnow(dt, now, px, py, pz) {
    if (!snow) return;
    // in December it snows over the plazas only, twenty hours a day (plazaSnow.js); the winter preview, always
    const k = Math.max(winterL ? zoneAt2(WINTER, px, pz) : 0, plazaSnowAt(px, pz, Date.now()));
    snow.material.opacity = 0.92 * k;
    snow.visible = k > 0.01;
    if (!snow.visible) return;
    const a = snow.geometry.attributes.position.array;
    for (let i = 0; i < FLAKES; i++) {
      a[i * 3 + 1] -= (0.7 + (i % 7) * 0.08) * dt;
      a[i * 3] += Math.sin(now * 0.8 + i) * 0.25 * dt + 0.15 * dt;
      if (a[i * 3 + 1] < 0) a[i * 3 + 1] += TALL;
    }
    snow.geometry.attributes.position.needsUpdate = true;
    // the box of flakes wraps around you, so it never runs out
    const ox = Math.floor(px / BOX) * BOX, oz = Math.floor(pz / BOX) * BOX;
    snow.position.set(ox - BOX / 2, py - 4, oz - BOX / 2);
    for (let i = 0; i < FLAKES; i++) {
      const wx = a[i * 3] + snow.position.x, wz = a[i * 3 + 2] + snow.position.z;
      if (wx < px - BOX / 2) a[i * 3] += BOX; else if (wx > px + BOX / 2) a[i * 3] -= BOX;
      if (wz < pz - BOX / 2) a[i * 3 + 2] += BOX; else if (wz > pz + BOX / 2) a[i * 3 + 2] -= BOX;
    }
  }

  /* ---------- what's solid (added to each chunk as it comes in) ---------- */
  const solidOf = new Map();
  let tidyT = 0;
  function tidy(px, pz) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const key = ccx + i + ',' + (ccz + j), c = world.chunks.get(key);
      if (!c) continue;
      // each solid goes into its chunk once: all of them into a chunk just (re)built, and later the new ones
      const done = solidOf.get(key), from = done && done.ref === c.solids ? done.n : 0;
      if (from === solids.length) continue;
      solidOf.set(key, { ref: c.solids, n: solids.length });
      for (let k = from; k < solids.length; k++) {
        const s = solids[k];
        if (Math.floor(s.x / CHUNK) === ccx + i && Math.floor(s.z / CHUNK) === ccz + j) c.solids.push({ x: s.x, z: s.z, r: s.r, top: Infinity });
      }
      // the land's own trees make room round the middles, and round the snowmen and the Christmas tree
      for (const [hx, hz, hr] of hideAround) if (Math.abs(hx - px) < 90 && Math.abs(hz - pz) < 90) world.hideTreesNear(hx, hz, hr);
      if (sites) {
        world.hideTreesNear(sites.autumn.x, sites.autumn.z, 14);
        world.hideTreesNear(sites.winter.x, sites.winter.z, 16);
        for (const m of winterL.men) world.hideTreesNear(m.x, m.z, 3);
        world.hideTreesNear(winterL.xmas.x, winterL.xmas.z, 5);
      }
    }
  }

  // the walks' trees (the metasequoia avenue, the maple woods) and the autumn ground's take a grapple hook too
  world.addGrappleSource((px, pz, r, out) => {
    for (const t of trees) {
      const dx = t.x - px, dz = t.z - pz;
      if (dx * dx + dz * dz > r * r) continue;
      const I = TREE_INFO[t.kind]; if (!I) continue;
      out.push({ x: t.x, z: t.z, y: t.y, top: (I.crown[0] + I.crown[1]) * t.sc * (t.sy || 1), r: I.r * t.sc, key: 'season:' + Math.round(t.x) + ',' + Math.round(t.z) });
    }
  });

  return {
    place,
    get sites() { return sites; },
    update(dt, px, py, pz, camera = null, shadowBox = undefined) {
      if ((walkT -= dt) <= 0) { walkT = 1.2; addWalks(px, pz); nearWinter = winterNear(px, pz); if (nearWinter) fetchModels(); }
      if (!built) return;
      const near2 = (c) => (px - c.x) ** 2 + (pz - c.z) ** 2 < (REGION_R + TREE_SIGHT) ** 2;
      group.visible = nearWalk || nearWinter || (!!sites && (near2(sites.autumn) || near2(sites.winter)));
      if (!group.visible) return;
      showTrees(px, pz, camera);
      shadeTrees(shadowBox === undefined ? null : shadowBox);
      showNear(px, pz);
      if ((tidyT -= dt) <= 0) { tidyT = 0.5; tidy(px, pz); }
      updateLeaves(dt, windTime.value);
      updateSnow(dt, windTime.value, px, py, pz);
      if (party) party.update(dt, px, pz, performance.now());
    },
    /** the plazas' Christmas trees and party (xmasParty.js): chopped by actions.js, solid for the walker */
    get party() { return party; },
  };
}
