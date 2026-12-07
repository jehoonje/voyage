// The autumn set (tools/autumn.blend.py → assets/models/autumn.glb), shown as a preview region: open the game with
// ?autumn and you start in the middle of a wide autumn plain, several hundred metres across — a sea of silver grass
// (억새) over straw-gold ground, groves of crimson maples and golden ginkgos, a few little wooden scarecrows — with
// leaves drifting down from the crowns. Inside it the summer trees and flowers give way (chunks.js, grass.js), so from
// the middle no green is in sight.
//
// The trees are built like the game's own (bark-textured trunks, crowns of leaf cards, treeModels.js) and wear the
// forest's own bark and the forest's foliage shader (wind, flutter, rim light); only the leaves' colour is autumn's,
// carried in the cards' vertex colours under a pale leaf-cluster texture painted here (textures.js).
// Nearby detail streams with you: tufts and 3D silver-grass clumps on a grid that wraps around the player, and only
// the trees within sight are drawn.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sample, biome, AUTUMN, autumnAt } from './world.js';
import { TREE_MAT, foliage } from './vegetation.js';
import { leafCluster } from './textures.js';
import { windTime } from './wind.js';
import { hash2, vnoise } from './noise.js';
import { CHUNK } from './chunks.js';

const FILE = 'assets/models/autumn.glb';
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const REGION_R = 420; // the autumn circle (all autumn to ~260 m from the middle, then fading back to summer)
const TREE_SIGHT = 170; // trees further than this are not drawn (the fog has them by then)
const TREE_KINDS = { mapleA: 'maple', mapleB: 'maple', ginkgo: 'ginkgo' };
/** trunk collider radius and how high the crown hangs (for falling leaves), before instance scale */
const TREE_INFO = { mapleA: { r: 0.4, crown: [5.0, 2.4] }, mapleB: { r: 0.38, crown: [4.6, 2.1] }, ginkgo: { r: 0.32, crown: [5.6, 1.7] } };
const LEAF_COLOURS = {
  maple: [[0.66, 0.08, 0.05], [0.88, 0.2, 0.07], [0.95, 0.45, 0.1], [0.96, 0.64, 0.17]],
  ginkgo: [[0.98, 0.8, 0.16], [0.99, 0.9, 0.34], [0.93, 0.7, 0.12]],
};
/** the detail grid around you: cell size and cells per side */
const NEAR_CELL = touch ? 1.6 : 1.35, NEAR_N = touch ? 22 : 30;

function rng(seed) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

/** grass and reeds bend with the wind from the root up (instanced: each clump has its own phase) */
function swaying(mat, amount) {
  mat.onBeforeCompile = (sh) => {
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
/** thin things (blades, plumes, a leaf) light the same from either side: the back face keeps the front's normal */
function twoSidedLight(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;\n#endif');
  };
  return mat;
}

/** adds a share of the surface's own colour as glow (keeps a small painted figure readable in shade) */
function selfLit(mat, k) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};`);
  };
  return mat;
}

export function createAutumn(scene, world) {
  const group = new THREE.Group();
  group.name = 'autumn';
  scene.add(group);
  const parts = {};
  let ready = false, site = null, built = false;

  const leafTex = leafCluster({ id: 41, count: 300, len: [12, 19], width: 0.42, hue: [30, 44], sat: [18, 30], light: [56, 78], twig: 2 });
  const leafMat = foliage(leafTex, { snow: 0 });
  const plain = (opts) => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...opts });
  const MAT = {
    bark_vc: TREE_MAT.bark,
    autumnleaf_vc: leafMat,
    agrass_vc: twoSidedLight(swaying(plain(), 0.06)),
    reed_vc: twoSidedLight(swaying(plain(), 0.05)),
    scare_vc: selfLit(plain(), 0.28), // a little light of its own, so the painted wood reads even with the sun behind it
    fleaf_vc: twoSidedLight(plain()),
  };

  new GLTFLoader().load(FILE, (gltf) => {
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld); // bake the file's y-up turn into the vertices
      parts[o.name] = { geo: g, mat: MAT[o.material.name] || plain() };
    });
    ready = true;
    if (site && !built) build();
  });

  /** an InstancedMesh of one part with room for `cap` copies (count set as they are placed) */
  function pool(name, cap, { shadow = true } = {}) {
    const p = parts[name];
    if (!p || !cap) return null;
    const geo = p.geo.clone();
    if (p.mat === TREE_MAT.bark || p.mat === leafMat) {
      // the forest's materials fade a tree the camera looks through by a per-tree value: these stay whole
      geo.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1), 1));
    }
    const im = new THREE.InstancedMesh(geo, p.mat, cap);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false; // placed around the player; the set changes as you walk
    im.castShadow = shadow;
    im.receiveShadow = true;
    if (p.mat === leafMat) im.customDepthMaterial = leafMat.userData.depth; // leaf-shaped shadows
    group.add(im);
    return im;
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  function put(im, i, t, sc = t.sc) {
    _e.set(0, t.yaw, 0); _q.setFromEuler(_e);
    _m.compose(_v.set(t.x, t.y, t.z), _q, _s.set(sc, sc * (t.sy || 1), sc));
    im.setMatrixAt(i, _m);
  }

  const ground = (x, z) => sample(x, z).h;
  const slope = (x, z, e = 1.5) => Math.hypot(ground(x + e, z) - ground(x - e, z), ground(x, z + e) - ground(x, z - e)) / (2 * e);
  const dry = (x, z) => { const s = sample(x, z); return s.h > 1.0 && !s.riv; };

  /** find a wide, mostly dry and gentle stretch near (x0, z0) for the plain, and set the autumn circle there */
  function place(x0, z0) {
    let best = null, bestScore = -1;
    for (let r = 0; r < 3000 && bestScore < 0.9; r += 60) {
      for (let a = 0; a < 6.283; a += 60 / Math.max(r, 60)) {
        const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, s = sample(x, z), b = biome(s);
        if ((b !== 'meadow' && b !== 'forest') || s.h < 2.5 || s.h > 24 || slope(x, z, 3) > 0.12) continue;
        let ok = 0, n = 0;
        for (const d of [40, 90, 150, 210]) for (let k = 0; k < 10; k++) {
          const px = x + Math.cos(k * 0.628 + d) * d, pz = z + Math.sin(k * 0.628 + d) * d, ps = sample(px, pz);
          n++;
          if (ps.h > 1.0 && ps.h < 34 && !ps.riv) ok++;
        }
        const score = ok / n;
        if (score > bestScore) { bestScore = score; best = [x, z]; }
        if (bestScore >= 0.9) break;
      }
    }
    const [cx, cz] = best || [x0, z0];
    site = { x: cx, z: cz };
    Object.assign(AUTUMN, { x: cx, z: cz, r: REGION_R });
    for (const k of [...world.chunks.keys()]) world.drop(k); // rebuilt with autumn ground and without the summer trees
    if (ready && !built) build();
    const a = 0.6, px = cx + Math.sin(a) * 6, pz = cz + Math.cos(a) * 6;
    return { x: px, z: pz, face: Math.atan2(cx - px, cz - pz) };
  }

  /* ---------- the region's fixed things: trees in groves, scarecrows ---------- */
  const trees = []; // { kind, x, y, z, sc, yaw, sy }
  const scarecrows = [];
  let pools = null;
  function build() {
    built = true;
    const R = rng(site.x * 13 + site.z * 7), { x: cx, z: cz } = site, RR = REGION_R * 0.92;
    // a jittered grid: most cells empty, groves where a slow noise says so; maples mostly, ginkgo stands here and there
    const CELL = 11;
    for (let gz = -RR; gz < RR; gz += CELL) for (let gx = -RR; gx < RR; gx += CELL) {
      const x = cx + gx + R() * CELL, z = cz + gz + R() * CELL;
      const a = autumnAt(x, z);
      if (a < 0.05 || (x - cx) ** 2 + (z - cz) ** 2 < 18 * 18) continue; // the open middle, around the first scarecrow
      const grove = vnoise(x * 0.011 + 5, z * 0.011 - 9);
      const p = (grove > 0.25 ? 0.6 : grove > 0.05 ? 0.12 : 0.015) * a;
      if (R() > p || !dry(x, z) || slope(x, z) > 0.3) continue;
      const kind = vnoise(x * 0.006 + 40, z * 0.006 + 12) > 0.12 ? 'ginkgo' : R() < 0.55 ? 'mapleA' : 'mapleB';
      trees.push({ kind, x, z, y: ground(x, z) - 0.15, sc: 0.85 + R() * 0.45, yaw: R() * 6.283, sy: 0.92 + R() * 0.18 });
    }
    // scarecrows: one in the middle looking toward where you start, a few more out in the grass
    scarecrows.push({ x: cx, z: cz, y: ground(cx, cz) - 0.04, sc: 1.15, yaw: 0.6 });
    for (let n = 0; n < 60 && scarecrows.length < 6; n++) {
      const a = R() * 6.283, r = 40 + R() * 180, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      if (!dry(x, z) || slope(x, z) > 0.2) continue;
      scarecrows.push({ x, z, y: ground(x, z) - 0.04, sc: 1 + R() * 0.25, yaw: R() * 6.283 });
    }
    const sc = pool('scarecrow', scarecrows.length);
    sc.receiveShadow = false; // the hat brim would leave the face in its own shade
    scarecrows.forEach((t, i) => put(sc, i, t));
    sc.count = scarecrows.length;
    sc.instanceMatrix.needsUpdate = true;

    const cap = Math.min(trees.length, touch ? 160 : 260);
    pools = {};
    for (const k of ['mapleA', 'mapleB', 'ginkgo']) pools[k] = [pool(k + '_trunk', cap), pool(k + '_crown', cap)];
    pools.grassA = pool('grassA', NEAR_N * NEAR_N, { shadow: false });
    pools.grassB = pool('grassB', NEAR_N * NEAR_N, { shadow: false });
    pools.reeds = pool('reedsS', NEAR_N * NEAR_N);
    makeLeaves();
  }

  /** draw only the trees within sight (re-sorted every few metres of walking) */
  let treesAt = null, near = [];
  function showTrees(px, pz) {
    if (treesAt && (px - treesAt[0]) ** 2 + (pz - treesAt[1]) ** 2 < 36) return;
    treesAt = [px, pz];
    const count = { mapleA: 0, mapleB: 0, ginkgo: 0 }, cap = pools.mapleA[0].instanceMatrix.count;
    near = [];
    const seen = trees.map((t) => [t, (t.x - px) ** 2 + (t.z - pz) ** 2]).filter((e) => e[1] < TREE_SIGHT * TREE_SIGHT).sort((a, b) => a[1] - b[1]);
    for (const [t, d2] of seen) {
      const k = t.kind;
      if (count[k] >= cap) continue;
      for (const im of pools[k]) put(im, count[k], t);
      count[k]++;
      if (d2 < 60 * 60) near.push(t);
    }
    for (const k in count) for (const im of pools[k]) { im.count = count[k]; im.instanceMatrix.needsUpdate = true; }
  }

  /** tufts and silver-grass clumps on a grid that wraps around you; re-laid when you cross a cell */
  let cellAt = '';
  function showNear(px, pz) {
    const ci = Math.floor(px / NEAR_CELL), cj = Math.floor(pz / NEAR_CELL), key = ci + ',' + cj;
    if (key === cellAt) return;
    cellAt = key;
    const n = { grassA: 0, grassB: 0, reeds: 0 }, half = NEAR_N / 2, reach = half * NEAR_CELL;
    for (let j = 0; j < NEAR_N; j++) for (let i = 0; i < NEAR_N; i++) {
      const wi = ci + i - half, wj = cj + j - half;
      const h0 = hash2(wi * 7 + 3, wj * 11 - 5), h1 = hash2(wi * 13 - 1, wj * 3 + 17), h2 = hash2(wi + 51, wj - 29);
      const x = (wi + h1) * NEAR_CELL, z = (wj + h2) * NEAR_CELL;
      const a = autumnAt(x, z);
      if (h0 > a) continue;
      const s = sample(x, z);
      if (s.h < 1.0 || s.riv) continue;
      const d = Math.hypot(x - px, z - pz), fade = 1 - Math.min(1, Math.max(0, (d - reach * 0.7) / (reach * 0.3)));
      if (fade <= 0.02 || (x - site.x) ** 2 + (z - site.z) ** 2 < 2.2) continue;
      const glade = vnoise(x * 0.045 + 3, z * 0.045 - 8) > 0.55; // the same open patches the card field leaves
      const pick = hash2(wi * 3 + 9, wj * 5 - 2);
      const kind = !glade && pick < 0.58 ? 'reeds' : pick < 0.78 ? 'grassA' : 'grassB';
      const t = { x, z, y: s.h - 0.02, yaw: h1 * 6.283, sc: (kind === 'reeds' ? 0.85 + h2 * 0.4 : 0.8 + h2 * 0.6) * fade };
      put(pools[kind], n[kind]++, t);
    }
    for (const k in n) { pools[k].count = n[k]; pools[k].instanceMatrix.needsUpdate = true; }
  }

  /* ---------- falling leaves: drifting down from the nearby crowns, tumbling, lying a while, then gone ---------- */
  let leaves = null;
  const L = [], LEAVES = touch ? 110 : 200;
  function makeLeaves() {
    const p = parts.leaf;
    if (!p) return;
    leaves = new THREE.InstancedMesh(p.geo, MAT.fleaf_vc, LEAVES);
    leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    leaves.frustumCulled = false;
    for (let i = 0; i < LEAVES; i++) {
      L.push({ x: 0, y: -999, z: 0, vy: 0, ph: Math.random() * 6.283, spin: 0, ax: new THREE.Vector3(), rest: 0.01 + Math.random() * 4, sc: 0, kind: 'maple', t: 0, col: Math.random() });
      leaves.setMatrixAt(i, _m.makeScale(0, 0, 0));
      leaves.setColorAt(i, _c.setRGB(1, 1, 1)); // the colour buffer exists from the start (set per leaf as it lets go)
    }
    group.add(leaves);
  }
  const _c = new THREE.Color();
  function spawn(l, i) {
    const t = near[Math.floor(Math.random() * near.length)];
    if (!t) { l.rest = 1 + Math.random() * 2; l.sc = 0; return; }
    const [cy, cr] = TREE_INFO[t.kind].crown;
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * cr * t.sc;
    l.kind = TREE_KINDS[t.kind];
    l.x = t.x + Math.sin(a) * r; l.z = t.z + Math.cos(a) * r;
    l.y = t.y + cy * t.sc * t.sy - Math.random() * 1.4;
    l.vy = 0.45 + Math.random() * 0.4;
    l.spin = (Math.random() - 0.5) * 7;
    l.ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    l.sc = 0.9 + Math.random() * 0.6;
    l.rest = 0; l.t = 0;
    const pal = LEAF_COLOURS[l.kind], k = pal[Math.floor(Math.random() * pal.length)];
    leaves.setColorAt(i, _c.setRGB(k[0], k[1], k[2]));
    leaves.instanceColor.needsUpdate = true;
  }
  const _q2 = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
  function updateLeaves(dt, now) {
    if (!leaves) return;
    for (let i = 0; i < LEAVES; i++) {
      const l = L[i];
      if (l.rest > 0) {
        l.rest -= dt; // lying on the grass a few seconds, then it sinks away and another lets go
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

  /* ---------- the trees and scarecrows are solid (added to each chunk as it comes in) ---------- */
  const solidOf = new Map(); // chunk key → its solids array we already filled
  let tidyT = 0;
  function tidy(px, pz) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const key = ccx + i + ',' + (ccz + j), c = world.chunks.get(key);
      if (!c || solidOf.get(key) === c.solids) continue;
      solidOf.set(key, c.solids);
      const inChunk = (o) => Math.floor(o.x / CHUNK) === ccx + i && Math.floor(o.z / CHUNK) === ccz + j;
      for (const t of trees) if (inChunk(t)) c.solids.push({ x: t.x, z: t.z, r: TREE_INFO[t.kind].r * t.sc, top: Infinity });
      for (const s of scarecrows) if (inChunk(s)) c.solids.push({ x: s.x, z: s.z, r: 0.3, top: Infinity });
    }
  }

  return {
    place,
    get site() { return site; },
    update(dt, px, pz) {
      if (!built || !pools) return;
      const inside = autumnAt(px, pz) > 0 || (px - site.x) ** 2 + (pz - site.z) ** 2 < (REGION_R + TREE_SIGHT) ** 2;
      group.visible = inside;
      if (!inside) return;
      showTrees(px, pz);
      showNear(px, pz);
      if ((tidyT -= dt) <= 0) { tidyT = 0.5; tidy(px, pz); }
      updateLeaves(dt, windTime.value);
    },
  };
}
