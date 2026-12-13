// Streams terrain chunks around the player: build near, drop far, cull off-screen.
import * as THREE from 'three';
import { hash2, vnoise } from './noise.js';
import { sample, biome, groundColor, splat, weights, autumnAt, winterAt } from './world.js';
import { createTerrainMaterial } from './terrainMaterial.js';
import { TYPES, TINT, TREE_MAT, LOW_GROWTH, TALL, pickVegetation } from './vegetation.js';
import { useTreeMaterials } from './glb.js';

useTreeMaterials(TREE_MAT); // models built to stand among the oaks wear the oaks' bark and leaves
import { CHOPPABLE, felled, poseTree, treeStretch } from './forestry.js';

import { CHUNK, CHUNK_RADIUS } from './reach.js';
export { CHUNK, CHUNK_RADIUS };
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
// phones stream a smaller ring of chunks (dense foliage is expensive)
// what grows in winter in place of each summer thing (chunks below)
const WINTER_KIND = { pine: 'snowpine', broad: 'snowpine', birch: 'snowpine', willow: 'snowpine', jungle: 'snowpine', rock: 'snowrock' };
const WINTER_SLEEP = new Set(['bush', 'fern', 'bigleaf', 'palm']);
const SEG = 32, RADIUS = CHUNK_RADIUS, STEP = CHUNK / SEG, VEG_GRID = 4;
/** chunks this close to yours (in chunks, rows and columns) keep their leaves whole and their trees in the shadow
 *  maps; every chunk further off draws thinned leaves and lets the shadow pass go — the same wood, a fraction of
 *  the overdraw and of the alpha-cutout shadow work */
const NEAR = 1;
/** collider radius per type, before instance scale: the trunk as it stands at body height, flare included —
 *  the jungle giant's root flare and buttress fins reach about a metre out, so its circle covers them */
const SHADOW_TALL = 24, SHADOW_SPREAD = 10; // m: the tallest thing a chunk grows above its ground, and how far a crown leans out
const TRUNK_R = { pine: 0.22, snowpine: 0.22, broad: 0.42, jungle: 1.1, palm: 0.3, cactus: 0.42, birch: 0.18, willow: 0.58 };
/** solid props: [collider radius, scale range [min, span]] before instance scale */
const PROPS = { seastack: [1.5, 0.8, 0.8], crag: [1.3, 0.5, 0.5], hoodoo: [1.2, 0.6, 0.7], stonehead: [2.4, 0.95, 0.25], redrock: [0, 0.6, 1.6], snowrock: [0, 0.6, 1.6], rock: [0, 0.6, 1.6] };
/** [centre height, radius] spheres approximating each tree type, before instance scale */
const OCCLUDERS = {
  pine: [[1.6, 2.1], [3.8, 1.6], [5.9, 1.1], [7.9, 0.6]],
  snowpine: [[1.6, 2.1], [3.8, 1.6], [5.9, 1.1], [7.9, 0.6]],
  broad: [[1.2, 0.5], [3.8, 2.0]],
  jungle: [[2, 0.6], [4.5, 0.6], [7.4, 3.0]],
  palm: [[2.5, 0.4], [5.3, 2.4]],
  birch: [[1.6, 0.3], [4.9, 1.6]],
  willow: [[1.3, 0.6], [3.6, 2.7]],
};

export class ChunkManager {
  constructor(scene) {
    this.scene = scene;
    this.mat = createTerrainMaterial();
    this.chunks = new Map();
    this.queue = []; // ground still to lay
    this.plant = []; // chunks whose ground stands, waiting for what grows on it (grow)
    this.center = '';
    this._dummy = new THREE.Object3D();
    this._col = new THREE.Color();
    this._tmp = [0, 0, 0];
    this._frustum = new THREE.Frustum();
    this._pm = new THREE.Matrix4();
  }

  /** lay a chunk's ground: the height field and its mesh. What grows on it follows a frame later (grow), so a
   *  frame that takes in new country pays for one of the two, never both */
  build(cx, cz) {
    const n = SEG + 1, W = SEG + 3, hg = new Float32Array(W * W);
    const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3);
    const cl = new Float32Array(n * n * 3), sw = new Float32Array(n * n * 4), dz = new Float32Array(n * n);
    const x0 = cx * CHUNK, z0 = cz * CHUNK;
    let hmin = 1e9, hmax = -1e9;
    const ss = [];
    // one extra ring of samples so normals match across chunk seams
    for (let j = -1; j <= SEG + 1; j++) for (let i = -1; i <= SEG + 1; i++) {
      const s = sample(x0 + i * STEP, z0 + j * STEP);
      hg[(j + 1) * W + i + 1] = s.h;
      if (i >= 0 && j >= 0 && i <= SEG && j <= SEG) ss[j * n + i] = s;
    }
    const tmp = this._tmp;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, s = ss[k], x = x0 + i * STEP, z = z0 + j * STEP, a = (j + 1) * W + i + 1;
      pos[k * 3] = x; pos[k * 3 + 1] = s.h; pos[k * 3 + 2] = z;
      const nx = hg[a - 1] - hg[a + 1], ny = 2 * STEP, nz = hg[a - W] - hg[a + W];
      const l = Math.hypot(nx, ny, nz);
      nor[k * 3] = nx / l; nor[k * 3 + 1] = ny / l; nor[k * 3 + 2] = nz / l;
      groundColor(s, x, z, tmp);
      cl[k * 3] = tmp[0]; cl[k * 3 + 1] = tmp[1]; cl[k * 3 + 2] = tmp[2];
      splat(s, sw, k * 4);
      dz[k] = weights(s)[0];
      if (s.h < hmin) hmin = s.h;
      if (s.h > hmax) hmax = s.h;
    }
    const idx = [];
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    geo.setAttribute('aW', new THREE.BufferAttribute(sw, 4));
    geo.setAttribute('aD', new THREE.BufferAttribute(dz, 1));
    geo.setIndex(idx);
    geo.computeBoundingSphere();

    const group = new THREE.Group();
    const ground = new THREE.Mesh(geo, this.mat);
    ground.receiveShadow = true;
    group.add(ground);

    this.scene.add(group);
    const sphere = new THREE.Sphere(
      new THREE.Vector3(x0 + CHUNK / 2, (hmin + hmax) / 2 + 4, z0 + CHUNK / 2),
      CHUNK * 0.75 + (hmax - hmin) / 2 + 8,
    );
    // the box everything in it stays inside (crowns lean a little over the edge; trees stand tall above the ground)
    const box = { x0: x0 - SHADOW_SPREAD, x1: x0 + CHUNK + SHADOW_SPREAD, z0: z0 - SHADOW_SPREAD, z1: z0 + CHUNK + SHADOW_SPREAD, y0: hmin - 2, y1: hmax + SHADOW_TALL };
    const key = cx + ',' + cz;
    // (trees, meshes and solids are filled in place by grow: other modules hold on to those)
    this.chunks.set(key, { cx, cz, group, geo, sphere, box, meshes: [], trees: new Map(), solids: [], grown: false, near: this._near(cx, cz), cast: true });
    this.plant.push(key);
  }

  /** set out what grows on a chunk that already stands (see build). Kept off the frame that laid the ground, so
   *  walking into new country never pays for both in one frame */
  grow(key) {
    const c = this.chunks.get(key);
    if (!c || c.grown) return;
    const { meshes, trees, solids } = this._vegetation(c.cx, c.cz, c.group);
    for (const m of meshes) c.meshes.push(m);
    for (const [k, t] of trees) c.trees.set(k, t);
    for (const s of solids) c.solids.push(s);
    c.grown = true;
    this._dress(c);
  }

  /** does this chunk stand close enough to be drawn whole and cast shadows? */
  _near(cx, cz) {
    if (!this.center) return false;
    const [kx, kz] = this.center.split(',').map(Number);
    return Math.abs(cx - kx) <= NEAR && Math.abs(cz - kz) <= NEAR;
  }

  /** dress a chunk for where it stands: leaves whole or thinned, its wood in the shadow maps or out of them */
  _dress(c) {
    for (const m of c.meshes) {
      const u = m.userData;
      m.castShadow = c.cast && (u.shadow === 'always' || (u.shadow === 'near' && c.near));
      if (u.thin) m.geometry = c.near ? u.full : u.thin;
    }
  }

  _vegetation(cx, cz, group) {
    const lists = {}, gn = CHUNK / VEG_GRID;
    for (let gj = 0; gj < gn; gj++) for (let gi = 0; gi < gn; gi++) {
      const wi = cx * gn + gi, wj = cz * gn + gj;
      const r = hash2(wi * 3 + 1, wj * 7 + 2);
      if (r > 0.82) continue;
      const x = (wi + hash2(wi, wj * 5 + 9)) * VEG_GRID, z = (wj + hash2(wi * 11 + 3, wj)) * VEG_GRID;
      const s = sample(x, z), b = biome(s);
      // landmarks: a rare colossal stone head somewhere in the dunes
      let t = b === 'desert' && hash2(wi * 13 + 5, wj * 29 + 1) < 0.00005 && s.h < 30 ? 'stonehead'
        : pickVegetation(b, r, s.h, vnoise(x * 0.0035 + 61, z * 0.0035 - 14)); // stand: which kind of wood grows here
      if (!t) continue;
      // autumn ground grows its own trees (seasons.js): the summer ones (and the mossy rocks) give way
      if (t !== 'stonehead' && autumnAt(x, z) > hash2(wi * 5 + 1, wj * 3 - 7)) continue;
      // winter: the woods stand as snowy firs (fewer of them), the rocks wear snow, the undergrowth sleeps; the
      // desert's own things stay as they are
      const wa = winterAt(x, z);
      if (wa > 0.3) {
        if (WINTER_KIND[t]) { if (hash2(wi * 11 - 3, wj * 7 + 5) < 0.3 * wa) continue; t = WINTER_KIND[t]; }
        else if (WINTER_SLEEP.has(t) && wa > hash2(wi * 3 + 8, wj * 13 - 2)) continue;
      }
      (lists[t] || (lists[t] = [])).push(x, s.h - 0.15, z, hash2(wi + 77, wj - 31), wi, wj);
    }
    const meshes = [], trees = new Map(), solids = [], dummy = this._dummy, col = this._col;
    for (const t in lists) {
      const L = lists[t], cnt = L.length / 6, typeMeshes = [];
      for (const [g, mat, tint, lod] of TYPES[t]) {
        // per-chunk geometry wrapper: shares the vertex buffers (and, for the far LOD, the thinned copy's), adds a
        // per-instance fade — the two dressings share one fade, so a tree stays half-faded whichever is drawn
        const geo = this._wrap(g, cnt);
        const lodGeo = lod ? this._wrap(lod, cnt, geo.attributes.aFade) : null;
        const im = new THREE.InstancedMesh(geo, mat, cnt);
        im.frustumCulled = false; // culled per chunk instead
        im.castShadow = true;
        // what it may throw shadows as (cull decides when, see _dress): the wood only close by, ground cover never
        im.userData.shadow = LOW_GROWTH.has(t) ? 'never' : TALL.has(t) ? 'near' : 'always';
        if (lodGeo) { im.userData.full = geo; im.userData.thin = lodGeo; }
        if (mat.userData.depth) im.customDepthMaterial = mat.userData.depth; // leaf-shaped shadows
        for (let q = 0; q < cnt; q++) {
          const rr = L[q * 6 + 3], P = PROPS[t], sc = P ? P[1] + rr * P[2] : 0.75 + rr * 0.6;
          dummy.position.set(L[q * 6], L[q * 6 + 1] - (t === 'stonehead' ? 0.6 : 0), L[q * 6 + 2]);
          dummy.rotation.set(0, rr * 6.283, 0);
          if (P && !P[0]) dummy.scale.set(sc * (1 + rr), sc * 0.65, sc); // boulders: squat
          else if (TRUNK_R[t] && t !== 'cactus') dummy.scale.set(sc, sc * treeStretch(rr), sc);
          else dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          im.setMatrixAt(q, dummy.matrix);
          if (tint) {
            const b = TINT[tint], v = 0.82 + rr * 0.36;
            col.setRGB(b[0] * v, b[1] * (0.9 + rr * 0.2), b[2] * v);
            im.setColorAt(q, col);
          }
        }
        group.add(im);
        meshes.push(im);
        typeMeshes.push(im);
      }
      if (CHOPPABLE.has(t)) {
        for (let q = 0; q < cnt; q++) {
          const rr = L[q * 6 + 3], key = L[q * 6 + 4] + ',' + L[q * 6 + 5];
          const tree = { key, type: t, x: L[q * 6], y: L[q * 6 + 1], z: L[q * 6 + 2], rr, sc: 0.75 + rr * 0.6, meshes: typeMeshes, idx: q, hidden: false, busy: false };
          if (felled.has(key)) { tree.hidden = true; poseTree(tree, 0, 0, 1, 0); }
          trees.set(key, tree);
          solids.push({ x: tree.x, z: tree.z, r: TRUNK_R[t] * tree.sc, top: Infinity, tree });
        }
      } else if (t === 'cactus' || PROPS[t]) {
        for (let q = 0; q < cnt; q++) {
          const rr = L[q * 6 + 3], x = L[q * 6], y = L[q * 6 + 1], z = L[q * 6 + 2], P = PROPS[t];
          if (t === 'cactus') solids.push({ x, z, r: TRUNK_R.cactus * (0.75 + rr * 0.6), top: Infinity });
          else if (P[0]) solids.push({ x, z, r: P[0] * (P[1] + rr * P[2]), top: Infinity }); // pillars and statues
          else {
            const sc = P[1] + rr * P[2];
            if (sc > 0.9) solids.push({ x, z, r: sc * (1 + rr * 0.5) * 0.8, top: y + sc * 0.6 });
          }
        }
      }
    }
    return { meshes, trees, solids };
  }

  /** one part's geometry for a chunk: shares the model's buffers, has its own index and a per-instance fade */
  _wrap(src, cnt, fade = null) {
    const geo = new THREE.BufferGeometry();
    geo.setIndex(src.index);
    for (const name in src.attributes) geo.setAttribute(name, src.attributes[name]);
    geo.setAttribute('aFade', fade || new THREE.InstancedBufferAttribute(new Float32Array(cnt).fill(1), 1));
    return geo;
  }

  drop(key) {
    const c = this.chunks.get(key);
    this.scene.remove(c.group);
    c.geo.dispose();
    for (const m of c.meshes) {
      if (m.userData.thin) m.userData.thin.dispose();
      m.geometry.dispose();
      m.dispose();
    }
    this.chunks.delete(key);
    const p = this.plant.indexOf(key);
    if (p >= 0) this.plant.splice(p, 1);
  }

  /** queue chunks around (px,pz); sync builds everything immediately */
  update(px, pz, sync = false) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK), key = ccx + ',' + ccz;
    if (key === this.center && !sync) return;
    this.center = key;
    for (const k of [...this.chunks.keys()]) {
      const [a, b] = k.split(',').map(Number);
      if (Math.abs(a - ccx) > RADIUS + 1 || Math.abs(b - ccz) > RADIUS + 1) this.drop(k);
    }
    this.queue = [];
    for (let j = -RADIUS; j <= RADIUS; j++) for (let i = -RADIUS; i <= RADIUS; i++) {
      if (!this.chunks.has(ccx + i + ',' + (ccz + j))) this.queue.push([ccx + i, ccz + j, i * i + j * j]);
    }
    this.queue.sort((a, b) => a[2] - b[2]);
    if (sync) {
      for (const q of this.queue) this.build(q[0], q[1]);
      this.queue = [];
      for (const k of this.plant) this.grow(k);
      this.plant = [];
    } else {
      // rows already standing close in keep their dressing in step with where you now are
      for (const c of this.chunks.values()) {
        const near = Math.abs(c.cx - ccx) <= NEAR && Math.abs(c.cz - ccz) <= NEAR;
        if (near !== c.near) { c.near = near; this._dress(c); }
      }
    }
  }

  /** build queued chunks a few at a time: at least one a frame, then more only while the frame's time allows
   *  (a phone builds one; a quick computer two). The ground goes down first and what grows on it the frame after,
   *  so new country comes in at the fogged edge without a hitch. */
  pump(perFrame = 2) {
    const t0 = performance.now(), budget = touch ? 3 : 5;
    for (let n = 0; n < perFrame && this.queue.length; n++) {
      if (n > 0 && performance.now() - t0 > budget * 0.6) break;
      const q = this.queue.shift();
      if (!this.chunks.has(q[0] + ',' + q[1])) this.build(q[0], q[1]);
    }
    for (let n = 0; n < perFrame && this.plant.length; n++) {
      if (n > 0 && performance.now() - t0 > budget) break;
      this.grow(this.plant.shift());
    }
  }

  /** solid colliders within ~4 m of (px,pz), written into out */
  solidsNear(px, pz, out) {
    out.length = 0;
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const s of c.solids) {
        if (s.tree && s.tree.hidden) continue;
        if (Math.abs(s.x - px) < 4 && Math.abs(s.z - pz) < 4) out.push(s);
      }
    }
    return out;
  }

  /** hide (and clear a way through) every tree within r of a point — a mine is dug where nothing grows */
  hideTreesNear(px, pz, r) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const t of c.trees.values()) {
        if (t.hidden) continue;
        if ((t.x - px) ** 2 + (t.z - pz) ** 2 > r * r) continue;
        t.hidden = true;
        poseTree(t, 0, 0, 1, 0);
      }
    }
  }

  /** every standing tree within r of a point (a plot to be cleared before a house goes up), written into out */
  treesWithin(px, pz, r, out = []) {
    out.length = 0;
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK), n = Math.ceil(r / CHUNK);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const t of c.trees.values()) {
        if (t.hidden) continue;
        if ((t.x - px) ** 2 + (t.z - pz) ** 2 <= r * r) out.push(t);
      }
    }
    return out;
  }

  /** tree record by key "wi,wj", if its chunk is loaded */
  treeAt(key) {
    const [wi, wj] = key.split(',').map(Number), gn = CHUNK / VEG_GRID;
    const c = this.chunks.get(Math.floor(wi / gn) + ',' + Math.floor(wj / gn));
    return c ? c.trees.get(key) : null;
  }

  /** closest standing tree within maxD of (px,pz) */
  nearestTree(px, pz, maxD) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    let best = null, bd = maxD * maxD;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const t of c.trees.values()) {
        if (t.hidden || t.busy) continue;
        const d = (t.x - px) ** 2 + (t.z - pz) ** 2;
        if (d < bd) { bd = d; best = t; }
      }
    }
    return best;
  }

  /**
   * Trees whose crown or trunk (rough spheres per type) the segment a→b passes through.
   * Used to dissolve trees standing between the camera and the hero.
   */
  treesOnSegment(ax, ay, az, bx, by, bz, out) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, len2 = dx * dx + dy * dy + dz * dz;
    const ccx = Math.floor(ax / CHUNK), ccz = Math.floor(az / CHUNK);
    out.clear();
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = this.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      for (const t of c.trees.values()) {
        if (t.hidden) continue;
        if (Math.abs(t.x - ax) > 16 || Math.abs(t.z - az) > 16) continue;
        for (const [cy, r] of OCCLUDERS[t.type]) {
          const ox = t.x - ax, oy = t.y + cy * t.sc - ay, oz = t.z - az, rr = r * t.sc + 0.3;
          const proj = Math.min(1, Math.max(0, (ox * dx + oy * dy + oz * dz) / len2));
          if (proj <= 0.02) continue;
          const px = ox - dx * proj, py = oy - dy * proj, pz = oz - dz * proj;
          if (px * px + py * py + pz * pz < rr * rr) { out.add(t); break; }
        }
      }
    }
    return out;
  }

  /** hide chunks outside the view, but keep nearby ones so they still cast shadows into it */
  /** box: the sun's shadow box (sky.js shadowBox) — a chunk whose footprint seen from the sun misses it can't throw
   *  a shadow into it, so its plants stay out of the shadow maps (each one is drawn there twice over otherwise) */
  /** farCut: chunks wholly further off than this (m) are not drawn (beyond the fog they would only be fog) */
  cull(camera, px, pz, box = null, farCut = Infinity) {
    this._pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._pm);
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    for (const c of this.chunks.values()) {
      const dx = c.sphere.center.x - px, dz = c.sphere.center.z - pz;
      const dist = Math.hypot(dx, dz);
      c.group.visible = dist - c.sphere.radius < farCut && (this._frustum.intersectsSphere(c.sphere) || dist < c.sphere.radius + 60);
      let cast = true;
      if (box && c.group.visible) {
        // the chunk's box seen from the sun: its eight corners on the shadow map's two axes
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        const b = c.box, f = box.focus, lx = box.lx, ly = box.ly;
        for (let k = 0; k < 8; k++) {
          const x = (k & 1 ? b.x1 : b.x0) - f.x, y = (k & 2 ? b.y1 : b.y0) - f.y, z = (k & 4 ? b.z1 : b.z0) - f.z;
          const u = x * lx.x + y * lx.y + z * lx.z, v = x * ly.x + y * ly.y + z * ly.z;
          if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
        }
        const e = box.ext + 2;
        cast = u1 > -e && u0 < e && v1 > -e && v0 < e;
      }
      // near: whole leaves and a place in the shadow maps (only the wood may throw; ground cover never does)
      const near = Math.abs(c.cx - ccx) <= NEAR && Math.abs(c.cz - ccz) <= NEAR;
      if (cast !== c.cast || near !== c.near) { c.cast = cast; c.near = near; this._dress(c); }
    }
  }
}
