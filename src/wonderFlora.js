// Drawing the plants wonderFloraPlan.js lays out: the riverside wood round the great falls, the scrub round the salt
// flat, the swamps' cypresses, reeds and lilies, and the blossom hills' cherries, shrubs, stones and wildflowers. The models are TreeGen Studio presets (MIT, see LICENSES.md)
// baked by tools/flora-bake.mjs to public/assets/models/wonder-flora.glb and swamp-flora.glb: a reduced mesh per
// plant, bark and leaf cards with small textures.
//
// Nothing is fetched until you come near (within ~700 m of a wonder, or into swamp country). Each part of each kind
// is one InstancedMesh; a few times a second it is filled with the copies close enough to see (each kind has its own
// reach) and not behind you, so only what can be seen is drawn. Leaves sway a little in the wind. Tree trunks are
// solid for the walker (added to the land's chunks as they come in, like the seasons' trees).
import { wedgeOf, outside } from './wedge.js';
import * as THREE from 'three';
import { gltfLoader } from './glb.js';
import { liteCards, liteTrunk } from './lite.js';
import { rimLight } from './wind.js';
import { CHUNK } from './reach.js';
import { fallsOf, saltOf } from './wonders.js';
import { swampField, SWAMP_FROM } from './swamp.js';
import { FLORA_KINDS, TREE_KINDS, SHADOW_KINDS, planFalls, planSalt, planSwampCell, SWAMP_CELL, planBlossomCell, BLOSSOM_CELL, planBloomCell, BLOOM_CELL, planDesertCell, DESERT_CELL, planMeadowCell, MEADOW_CELL } from './wonderFloraPlan.js';
import { BLOSSOM } from './blossom.js';
import { sample, biome } from './world.js';
import { LOOP, home, gather, stale, as, FLAT } from './curl/loop.js';
import { groundVersion, changedSince, onPlot } from './homeGround.js';

const FILES = { wonder: 'assets/models/wonder-flora.glb', swamp: 'assets/models/swamp-flora.glb', blossom: 'assets/models/blossom-flora.glb', desert: 'assets/models/desert-flora.glb', meadow: 'assets/models/meadow-flora.glb' };
/** the big riverside and swamp trees: a lighter make past this far (m), as the blossom hills' trees have */
const AUTO_LOD = new Set(['alderA', 'alderB', 'birch', 'cypressA', 'cypressB', 'tupelo', 'joshua', 'joshuaB']), AUTO_LOD_AT = 80;
/** the blossom hills', for a phone to run cool in them (jehoon, Dec 31: "벚꽃동산에서 발열좀잡아줘"). The shrubs, 3 300 triangles each and hundreds
 *  about, had no lighter make at all; the trees' lighter make was drawn whole out to where they end, into the sun's shadow maps too,
 *  far beyond those. kind → [[its lighter makes, how far on each begins (m, before REACH), with its bark or not], …] */
const LIGHTER = { azalea: [['azaleaLite', 30, true], ['azaleaFar', 78, false]], spirea: [['spireaLite', 30, true], ['spireaFar', 78, false]] };
for (const k of ['cherryAFar', 'cherryBFar', 'cherryCFar', 'redbudFar', 'cherryOldFar', 'tibetanFar', 'peachFar', 'almondFar']) LIGHTER[k] = [[k + 'ther', 112, true]];
const NEAR_AT = 700; // m from a wonder's middle: fetch and lay out its plants
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const REACH = touch ? 0.75 : 1; // phones draw a little less far
/** m: how far the blossom hills' trees stand (wonderFloraPlan.js far) */
export const TREES_TO = 330 * REACH;
/** m: what stands beside the picture matters only for the shadow it throws into it: the sun's shadow maps reach no further (sky.js EXT, set a little ahead of one) */
const SHADE_TO = touch ? 78 : 108;
const SWAMP_REACH = 320; // m: swamp cells are laid out this far round you (and dropped again past 1.5×)
const BLOSSOM_REACH = 350, BLOOM_REACH = 96; // m: the blossom hills' trees and stones, and their wildflowers (close round you only)
const MEADOW_REACH = 80; // m: the open country's wildflowers, close round you
const DESERT_REACH = 260; // m: desert cells laid out round you (dropped again past 1.5×)

export function createWonderFlora(scene, world, camera) {
  const group = new THREE.Group();
  group.name = 'wonderFlora';
  group.visible = false;
  scene.add(group);
  const wind = { value: 0 };
  const files = { wonder: 'idle', swamp: 'idle', blossom: 'idle', desert: 'idle', meadow: 'idle' }; // idle → loading → ready
  const sites = { falls: null, salt: null }; // the planned plants of each wonder, once laid out
  const cells = new Map(); // swamp: 'ci,cj' -> plants
  const bigCells = new Map(), bloomCells = new Map(); // the blossom hills: trees, shrubs and stones; wildflowers
  const desertCells = new Map(), meadowCells = new Map(); // the deserts, and the open country's wildflowers: 'ci,cj' -> plants
  const meshes = {}; // kind -> [InstancedMesh]
  const solidsAdded = new WeakMap(); // a chunk's solids list -> the plants already in it

  function material(src, leaf, lit, asPainted, glow = 0, soft = 0) {
    // The game's picture is drawn with colours just as they are painted (main.js: no colour management, a linear
    // output), so a texture marked sRGB, as every .glb's is, gets decoded on its way in and never encoded again: a mid
    // green of 0.46 comes out at 0.18, and an alder's bark (0.3) all but black — next to the land's own birches and
    // oaks, whose textures are read as they are, a tree with no light on it. So the riverside trees' are too.
    if (asPainted && src.map && src.map.colorSpace !== THREE.NoColorSpace) { src.map.colorSpace = THREE.NoColorSpace; src.map.needsUpdate = true; }
    const m = new THREE.MeshLambertMaterial({
      map: src.map || null, vertexColors: !!src.vertexColors, side: leaf ? THREE.DoubleSide : THREE.FrontSide,
      alphaTest: leaf ? 0.5 : 0,
    });
    m.color.setScalar(leaf ? lit : asPainted ? 1.3 : soft ? 2.1 : 1.1); // (the cherries' bark a warm brown-grey, not black)
    if (leaf && glow && m.map) { m.emissive.setScalar(glow); m.emissiveMap = m.map; } // blossom: pink even in the crown's shade
    if (leaf) {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uWind = wind;
        sh.uniforms.uSoft = { value: soft };
        // foliage lighting: a crown is lit as a soft whole (normals leaning up toward the sky), and both faces of a
        // leaf card alike (else every card turned away from the sun shows black)
        // soft: the blossom hills' plants in soft, milky colours, not loud primaries (lighter, less saturated)
        sh.fragmentShader = 'uniform float uSoft;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  if (uSoft > 0.) { float sl = dot(diffuseColor.rgb, vec3(.299, .587, .114));
    vec3 sp = 1. - (1. - mix(vec3(sl), diffuseColor.rgb, 1. - .55 * uSoft)) * (1. - .3 * uSoft);
    diffuseColor.rgb = mix(diffuseColor.rgb, sp, min(1., uSoft * 1.6)); }`);
        // far off the leaf texture is read from its small copies, where each leaf's alpha is thinned out and the cut-off
        // would leave a bare tree: the alpha is given back as much as the copy is smaller
        sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
#ifdef USE_MAP
  { vec2 tq = vMapUv * vec2(textureSize(map, 0)); vec2 tx = dFdx(tq), ty = dFdy(tq);
    diffuseColor.a *= 1. + .55 * clamp(.5 * log2(max(max(dot(tx, tx), dot(ty, ty)), 1.)), 0., 6.); }
#endif
#include <alphatest_fragment>`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
        if (asPainted) { // light coming through the crown by day, so its far side is not a silhouette (the land's own trees: vegetation.js)
          sh.uniforms.uRim = rimLight;
          sh.fragmentShader = 'uniform float uRim;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * uRim * .7;\n#include <opaque_fragment>');
        }
        sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  objectNormal = normalize(mix(objectNormal, vec3(0., 1., 0.), 0.6));`).replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  { vec2 ip = instanceMatrix[3].xz; float k = max(0., position.y - 0.25);
    float ph = uWind * 1.7 + ip.x * 0.11 + ip.y * 0.07 + position.x * 0.6;
    transformed.x += sin(ph) * 0.022 * k; transformed.z += cos(ph * 0.8) * 0.016 * k; }
  #endif`);
      };
      m.customProgramCacheKey = () => (asPainted ? 'wonderFloraLeafLit' : 'wonderFloraLeaf');
    }
    return m;
  }

  /** how softly coloured a kind's leaves and petals are (0: as baked): the blossom hills' plants, pastel */
  function softOf(kind) {
    const K = FLORA_KINDS[kind];
    if (K.soft != null) return K.soft;
    return K.file === 'blossom' ? (TREE_KINDS.has(kind) ? 0.3 : 0.6) : 0;
  }

  /** room for this many copies of a kind at once */
  function capOf(kind) {
    const K = FLORA_KINDS[kind];
    if (K.cap) return K.cap;
    let n = 0;
    for (const site of [sites.falls, sites.salt]) if (site) for (const p of site) if (p.kind === kind) n++;
    return Math.max(1, n || 400);
  }

  function load(file) {
    files[file] = 'loading';
    gltfLoader().load(FILES[file], (gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const parts = {};
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        const name = o.name.replace(/_(leaf|bark)$/, ''), leaf = /_leaf$/.test(o.name);
        if (!FLORA_KINDS[name]) return;
        const geo = o.geometry.clone();
        geo.applyMatrix4(o.matrixWorld);
        // the baked colours carry TreeGen's own shading, dark inside the crown (its leaf shader lit them up again
        // with light coming through the leaves, which plain Lambert does not do): halfway back up toward white
        // (the riverside trees' bark too: it was baked at half its brightness)
        const c = geo.attributes.color, asPainted = !!FLORA_KINDS[name].asPainted;
        if (c && (leaf || asPainted)) {
          const a = new Float32Array(c.count * 3);
          for (let i = 0; i < c.count; i++) { a[i * 3] = 0.5 + 0.5 * c.getX(i); a[i * 3 + 1] = 0.5 + 0.5 * c.getY(i); a[i * 3 + 2] = 0.5 + 0.5 * c.getZ(i); }
          geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
        }
        (parts[name] || (parts[name] = [])).push({ geo, mat: material(o.material, leaf, FLORA_KINDS[name].lit, asPainted, FLORA_KINDS[name].glow, softOf(name)), leaf });
      });
      for (const kind in parts) make(kind, parts[kind]);
      // the riverside and swamp trees had no lighter make for far off (the blossom hills' have theirs): one made here,
      // its leaf cards thinned to half and grown, its bark simplified (lite.js), drawn past AUTO_LOD_AT like theirs.
      // A kind every 400 ms (each takes up to a tenth of a second), till then the whole tree is drawn as before.
      let wait = 400;
      for (const kind of Object.keys(parts)) {
        const K = FLORA_KINDS[kind];
        if (K.lod || !AUTO_LOD.has(kind)) continue;
        setTimeout(() => {
          const far = kind + 'Far';
          if (!FLORA_KINDS[far]) FLORA_KINDS[far] = { ...K, r: 0, cap: capOf(kind) };
          make(far, parts[kind].map(({ geo, mat, leaf }) => ({ geo: leaf ? liteCards(geo) : liteTrunk(geo), mat, leaf })));
          K.lod = far; K.lodAt = AUTO_LOD_AT; lastFill.t = 0;
        }, wait);
        wait += 400;
      }
      for (const kind of Object.keys(parts)) {
        let from = kind, list = parts[kind];
        for (const [far, at, bark] of LIGHTER[kind] || []) {
          setTimeout(() => {
            list = list.filter((q) => q.leaf || bark).map(({ geo, mat, leaf }) => ({ geo: leaf ? liteCards(geo) : liteTrunk(geo), mat, leaf }));
            FLORA_KINDS[far] ||= { ...FLORA_KINDS[kind], r: 0, lod: null, cap: capOf(kind) };
            make(far, list); if (at > 70) for (const im of meshes[far]) im.receiveShadow = false; /* (beyond the shadow maps) */ FLORA_KINDS[from].lod = far; FLORA_KINDS[from].lodAt = at; from = far; lastFill.t = 0;
          }, wait);
          wait += 250;
        }
      }
      files[file] = 'ready';
      lastFill.t = 0;
    }, undefined, () => { files[file] = 'idle'; });
  }

  /** a kind's instanced meshes, one per part (bark, leaves) */
  function make(kind, list) {
    meshes[kind] = list.map(({ geo, mat, leaf }) => {
      const im = new THREE.InstancedMesh(geo, mat, capOf(kind));
      im.name = 'flora_' + kind + (leaf ? '_leaf' : '_bark');
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.count = 0;
      const tree = SHADOW_KINDS.has(kind);
      im.castShadow = tree;
      im.receiveShadow = true;
      if (tree && leaf) im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: 0.5 });
      group.add(im);
      return im;
    });
  }

  /** a wonder laid out after its kinds' meshes were made may need more room in them */
  function regrow() {
    for (const kind in meshes) {
      const cap = capOf(kind);
      if (meshes[kind][0].instanceMatrix.count >= cap) continue;
      meshes[kind] = meshes[kind].map((old) => {
        const im = new THREE.InstancedMesh(old.geometry, old.material, cap);
        Object.assign(im, { name: old.name, castShadow: old.castShadow, receiveShadow: true, customDepthMaterial: old.customDepthMaterial });
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.count = 0;
        group.remove(old); old.dispose(); group.add(im);
        return im;
      });
    }
  }

  function* lists(noFlowers = false) {
    if (sites.falls) yield sites.falls;
    if (sites.salt) yield sites.salt;
    for (const c of cells.values()) if (c.length) yield c;
    for (const c of bigCells.values()) if (c.length) yield c;
    for (const c of desertCells.values()) if (c.length) yield c;
    if (!noFlowers) for (const c of meadowCells.values()) if (c.length) yield c;
    if (!noFlowers) for (const c of bloomCells.values()) if (c.length) yield c; // (no trunks or stones among them)
  }

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  let treesTo = Infinity; const near = [];
  const fwd = new THREE.Vector3(), lastFill = { x: Infinity, z: Infinity, a: 0, e: 0, t: 0 };
  /** fill each kind's meshes with the copies in reach and not behind you (nearest first if a kind runs out of room) */
  function fill(px, pz) {
    camera.getWorldDirection(fwd);
    const fl = Math.hypot(fwd.x, fwd.z) || 1, fx = fwd.x / fl, fz = fwd.z / fl;
    const cx = camera.position.x, cz = camera.position.z, cone = wedgeOf(camera, Math.asin(Math.max(-1, Math.min(1, fwd.y))), 0.4, 0.35, 60); // (nothing beside the picture, but for the trees near by, whose shadows fall into it)
    const n = {}; let seen = 0;
    for (const kind in meshes) n[kind] = 0;
    for (const list of lists()) {
      for (const p of list) {
        const K = FLORA_KINDS[p.kind], far = K.far * REACH, dx = p.x - px, dz = p.z - pz, d2 = dx * dx + dz * dz;
        if (d2 > far * far || (d2 > treesTo * treesTo && K.file === 'blossom' && TREE_KINDS.has(p.kind))) continue;
        let kind = p.kind; for (let q = K; q.lod && d2 > (q.lodAt * REACH) ** 2; q = FLORA_KINDS[kind]) kind = q.lod; // (far off: its lighter makes)
        const ims = meshes[kind];
        if (!ims) continue;
        const ex = p.x - cx, ez = p.z - cz, el = Math.hypot(ex, ez);
        if (el > 30 && (ex * fx + ez * fz) / el < -0.15) continue; // behind you
        if (cone && (d2 > SHADE_TO * SHADE_TO || !SHADOW_KINDS.has(p.kind)) && outside(cone, p.x, p.z, 16)) continue;
        const o = near[seen] || (near[seen] = { p: null, kind: '', d: 0 }); seen++; o.p = p; o.kind = kind; o.d = ex * ex + ez * ez;
      }
    }
    // the nearest first: what stands behind is then hidden by what is already there, and its leaves need not be painted (crowns
    // behind crowns, flowers behind flowers: most of what the hills cost a phone's graphics card)
    near.length = seen; near.sort((a, b) => a.d - b.d);
    for (const { p, kind } of near) {
      const ims = meshes[kind], i = n[kind];
      if (i >= ims[0].instanceMatrix.count) continue;
      n[kind]++;
      _e.set(0, p.yaw, 0); _q.setFromEuler(_e);
      _m.compose(_v.set(p.x, p.y, p.z), _q, _s.setScalar(p.sc));
      for (const im of ims) im.setMatrixAt(i, _m);
    }
    for (const kind in meshes) for (const im of meshes[kind]) {
      if (!n[kind] && !im.count) continue;
      im.count = n[kind]; if (!im.count) continue;
      im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, im.count * 16); im.instanceMatrix.needsUpdate = true; // (only what is in use goes to the graphics card)
      im.computeBoundingSphere();
    }
  }

  /** tree trunks into the land's chunks round you (each once per chunk; again when the chunk is rebuilt) */
  function solids(px, pz) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = world.chunks.get(ccx + i + ',' + (ccz + j));
      if (!c) continue;
      let done = solidsAdded.get(c.solids);
      if (!done) solidsAdded.set(c.solids, (done = new Set()));
      for (const list of lists(true)) for (const p of list) {
        if (!p.r || done.has(p) || Math.floor(p.x / CHUNK) !== ccx + i || Math.floor(p.z / CHUNK) !== ccz + j) continue;
        done.add(p);
        c.solids.push({ x: p.x, z: p.z, r: p.r, top: Infinity, flora: p });
      }
    }
  }

  /** one cell of a country as the ring of the blossom hills has it (curl/loop.js): out of the true cells that lie there */
  const kept = new Map();
  function round(plan, size, ci, cj) {
    return gather(ci * size, cj * size, (ci + 1) * size, (cj + 1) * size, (x0, z0, x1, z1) => {
      const out = []; for (let j = Math.floor(z0 / size); j * size < z1; j++) for (let i = Math.floor(x0 / size); i * size < x1; i++) {
        const k = size + ':' + (plan === planBlossomCell ? 'b' : plan === planBloomCell ? 'f' : plan === planSwampCell ? 's' : plan === planMeadowCell ? 'm' : 'd') + i + ',' + j; let l = kept.get(k); if (!l) { if (kept.size > 60) kept.delete(kept.keys().next().value); kept.set(k, l = plan(i, j).filter((p) => !onPlot(p.x, p.z, p.r || 0))); }
        for (const p of l) if (p.x >= x0 && p.x < x1 && p.z >= z0 && p.z < z1) out.push(p);
      } return out;
    });
  }
  let loopV = LOOP.v;
  /** the ring's seam came or went: the cells it lies on are laid anew */
  function resewn() {
    loopV = LOOP.v; kept.clear(); lastFill.t = 0;
    for (const [map, size] of [[cells, SWAMP_CELL], [bigCells, BLOSSOM_CELL], [bloomCells, BLOOM_CELL], [desertCells, DESERT_CELL], [meadowCells, MEADOW_CELL]]) for (const key of [...map.keys()]) { const [ci, cj] = key.split(',').map(Number); if (stale(ci * size, cj * size, (ci + 1) * size, (cj + 1) * size)) map.delete(key); }
  }
  /** cells of a laid-out country (the swamps, the blossom hills): a few new ones round you each frame (nearest
   *  first), the far ones dropped */
  const laid = new Map(); let staged = null; // (how each was last laid; the same as they truly lie, made ready while the ring stands: stage)
  function layCells(map, size, reach, plan, px, pz, budget = 3, from = null) {
    if (!staged || !staged.busy) laid.set(map, [size, reach, plan]);
    const ci0 = Math.floor(px / size), cj0 = Math.floor(pz / size), R = Math.ceil(reach / size);
    let made = 0;
    for (let ring = 0; ring <= R && made < budget; ring++) {
      for (let j = -ring; j <= ring && made < budget; j++) for (let i = -ring; i <= ring && made < budget; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        const key = (ci0 + i) + ',' + (cj0 + j);
        if (map.has(key)) continue;
        if (from && from.has(key) && !stale((ci0 + i) * size, (cj0 + j) * size, (ci0 + i + 1) * size, (cj0 + j + 1) * size)) { map.set(key, from.get(key)); continue; }
        const list = (LOOP.on || LOOP.lap ? round(plan, size, ci0 + i, cj0 + j) : plan(ci0 + i, cj0 + j)).filter((p) => !onPlot(p.x, p.z, p.r || 0)); // (nothing through a house: homeGround.js)
        map.set(key, list);
        made++;
        if (list.length && !(staged && staged.busy)) lastFill.t = Math.min(lastFill.t, 0.15);
      }
    }
    if (staged && staged.busy) return made;
    if (map.size > (2 * R + 1) ** 2 * 2.5) {
      for (const key of map.keys()) {
        const [ci, cj] = key.split(',').map(Number);
        if (Math.max(Math.abs(ci - ci0), Math.abs(cj - cj0)) > R * 1.5) map.delete(key);
      }
    }
  }
  /** a house came or went: the ground round it laid out anew (the trunks and stones it stood among go from the chunks too) */
  let homesSeen = groundVersion();
  function replant() {
    for (const h of changedSince(homesSeen)) {
      for (const [map, size] of [[cells, SWAMP_CELL], [bigCells, BLOSSOM_CELL], [bloomCells, BLOOM_CELL], [desertCells, DESERT_CELL], [meadowCells, MEADOW_CELL]]) {
        for (let cj = Math.floor((h.z - 10) / size); cj <= Math.floor((h.z + 10) / size); cj++) for (let ci = Math.floor((h.x - 10) / size); ci <= Math.floor((h.x + 10) / size); ci++) {
          const key = ci + ',' + cj, old = map.get(key);
          if (!old) continue;
          map.delete(key);
          if (old.some((p) => p.r)) for (const c of world.chunks.values()) if (solidsAdded.has(c.solids)) for (let i = c.solids.length - 1; i >= 0; i--) if (c.solids[i].flora && old.includes(c.solids[i].flora)) { solidsAdded.get(c.solids).delete(c.solids[i].flora); c.solids.splice(i, 1); }
        }
      }
    }
    homesSeen = groundVersion(); lastFill.t = 0;
  }
  let swampy = false;
  const swampCells = (px, pz) => layCells(cells, SWAMP_CELL, SWAMP_REACH, planSwampCell, px, pz);

  // the trees of the falls' wood, the swamps (cypresses, tupelos) and the blossom hills (cherries, redbuds) take a grapple hook too
  world.addGrappleSource((px, pz, r, out) => {
    for (const list of lists(true)) for (const p of list) {
      if (!TREE_KINDS.has(p.kind)) continue;
      const dx = p.x - px, dz = p.z - pz;
      if (dx * dx + dz * dz > r * r) continue;
      out.push({ x: p.x, z: p.z, y: p.y, top: FLORA_KINDS[p.kind].h * p.sc, r: p.r * 0.5 || 0.3, key: 'flora:' + Math.round(p.x) + ',' + Math.round(p.z) });
    }
  });
  let solidT = 0, swampT = 0, desertT = 0, deserty = false, meadowT = 0, meadowy = false;
  return {
    get count() { let k = 0; for (const l of lists()) k += l.length; return k; },
    get drawn() { let k = 0; for (const kind in meshes) k += meshes[kind][0].count; return k; },
    get ready() { return files.wonder === 'ready' || files.swamp === 'ready' || files.blossom === 'ready' || files.desert === 'ready' || files.meadow === 'ready'; },
    /** m: the blossom hills' trees only this far (while their land stands curled up overhead others take over from there: curl/crowns.js) */
    set treesTo(m) { treesTo = m; },
    get blossomReady() { return files.blossom === 'ready'; },
    /** a kind's parts (bark, leaves), as they are drawn: what a picture of it is taken from (curl/trees.js) */
    partsOf(kind) { return meshes[kind]; },
    get sites() { return sites; },
    /** what grows round (px, pz) as it truly lies, made ready out of sight while the ring still stands (chunks.js stage). True once it is all there */
    stage(px, pz, moved, ms) {
      const t0 = performance.now(); staged ||= { maps: new Map(), busy: false }; staged.busy = true; let left = 0;
      do { left = 0;
      try { as(FLAT, () => { for (const [map, [size, reach, plan]] of laid) { if (!map.size) continue; if (!staged.maps.has(map)) staged.maps.set(map, new Map()); left = layCells(staged.maps.get(map), size, reach, plan, px, pz, 1, moved ? null : map); if (left) break; } }); } finally { staged.busy = false; }
      staged.busy = left > 0; } while (left && performance.now() - t0 < ms); staged.busy = false;
      return !left;
    },
    swap() { if (!staged) return; for (const [map, own] of staged.maps) { map.clear(); for (const [k, l] of own) map.set(k, l); } staged = null; loopV = LOOP.v; kept.clear(); lastFill.t = 0; solidT = 0; },
    unstage() { staged = null; },
    update(dt, px, pz, t) {
      wind.value = t;
      if (homesSeen !== groundVersion()) replant(); if (loopV !== LOOP.v) resewn();
      const Q = [px, pz]; if (LOOP.lap) [px, pz] = home(px, pz); // (what country it is: by one's true place)
      const SALT = saltOf(px, pz); // (the nearest salt flat: wonders.js SALTS)
      const FG = fallsOf(px, pz); // (the nearest great falls: wonders.js FALLSES)
      const nf = Math.hypot(px - FG.x, pz - FG.z) < NEAR_AT + 900, ns = Math.hypot(px - SALT.x, pz - SALT.z) < NEAR_AT + SALT.r;
      // swamp country: checked now and then round you (a few points: is there swamp within reach?)
      if ((swampT -= dt) <= 0) {
        swampT = 2;
        swampy = false;
        if (px * px + pz * pz > (SWAMP_FROM - SWAMP_REACH - 200) ** 2) {
          for (let k = 0; k < 9 && !swampy; k++) {
            const a = k * 0.785, r = k ? SWAMP_REACH : 0;
            if (swampField(px + Math.cos(a) * r, pz + Math.sin(a) * r) > 0) swampy = true;
          }
        }
        if (!swampy && cells.size) cells.clear();
      }
      // desert country: checked now and then round you (a few points: is there desert within reach?)
      if ((desertT -= dt) <= 0) {
        desertT = 2;
        deserty = false;
        for (let k = 0; k < 9 && !deserty; k++) {
          const a = k * 0.785, r = k ? DESERT_REACH : 0;
          if (biome(sample(px + Math.cos(a) * r, pz + Math.sin(a) * r)) === 'desert') deserty = true;
        }
        if (!deserty && desertCells.size) desertCells.clear();
      }
      // the wildflowers of the meadows and light woods: is any such ground close by?
      if ((meadowT -= dt) <= 0) {
        meadowT = 1.5; meadowy = false;
        for (let k = 0; k < 9 && !meadowy; k++) { const a = k * 0.785, r = k ? MEADOW_REACH * 0.8 : 0, b = biome(sample(px + Math.cos(a) * r, pz + Math.sin(a) * r)); meadowy = b === 'meadow' || b === 'forest'; }
        if (!meadowy && meadowCells.size) meadowCells.clear();
      }
      // the blossom hills (blossom.js): within reach of them
      const nb = Math.hypot(px - BLOSSOM.x, pz - BLOSSOM.z) < BLOSSOM.r + BLOSSOM.edge + 420 + BLOSSOM_REACH;
      if (!nb && (bigCells.size || bloomCells.size)) { bigCells.clear(); bloomCells.clear(); }
      if (!nf && !ns && !swampy && !nb && !deserty && !meadowy) { group.visible = false; return; }
      [px, pz] = Q;
      let fresh = false;
      if (nf && (!sites.falls || sites.fallsOf !== FG)) { sites.falls = planFalls(5, FG); sites.fallsOf = FG; fresh = true; }
      if (ns && (!sites.salt || sites.saltOf !== SALT)) { sites.salt = planSalt(6, SALT); sites.saltOf = SALT; fresh = true; }
      if (fresh) regrow();
      if ((nf || ns) && files.wonder === 'idle') load('wonder');
      if (swampy) { if (files.swamp === 'idle') load('swamp'); swampCells(px, pz); }
      if (deserty) { if (files.desert === 'idle') load('desert'); layCells(desertCells, DESERT_CELL, DESERT_REACH, planDesertCell, px, pz, 1); } // (~2 ms a cell: one a frame)
      if (meadowy) { if (files.meadow === 'idle') load('meadow'); layCells(meadowCells, MEADOW_CELL, MEADOW_REACH, planMeadowCell, px, pz, 1); }
      if (nb) {
        if (files.blossom === 'idle') load('blossom');
        layCells(bloomCells, BLOOM_CELL, BLOOM_REACH, planBloomCell, px, pz, 1); // (the flowers close round you first; ~2.5 ms a cell)
        layCells(bigCells, BLOSSOM_CELL, BLOSSOM_REACH, planBlossomCell, px, pz, 2);
      }
      group.visible = true;
      // refill when you have moved a few metres, turned, or every half second
      camera.getWorldDirection(fwd);
      const a = Math.atan2(fwd.x, fwd.z), da = Math.abs(((a - lastFill.a + 9.42) % 6.283) - 3.14);
      lastFill.t -= dt;
      if (Math.hypot(px - lastFill.x, pz - lastFill.z) > 6 || da > 0.35 || Math.abs(fwd.y - lastFill.e) > 0.28 || lastFill.t <= 0) {
        lastFill.x = px; lastFill.z = pz; lastFill.a = a; lastFill.e = fwd.y; lastFill.t = 0.5;
        fill(px, pz);
      }
      if ((solidT -= dt) <= 0) { solidT = 0.5; solids(px, pz); }
    },
  };
}
