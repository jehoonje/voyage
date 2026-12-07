// The autumn set (tools/autumn.blend.py → assets/models/autumn.glb), shown as a preview grove: open the game with
// ?autumn and you start in a clearing gone gold — maples in crimson and orange, a stand of ginkgos, straw-gold tufts,
// silver grass nodding its plumes, a scarecrow — with leaves drifting down from the crowns.
//
// The trees are built like the game's own (bark-textured trunks, crowns of leaf cards, treeModels.js) and wear the
// forest's own bark and the forest's foliage shader (wind, flutter, rim light, snow); only the leaves' colour is
// autumn's, carried in the cards' vertex colours under a pale leaf-cluster texture painted here (textures.js).
// The ground under the grove turns too (world.js AUTUMN), so the meadow grass and the soil follow along.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sample, biome, AUTUMN } from './world.js';
import { TREE_MAT, foliage } from './vegetation.js';
import { leafCluster } from './textures.js';
import { windTime } from './wind.js';
import { CHUNK } from './chunks.js';

const FILE = 'assets/models/autumn.glb';
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const GROVE_R = 46; // the circle the grove fills (the ground turns over a little more)
const TREE_KINDS = { mapleA: 'maple', mapleB: 'maple', ginkgo: 'ginkgo' };
/** trunk collider radius and how high the crown hangs (for falling leaves), before instance scale */
const TREE_INFO = { mapleA: { r: 0.4, crown: [5.0, 2.4] }, mapleB: { r: 0.38, crown: [4.6, 2.1] }, ginkgo: { r: 0.32, crown: [5.6, 1.7] } };
const LEAF_COLOURS = {
  maple: [[0.66, 0.08, 0.05], [0.88, 0.2, 0.07], [0.95, 0.45, 0.1], [0.96, 0.64, 0.17]],
  ginkgo: [[0.98, 0.8, 0.16], [0.99, 0.9, 0.34], [0.93, 0.7, 0.12]],
};

// a little seeded randomness, so the grove is the same each time for the same spot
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

export function createAutumn(scene, world) {
  const group = new THREE.Group();
  group.name = 'autumn';
  scene.add(group);
  const parts = {}; // object name → geometry (already in the file's own frame)
  let ready = false, site = null, built = false;
  const trees = []; // { kind, x, y, z, sc }
  const solidsAdded = new WeakSet();

  // the leaves' texture: the oak's leaf cluster, painted pale and warm so the cards' colours show through
  const leafTex = leafCluster({ id: 41, count: 300, len: [12, 19], width: 0.42, hue: [30, 44], sat: [18, 30], light: [56, 78], twig: 2 });
  const leafMat = foliage(leafTex, { snow: 0 });
  const plain = (opts) => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...opts });
  /** thin things (blades, plumes, a leaf) light the same from either side: the back face keeps the front's normal */
  const twoSidedLight = (mat) => {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;\n#endif');
    };
    return mat;
  };
  const MAT = {
    bark_vc: TREE_MAT.bark,
    autumnleaf_vc: leafMat,
    agrass_vc: twoSidedLight(swaying(plain(), 0.06)),
    reed_vc: twoSidedLight(swaying(plain(), 0.05)),
    scare_vc: plain(),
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

  /** an InstancedMesh of one part, at the given transforms */
  function instanced(name, xs, { shadow = true, colours = null } = {}) {
    const p = parts[name];
    if (!p || !xs.length) return null;
    const geo = p.geo.clone();
    if (p.mat === TREE_MAT.bark || p.mat === leafMat) {
      // the forest's materials fade a tree the camera looks through by a per-tree value: these stay whole
      geo.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(xs.length).fill(1), 1));
    }
    const im = new THREE.InstancedMesh(geo, p.mat, xs.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    xs.forEach((t, i) => {
      e.set(0, t.yaw, 0); q.setFromEuler(e);
      m.compose(v.set(t.x, t.y, t.z), q, s.set(t.sc, t.sc * (t.sy || 1), t.sc));
      im.setMatrixAt(i, m);
      if (colours) im.setColorAt(i, colours[i]);
    });
    im.castShadow = shadow;
    im.receiveShadow = true;
    if (p.mat === leafMat) im.customDepthMaterial = leafMat.userData.depth; // leaf-shaped shadows
    im.computeBoundingSphere();
    group.add(im);
    return im;
  }

  const ground = (x, z) => sample(x, z).h;
  const slope = (x, z, e = 1.5) => Math.hypot(ground(x + e, z) - ground(x - e, z), ground(x, z + e) - ground(x, z - e)) / (2 * e);
  const dry = (x, z) => { const s = sample(x, z); return s.h > 1.2 && !s.riv; };

  /** find open, gentle ground near (x0, z0) for the grove and set the autumn circle there */
  function place(x0, z0) {
    let best = null;
    for (let r = 0; r < 1600 && !best; r += 12) {
      for (let a = 0; a < 6.283 && !best; a += 12 / Math.max(r, 12)) {
        const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, s = sample(x, z), b = biome(s);
        if ((b !== 'meadow' && b !== 'forest') || s.h < 2.5 || s.h > 22 || slope(x, z, 3) > 0.12) continue;
        let ok = 0;
        for (let k = 0; k < 12; k++) {
          const px = x + Math.cos(k * 0.52) * 24, pz = z + Math.sin(k * 0.52) * 24;
          if (dry(px, pz) && slope(px, pz) < 0.3) ok++;
        }
        if (ok >= 10) best = [x, z];
      }
    }
    const [cx, cz] = best || [x0, z0];
    site = { x: cx, z: cz };
    Object.assign(AUTUMN, { x: cx, z: cz, r: GROVE_R + 14 });
    // rebuild the chunks already standing, so their ground takes the autumn colour
    for (const k of [...world.chunks.keys()]) world.drop(k);
    if (ready && !built) build();
    // you start a few steps from the scarecrow, facing it
    const a = 0.6, px = cx + Math.sin(a) * 7.5, pz = cz + Math.cos(a) * 7.5;
    return { x: px, z: pz, face: Math.atan2(cx - px, cz - pz) };
  }

  function build() {
    built = true;
    const R = rng(site.x * 13 + site.z * 7), { x: cx, z: cz } = site;
    const far = (x, z, list, d) => list.every((t) => (t.x - x) ** 2 + (t.z - z) ** 2 > d * d);

    // trees: maples all round, a stand of ginkgos on one side
    const byKind = { mapleA: [], mapleB: [], ginkgo: [] };
    for (let n = 0; n < 900 && trees.length < 20; n++) {
      const a = R() * 6.283, r = 10 + Math.sqrt(R()) * (GROVE_R - 12);
      const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      if (!dry(x, z) || slope(x, z) > 0.28 || !far(x, z, trees, 7)) continue;
      const kind = Math.abs(Math.atan2(Math.sin(a - 2.4), Math.cos(a - 2.4))) < 0.8 ? 'ginkgo' : R() < 0.55 ? 'mapleA' : 'mapleB';
      const t = { kind, x, z, y: ground(x, z) - 0.15, sc: 0.85 + R() * 0.4, yaw: R() * 6.283, sy: 0.92 + R() * 0.18 };
      trees.push(t);
      byKind[kind].push(t);
    }
    for (const k in byKind) { instanced(k + '_trunk', byKind[k]); instanced(k + '_crown', byKind[k]); }

    // a scarecrow in the middle, looking toward where you start
    instanced('scarecrow', [{ x: cx, z: cz, y: ground(cx, cz) - 0.05, sc: 1, yaw: 0.6 }]);

    // straw-gold tufts, thick near the middle and thinning out at the edge
    const tufts = { grassA: [], grassB: [] }, N = touch ? 750 : 1400;
    for (let n = 0; n < N * 2 && tufts.grassA.length + tufts.grassB.length < N; n++) {
      const a = R() * 6.283, r = Math.sqrt(R()) * GROVE_R;
      if (R() > 1 - (r / GROVE_R) ** 3 * 0.85) continue;
      const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      if (!dry(x, z) || (x - cx) ** 2 + (z - cz) ** 2 < 1.2 || !far(x, z, trees, 0.9)) continue;
      (R() < 0.7 ? tufts.grassA : tufts.grassB).push({ x, z, y: ground(x, z), sc: 0.75 + R() * 0.7, yaw: R() * 6.283 });
    }
    instanced('grassA', tufts.grassA, { shadow: false });
    instanced('grassB', tufts.grassB, { shadow: false });

    // silver grass in drifts
    const reeds = [];
    for (let p = 0; p < 7; p++) {
      const a = R() * 6.283, r = 9 + R() * (GROVE_R - 14), px = cx + Math.sin(a) * r, pz = cz + Math.cos(a) * r;
      for (let k = 0, n = 5 + Math.floor(R() * 6); k < n; k++) {
        const x = px + (R() - 0.5) * 6, z = pz + (R() - 0.5) * 6;
        if (!dry(x, z) || !far(x, z, trees, 1.6)) continue;
        reeds.push({ x, z, y: ground(x, z), sc: 0.85 + R() * 0.35, yaw: R() * 6.283 });
      }
    }
    instanced('reeds', reeds);

    makeLeaves();
  }

  /* ---------- falling leaves: drifting down from the crowns, tumbling, lying a while, then gone ---------- */
  let leaves = null, L = [];
  const LEAVES = touch ? 110 : 200;
  function makeLeaves() {
    const p = parts.leaf;
    if (!p) return;
    leaves = new THREE.InstancedMesh(p.geo, MAT.fleaf_vc, LEAVES);
    leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    leaves.frustumCulled = false;
    leaves.castShadow = false;
    const c = new THREE.Color();
    for (let i = 0; i < LEAVES; i++) {
      const l = { x: 0, y: -999, z: 0, vy: 0, ph: Math.random() * 6.283, spin: 0, ax: new THREE.Vector3(), rest: 0, sc: 1, kind: 'maple', t: 0 };
      L.push(l);
      spawn(l, true);
      const pal = LEAF_COLOURS[l.kind];
      const k = pal[Math.floor(Math.random() * pal.length)];
      leaves.setColorAt(i, c.setRGB(k[0], k[1], k[2]));
    }
    group.add(leaves);
  }
  function spawn(l, anyHeight) {
    const t = trees[Math.floor(Math.random() * trees.length)];
    if (!t) return;
    const [cy, cr] = TREE_INFO[t.kind].crown;
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * cr * t.sc;
    l.kind = TREE_KINDS[t.kind];
    l.x = t.x + Math.sin(a) * r; l.z = t.z + Math.cos(a) * r;
    l.ground = ground(l.x, l.z) + 0.03;
    const top = t.y + cy * t.sc * t.sy;
    l.y = anyHeight ? l.ground + Math.random() * (top - l.ground) : top - Math.random() * 1.2;
    l.vy = 0.45 + Math.random() * 0.4;
    l.spin = (Math.random() - 0.5) * 7;
    l.ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    l.sc = 0.9 + Math.random() * 0.6;
    l.rest = 0; l.t = 0;
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  function updateLeaves(dt, now) {
    if (!leaves) return;
    for (let i = 0; i < LEAVES; i++) {
      const l = L[i];
      if (l.rest > 0) {
        // lying on the grass: a few seconds, then it sinks away and another one lets go
        l.rest -= dt;
        if (l.rest <= 0) spawn(l, false);
      } else {
        l.t += dt;
        // swinging side to side like a pendulum as it falls, carried a little downwind
        const sw = Math.sin(now * 1.6 + l.ph);
        l.x += (0.35 + Math.cos(now * 0.7 + l.ph) * 0.6) * dt + Math.cos(l.ph) * sw * 0.6 * dt;
        l.z += 0.22 * dt + Math.sin(l.ph) * sw * 0.6 * dt;
        l.y -= l.vy * (0.75 + 0.5 * Math.abs(sw)) * dt;
        const g = ground(l.x, l.z) + 0.03;
        if (l.y <= g) { l.y = g; l.rest = 3 + Math.random() * 6; }
      }
      const lying = l.rest > 0;
      if (lying) _q.setFromAxisAngle(_up, l.ph);
      else {
        _q.setFromAxisAngle(l.ax, l.t * l.spin + l.ph);
        _q2.setFromAxisAngle(_up, Math.sin(now * 1.6 + l.ph) * 0.8);
        _q.premultiply(_q2);
      }
      const fade = lying ? Math.min(1, l.rest / 1.2) : Math.min(1, l.t * 3);
      _m.compose(_v.set(l.x, l.y, l.z), _q, _s.setScalar(l.sc * fade));
      leaves.setMatrixAt(i, _m);
    }
    leaves.instanceMatrix.needsUpdate = true;
  }

  /* ---------- keep the grove solid and clear of the chunks' own trees (chunks come and go) ---------- */
  let tidyT = 0;
  function tidy() {
    const solids = [...trees.map((t) => ({ x: t.x, z: t.z, r: TREE_INFO[t.kind].r * t.sc, top: Infinity })), { x: site.x, z: site.z, r: 0.35, top: Infinity }];
    for (const s of solids) {
      const c = world.chunks.get(Math.floor(s.x / CHUNK) + ',' + Math.floor(s.z / CHUNK));
      if (!c) continue;
      if (!solidsAdded.has(c.solids)) { solidsAdded.add(c.solids); c.solids.autumn = 0; }
      if (c.solids.autumn >= solids.length) continue;
      c.solids.push(s);
    }
    for (const s of solids) {
      const c = world.chunks.get(Math.floor(s.x / CHUNK) + ',' + Math.floor(s.z / CHUNK));
      if (c) c.solids.autumn = solids.length;
    }
    for (const t of trees) world.hideTreesNear(t.x, t.z, 3.2 * t.sc); // the forest's own trees make room
    world.hideTreesNear(site.x, site.z, 26); // the open middle of the grove is all autumn
  }

  return {
    place,
    get site() { return site; },
    update(dt, px, pz) {
      if (!built) return;
      const near = (px - site.x) ** 2 + (pz - site.z) ** 2 < 140 * 140;
      group.visible = near;
      if (!near) return;
      if ((tidyT -= dt) <= 0) { tidyT = 1; tidy(); }
      updateLeaves(dt, windTime.value);
    },
  };
}
